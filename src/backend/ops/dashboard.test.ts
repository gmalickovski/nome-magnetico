import assert from 'node:assert/strict';
import { it } from 'node:test';
import { dashboardWindow } from './dashboard';

it('conta dias civis inclusivos em São Paulo na virada do mês', () => {
  const now = new Date('2026-03-01T02:30:00Z'); // 28/02 às 23h30
  for (const [input, expected] of [[null,'2026-02-28'],['7','2026-02-22'],['30','2026-01-30'],['999','2026-02-28']] as const) {
    const result = dashboardWindow(input, now);
    assert.equal(result.start, expected + 'T03:00:00.000Z');
    assert.equal(result.end, now.toISOString());
  }
});
