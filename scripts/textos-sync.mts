/**
 * DEV-362 · Carga e conferência do banco de textos (public.textos_numerologia).
 *
 * Uso (com o .env do cofre TESTE):
 *   npx tsx --env-file=.env scripts/textos-sync.mts --dry-run     mostra o que falta
 *   npx tsx --env-file=.env scripts/textos-sync.mts               insere o que falta e confere
 *   npx tsx --env-file=.env scripts/textos-sync.mts --verificar   só confere
 *   npx tsx --env-file=.env scripts/textos-sync.mts --completar   preenche só campos vazios e blocos ausentes
 *   npx tsx scripts/textos-sync.mts --revisao                     lista avisos das regras, sem banco
 *
 * Regras: nunca sobrescreve um texto preenchido nem apaga. Nesta fase aceita somente o
 * projeto TESTE. Nunca imprime chaves nem os textos.
 */
import { isDeepStrictEqual } from 'node:util';
import { createClient } from '@supabase/supabase-js';
import { montarCatalogoCodigo } from '../src/backend/textos/catalogo-codigo';
import { validarBlocos } from '../src/backend/textos/blocos-schema';
import { problemasDoTexto } from '../src/backend/textos/regras-texto';
import { idTexto, type TextoNumerologia } from '../src/backend/textos/tipos';

const REF_TESTE = 'kbqrkkltjvmxomrgsrbc';
const catalogo = montarCatalogoCodigo();

const invalidos = catalogo.flatMap((t) => {
  const erro = validarBlocos(t.categoria, t.publico, t.blocos);
  return erro ? [`${idTexto(t)}: ${erro}`] : [];
});
if (invalidos.length) {
  console.error(`Formato inválido:\n${invalidos.join('\n')}`);
  process.exit(1);
}

if (process.argv.includes('--revisao')) {
  const avisos = catalogo.flatMap((t) => problemasDoTexto(t).map((p) => `${idTexto(t)}: ${p.motivo} ("${p.trecho}")`));
  console.log(`Textos no código: ${catalogo.length}. Avisos para revisão: ${avisos.length}.`);
  console.log(avisos.join('\n'));
  process.exit(0);
}

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY (cofre TESTE).');
  process.exit(1);
}
if (new URL(url).host !== `${REF_TESTE}.supabase.co`) {
  console.error('Recusado: nesta fase o script só grava e lê no projeto TESTE.');
  process.exit(1);
}
const dryRun = process.argv.includes('--dry-run');
const soVerificar = process.argv.includes('--verificar');
console.log(`Projeto: TESTE (${REF_TESTE})${dryRun ? ' (dry-run)' : ''}`);

const db = createClient(url, key, { auth: { persistSession: false } });

type Linha = TextoNumerologia & { publicado: boolean };

async function lerBanco(): Promise<Map<string, Linha>> {
  const todas: Linha[] = [];
  for (let de = 0; ; de += 500) {
    const { data, error } = await db
      .from('textos_numerologia')
      .select('categoria, chave, publico, titulo, resumo, texto, blocos, publicado')
      .order('categoria').order('chave').order('publico')
      .range(de, de + 499);
    if (error) throw new Error(`Leitura falhou: ${error.message}`);
    todas.push(...(data as Linha[]));
    if (data.length < 500) break;
  }
  return new Map(todas.map((t) => [idTexto(t), t]));
}

let banco = await lerBanco();
const faltam = catalogo.filter((t) => !banco.has(idTexto(t)));
console.log(`No código: ${catalogo.length}. No banco: ${banco.size}. Faltam: ${faltam.length}.`);

if (!dryRun) {
  if (!soVerificar && faltam.length) {
    for (let i = 0; i < faltam.length; i += 100) {
      const { error } = await db
        .from('textos_numerologia')
        .insert(faltam.slice(i, i + 100).map((t) => ({ ...t, publicado: true, origem: 'codigo' })));
      if (error) throw new Error(`Carga falhou no lote ${i / 100 + 1}: ${error.message}`);
    }
    console.log(`Inseridos: ${faltam.length}.`);
    banco = await lerBanco();
  }

  if (!soVerificar && process.argv.includes('--completar')) {
    let completadas = 0;
    for (const t of catalogo) {
      const linha = banco.get(idTexto(t));
      if (!linha) continue;
      const novo: Partial<TextoNumerologia> = {};
      for (const campo of ['titulo', 'resumo', 'texto'] as const) {
        if (!linha[campo] && t[campo]) novo[campo] = t[campo];
      }
      const faltantes = Object.keys(t.blocos).filter((k) => !(k in linha.blocos));
      if (faltantes.length) novo.blocos = { ...t.blocos, ...linha.blocos };
      if (!Object.keys(novo).length) continue;
      const { error } = await db
        .from('textos_numerologia')
        .update(novo)
        .match({ categoria: t.categoria, chave: t.chave, publico: t.publico });
      if (error) throw new Error(`Complemento falhou em ${idTexto(t)}: ${error.message}`);
      completadas += 1;
    }
    console.log(`Completados: ${completadas}.`);
    banco = await lerBanco();
  }

  const campos = ['titulo', 'resumo', 'texto', 'blocos'] as const;
  const diferencas: string[] = [];
  for (const t of catalogo) {
    const linha = banco.get(idTexto(t));
    if (!linha) {
      diferencas.push(`${idTexto(t)}: não está no banco`);
      continue;
    }
    for (const campo of campos) {
      if (!isDeepStrictEqual(linha[campo], t[campo])) diferencas.push(`${idTexto(t)}: ${campo} diferente`);
    }
    if (!linha.publicado) diferencas.push(`${idTexto(t)}: não publicado`);
  }
  const doCodigo = new Set(catalogo.map(idTexto));
  const soNoBanco = [...banco.keys()].filter((id) => !doCodigo.has(id));
  console.log(`Conferência: ${catalogo.length} textos, ${diferencas.length} diferença(s), ${soNoBanco.length} só no banco.`);
  if (diferencas.length) {
    console.error(diferencas.slice(0, 50).join('\n'));
    process.exitCode = 1;
  }
}
