import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  hasDistinctHarmonizedNameForPdf,
  resolvePdfVariant,
  shouldUseFreeBirthPdf,
} from './pdf-format.ts';
import { buildPdfRequestUrl } from '../frontend/lib/pdf-download.ts';

describe('pdf-format / rota de download gratuito para nome de nascimento', () => {
  it('usa PDF gratuito quando analise é analise_gratuita ou isFree=true', () => {
    assert.equal(
      shouldUseFreeBirthPdf({
        productType: 'analise_gratuita',
        isFree: true,
        birthName: 'Maria Silva',
      }),
      true,
    );
    assert.equal(
      shouldUseFreeBirthPdf({
        productType: 'nome_social',
        isFree: true,
        birthName: 'Maria Silva',
        selectedSocialName: 'Maria S. Luz',
      }),
      true,
    );
  });


  it('não abrevia o PDF pago para nome_social sem harmonização distinta do nascimento', () => {
    assert.equal(
      shouldUseFreeBirthPdf({
        productType: 'nome_social',
        isFree: false,
        birthName: 'Maria Silva',
        selectedSocialName: null,
        harmonizedName: null,
      }),
      false,
    );
    assert.equal(
      shouldUseFreeBirthPdf({
        productType: 'nome_social',
        isFree: false,
        birthName: 'Maria  Silva',
        selectedSocialName: 'maria silva',
        harmonizedName: 'Maria Silva',
      }),
      false,
    );
  });

  it('usa PDF completo para nome_social com harmonização distinta e outros produtos', () => {
    assert.equal(
      hasDistinctHarmonizedNameForPdf('Maria Silva', 'Maria S. Silva', null),
      true,
    );
    assert.equal(
      shouldUseFreeBirthPdf({
        productType: 'nome_social',
        isFree: false,
        birthName: 'Maria Silva',
        selectedSocialName: 'Maria S. Silva',
      }),
      false,
    );
    assert.equal(
      shouldUseFreeBirthPdf({
        productType: 'nome_bebe',
        isFree: false,
        birthName: 'Bebê Silva',
      }),
      false,
    );
    assert.equal(
      shouldUseFreeBirthPdf({
        productType: 'nome_empresa',
        isFree: false,
        birthName: 'Empresa Alpha',
      }),
      false,
    );
  });

  it('mantém o PDF Artístico quando o nome escolhido é igual ao de nascimento, sem afetar pedido gratuito', () => {
    const base = {
      productType: 'nome_social',
      isFree: false,
      birthName: 'Lua Brisa',
      selectedSocialName: 'lua  brisa',
      perfilChatMotivo: 'artistico',
      hasArtisticTemplate: true,
    };
    assert.equal(resolvePdfVariant(base).template, 'nome-artistico');
    assert.equal(resolvePdfVariant({ ...base, perfilChatMotivo: 'dia_a_dia' }).template, 'nome-social');
    for (const override of [
      { isFree: true }, { productType: 'analise_gratuita' },
    ]) {
      assert.equal(resolvePdfVariant({ ...base, ...override }).variant, 'gratuito');
    }
  });

  it('buildPdfRequestUrl adiciona formato=gratuito apenas quando forceFreePdf=true', () => {
    const freeUrl = buildPdfRequestUrl('abc-123', undefined, true);
    assert.match(freeUrl, /^\/api\/generate-pdf\?id=abc-123&formato=gratuito&t=\d+$/);

    const paidUrl = buildPdfRequestUrl('abc-123', undefined, false);
    assert.match(paidUrl, /^\/api\/generate-pdf\?id=abc-123&t=\d+$/);
  });

  it('resolvePdfVariant escolhe versão pelo perfilChat.motivo e faz fallback seguro em NomeSocialPDF', () => {
    const social = resolvePdfVariant({
      productType: 'nome_social',
      isFree: false,
      birthName: 'Maria Silva',
      selectedSocialName: 'Maria S. Silva',
      perfilChatMotivo: 'dia_a_dia',
    });
    assert.deepEqual(social, {
      variant: 'nome_social',
      template: 'nome-social',
      isGratuita: false,
      fellBackToSocial: false,
    });

    const artisticoFallback = resolvePdfVariant({
      productType: 'nome_social',
      isFree: false,
      birthName: 'Maria Silva',
      selectedSocialName: 'Lira Sol',
      perfilChatMotivo: 'artistico',
      hasArtisticTemplate: false,
    });
    assert.deepEqual(artisticoFallback, {
      variant: 'nome_artistico',
      template: 'nome-social',
      isGratuita: false,
      fellBackToSocial: true,
    });

    const artisticoPronto = resolvePdfVariant({
      productType: 'nome_social',
      isFree: false,
      birthName: 'Maria Silva',
      selectedSocialName: 'Lira Sol',
      perfilChatMotivo: 'artistico',
      hasArtisticTemplate: true,
    });
    assert.equal(artisticoPronto.template, 'nome-artistico');
    assert.equal(artisticoPronto.fellBackToSocial, false);

    // Bebê no chat salva nome escolhido igual ao birthName — não deve cair no PDF gratuito.
    const bebeFallback = resolvePdfVariant({
      productType: 'nome_social',
      isFree: false,
      birthName: 'Alice Silva',
      selectedSocialName: 'Alice Silva',
      perfilChatMotivo: 'bebe',
      hasBabyChatTemplate: false,
    });
    assert.deepEqual(bebeFallback, {
      variant: 'nome_bebe_chat',
      template: 'nome-social',
      isGratuita: false,
      fellBackToSocial: true,
    });

    const bebePronto = resolvePdfVariant({
      productType: 'nome_social',
      isFree: false,
      birthName: 'Alice Silva',
      selectedSocialName: 'Alice Silva',
      perfilChatMotivo: 'bebe',
      hasBabyChatTemplate: true,
    });
    assert.equal(bebePronto.template, 'nome-bebe-chat');
    assert.equal(bebePronto.fellBackToSocial, false);

    const bebePagoMesmoNome = resolvePdfVariant({
      productType: 'nome_social',
      isFree: false,
      birthName: 'Alice Silva',
      selectedSocialName: 'Alice Silva',
      perfilChatMotivo: 'bebe',
    });
    assert.equal(bebePagoMesmoNome.template, 'nome-social');
    assert.equal(bebePagoMesmoNome.isGratuita, false);
  });
});
