export const VERSAO_METODO_MEU_CICLO = 'meu-ciclo-v1';

type DataCivil = { ano: number; mes: number; dia: number };

function diasNoMes(ano: number, mes: number): number {
  if (mes === 2) return ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0) ? 29 : 28;
  return [4, 6, 9, 11].includes(mes) ? 30 : 31;
}

function lerDataCivil(valor: string): DataCivil {
  if (valor.length !== 10 || !/^\d{4}-\d{2}-\d{2}$/.test(valor)) throw new RangeError('Data civil esperada em AAAA-MM-DD');
  const [ano, mes, dia] = valor.split('-').map(Number);
  if (ano < 1 || mes < 1 || mes > 12 || dia < 1 || dia > diasNoMes(ano, mes)) {
    throw new RangeError('Data civil inválida');
  }
  return { ano, mes, dia };
}

function somarAlgarismos(numero: number): number {
  return String(numero).split('').reduce((soma, digito) => soma + Number(digito), 0);
}

function reduzir(numero: number, preservarMestres: boolean): number {
  while (numero > 9 && !(preservarMestres && (numero === 11 || numero === 22))) {
    numero = somarAlgarismos(numero);
  }
  return numero;
}

/** Datas civis ISO, já resolvidas no dia de referência do produto; não lê relógio nem fuso do servidor. */
export function calcularMeuCiclo(nascimentoIso: string, referenciaIso: string) {
  const nascimento = lerDataCivil(nascimentoIso);
  const referencia = lerDataCivil(referenciaIso);
  if (nascimentoIso > referenciaIso) throw new RangeError('Referência anterior ao nascimento');

  const antesDoAniversario = referencia.mes < nascimento.mes
    || (referencia.mes === nascimento.mes && referencia.dia < nascimento.dia);
  const anoUltimoAniversario = referencia.ano - Number(antesDoAniversario);
  const versaoMetodo = VERSAO_METODO_MEU_CICLO;

  if (nascimento.mes === 2 && nascimento.dia === 29 && diasNoMes(anoUltimoAniversario, 2) < 29) {
    return { status: 'aniversario_bissexto_a_validar', versaoMetodo } as const;
  }
  // Antes de 29/02 em ano não bissexto, a data de transição também não está confirmada.
  if (nascimento.mes === 2 && nascimento.dia === 29 && referencia.mes === 2
    && referencia.dia === 28 && diasNoMes(referencia.ano, 2) < 29) {
    return { status: 'aniversario_bissexto_a_validar', versaoMetodo } as const;
  }

  const anoPessoal = reduzir(somarAlgarismos(nascimento.dia) + somarAlgarismos(nascimento.mes)
    + somarAlgarismos(anoUltimoAniversario), false);
  const mesPessoal = reduzir(anoPessoal + referencia.mes, true);
  const diaPessoal = reduzir(somarAlgarismos(mesPessoal) + somarAlgarismos(referencia.dia), true);
  return { status: 'calculado', versaoMetodo, anoPessoal, mesPessoal, diaPessoal } as const;
}

/** Recebe o par natalício da tabela revisada, sem inventar nem inferir o par pelo Dia Pessoal. */
export function calcularDiasFavoraveis(referenciaIso: string, diasBasicos: readonly [number, number]) {
  const { ano, mes } = lerDataCivil(referenciaIso);
  const [primeiro, segundo] = diasBasicos;
  if (![primeiro, segundo].every(n => Number.isInteger(n) && n >= 1 && n <= 31)) {
    throw new RangeError('Dias básicos inválidos');
  }
  const limite = diasNoMes(ano, mes);
  let dia = segundo * 2;
  const candidatos = [primeiro, segundo];
  for (let somaPrimeiro = true; dia <= limite; somaPrimeiro = !somaPrimeiro) {
    candidatos.push(dia);
    dia += somaPrimeiro ? primeiro : segundo;
  }
  const dias = [...new Set(candidatos.filter(n => n <= limite))].sort((a, b) => a - b);
  return { versaoMetodo: VERSAO_METODO_MEU_CICLO, dias };
}
