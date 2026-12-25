import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refundResult } from './refund-response';
test('exige um resultado explícito e compatível com a resposta da rota', () => {
  assert.equal(refundResult(202, { success: true, status: 'pending' }), 'pending');
  assert.equal(refundResult(200, { success: true, status: 'confirmed' }), 'confirmed');
  for (const body of [null, {}, { received: true }, { success: true }, { success: true, status: 'failed' }, { success: true, status: 'pending' }]) {
    assert.equal(refundResult(200, body), null);
  }
  assert.equal(refundResult(202, { success: true, status: 'confirmed' }), null);
});
