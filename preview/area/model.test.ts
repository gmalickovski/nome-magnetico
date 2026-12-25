import test from 'node:test';
import assert from 'node:assert/strict';
import { preview } from './model';

const open = (caso: string, tela = 'inicio', titular = 'demo') => preview(new URLSearchParams({ caso, tela, titular }));

test('login e Início são intenções diferentes', async () => {
  for (const id of ['ciclo', 'harmonizacao', 'mapa']) {
    assert.equal((await open(id, 'login'))?.screen, id);
    assert.equal((await open(id))?.screen, 'inicio');
  }
  for (const id of ['nenhum', 'pro', 'expirado', 'todos', 'ciclo-mapa', 'harmonizacao-mapa', 'ciclo-harmonizacao']) {
    assert.equal((await open(id, 'login'))?.screen, 'inicio');
  }
  assert.deepEqual((await open('todos'))?.cards, ['ciclo', 'harmonizacao', 'mapa', 'essencia']);
  assert.deepEqual((await open('cancelado'))?.personal, ['mapa']);
  assert.equal((await open('pro'))?.cards[0], 'essencia');
});

test('documentos, descoberta e isolamento de titular', async () => {
  assert.deepEqual((await open('expirado'))?.library, ['historico']);
  assert.deepEqual((await open('mapa'))?.library, ['capitulo']);
  assert.equal((await open('mapa', 'ciclo'))?.discovery, true);
  for (const page of ['inicio', 'analises', 'capitulo', 'mapa']) {
    assert.equal(await open('todos', page, 'outro'), null);
  }
  assert.equal(await open('nenhum', 'capitulo'), null);
  assert.equal(await open('mapa', 'historico'), null);
  assert.equal(await open('mapa', 'pro'), null);
  assert.equal(await open('constructor'), null);
});
