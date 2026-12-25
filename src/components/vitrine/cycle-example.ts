// Dados ilustrativos da vitrine. A prévia não calcula o ciclo do visitante.
export const readings: Record<number, string> = {
  1: 'Que primeiro passo você pode dar hoje para testar uma ideia nova?',
  2: 'Quem pode ajudar você a enxergar outro lado de uma decisão?',
  3: 'O que você gostaria de expressar hoje? Experimente apresentar sua ideia a alguém.',
  4: 'Qual tarefa merece um lugar na agenda para sair do papel?',
  5: 'Que mudança na rotina pode abrir espaço para experimentar outro caminho?',
  6: 'Quem precisa da sua atenção hoje? Reserve um momento para ouvir.',
  7: 'O que você gostaria de entender melhor antes de decidir?',
  8: 'Onde vale investir seu tempo e seus recursos nesta semana?',
  9: 'Que pendência você pode concluir antes de assumir outro compromisso?',
  11: 'Que ideia voltou à sua cabeça hoje? Anote um jeito de testá-la.',
  22: 'Que projeto pede um plano de longo prazo? Escolha uma etapa para começar.',
};

// Valores do exemplo de dezembro, sem inferir datas favoráveis pelo número pessoal.
const personalDays = [3, 4, 5, 6, 7, 8, 9, 1, 2, 3, 22, 4, 5, 6, 7, 8, 9, 11, 3, 4, 5, 6, 7, 8, 9, 1, 11, 3, 4, 5, 6];
const agenda: Record<number, string> = {
  5: 'Marina reserva um horário para conversar sobre o orçamento da oficina.',
  6: 'Marina combina com a equipe quem vai participar da primeira turma.',
  12: 'Marina agenda uma reunião para apresentar a proposta da oficina.',
  17: 'Marina revisa as condições do contrato antes de confirmar o espaço.',
  23: 'Marina marca uma conversa para revisar o roteiro com a equipe.',
  28: 'Marina confere os custos da oficina antes de fechar o mês.',
};
export const favorable = Object.keys(agenda).map(Number);
export const days = Array.from({ length: 31 }, (_, i) => {
  const day = i + 1;
  const weekday = new Date(Date.UTC(2026, 11, day)).getUTCDay();
  const next = favorable.find(d => d > day);
  return {
    day,
    weekday,
    date: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][weekday] + ', ' + day + ' de dezembro',
    value: personalDays[i],
    agenda: agenda[day] ?? 'A pergunta acompanha o Dia Pessoal. Os círculos dourados indicam as datas favoráveis de Marina.',
    next: next ? 'Próximo dia favorável · ' + next + '/12' : 'Próximo dia favorável · 05/01',
  };
});
