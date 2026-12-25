import { createHmac } from 'node:crypto';

type Channel = 'confirmation' | 'correction';
type Notice = { contract_id: string; revision: string; channel: Channel; state: string };
type Receipt = { key: string; status: 'sent' | 'delivered' | 'not_sent' };
type Dispatch = { contractId: string; revision: string; channel: Channel; key: string };

// Each query must commit independently (e.g. pg.Pool, never a transaction client).
export interface RefundPool {
  query(sql: string, values: string[]): Promise<{ rows: Notice[] }>;
}

export interface RefundTransport {
  submit(dispatch: Dispatch): Promise<'accepted' | 'unknown'>;
  // Return only authenticated, definitive evidence for this exact dispatch.
  lookup(dispatch: Dispatch): Promise<Receipt | null>;
}

/** One bounded pass per scheduler tick. No implicit transport or scheduler. */
export function createRefundWorker(pool: RefundPool, transport: RefundTransport, secret: Buffer) {
  if (secret.length < 32) throw new Error('refund_key_too_short');
  const signingKey = Buffer.from(secret);
  let after = '00000000-0000-0000-0000-000000000000';
  let running = false;

  async function processNotice(row: Notice) {
    const { contract_id: contractId, revision, channel, state } = row;
    if (channel !== 'confirmation' && channel !== 'correction') throw new Error('invalid_channel');
    const key = createHmac('sha256', signingKey)
      .update(`refund:v1:${contractId}:${revision}:${channel}`).digest('hex');
    const dispatch = { contractId, revision, channel, key };
    const transition = async (from: string, to: string) => {
      const result = await pool.query(`
        UPDATE public.refund_status_notice SET ${channel}=$1
        WHERE contract_id=$2 AND revision=$3 AND ${channel}=$4 AND NOT superseded
        RETURNING revision::text`, [to, contractId, revision, from]);
      return result.rows.length === 1;
    };

    if (state === 'queued') {
      if (!await transition('queued', 'in_flight')) return 'lost';
      // Any crash here leaves a lookup-only reservation, even before network I/O.
      const result = await transport.submit(dispatch);
      await transition('in_flight', result === 'accepted' ? 'accepted' : 'unknown');
      return result === 'accepted' ? 'accepted' : 'unresolved';
    }
    const receipt = await transport.lookup(dispatch);
    if (!receipt || receipt.key !== key || !['sent', 'delivered', 'not_sent'].includes(receipt.status)) {
      return 'unresolved';
    }
    return await transition(state, receipt.status) ? 'resolved' : 'lost';
  }

  return async function tick() {
    if (running) throw new Error('refund_tick_running');
    running = true;
    try {
      // One non-superseded episode per purchase. Advance past unresolved rows
      // so a missing receipt cannot starve later purchases.
      const { rows } = await pool.query(`
        SELECT contract_id, revision::text, n.channel, n.state
        FROM public.refund_status_notice
        CROSS JOIN LATERAL (VALUES ('confirmation',confirmation),('correction',correction)) n(channel,state)
        WHERE NOT superseded AND contract_id > $1
          AND n.state IN ('queued','in_flight','unknown','accepted')
        ORDER BY contract_id LIMIT 25`, [after]);
      const counts = { accepted: 0, resolved: 0, lost: 0, unresolved: 0, errors: 0 };
      for (const row of rows) {
        try {
          counts[await processNotice(row)]++;
        } catch {
          // No identifiers, provider payloads, or retry of an ambiguous send.
          counts.errors++;
        }
      }
      after = rows.length === 25 ? rows[24].contract_id : '00000000-0000-0000-0000-000000000000';
      return counts;
    } finally {
      running = false;
    }
  };
}
