// Apenas dados sintéticos da prévia. A chave civil é a mesma no hub e no painel.
export const FUSO_MEU_CICLO = 'America/Sao_Paulo';
export function obterDataCivilMeuCiclo(instante: Date) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: FUSO_MEU_CICLO, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(instante);
  const valor = (tipo: string) => partes.find(parte => parte.type === tipo)!.value;
  const chaveMes = `${valor('year')}-${valor('month')}`;
  return { chaveMes, dataCivil: `${chaveMes}-${valor('day')}` };
}

export type Coorte = { primeira?: string; segunda?: string };
export function abrirMes(anterior: Coorte, mes: string, acesso: {
  autorizado: boolean; consentido: boolean; visivel: boolean; abertura: boolean;
}): Coorte {
  if (!acesso.autorizado || !acesso.consentido || !acesso.visivel || !acesso.abertura) return anterior;
  if (!anterior.primeira) return { primeira: mes };
  const [ano, numero] = anterior.primeira.split('-').map(Number);
  const seguinte = new Date(Date.UTC(ano, numero, 1)).toISOString().slice(0, 7);
  return mes === seguinte && !anterior.segunda ? { ...anterior, segunda: mes } : anterior;
}

export function resumo(convidados: Coorte[]) {
  return {
    convidados: convidados.length,
    ativos: convidados.filter(c => c.primeira).length,
    retornos: convidados.filter(c => c.segunda).length,
  };
}
