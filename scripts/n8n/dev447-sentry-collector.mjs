// DEV-447: componente de TESTE, sem destino de rede ou token por padrão.
import { DatabaseSync } from 'node:sqlite';

const SAFE_KEY = /^[a-z0-9][a-z0-9_-]{0,79}$/;
const ISSUE_ID = /^[0-9]{1,24}$/;
const KINDS = new Set(['novo', 'regressao', 'pico']);
const DESTINATIONS = new Set(['slack', 'linear']);
const MIN = 60_000;
const toIso = (ms) => new Date(ms).toISOString();

function validateScope({ org, project, environment }) {
  if (![org, project, environment].every((part) => typeof part === 'string' && SAFE_KEY.test(part))) {
    throw new Error('invalid_scope');
  }
}

export function sentryIssueQuery(scope, { since, until, cursor = null }) {
  validateScope(scope);
  const query = new URLSearchParams({
    project: scope.project,
    environment: scope.environment,
    start: toIso(since),
    end: toIso(until),
    sort: 'date',
    query: 'level:[error,fatal]',
    limit: '100',
    per_page: '100',
  });
  if (cursor !== null) query.set('cursor', cursor);
  return `/api/0/organizations/${scope.org}/issues/?${query}`;
}

// O Link é fonte apenas do token opaco, nunca do hostname ou caminho a chamar.
export function nextSentryCursor(link) {
  if (!link) throw new Error('missing_pagination_header');
  const matches = link.split(/,(?=\s*<)/).filter((part) => /;\s*rel="next"(?:;|\s*$)/.test(part));
  if (matches.length !== 1) throw new Error('invalid_pagination_header');
  const fields = matches[0].match(/;\s*results="(true|false)"(?:;|\s*$)/);
  if (!fields) throw new Error('invalid_pagination_header');
  if (fields[1] === 'false') return null;
  const token = matches[0].match(/;\s*cursor="([a-zA-Z0-9:_-]{1,256})"(?:;|\s*$)/)?.[1];
  if (!token) throw new Error('missing_next_cursor');
  return token;
}

// Apenas dados estruturados permitidos saem dessa fronteira. Nenhum título,
// corpo do erro, URL recebida, e-mail ou campo de cliente chega ao outbox.
export function incidentRecord(scope, issue, kind) {
  validateScope(scope);
  const id = String(issue?.id ?? '');
  const seenAt = Date.parse(issue?.lastSeen ?? '');
  if (issue?.project?.slug !== scope.project || !ISSUE_ID.test(id) || !Number.isFinite(seenAt) || !KINDS.has(kind)) {
    throw new Error('invalid_incident');
  }
  return { id, seenAt, kind };
}

// Recebe a disposição de uma política aprovada (DEV-445) ou fixture.
// Ausência de evidência não é autorização para chamar um erro de smoke.
export function classifySentryGroup(issue, window, disposition = 'unclassified') {
  if (disposition === 'verified_smoke' || disposition === 'commercial_decline') return 'ignore';
  if (disposition !== 'unclassified') throw new Error('invalid_disposition');
  if (!['error', 'fatal'].includes(issue.level)) {
    if (['debug', 'info', 'warning'].includes(issue.level)) return 'ignore';
    throw new Error('unknown_issue_level');
  }
  const first = Date.parse(issue.firstSeen ?? '');
  if (!Number.isFinite(first)) throw new Error('invalid_first_seen');
  if (issue.substatus === 'regressed') return 'regressao';
  if (issue.substatus === 'escalating') return 'pico';
  return first >= window.since && first <= window.until ? 'novo' : 'ignore';
}

export function openIncidentStore(filename, scope, initialCheckpoint) {
  validateScope(scope);
  if (!Number.isSafeInteger(initialCheckpoint) || initialCheckpoint <= 0) throw new Error('invalid_initial_checkpoint');
  const key = `${scope.org}:${scope.project}:${scope.environment}`;
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA busy_timeout=2000;
    CREATE TABLE IF NOT EXISTS checkpoints (
      scope TEXT PRIMARY KEY, last_complete INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS incidents (
      scope TEXT NOT NULL, group_id TEXT NOT NULL, last_seen INTEGER NOT NULL, kind TEXT NOT NULL,
      PRIMARY KEY(scope, group_id)
    );
    CREATE TABLE IF NOT EXISTS outbox (
      scope TEXT NOT NULL, group_id TEXT NOT NULL, dest TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending', receipt TEXT, claimed_at INTEGER,
      PRIMARY KEY(scope, group_id, dest)
    );
  `);
  db.prepare('INSERT OR IGNORE INTO checkpoints VALUES (?, ?)').run(key, initialCheckpoint);
  const upsert = db.prepare(`
    INSERT INTO incidents VALUES (?, ?, ?, ?)
    ON CONFLICT (scope, group_id) DO UPDATE SET last_seen=excluded.last_seen, kind=excluded.kind
    WHERE excluded.last_seen > incidents.last_seen
  `);
  const enqueue = db.prepare('INSERT OR IGNORE INTO outbox (scope, group_id, dest) VALUES (?, ?, ?)');
  const getCheckpoint = () => db.prepare('SELECT last_complete FROM checkpoints WHERE scope=?').get(key).last_complete;

  function tx(fn) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  function record({ id, seenAt, kind }) {
    if (!ISSUE_ID.test(id) || !Number.isSafeInteger(seenAt) || seenAt <= 0 || !KINDS.has(kind)) {
      throw new Error('invalid_incident');
    }
    upsert.run(key, id, seenAt, kind);
    for (const dest of DESTINATIONS) enqueue.run(key, id, dest);
  }

  function validateTarget(id, dest) {
    if (!ISSUE_ID.test(id) || !DESTINATIONS.has(dest)) throw new Error('invalid_delivery_target');
  }

  return {
    getCheckpoint,
    scopeKey: key,
    // O adaptador só chama isto depois de verificar assinatura/origem e classificar.
    recordWebhook(verifiedIssue, kind) { tx(() => record(incidentRecord(scope, verifiedIssue, kind))); },
    commitPoll(checkpoint, until, records) {
      return tx(() => {
        if (getCheckpoint() !== checkpoint || !Number.isSafeInteger(until) || until <= checkpoint) {
          throw new Error('checkpoint_changed');
        }
        for (const item of records) record(item);
        db.prepare('UPDATE checkpoints SET last_complete=? WHERE scope=?').run(until, key);
      });
    },
    list() {
      return db.prepare(`
        SELECT outbox.group_id AS id, dest, status, receipt, claimed_at, last_seen, kind
        FROM outbox JOIN incidents USING(scope, group_id) WHERE scope=? ORDER BY group_id, dest
      `).all(key);
    },
    claim(id, dest, now) {
      validateTarget(id, dest);
      if (!Number.isSafeInteger(now) || now <= 0) throw new Error('invalid_claim_time');
      return db.prepare(`
        UPDATE outbox SET status='claimed', claimed_at=? WHERE scope=? AND group_id=? AND dest=? AND status='pending'
      `).run(now, key, id, dest).changes === 1;
    },
    settle(id, dest, outcome, receipt = null) {
      validateTarget(id, dest);
      if (!['delivered', 'known_failed', 'uncertain'].includes(outcome)) throw new Error('invalid_delivery_result');
      if (outcome === 'delivered' && (typeof receipt !== 'string' || !/^[a-zA-Z0-9_.-]{1,100}$/.test(receipt))) {
        throw new Error('invalid_receipt');
      }
      // Um timeout ambíguo fica retido para conciliar; não cria issue/alerta de novo.
      const status = outcome === 'known_failed' ? 'pending' : outcome;
      return db.prepare(`
        UPDATE outbox SET status=?, receipt=?, claimed_at=NULL WHERE scope=? AND group_id=? AND dest=? AND status='claimed'
      `).run(status, outcome === 'delivered' ? receipt : null, key, id, dest).changes === 1;
    },
    close() { db.close(); },
  };
}

export async function collectSentryWindow({
  scope, store, fetchPage, classify, now, overlapMs = 5 * MIN,
  maxWindowMs = 60 * MIN, maxPages = 25, settleDelayMs = 2 * MIN,
}) {
  validateScope(scope);
  if (store.scopeKey !== [scope.org, scope.project, scope.environment].join(":")) throw new Error("scope_mismatch");
  const checkpoint = store.getCheckpoint();
  if (![now, overlapMs, maxWindowMs, maxPages, settleDelayMs].every(Number.isSafeInteger)
      || overlapMs < 0 || settleDelayMs < 0 || maxWindowMs <= 0 || maxPages < 1 || maxPages > 100) {
    throw new Error('invalid_poll_limits');
  }
  const arrivedThrough = now - settleDelayMs;
  const until = Math.min(arrivedThrough, checkpoint + maxWindowMs);
  if (until <= checkpoint) return { pages: 0, proposed: 0, until: checkpoint, remainingMs: 0 };
  const since = checkpoint - overlapMs;
  let cursor = null;
  const used = new Set();
  const records = new Map();

  for (let pages = 1; pages <= maxPages; pages++) {
    const page = await fetchPage(sentryIssueQuery(scope, { since, until, cursor }));
    if (!Array.isArray(page?.issues)) throw new Error('invalid_issues_page');
    for (const issue of page.issues) {
      if (!issue || issue.project?.slug !== scope.project) throw new Error('unexpected_poll_project');
      const last = Date.parse(issue.lastSeen);
      if (!Number.isFinite(last)) throw new Error('invalid_last_seen');
      if (last < since || last > until) continue;
      // O classificador recebe a janela, não a hora de execução. Sem evidência
      // suficiente deve falhar/depender de triagem, não silenciar por acidente.
      const decision = await classify(issue, { since, until });
      if (decision === 'ignore') continue;
      const incident = incidentRecord(scope, issue, decision);
      if ((records.get(incident.id)?.seenAt ?? -1) < incident.seenAt) records.set(incident.id, incident);
    }
    cursor = nextSentryCursor(page.link);
    if (cursor === null) {
      store.commitPoll(checkpoint, until, records.values());
      return { pages, proposed: records.size, until, remainingMs: arrivedThrough - until };
    }
    if (used.has(cursor)) throw new Error('repeated_cursor');
    used.add(cursor);
  }
  throw new Error('incomplete_window_page_limit');
}
