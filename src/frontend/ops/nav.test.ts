import assert from 'node:assert/strict';
import test from 'node:test';
import { OPS_STAFF_ROUTES } from '../../shared/ops-routes';
import {
  OPS_NAV,
  OPS_NAV_READY_HREFS,
  buildOpsShellItems,
  isOpsNavActive,
} from './nav';

const STUB_HREFS = ['/', '/billing', '/monitor', '/faq', '/blog', '/mensagens', '/settings'];

test('Dashboard só fica ativo na raiz', () => {
  assert.equal(isOpsNavActive('/', '/'), true);
  assert.equal(isOpsNavActive('/users', '/'), false);
});

test('rota e subrotas ativam o item (ficha de usuário)', () => {
  assert.equal(isOpsNavActive('/users', '/users'), true);
  assert.equal(isOpsNavActive('/users/0b5d1c1e-0000-4000-8000-000000000000', '/users'), true);
  assert.equal(isOpsNavActive('/usersx', '/users'), false);
});

test('menu do painel exibe apenas telas prontas, sem stubs "Em breve"', () => {
  assert.deepEqual(
    OPS_NAV.map((item) => item.href),
    [...OPS_NAV_READY_HREFS],
  );
  for (const stubHref of STUB_HREFS) {
    assert.equal(
      OPS_NAV.some((item) => item.href === stubHref),
      false,
      `stub ${stubHref} não deve aparecer no menu`,
    );
  }
  for (const item of OPS_NAV) {
    assert.equal(
      Object.prototype.hasOwnProperty.call(OPS_STAFF_ROUTES, item.href),
      true,
      `${item.href} deve existir em OPS_STAFF_ROUTES`,
    );
  }
});

test('buildOpsShellItems marca Usuários ativo na ficha /users/:id', () => {
  const items = buildOpsShellItems('/users/0b5d1c1e-0000-4000-8000-000000000000');
  const usersItem = items.find((item) => item.href === '/users');
  assert.equal(usersItem?.active, true);
  assert.equal(items.filter((item) => item.active).length, 1);
});
