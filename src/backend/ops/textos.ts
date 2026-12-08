import { z } from 'zod';
import { getSupabaseAdmin } from '../db/supabase';
import { validarBlocos } from '../textos/blocos-schema';
import { problemasDoTexto } from '../textos/regras-texto';
import { invalidarTextos } from '../textos/textos-service';
import { CATEGORIAS_TEXTO, PUBLICOS_TEXTO, type TextoNumerologia } from '../textos/tipos';

const tabela = 'textos_numerologia';
const historico = 'textos_numerologia_historico';
const resumo = 'id,categoria,chave,publico,publicado,versao,updated_at';
const campos = resumo + ',titulo,resumo,texto,blocos,rascunho';
const tamanhoPagina = 40;

export class TextosOpsError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
    this.name = 'TextosOpsError';
  }
}

export const consultaTextosSchema = z.object({
  categoria: z.enum(CATEGORIAS_TEXTO).optional(),
  publico: z.enum(PUBLICOS_TEXTO).optional(),
  chave: z.string().trim().regex(/^[a-z0-9_]{1,40}$/).optional(),
  pagina: z.coerce.number().int().min(1).max(1000).default(1),
}).strict();

const trava = { atualizadoEm: z.string().datetime({ offset: true }) };
const editorial = z.object({
  titulo: z.string().max(300),
  resumo: z.string().max(5000),
  texto: z.string().max(25000),
  blocos: z.record(z.string(), z.union([
    z.string().max(6000),
    z.array(z.union([z.string().max(6000), z.object({
      nome: z.string().max(300), hex: z.string().max(7).nullable(),
    }).strict()])).max(80),
  ])).refine((obj) => JSON.stringify(obj).length <= 25000, 'Blocos muito longos'),
}).strict();

export const acaoTextoSchema = z.discriminatedUnion('acao', [
  z.object({ acao: z.literal('salvar'), ...trava, conteudo: editorial }).strict(),
  z.object({ acao: z.literal('despublicar'), ...trava }).strict(),
  z.object({ acao: z.literal('publicar'), ...trava }).strict(),
  z.object({ acao: z.literal('restaurar'), ...trava, versao: z.number().int().positive() }).strict(),
]);

type Conteudo = z.infer<typeof editorial>;
type Ficha = TextoNumerologia & {
  id: string;
  publicado: boolean;
  versao: number;
  updated_at: string;
  rascunho: Conteudo | null;
};

function validarConteudo(ficha: Ficha, conteudo: Conteudo, publicar: boolean): void {
  if (validarBlocos(ficha.categoria, ficha.publico, conteudo.blocos)) {
    throw new TextosOpsError('Os blocos não seguem o formato desta categoria e público.', 422);
  }
  if (
    ficha.publico === 'artistico' &&
    ['destino', 'expressao', 'motivacao', 'impressao', 'missao', 'arcano'].includes(ficha.categoria) &&
    !conteudo.texto.trim()
  ) {
    throw new TextosOpsError('Preencha o texto completo para esta leitura do nome artístico.', 422);
  }
  if (publicar) {
    const problemas = problemasDoTexto({ ...ficha, ...conteudo });
    if (problemas.length) {
      throw new TextosOpsError('Revise antes de publicar: ' + problemas.map((p) => p.motivo).join('; ') + '.', 422);
    }
  }
}

export async function listarTextosOps(filtro: z.infer<typeof consultaTextosSchema>, banco = getSupabaseAdmin()) {
  const inicio = (filtro.pagina - 1) * tamanhoPagina;
  let consulta = banco.from(tabela).select(resumo)
    .order('categoria').order('chave').order('publico').order('id').range(inicio, inicio + tamanhoPagina);
  if (filtro.categoria) consulta = consulta.eq('categoria', filtro.categoria);
  if (filtro.publico) consulta = consulta.eq('publico', filtro.publico);
  if (filtro.chave) consulta = consulta.eq('chave', filtro.chave);
  const { data, error } = await consulta;
  if (error) throw new TextosOpsError('Não foi possível listar os textos.', 503);
  const linhas = data ?? [];
  return { linhas: linhas.slice(0, tamanhoPagina), temMais: linhas.length > tamanhoPagina };
}

async function buscarTexto(id: string, banco: ReturnType<typeof getSupabaseAdmin>): Promise<Ficha> {
  const { data, error } = await banco.from(tabela).select(campos).eq('id', id).maybeSingle();
  if (error) throw new TextosOpsError('Não foi possível consultar o texto.', 503);
  if (!data) throw new TextosOpsError('Texto não encontrado.', 404);
  return data as unknown as Ficha;
}

export async function detalharTextoOps(id: string, banco = getSupabaseAdmin()) {
  const ficha = await buscarTexto(id, banco);
  const { data, error } = await banco.from(historico).select('versao,publicado_em')
    .eq('texto_id', id).order('versao', { ascending: false }).limit(50);
  if (error) throw new TextosOpsError('Não foi possível consultar o histórico.', 503);
  return { ficha, versoes: data ?? [] };
}

export async function editarTextoOps(
  id: string,
  acao: z.infer<typeof acaoTextoSchema>,
  staffId: string,
  banco = getSupabaseAdmin(),
  invalidar = invalidarTextos,
): Promise<Ficha> {
  const ficha = await buscarTexto(id, banco);
  if (ficha.updated_at !== acao.atualizadoEm) {
    throw new TextosOpsError('Outra edição foi salva. Reabra o texto e tente novamente.', 409);
  }

  let alteracao: Record<string, unknown>;
  if (acao.acao === 'salvar') {
    validarConteudo(ficha, acao.conteudo, false);
    alteracao = { rascunho: acao.conteudo };
  } else if (acao.acao === 'despublicar') {
    if (!ficha.publicado) throw new TextosOpsError('O texto já está fora de publicação.', 409);
    alteracao = { publicado: false };
  } else if (acao.acao === 'restaurar') {
    const { data, error } = await banco.from(historico).select('conteudo')
      .eq('texto_id', id).eq('versao', acao.versao).maybeSingle();
    if (error) throw new TextosOpsError('Não foi possível consultar a versão.', 503);
    if (!data) throw new TextosOpsError('Versão não encontrada para este texto.', 404);
    const conteudo = editorial.safeParse(data.conteudo);
    if (!conteudo.success) throw new TextosOpsError('O formato desta versão não é compatível.', 422);
    validarConteudo(ficha, conteudo.data, false);
    alteracao = { rascunho: conteudo.data };
  } else {
    const conteudo = editorial.safeParse(ficha.rascunho);
    if (!conteudo.success) throw new TextosOpsError('Salve um rascunho válido antes de publicar.', 422);
    validarConteudo(ficha, conteudo.data, true);
    // O trigger registra a versão publicada na mesma transação.
    alteracao = { ...conteudo.data, rascunho: null, publicado: true, origem: 'novo' };
  }
  // Impede que duas abas publiquem ou sobrescrevam o mesmo rascunho.
  const { data, error } = await banco.from(tabela).update({ ...alteracao, atualizado_por: staffId })
    .eq('id', id).eq('updated_at', acao.atualizadoEm).select(campos).maybeSingle();
  if (error) throw new TextosOpsError('Não foi possível salvar a alteração.', 503);
  if (!data) throw new TextosOpsError('Outra edição foi salva. Reabra o texto e tente novamente.', 409);
  if (acao.acao === 'publicar' || acao.acao === 'despublicar') invalidar();
  return data as unknown as Ficha;
}
