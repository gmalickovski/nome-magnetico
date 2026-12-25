import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildArtisticLaunchCopy } from './artistic-launch-copy';

test('uses confirmed area, style and image, with distinct short bios and a launch line', () => {
  const result = buildArtisticLaunchCopy({ name: 'Luz Azul', confirmedArea: 'Canto', confirmedStyles: ['Samba'], confirmedImages: ['Minimalista'] });
  assert.deepEqual(result.bios, [
    'Luz Azul · Canto | Projetos e trabalhos',
    'Luz Azul · Canto | Estilo: Samba · Imagem: Minimalista',
  ]);
  assert.equal(result.launchLine, 'Apresento meu nome artístico: Luz Azul.');
});

test('a legacy analysis with only the name does not invent area, career or profile', () => {
  const result = buildArtisticLaunchCopy({ name: '  Sol\nMar  ' });
  assert.deepEqual(result.bios, ['Sol Mar | Projetos e trabalhos', 'Trabalhos e novidades de Sol Mar']);
  assert.equal(result.launchLine, 'Apresento meu nome artístico: Sol Mar.');
});

test('long labels fall back without silent claims or broken Unicode', () => {
  const result = buildArtisticLaunchCopy({ name: '🎤'.repeat(160), confirmedArea: 'x'.repeat(50) });
  for (const text of [...result.bios, result.launchLine]) {
    assert.ok(Array.from(text).length <= 150);
    assert.ok(text.endsWith('…'));
    assert.ok(!/[\uD800-\uDFFF]/u.test(text));
    assert.ok(!text.includes('xxx'));
  }
  assert.notEqual(...result.bios);
  assert.ok(Array.from(result.launchLine).length <= 120);
});
