// DEV-403: preencher só após o Infra confirmar a expressão e o fuso ativos.
// Uma rotina sem configuração confirmada segue executando sem check-ins.
export const cronSchedules: Readonly<Record<'nm-access-lifecycle' | 'nm-paid-conversions', string | null>> = {
  'nm-access-lifecycle': null,
  'nm-paid-conversions': null,
};
