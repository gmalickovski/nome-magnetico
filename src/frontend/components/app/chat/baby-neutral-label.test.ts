import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { mapBabyNamesToCandidates } from './baby-suggestions-client';
import { SuggestionPicker } from './SuggestionPicker';
import type { CandidateSuggestion } from './chat-types';

it('identifica somente sugestões neutras do sistema quando houve escolha de menina/menino', () => {
  const card = (nome: string, grupoBebe: CandidateSuggestion['grupoBebe'], origem: CandidateSuggestion['origem'] = 'gerado') =>
    mapBabyNamesToCandidates({ sugestoes: [{ nomeCompleto: nome, grupoBebe, origem, score: 90, expressao: 2, compatibilidade: 'favoravel' }] })[0]!;
  const render = (sexoBebePrevisto: 'menina' | 'menino' | 'indefinido' | undefined, nomes: CandidateSuggestion[]) =>
    renderToStaticMarkup(createElement(SuggestionPicker, {
      suggestions: nomes, selectedId: null, sexoBebePrevisto, manualSlot: createElement('div'),
      onSelect: () => {}, onRegenerate: () => {},
    }));
  const neutro = card('Yuri Santos', 'neutro');
  const regen = card('Ariel Santos', 'neutro');
  const menina = card('Ana Santos', 'menina');
  const manual = card('Nome manual', 'neutro', 'manual');
  assert.equal((render('menina', [neutro, menina, manual]).match(/Nome neutro/g) ?? []).length, 1);
  assert.equal((render('menino', [neutro, regen, manual]).match(/Nome neutro/g) ?? []).length, 2);
  assert.doesNotMatch(render(undefined, [neutro]), /Nome neutro/);
  assert.doesNotMatch(render('indefinido', [neutro]), /Nome neutro/);
});
