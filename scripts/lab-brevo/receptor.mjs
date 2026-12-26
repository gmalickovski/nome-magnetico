// Laboratório local de um contato por banco. Sem adaptadores externos ou envios.
import { DatabaseSync } from 'node:sqlite';

const operational = new Set([
  'marketing.account_created',
  'marketing.payment_confirmed',
  'marketing.access_refunded',
]);
const free = 'marketing.free_analysis_completed';
const available = (c) => c.blacklisted === false && c.unsubscribed === false;

export function eligible(contact, product) {
  return (
    available(contact) &&
    contact.OPT_IN === true &&
    Array.isArray(contact.confirmedProducts) &&
    contact.confirmedProducts.includes(product)
  );
}

// Perfil do ISO emitido pelo app, incluindo offset explícito. Date.parse sozinho normaliza 30/02.
function iso(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(
      value,
    )
  )
    return null;
  const day = value.slice(0, 10);
  if (!Number.isFinite(Date.parse(value)) || new Date(day).toISOString().slice(0, 10) !== day) return null;
  return new Date(value).toISOString();
}

function matches(row, key, email, at) {
  return (
    row?.id === key &&
    row.opt_in_email === email &&
    row.opt_in === true &&
    iso(row.opt_in_data) === at &&
    row.opt_in_origem === 'analise_gratuita_publica' &&
    row.opt_in_versao === 'analise-gratuita-email-v1'
  );
}

function proven(p, row) {
  const at = iso(p?.opt_in_data);
  return at &&
    p.opt_in === true &&
    p.origem === 'analise_gratis' &&
    typeof p.analise_id === 'string' &&
    p.analise_id.trim() &&
    matches(row, p.analise_id, p.email, at)
    ? at
    : null;
}

function current(s) {
  return Number.isSafeInteger(s.revision) && s.revision > 0 && typeof s.customer === 'boolean';
}

function target(s) {
  return s.customer ? [9, 'cliente'] : [21, 'cadastrado_sem_compra'];
}

export function reconcile(source, contact) {
  if (!current(source)) return { unknown: 1 };
  const [list, stage] = target(source);
  const actual = contact.lists.filter((id) => id === 9 || id === 21);
  return {
    lists: Number(actual.length !== 1 || actual[0] !== list),
    stage: Number(contact.ESTAGIO !== stage),
  };
}

export function openLab(path, source, contact) {
  if (!/^[^@\s]+@example\.test$/.test(source.email)) throw Error('Somente fixture');
  const db = new DatabaseSync(path);
  const owner = source.email;
  db.exec('CREATE TABLE IF NOT EXISTS fixture (id INTEGER PRIMARY KEY, owner TEXT NOT NULL)');
  db.prepare('INSERT OR IGNORE INTO fixture VALUES (1, ?)').run(owner);
  if (db.prepare('SELECT owner FROM fixture').get().owner !== owner) {
    db.close();
    throw Error('Outra fixture');
  }
  db.exec(`CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY, proof TEXT, state TEXT DEFAULT 'pending',
    attempts INTEGER DEFAULT 0, due INTEGER DEFAULT 0)`);
  const insert = db.prepare('INSERT INTO jobs(id, proof) VALUES (?, ?) ON CONFLICT(id) DO NOTHING');
  const next = db.prepare("SELECT * FROM jobs WHERE state='pending' AND due<=? ORDER BY rowid LIMIT 1");
  const finish = db.prepare('UPDATE jobs SET state=?, attempts=attempts+1, due=? WHERE id=?');

  function receive(body) {
    const isFree = body?.event === free;
    if (!isFree && !operational.has(body?.event)) return 400;
    const data = isFree ? body.payload : body.data;
    if (source.email !== owner || data?.email !== owner || (isFree ? 'data' : 'payload') in body) return 400;
    if (isFree) {
      const at = proven(data, source.proof);
      if (!at) return 204;
      insert.run(JSON.stringify(['free', data.analise_id, at]), at);
    } else {
      if (!current(source)) return 503;
      // Identidade da projeção, não da compra. Os envelopes de acesso não têm id.
      insert.run(JSON.stringify(['stage', source.revision]), null);
    }
    return 202; // INSERT em autocommit já concluído
  }

  function projection(job) {
    if (source.email !== owner) throw Error('Outra fixture');
    const [, key] = JSON.parse(job.id);
    if (job.proof) {
      if (
        !available(contact) ||
        !matches(source.proof, key, source.email, job.proof) ||
        (contact.OPT_IN_DATA && contact.OPT_IN_DATA > job.proof.slice(0, 10))
      )
        return null;
      return {
        OPT_IN: true,
        OPT_IN_DATA: job.proof.slice(0, 10),
        lists: [...new Set([...contact.lists, 7])],
      };
    }
    if (!current(source) || source.revision < key) throw Error('Leitura indisponível');
    if (source.revision > key) return null;
    const [id, ESTAGIO] = target(source);
    return { ESTAGIO, lists: [...contact.lists.filter((n) => n !== 9 && n !== 21), id] };
  }

  // Um consumidor por fixture. Relógio em segundos e falhas controlados pelo teste.
  function tick(now, fault) {
    const job = next.get(now);
    if (!job) return;
    const write = () => {
      const patch = projection(job);
      if (!patch) return 'skipped';
      if (fault === 'before') throw Error('Falha simulada');
      Object.assign(contact, patch);
      if (fault === 'after') throw Error('Confirmação perdida');
      return 'done';
    };
    let state;
    try {
      state = write();
    } catch {
      state = job.attempts >= 2 ? 'review' : 'pending';
    }
    finish.run(state, now + 2 ** job.attempts, job.id);
  }
  return {
    receive,
    tick,
    close: () => db.close(),
    receipts: () => db.prepare('SELECT state, attempts, due FROM jobs ORDER BY rowid').all(),
  };
}
