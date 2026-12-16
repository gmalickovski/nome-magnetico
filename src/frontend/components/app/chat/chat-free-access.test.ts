import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  fetchChatResumeState,
  isChatResumeReturn,
  isCheckoutSuccessReturn,
  pollChatResumePaid,
  pollProductAccessActive,
  resolveChatPhaseFromSession,
} from './chat-free-access.ts';

describe('resolveChatPhaseFromSession', () => {
  it('nunca restaura subscriber só do localStorage', () => {
    assert.equal(
      resolveChatPhaseFromSession(false, 'subscriber', true),
      'free_paywall'
    );
  });

  it('libera subscriber só com acesso do servidor', () => {
    assert.equal(
      resolveChatPhaseFromSession(true, 'free_paywall', true),
      'subscriber'
    );
  });
});

describe('isCheckoutSuccessReturn', () => {
  it('detecta checkout=success para nome_social', () => {
    assert.equal(
      isCheckoutSuccessReturn(new URLSearchParams('checkout=success&produto=nome_social')),
      true
    );
  });

  it('não trata checkout=cancel como sucesso', () => {
    assert.equal(isCheckoutSuccessReturn(new URLSearchParams('checkout=cancel')), false);
  });
});

describe('pollProductAccessActive', () => {
  it('para na primeira confirmação do servidor', async () => {
    let calls = 0;
    const ok = await pollProductAccessActive(async () => {
      calls++;
      return calls >= 2;
    }, [100], { sleep: async () => {} });
    assert.equal(ok, true);
    assert.equal(calls, 2);
  });

  it('retorna false se o servidor nunca confirmar', async () => {
    const ok = await pollProductAccessActive(async () => false, [1, 1], {
      sleep: async () => {},
    });
    assert.equal(ok, false);
  });
});

describe('pollChatResumePaid · DEV-261', () => {
  it('detecta resume=1 somente junto de checkout=success', () => {
    assert.equal(
      isChatResumeReturn(new URLSearchParams('checkout=success&produto=nome_social&resume=1')),
      true
    );
    assert.equal(isChatResumeReturn(new URLSearchParams('resume=1')), false);
  });

  it('com resume=1 na URL mas paid: false no servidor, nunca libera chatPhase nem choice', async () => {
    let calls = 0;
    const result = await pollChatResumePaid(
      async () => {
        calls++;
        return { paid: false };
      },
      [1, 1],
      { sleep: async () => {} }
    );

    assert.equal(result.paid, false);
    assert.equal(result.choice, undefined);
    assert.equal(calls, 3);
    assert.equal(
      resolveChatPhaseFromSession(result.paid, 'subscriber', true),
      'free_paywall'
    );
  });

  it('retorna paid: true e choice assim que o servidor confirma', async () => {
    let calls = 0;
    const result = await pollChatResumePaid(
      async () => {
        calls++;
        if (calls < 2) return { paid: false };
        return {
          paid: true,
          choice: {
            id: '550e8400-e29b-41d4-a716-446655440000',
            analysis_id: null,
            chosen_signature: 'Maria Clara Luz',
            source: 'card_pdf',
            pdf_generated: false,
          },
        };
      },
      [10, 20],
      { sleep: async () => {} }
    );

    assert.equal(result.paid, true);
    assert.equal(result.choice?.chosen_signature, 'Maria Clara Luz');
    assert.equal(calls, 2);
  });
});

describe('retomada pós-pagamento · DEV-451', () => {
  it('distingue falha técnica de pendência e permite novo ciclo sem criar cobrança', async () => {
    let calls = 0;
    const fail = await pollChatResumePaid(async () => {
      calls++;
      return { paid: false, verificationUnavailable: true };
    }, [1, 1], { sleep: async () => {} });
    assert.deepEqual(fail, { paid: false, verificationUnavailable: true });
    assert.equal(calls, 1);
    assert.deepEqual(await pollChatResumePaid(async () => ({ paid: true }), []), { paid: true });
  });

  it('não consulta com a aba oculta e para se a conversa sai antes de voltar', async () => {
    let calls = 0;
    let active = true;
    const result = await pollChatResumePaid(async () => {
      calls++;
      return { paid: true };
    }, [1], { isVisible: () => false, isActive: () => active, sleep: async () => { active = false; } });
    assert.deepEqual(result, { paid: false });
    assert.equal(calls, 0);
  });

  it('interpreta 503 e escolha indisponível sem apagar o acesso confirmado', async () => {
    const oldFetch = globalThis.fetch;
    let status = 503;
    let body: object = { error: 'Falha', code: 'access_verification_unavailable' };
    try {
      globalThis.fetch = async (url) => {
        assert.equal(url, '/api/chat-resume');
        return Response.json(body, { status });
      };
      assert.deepEqual(await fetchChatResumeState(), { paid: false, verificationUnavailable: true });
      status = 200;
      body = { paid: true, choiceUnavailable: true };
      assert.equal((await fetchChatResumeState()).paid, true);
      assert.equal((await fetchChatResumeState()).choiceUnavailable, true);
      const choice = {
        id: 'choice-fixture', analysis_id: null, chosen_signature: 'Nome de teste',
        source: 'card_pdf', pdf_generated: false,
      };
      body = { paid: true, choice };
      assert.deepEqual(await fetchChatResumeState(), { paid: true, choice });
      body = { paid: true };
      assert.equal((await fetchChatResumeState()).choiceUnavailable, undefined);
      body = { paid: false };
      assert.deepEqual(await fetchChatResumeState(), { paid: false });
    } finally {
      globalThis.fetch = oldFetch;
    }
  });
});
