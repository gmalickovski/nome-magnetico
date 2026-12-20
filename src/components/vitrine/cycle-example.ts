// Dados ilustrativos da vitrine. A prévia não calcula o ciclo do visitante.
export const favorable = [5, 6, 12, 17, 23, 28];
export const readings = [
  'Comece algo pequeno. Qual ideia você pode testar hoje, mesmo que ainda faltem detalhes?',
  'Abra espaço para ouvir. Convide alguém a pensar com você sobre uma decisão.',
  'Dia de se expressar. Compartilhe uma ideia, puxe uma conversa ou apresente seu trabalho.',
  'Dê forma aos seus planos. Separe o que precisa de atenção e escolha uma tarefa para concluir.',
  'Experimente outro caminho. Uma mudança na rotina pode trazer uma perspectiva nova.',
  'Cuide dos seus vínculos. Pergunte a alguém próximo como você pode ajudar.',
  'Reserve um momento de silêncio. O que você gostaria de entender melhor antes de decidir?',
  'Reveja suas prioridades. Onde vale investir seu tempo e seus recursos nesta semana?',
  'Conclua uma pendência. Que compromisso você pode encerrar antes de assumir outro?',
];
export const days = Array.from({ length: 31 }, (_, i) => {
  const day = i + 1;
  const weekday = new Date(Date.UTC(2026, 11, day)).getUTCDay();
  const next = favorable.find(d => d > day);
  return {
    day,
    weekday,
    date: ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'][weekday] + ', ' + day + ' de dezembro',
    value: (i + 2) % 9 + 1,
    next: next ? 'Próximo dia favorável · ' + next + '/12' : 'Último favorável · 28/12',
  };
});
