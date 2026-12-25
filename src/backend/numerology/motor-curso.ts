import { calcularValor, ehVogal, extrairLetras, reduzirNumero } from './core';
import { calcularMeuCiclo } from './meu-ciclo';
import { calcularDestino } from './numbers';
import { calcularTodosTriangulos, type Triangulo } from './triangle';

// Ensaio interno. Nunca inferir esta revisão de score_version nem de uma compra antiga.
export const METODO_CURSO = 'curso-letra-v1-candidato';

type Entrada = { nascimento: string; referencia: string } & (
  | { contexto: 'ciclo' }
  | { contexto: 'mapa'; modelo: 'pessoal'; nomeNascimento: string }
);

function somar(partes: number[]) {
  return partes.reduce((total, valor) => total + valor, 0);
}

// Expressão pp. 1–2 e Motivação p. 1. Conservar a separação original dos sobrenomes.
function eixo(palavras: string[][], apenasVogais: boolean) {
  const totais = palavras.map(letras => somar(letras
    .filter(l => !apenasVogais || ehVogal(l))
    .map(l => reduzirNumero(calcularValor(l)))));
  const soma = somar(totais);
  const inicial = reduzirNumero(soma, true);
  const numero = inicial === 2 || inicial === 4
    ? reduzirNumero(somar(totais.map(n => reduzirNumero(n, true))), true)
    : inicial;
  return { soma, numero };
}

// O trânsito do legado depende do relógio do servidor e fica fora deste retrato.
function estrutura({ linhas, arcanoRegente, sequenciasNegativas }: Triangulo) {
  return { linhas, arcanoRegente, sequenciasNegativas };
}

export function calcularCurso(entrada: Entrada) {
  const { nascimento, referencia } = entrada;
  const ciclo = calcularMeuCiclo(nascimento, referencia);
  const base = { metodo: METODO_CURSO, referencia, ciclo };
  if (entrada.contexto === 'ciclo') return { ...base, contexto: 'ciclo' } as const;
  if (entrada.contexto !== 'mapa' || entrada.modelo !== 'pessoal') throw new RangeError('Modelo indisponível');

  const nome = entrada.nomeNascimento.normalize('NFC').trim().replace(/\s+/gu, ' ');
  // Não descartar silenciosamente símbolos ou modificadores sem regra validada.
  if (!nome || nome.length > 200 || !/^(?:[a-zA-Z][\u0300-\u0303\u0308\u030a]?|[cC]\u0327|[ '’])+$/u.test(nome.normalize('NFD'))
    || /(^|[ '’])['’]|['’]( |$)/u.test(nome)) throw new RangeError('Grafia a validar');
  const palavras = nome.split(' ').map(extrairLetras);
  if (palavras.flat().some(letra => !calcularValor(letra))) throw new RangeError('Sinal a validar');
  const motivacao = eixo(palavras, true);
  const data = nascimento.split('-').reverse().join('/');
  const t = calcularTodosTriangulos(nome, data);
  return {
    ...base, contexto: 'mapa', modelo: entrada.modelo,
    expressao: eixo(palavras, false),
    // Y é vogal no VibraWeb, mas não no NM. Sem confirmação, não publicar esse eixo.
    motivacao: /y/i.test(nome) || !motivacao.soma ? null : motivacao,
    destino: calcularDestino(data),
    triangulos: {
      vida: estrutura(t.vida), pessoal: estrutura(t.pessoal),
      social: estrutura(t.social), destino: estrutura(t.destino),
    },
  } as const;
}
