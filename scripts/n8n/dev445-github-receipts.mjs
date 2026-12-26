// Inject a GitHub Actions: Read transport; never source reads from webhook URLs.
// read(path, { kind, limit, signal, timeoutMs }) must enforce timeoutMs (even when signal is absent) and cap the decoded response at limit
// bytes, preserve API authentication only on api.github.com, and follow only
// GitHub's validated, signed HTTPS log redirect without forwarding auth.
const repo = '/repos/gmalickovski/nome-magnetico';
const workflow = '.github/workflows/deploy.yml';
const workflowId = 248091149;
const stage = 'Reiniciar Serviço no Servidor';
const tag = /^v\d{1,6}\.\d{1,6}\.\d{1,6}$/;
const sha = /^[0-9a-f]{40}$/;
const eventId = /^[0-9a-f]{32}$/;
const number = n => Number.isSafeInteger(n) && n > 0;
const MAX_LOG = 512 * 1024;
const health = 'Health profundo OK (HTTP 200, db ok).';
const backup = 'dist.old removido após confirmação de saúde e persistência do PM2.';

export function parseActivationReceipt(log) {
  if (typeof log !== 'string' || new TextEncoder().encode(log).length > MAX_LOG) return null;
  const lines = log.split(/\r?\n/).map(line => line
    .replace(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z /, '')
    .replace(/^out: /, ''));
  const healthIndexes = lines.flatMap((line, i) => line === health ? [i] : []);
  if (healthIndexes.length !== 1) return null;
  const window = lines.slice(healthIndexes[0] + 1, healthIndexes[0] + 101);
  const successes = window.flatMap((line, i) =>
    /^(?:✅ )?Successfully executed commands to all hosts?\.$/.test(line) ? [i] : []);
  if (successes.length !== 1) return null;
  const activation = window.slice(0, successes[0]);
  if (activation.some(line => /Falha na etapa|Ativação falhou|AVISO: smoke Sentry|^err:|^##\[/.test(line))) return null;
  const ids = activation.filter(line => eventId.test(line));
  if (ids.length !== 1) return null;
  // The CLI prints the receipt after PM2 save; only cleanup/SSH framing can
  // appear between the standalone ID and successful end of activation.
  if (activation.slice(activation.indexOf(ids[0]) + 1)
    .some(line => line !== '' && line !== backup && !/^={40,60}$/.test(line))) return null;
  return ids[0];
}

export function githubReceiptLookup({ read }) {
  return async (project, ids, events) => {
    if (project !== 'nome-magnetico' || !Array.isArray(ids) || ids.length < 1 || ids.length > 20 ||
        ids.some(id => typeof id !== 'string' || !eventId.test(id)) ||
        !Array.isArray(events) || events.length !== ids.length ||
        events.some((e, i) => e?.eventID !== ids[i])) return [];
    try {
      const deadline = Date.now() + 4500;
      const signal = typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
        ? AbortSignal.timeout(4500) : undefined;
      const bounded = async (path, kind, limit) => {
        const timeoutMs = deadline - Date.now();
        if (timeoutMs < 1) throw new Error('receipt deadline');
        const result = await read(repo + path, { kind, limit, signal, timeoutMs });
        if (Date.now() >= deadline) throw new Error('receipt deadline');
        return result;
      };
      const json = path => bounded(path, 'json', 256 * 1024);
      const releases = new Set(events.map(e => typeof e.release === 'string' ? e.release : e.release?.version));
      if (releases.size > 3) return [];
      const receipts = [];
      for (const release of releases) {
        if (typeof release !== 'string' || !tag.test(release)) continue;
        const ref = await json('/git/ref/tags/' + release);
        if (ref?.ref !== 'refs/tags/' + release) continue;
        let target = ref.object;
        if (target?.type === 'tag' && sha.test(target.sha)) {
          const signedTag = await json('/git/tags/' + target.sha);
          if (signedTag?.sha !== target.sha || signedTag?.tag !== release) continue;
          target = signedTag.object;
        }
        if (target?.type !== 'commit' || !sha.test(target.sha)) continue;
        const commit = target.sha;
        const runs = await json('/actions/workflows/' + workflowId + '/runs?event=push&head_sha=' + commit + '&per_page=10');
        if (!Array.isArray(runs?.workflow_runs) || runs.total_count !== runs.workflow_runs.length || runs.total_count > 10) continue;
        const candidates = runs.workflow_runs.filter(run => run?.head_branch === release);
        if (candidates.length !== 1) continue;
        const run = candidates[0];
        if (!number(run.id) || !number(run.run_attempt)) continue;
        const attempt = await json('/actions/runs/' + run.id + '/attempts/' + run.run_attempt);
        if (attempt?.id !== run.id || attempt.run_attempt !== run.run_attempt ||
            attempt.repository?.full_name !== 'gmalickovski/nome-magnetico' ||
            attempt.workflow_id !== workflowId || attempt.path !== workflow || attempt.head_sha !== commit || attempt.head_branch !== release ||
            attempt.event !== 'push' || attempt.status !== 'completed' || attempt.conclusion !== 'success') continue;
        const base = '/actions/runs/' + run.id + '/attempts/' + run.run_attempt;
        const result = await json(base + '/jobs?per_page=10');
        if (!Array.isArray(result?.jobs) || result.total_count !== result.jobs.length || result.total_count > 10) continue;
        const jobs = result.jobs.filter(j => j?.name === 'build-and-deploy');
        if (jobs.length !== 1) continue;
        const job = jobs[0];
        if (!number(job.id) || job.head_sha !== commit || job.run_id !== run.id || job.run_attempt !== run.run_attempt ||
            job.status !== 'completed' || job.conclusion !== 'success') continue;
        const steps = job.steps?.filter(s => s.name === stage);
        if (steps?.length !== 1 || steps[0].status !== 'completed' || steps[0].conclusion !== 'success') continue;
        const log = await bounded('/actions/jobs/' + job.id + '/logs', 'log', MAX_LOG);
        if (typeof log !== 'string' || new TextEncoder().encode(log).length > MAX_LOG) continue;
        const lines = log.split(/\r?\n/);
        const groups = lines.flatMap((line, i) => /Z ##\[group\]Run /.test(line) ? [i] : []);
        const ssh = groups.flatMap((start, i) => {
          if (!/Z ##\[group\]Run appleboy\/ssh-action@master$/.test(lines[start])) return [];
          // The composite action opens two nested GitHub Runner groups before
          // its SSH stdout. Anything else ends the authorized activation block.
          const childPath = groups[i + 1], childEntry = groups[i + 2], end = groups[i + 3];
          if (end === undefined ||
              !lines[childPath]?.endsWith('Z ##[group]Run echo "$GITHUB_ACTION_PATH" >> $GITHUB_PATH') ||
              !lines[childEntry]?.endsWith('Z ##[group]Run entrypoint.sh')) return [];
          const block = lines.slice(start + 1, end);
          // The staging step also runs appleboy; only activation invokes this
          // exact local script. The echoed command alone proves no receipt.
          const healthIndex = block.findIndex(line => line.replace(
            /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z (?:out: )?/, '') === health);
          if (healthIndex < 0) return [];
          const activate = block.slice(0, healthIndex).filter(line =>
            /^(?:\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d+Z )?[ \t]*node scripts\/deploy\/activate\.mjs[ \t]*\r?$/
              .test(line.replace(/\x1b\[[0-9;]*m/g, '')));
          return activate.length >= 1 && activate.length <= 2 ? [block.join('\n')] : [];
        });
        if (ssh.length !== 1) continue;
        const [inStage] = ssh;
        const id = parseActivationReceipt(inStage);
        if (id && events.some(e => e.eventID === id && (typeof e.release === 'string' ? e.release : e.release?.version) === release)) {
          receipts.push({ project, release, eventId: id });
        }
      }
      return receipts;
    } catch {
      return [];
    }
  };
}
