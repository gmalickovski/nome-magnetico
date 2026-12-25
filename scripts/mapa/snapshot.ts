import { z } from 'zod';

const texto = z.string().trim().min(1).max(320);
const revisao = z.number().int().positive();
const capitulo = z.object({
  titulo: texto.max(48).refine(t => !/\d/.test(t)),
  numero: z.number().int(),
  resumo: texto,
  leitura: texto.nullable(),
}).strict().readonly();

// Projeção de leitura de Retrato (DEV-528). Sem pacote, prompts ou dados do titular.
const conclusao = z.object({
  versao: revisao,
  origem: z.enum(['simulado', 'fallback']),
  paragrafos: z.array(z.string().max(800).refine(p => p.trim().length > 0)).min(4).max(5).readonly(),
}).strict().readonly();

const schema = z.object({
  tipo: z.literal('amostra-natal-v1'),
  versao: revisao,
  motor: z.literal('fictício'),
  textos: revisao,
  modelo: z.literal('NM-1'),
  nomeNascimento: texto.max(80).regex(/^\S+\s+\S.+/u),
  nascimento: z.string().date(),
  referencia: z.string().date(),
  capitulos: z.array(capitulo).min(1).max(12).readonly(),
  conclusao,
}).strict().refine(s => s.nascimento <= s.referencia && s.versao === s.conclusao.versao
  && new Set(s.capitulos.map(c => c.titulo.toLowerCase())).size === s.capitulos.length).readonly();

export type Snapshot = z.infer<typeof schema>;

export function validar(entrada: unknown): Snapshot {
  const resultado = schema.safeParse(entrada);
  if (!resultado.success) throw new Error('Amostra inválida');
  return resultado.data;
}

// Valores arbitrários para diagramação. Não representam cálculo ou interpretação.
export const exemplo = {
  tipo: 'amostra-natal-v1', versao: 1, motor: 'fictício', textos: 2, modelo: 'NM-1',
  nomeNascimento: 'Ana Clara Martins', nascimento: '1991-01-14', referencia: '2026-12-20',
  capitulos: [
    {
      titulo: 'Motivação', numero: 7, resumo: 'O que desperta sua curiosidade?',
      leitura: 'Pense em algo que você quis aprender por conta própria. O que chamou sua atenção no início e o que fez você continuar?',
    },
    {
      titulo: 'Impressão', numero: 3, resumo: 'Como você se apresenta?',
      leitura: 'Lembre de uma conversa com alguém que acabou de conhecer. Que detalhe sobre você escolheu contar primeiro?',
    },
    {
      titulo: 'Expressão', numero: 5, resumo: 'Como suas ideias ganham forma?',
      leitura: 'Escolha uma ideia recente. Você preferiu escrever sobre ela, fazer um desenho ou conversar com alguém? Registre o que funcionou para você.',
    },
    {
      titulo: 'Destino', numero: 8, resumo: 'Leitura em preparação.',
      leitura: null,
    },
  ],
  conclusao: {
    versao: 1, origem: 'simulado',
    paragrafos: [
      'Síntese da essência em preparação.',
      'Força e Tensão Vibracional aguardam revisão.',
      'A leitura do momento ainda não está disponível.',
      'Para retomar esta amostra, escolha uma das perguntas e anote uma lembrança.',
    ],
  },
};
