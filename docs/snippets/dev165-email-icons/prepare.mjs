import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const baseline = '43bedce9-928d-4b77-aa96-b7bf193e0e1b';
const workflowId = '6RcWDhG0S3EzFzik';
const digests = JSON.parse(readFileSync(new URL('./template-digests.json', import.meta.url), 'utf8'));
const header = /(<td class="inner-card-header"[^>]*>\s*)<(div|p)\b[^>]*>[^<]*<\/\2>(\s*<h2)/;

export function prepare(workflow, origin) {
  if (workflow.id !== workflowId || workflow.versionId !== baseline ||
      workflow.activeVersionId !== baseline || workflow.activeVersion?.sameAsDraft !== true) {
    throw new Error('Versão n8n diferente da prévia aprovada; revisar o diff e a versão ativa antes de prosseguir.');
  }
  const base = new URL(origin);
  if (!['https:', 'http:'].includes(base.protocol) || base.pathname !== '/' ||
      base.username || base.password || base.search || base.hash ||
      (base.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(base.hostname))) {
    throw new Error('Forneça apenas a origem HTTPS de assets; HTTP é reservado a testes locais.');
  }
  return Object.entries(digests).map(([name, digest]) => {
    const nodes = workflow.nodes.filter(n => n.name === name && n.type === 'n8n-nodes-base.emailSend');
    const old = nodes[0]?.parameters?.html;
    if (nodes.length !== 1 || typeof old !== 'string' || createHash('sha256').update(old).digest('hex') !== digest) {
      throw new Error(`Template divergente: ${name}`);
    }
    const match = old.match(header);
    const fallback = match?.[1].match(/background:linear-gradient\(135deg,(#[a-f0-9]{6}) /i)?.[1];
    if (!fallback || (old.match(/class="inner-card-header"/g) ?? []).length !== 1) {
      throw new Error(`Cabeçalho não identificado univocamente: ${name}`);
    }
    const url = new URL(`/email-icons/v1/${name}-icon.png`, base).href;
    const html = old.replace(header, (_, opening, _tag, title) =>
      opening.replace('style="background:', `bgcolor="${fallback}" style="background-color:${fallback};background:`)
      + `<img src="${url}" width="44" height="44" alt="" role="presentation" style="display:block;margin:0 auto 16px;border:0;width:44px;height:44px;">`
      + title,
    );
    return { type: 'setNodeParameter', nodeName: name, path: 'html', value: html };
  });
}

if (process.argv[1] && new URL(import.meta.url).pathname === process.argv[1]) {
  const [file, origin] = process.argv.slice(2);
  if (!file || !origin) throw new Error('Uso: node prepare.mjs workflow.json https://origem-dos-assets');
  const input = JSON.parse(readFileSync(file, 'utf8'));
  const workflow = input.workflow ?? input;
  console.log(JSON.stringify({workflowId, operations: prepare(workflow, origin)}, null, 2));
}
