const BASELINE = '43bedce9-928d-4b77-aa96-b7bf193e0e1b';
const NODE = 'user.analysis_complete';
const COPY = [
  ['Sua análise do Nome Social está pronta.', 'Sua análise está pronta.'],
  ['>Nome Social</p>', '>Análise concluída</p>'],
  ["'https://www.nomemagnetico.com.br/app/analise/nome-social'", "'https://www.nomemagnetico.com.br/app/analises'"],
];

function replaceOnce(source, from, to) {
  if (typeof source !== 'string' || source.split(from).length !== 2) {
    throw new Error('Template de análise pronta divergente; revise a cópia antes de preparar o patch.');
  }
  return source.replace(from, to);
}

/** Preparação offline e opcional. Nunca importa, atualiza ou ativa um workflow. */
export function neutralAnalysisComplete({ nodeName, versionId, subject, html }) {
  if (nodeName !== NODE || versionId !== BASELINE) {
    throw new Error('A redação é exclusiva de user.analysis_complete na versão de referência.');
  }

  return {
    subject: replaceOnce(subject, '✨ Sua análise do Nome Social está pronta!', '✨ Sua análise está pronta!'),
    html: COPY.reduce((source, [from, to]) => replaceOnce(source, from, to), html),
  };
}
