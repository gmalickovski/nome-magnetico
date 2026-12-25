import { z } from 'zod';

// Contrato de ensaio, somente servidor. O repositório é responsável por autorizar
// a leitura e reservar atomicamente (mapa, versão) antes de executar a fábrica.
const temas = ['expressao', 'tensao_vibracional', 'arcano', 'mes_pessoal'] as const;
const trecho = z.object({
  tema: z.enum(temas), valor: z.number().int().positive().max(99),
  revisao: z.number().int().positive(), aprovado: z.literal(true),
  texto: z.string().trim().min(1).max(320)
    .refine(t => !/[\d<>@\r\n]|triângulo|garant|saúde|doença|medo/iu.test(t)),
});
const pacoteSchema = z.object({
  metodo: z.string().min(1), referencia: z.string().date(),
  trechos: z.array(trecho).length(temas.length),
}).refine(p => p.trechos.every((t, i) => t.tema === temas[i]
  && (t.tema === 'arcano' || t.valor <= 9 || t.valor === 11 || t.valor === 22)));
type Pacote = z.infer<typeof pacoteSchema>;
type Fato = Pick<z.infer<typeof trecho>, 'tema' | 'valor' | 'texto'>;
export type Pedido = { tenant: string; titular: string; mapa: string; versao: number };

export type Retrato = {
  pacote: Pacote;
  versao: number;
  paragrafos: string[];
  origem: 'simulado' | 'fallback';
  motivo: 'invalida' | 'timeout' | 'erro' | null;
  modelo: 'simulado' | 'fallback';
  prompt: 'ensaio-v1';
  custo: 0;
  tokensEntrada: 0;
  tokensSaida: 0;
  latenciaMs: number;
};

export interface RepositorioConclusao {
  // Identidade vem da sessão. Negar acesso antes de consultar pacote ou snapshot.
  obterOuCriar(pedido: Pedido, criar: (pacote: unknown) => Promise<Retrato>): Promise<Retrato>;
}

function montar(fatos: Fato[]) {
  const [forca, tensao, arcano, mes] = fatos;
  return [
    `Expressão ${forca.valor}. ${forca.texto}`,
    `Compare essa força com a Tensão Vibracional ${tensao.valor}. ${tensao.texto}`,
    `Arcano ${arcano.valor}. ${arcano.texto} Mês Pessoal ${mes.valor}. ${mes.texto}`,
    'Escolha uma situação desta semana em que você possa observar essa combinação.',
  ];
}

// O simulador só pode recombinar trechos aprovados. Nenhum texto livre é aceito.
const resposta = z.object({
  referencias: z.array(trecho.pick({ tema: true, valor: true })).length(4),
  paragrafos: z.array(z.string().max(800)).length(4),
}).strict();

export function concluirEnsaio(pedido: Pedido, repositorio: RepositorioConclusao,
  simular: (fatos: Fato[]) => Promise<unknown>, limiteMs: number) {
  if (!pedido.tenant || !pedido.titular || !pedido.mapa || !Number.isSafeInteger(pedido.versao) || pedido.versao < 1
    || !Number.isSafeInteger(limiteMs) || limiteMs < 1 || limiteMs > 60000) throw new RangeError('Pedido inválido');
  const { versao } = pedido;
  return repositorio.obterOuCriar({ ...pedido }, async entrada => {
    const pacote = pacoteSchema.parse(entrada);
    const fatos = pacote.trechos.map(({ tema, valor, texto }) => ({ tema, valor, texto }));
    const paragrafos = montar(fatos);
    const alternativa = 'Anote um exemplo concreto dessa combinação e retome a observação no fim da semana.';
    const inicio = performance.now();
    let motivo: Retrato['motivo'] = null;
    const timeout = new Error('timeout');
    let temporizador: ReturnType<typeof setTimeout> | undefined;
    try {
      const limite = new Promise<never>((_, rejeitar) => {
        temporizador = setTimeout(() => rejeitar(timeout), limiteMs);
      });
      const saida = resposta.safeParse(await Promise.race([simular(structuredClone(fatos)), limite]));
      if (!saida.success || saida.data.referencias.some(({ tema, valor }, i) =>
        tema !== fatos[i].tema || valor !== fatos[i].valor)
        || saida.data.paragrafos.some((p, i) => p !== paragrafos[i] && !(i === 3 && p === alternativa))) {
        motivo = 'invalida';
      } else {
        paragrafos[3] = saida.data.paragrafos[3];
      }
    } catch (erro) {
      motivo = erro === timeout ? 'timeout' : 'erro';
    } finally {
      clearTimeout(temporizador);
    }
    const origem = motivo ? 'fallback' : 'simulado';
    return { pacote, versao, paragrafos, origem, motivo, modelo: origem, prompt: 'ensaio-v1',
      custo: 0, tokensEntrada: 0, tokensSaida: 0, latenciaMs: Math.round(performance.now() - inicio) };
  });
}
