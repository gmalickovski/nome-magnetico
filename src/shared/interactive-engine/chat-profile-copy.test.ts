import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildBirthNamePanel } from '../../backend/numerology/birth-name-panel.ts';
import {
  limparTextoLivre,
  buildPostChoiceMotorInsight,
  buildPostSuggestionChoiceBlock,
  buildProfilePalpiteText,
  profilePalpiteHasNoDigits,
} from './chat-profile-copy.ts';
import { validateTextAgainstMotorFacts, buildMotorReadingFacts } from './motor-copy-validation.ts';

describe('chat-profile-copy · palpite e pós-escolha', () => {
  it('Guilherme · 14/02/1990 — painel alinhado ao motor (main)', () => {
    const panel = buildBirthNamePanel('Guilherme Malickovski Correa', '14/02/1990');
    assert.equal(panel.destino, 8);
    assert.equal(panel.expressao, 6);
    assert.equal(panel.motivacao, 4);
    assert.equal(panel.missao, 5);
    assert.equal(panel.impressao, 2);
    assert.equal(panel.score, 64);
    assert.equal(panel.potencial, 93);
  });

  it('palpite de perfil não contém dígitos', () => {
    const text = buildProfilePalpiteText({
      nomeCompleto: 'Guilherme Malickovski Correa',
      areaFoco: 'carreira_negocios',
      subfocoMomento: 'fechar_contratos',
      ondeAssina: ['rotina_trabalho'],
      sobrenomesObrigatorios: ['Malickovski'],
      relatoUsuario: 'Quero fechar mais contratos',
    });
    assert.equal(profilePalpiteHasNoDigits(text), true);
    assert.ok(text.includes('carreira'));
    assert.ok(!text.includes('93'));
    assert.ok(!text.includes('64'));
  });

  it('DEV-370: nenhum id interno aparece, e o texto livre entra reescrito', () => {
    const social = buildProfilePalpiteText({
      nomeCompleto: 'Guilherme Malickovski Correa',
      areaFoco: 'carreira_negocios',
      nomeUso: 'Gui',
      relacaoNome: 'falta_algo',
      estiloPresenca: ['firme_confiavel'],
      aberturaMudanca: 'acento_ou_letra',
      sobrenomesObrigatorios: ['Malickovski'],
      relatoUsuario: 'nome_uso:Gui area_foco:quero abrir minha empresa',
    });
    assert.doesNotMatch(social, /[a-z]+_[a-z]+:/);
    assert.doesNotMatch(social, /"/);
    assert.match(social, /No dia a dia te chamam de Gui, e você gosta do seu nome, mas sente que falta algo\./);
    assert.match(social, /firmeza e confiança/);
    assert.match(social, /você topa mudar um acento ou uma letra/);
    assert.match(social, /precisa fortalecer a sua carreira sem perder/);
    assert.match(social, /o que você escreveu: Gui quero abrir minha empresa\./);
    assert.equal(profilePalpiteHasNoDigits(social), true);

    const artistico = buildProfilePalpiteText({
      nomeCompleto: 'Guilherme Malickovski Correa',
      areaFoco: null,
      sobrenomesObrigatorios: ['Malickovski', 'Correa'],
      relatoUsuario: 'nome_uso:Gui',
      artistico: {
        areaArtistica: 'criador_conteudo',
        generoPersona: 'masculino',
        imagemArtistica: ['divertida', 'misteriosa'],
        tipoNomeArtistico: 'ambos',
        nomeUso: 'Gui',
        sobrenomesReferencia: ['Malickovski', 'Correa'],
      },
    });
    assert.match(artistico, /trabalho como criador de conteúdo\./);
    assert.match(artistico, /divertida e misteriosa, e o nome precisa soar masculino/);
    assert.match(artistico, /trazer leveza e simpatia e despertar curiosidade/);
    assert.doesNotMatch(artistico, /assinatura|nome_uso|criação de conteúdo/);
  });

  it('DEV-370: "Outro foco" entra como frase, sem o id do passo', () => {
    assert.equal(limparTextoLivre('area_foco_outro: cuidar da saúde da família'), 'cuidar da saúde da família');
    const t = buildProfilePalpiteText({
      nomeCompleto: 'Ana Silva',
      areaFoco: 'carreira_negocios',
      areaFocoOutro: 'cuidar da família',
    });
    assert.match(t, /O que mais pede a sua atenção agora: cuidar da família\./);
    assert.match(t, /precisa apoiar esse foco/);
    assert.doesNotMatch(t, /carreira/);
  });

  it('DEV-505: retrato Social usa o rótulo da escolha, não os usos sugeridos pelo cálculo', () => {
    const t = buildProfilePalpiteText({
      nomeCompleto: 'Aurora das Flores',
      areaFoco: null,
      ondeAssina: ['identidade_registro', 'rotina_trabalho'],
      ondeAssinaRaw: ['email_cartao'],
      sobrenomesObrigatorios: ['Flores'],
    });
    assert.match(t, /aparece principalmente em e-mails e cartões/);
    assert.match(t, /Quer manter Flores/);
    assert.doesNotMatch(t, /documentos|propostas|carreira|Prefere não usar/);
  });

  it('DEV-505: retrato Artístico distingue pedido de mudança, restrições e usos respondidos', () => {
    const comum = { areaArtistica: 'cantor', generoPersona: 'masculino', detalheArtistico: ['pop'] };
    const next = buildProfilePalpiteText({
      nomeCompleto: 'Álvaro do Jardim', areaFoco: null,
      artistico: { ...comum, tipoNomeArtistico: 'proximo', nomeUso: 'Ari',
        preferenciasAssinatura: ['manter_primeiro_nome', 'sem_acento'],
        sobrenomesReferencia: ['Jardim'], outrosUsos: ['contratos'] },
    });
    assert.match(next, /cantor de pop/);
    assert.match(next, /manter o primeiro nome/);
    assert.match(next, /grafia sem acento/);
    assert.match(next, /usar o nome em contratos/);
    assert.doesNotMatch(next, /cantor ou cantora|documentos/);
    const novo = buildProfilePalpiteText({
      nomeCompleto: 'Luna do Jardim', areaFoco: null,
      artistico: { tipoNomeArtistico: 'diferente', areaArtistica: 'dj_produtor',
        generoPersona: 'feminino', nomeUso: 'Lu', outrosUsos: ['empresa_cnpj', 'documentos'] },
    });
    assert.match(novo, /DJ e produtora musical/);
    assert.match(novo, /Hoje, te chamam de Lu/);
    assert.match(novo, /empresa ou CNPJ e documentos/);
    assert.doesNotMatch(novo, /contratos|primeiro nome/);
  });

  it('pós-escolha usa só números do motor nos painéis', () => {
    const birth = buildBirthNamePanel('Guilherme Malickovski Correa', '14/02/1990');
    const chosen = buildBirthNamePanel('Guilherme Málickovski', '14/02/1990');
    const block = buildPostSuggestionChoiceBlock({
      assinaturaEscolhida: 'Guilherme Málickovski',
      notaHoje: birth.score,
      notaEscolhida: 93,
      birth,
      chosen,
    });
    assert.ok(block.includes('64'));
    assert.ok(block.includes('93'));
    const facts = buildMotorReadingFacts({
      notaHoje: birth.score,
      notaEscolhida: 93,
      destino: chosen.destino,
      expressao: birth.expressao,
      motivacao: chosen.motivacao,
      missao: chosen.missao,
      bloqueiosCodigos: birth.bloqueiosCodigos,
      extraNumbers: [birth.bloqueiosCount - chosen.bloqueiosCount],
    });
    assert.equal(validateTextAgainstMotorFacts(block, facts), true);
    assert.equal(validateTextAgainstMotorFacts('Sua sequência 333 no triângulo da vida.', facts), false);
  });

  it('buildPostChoiceMotorInsight compara expressão quando muda', () => {
    const insight = buildPostChoiceMotorInsight(
      { expressao: 6, destino: 8, motivacao: 4, missao: 5, impressao: 2, bloqueiosCount: 4 },
      { expressao: 6, destino: 8, motivacao: 11, missao: 5, impressao: 4, bloqueiosCount: 0 }
    );
    assert.ok(insight.includes('elimina'));
  });
});
