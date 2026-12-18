import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MOTIVO_HARMONIZACAO_OPTIONS } from '../../../../shared/interactive-engine/questionnaire-adaptive.js';
import { resolveInitialChatPath } from './initial-chat-path.js';

describe('DEV-339 · initial-chat-path (?caminho=)', () => {
  it('resolve diretamente dia_a_dia, artistico e bebe nas opções reais', () => {
    const social = resolveInitialChatPath('dia_a_dia', MOTIVO_HARMONIZACAO_OPTIONS);
    const artistico = resolveInitialChatPath('artistico', MOTIVO_HARMONIZACAO_OPTIONS);
    const bebe = resolveInitialChatPath('bebe', MOTIVO_HARMONIZACAO_OPTIONS);

    assert.equal(social?.id, 'dia_a_dia');
    assert.equal(artistico?.id, 'artistico');
    assert.equal(bebe?.id, 'bebe');
  });

  it('normaliza aliases, espaços e caixa e ignora valores inválidos', () => {
    assert.equal(resolveInitialChatPath(' Social ', MOTIVO_HARMONIZACAO_OPTIONS)?.id, 'dia_a_dia');
    assert.equal(resolveInitialChatPath('ARTISTICO', MOTIVO_HARMONIZACAO_OPTIONS)?.id, 'artistico');
    assert.equal(resolveInitialChatPath('', MOTIVO_HARMONIZACAO_OPTIONS), null);
    assert.equal(resolveInitialChatPath(undefined, MOTIVO_HARMONIZACAO_OPTIONS), null);
    assert.equal(resolveInitialChatPath('invalido', MOTIVO_HARMONIZACAO_OPTIONS), null);
  });
});

import { CHAT_PATH_LINKS, CHAT_PATH_TITLES, normalizeChatPath } from './initial-chat-path.js';
import { validateBirthDate } from './chat-onboarding-validation.js';
import { chatProgressSteps } from './chat-interaction-pending.js';

it('owns a distinct entry and title per path and normalizes legacy query values', () => {
  assert.equal(normalizeChatPath('nome_bebe'), 'bebe');
  assert.equal(CHAT_PATH_LINKS.bebe, '/app/analise/nome-bebe');
  assert.equal(CHAT_PATH_LINKS.artistico, '/app/analise/nome-artistico');
  assert.equal(new Set(Object.values(CHAT_PATH_LINKS)).size, 3);
  assert.equal(new Set(Object.values(CHAT_PATH_TITLES)).size, 3);
});

it('rejects impossible birth dates before any profile submission and accepts a valid leap day', () => {
  for (const invalid of ['31/02/1990', '29/02/1990', '31/04/1990', '00/02/1990', '01/13/1990', '12/12/0000']) {
    assert.ok(validateBirthDate(invalid), invalid);
  }
  assert.equal(validateBirthDate('29/02/2000'), null);
  assert.equal(validateBirthDate('28/02/1990'), null);
});

it('measures completed answers for each path, decreases when going back, and reserves the result step', () => {
  for (const path of ['dia_a_dia', 'artistico', 'bebe'] as const) {
    const state = { path, profilePrefilled: true, genderKnown: true, onboarding: false, resultReady: false };
    const progress = (answers: Record<string, string>, remaining: number, resultReady = false) => {
      const { currentStep, totalSteps } = chatProgressSteps({ ...state, answers, remaining, resultReady });
      return Math.round(100 * currentStep / totalSteps);
    };
    assert.ok(progress({ onboarding_caminho: path }, 5) < 25);
    assert.ok(progress({ onboarding_caminho: path, pergunta: 'sim' }, 4) > progress({ onboarding_caminho: path }, 5));
    assert.ok(progress({ onboarding_caminho: path, pergunta: 'sim' }, 0) < 100);
    assert.equal(progress({ onboarding_caminho: path, pergunta: 'sim' }, 0, true), 100);
  }
});
