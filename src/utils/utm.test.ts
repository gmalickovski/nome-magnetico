import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { emailCampaignName, withEmailUtm } from './utm';
import { resolvePasswordLoginRedirect, withAuthUtm } from '../frontend/lib/utm';

describe('emailCampaignName', () => {
  it('prefixa nm sem underline', () => {
    assert.equal(emailCampaignName(12), 'nm12');
    assert.equal(emailCampaignName('12'), 'nm12');
    assert.equal(emailCampaignName('nm12'), 'nm12');
    assert.equal(emailCampaignName('nm_12'), 'nm12');
    assert.equal(emailCampaignName('NM_12'), 'nm12');
  });

  it('rejeita id vazio', () => {
    assert.throws(() => emailCampaignName(''), /campaignId vazio/);
    assert.throws(() => emailCampaignName('nm_'), /campaignId vazio/);
  });
});

describe('withEmailUtm', () => {
  it('preserva a query e adiciona os parâmetros Brevo', () => {
    const url = withEmailUtm(
      'https://nomemagnetico.com.br/auth/cadastro?produto=nome_social',
      12,
    );
    const parsed = new URL(url);
    assert.equal(parsed.origin + parsed.pathname, 'https://nomemagnetico.com.br/auth/cadastro');
    assert.equal(parsed.searchParams.get('produto'), 'nome_social');
    assert.equal(parsed.searchParams.get('utm_source'), 'brevo');
    assert.equal(parsed.searchParams.get('utm_medium'), 'email');
    assert.equal(parsed.searchParams.get('utm_campaign'), 'nm12');
  });

  it('mantém o hash e substitui UTM antigo', () => {
    const url = withEmailUtm(
      'https://nomemagnetico.com.br/app/resultado/abc?utm_source=outro#topo',
      'nm_12',
    );
    const parsed = new URL(url);
    assert.equal(parsed.hash, '#topo');
    assert.equal(parsed.searchParams.get('utm_source'), 'brevo');
    assert.equal(parsed.searchParams.get('utm_medium'), 'email');
    assert.equal(parsed.searchParams.get('utm_campaign'), 'nm12');
  });

  it('devolve a URL original quando ela é inválida', () => {
    assert.equal(withEmailUtm('nao-e-uma-url', 12), 'nao-e-uma-url');
  });
});

it('preserva o destino e as UTMs da navegação de autenticação no mesmo host', () => {
  const current = 'https://www.nomemagnetico.com.br/auth/login?utm_source=campanha&utm_term=nome&email=fixture';
  assert.equal(
    withAuthUtm('/comprar?produto=nome_social&utm_source=destino#preco', current),
    '/comprar?produto=nome_social&utm_source=destino&utm_term=nome#preco',
  );
  assert.equal(withAuthUtm('//example.test/app', current), '/app');
  assert.equal(withAuthUtm('https://www.nomemagnetico.com.br//example.test/app', current), '/app');
});

describe('resolvePasswordLoginRedirect · DEV-451', () => {
  const login = (redirect: string, product?: string) =>
    'https://www.nomemagnetico.com.br/auth/login?' + new URLSearchParams({
      redirect, utm_source: 'fixture', ...(product ? { produto: product } : {}),
    });

  it('retoma checkout após autenticação mesmo com produto antigo igual ou diferente', () => {
    for (const path of ['/app', '/app/analise/nome-social']) {
      const target = path + '?checkout=success&produto=nome_social&resume=1';
      for (const pending of [null, 'nome_social', 'nome_bebe']) {
        assert.deepEqual(resolvePasswordLoginRedirect(login(target, 'nome_social'), pending), {
          href: target + '&utm_source=fixture', consumePendingProduct: true,
        });
      }
    }
  });

  it('respeita o link direto pós-login mesmo com produto antigo no navegador', () => {
    const link = '/app/analise/nome-social';
    assert.deepEqual(resolvePasswordLoginRedirect(login(link), 'nome_bebe'), {
      href: link + '?utm_source=fixture', consumePendingProduct: true,
    });
  });

  it('abre a análise pronta por link atual ou legado sem retomar uma compra antiga', () => {
    const id = 'd3bbbd8e-0972-4ed2-8c78-54f006348540';
    for (const link of ['/app/analises?id=' + id + '&painel=1', '/app/resultado/' + id]) {
      const separator = link.includes('?') ? '&' : '?';
      for (const pending of [null, 'nome_social', 'nome_bebe']) {
        assert.deepEqual(resolvePasswordLoginRedirect(login(link, 'nome_social'), pending), {
          href: link + separator + 'utm_source=fixture', consumePendingProduct: true,
        });
      }
      assert.equal(resolvePasswordLoginRedirect(login('https://outro.example' + link), null).href, '/app');
    }
  });

  it('não trata listagem genérica ou identificador inválido como análise pronta', () => {
    for (const link of ['/app/analises?painel=1', '/app/analises?id=inválido&painel=1',
      '/app/analises?id=d3bbbd8e-0972-4ed2-8c78-54f006348540&painel=0',
      '/app/resultado/inválido', '/app/resultado/d3bbbd8e-0972-4ed2-8c78-54f006348540/subrota']) {
      assert.equal(resolvePasswordLoginRedirect(login(link), 'nome_bebe').href,
        '/comprar?produto=nome_bebe&utm_source=fixture');
    }
  });

  it('mantém o funil pré-compra, mas nunca redireciona para outra origem', () => {
    assert.deepEqual(resolvePasswordLoginRedirect(login('/app', 'nome_social'), 'nome_bebe'), {
      href: '/comprar?produto=nome_social&utm_source=fixture', consumePendingProduct: true,
    });
    assert.equal(resolvePasswordLoginRedirect(login('/app'), 'nome_bebe').href,
      '/comprar?produto=nome_bebe&utm_source=fixture');
    const external = '//outro.example/app?checkout=success&produto=nome_social&resume=1';
    assert.equal(resolvePasswordLoginRedirect(login(external), null).href, '/app');
    assert.equal(resolvePasswordLoginRedirect(login('/comprar?checkout=success&produto=nome_social&resume=1'), 'nome_bebe').href,
      '/comprar?produto=nome_bebe&utm_source=fixture');
  });
});
