import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  gerarCandidatosComNivel,
  gerarCorteNoMeio,
  gerarExplicacaoSugestao,
  analisarNomesSocial,
  analisarNomeSocial,
  etapaDoNivel,
} from './nome-social.ts';


describe('DEV-186 · Gerador em 3 Etapas e Regras v3', () => {
  let prevVersion: string | undefined;

  before(() => {
    prevVersion = process.env.SCORE_VERSION;
    process.env.SCORE_VERSION = 'v3';
  });

  after(() => {
    if (prevVersion === undefined) delete process.env.SCORE_VERSION;
    else process.env.SCORE_VERSION = prevVersion;
  });

  it('DEV-317: o corte no meio ("Guilher") saiu do gerador, porque descaracteriza o nome', () => {
    assert.equal(gerarCorteNoMeio('Guilherme'), 'Guilher');
    const nomes = gerarCandidatosComNivel('Guilherme Malickovski Correa', { incluirSevero: true }).map(c => c.nome);
    assert.ok(!nomes.includes('Guilher'));
    assert.ok(!nomes.includes('Guilher Correa'));
  });

  it('classificação correta das 3 etapas pelos níveis', () => {
    // Etapa 1: encurtar sem acento (<= 25)
    assert.equal(etapaDoNivel(10), 1);
    assert.equal(etapaDoNivel(20), 1);
    assert.equal(etapaDoNivel(25), 1);

    // Etapa 2: acento sutil (50 a 80)
    assert.equal(etapaDoNivel(50), 2);
    assert.equal(etapaDoNivel(60), 2);
    assert.equal(etapaDoNivel(65), 2);
    assert.equal(etapaDoNivel(70), 2);
    assert.equal(etapaDoNivel(80), 2);

    // Etapa 3: último recurso (>= 90)
    assert.equal(etapaDoNivel(90), 3);
    assert.equal(etapaDoNivel(100), 3);
    assert.equal(etapaDoNivel(110), 3);
    assert.equal(etapaDoNivel(120), 3);
  });

  it('DEV-317: só o primeiro nome é a V4 (nível 50), depois das formas com acento', () => {
    const candidatos = gerarCandidatosComNivel('Guilherme Malickovski Correa');
    const primeiroNome = candidatos.find(c => c.nome === 'Guilherme');
    assert.ok(primeiroNome, 'Deve conter "Guilherme"');
    assert.equal(primeiroNome!.nivel, 50);
  });

  it('DEV-317: tirar sobrenome (V1) < nome completo com acento (V2) < forma curta com acento (V3)', () => {
    const candidatos = gerarCandidatosComNivel('Guilherme Malickovski Correa');
    const nivel = (n: string) => candidatos.find(c => c.nome === n)?.nivel;
    assert.equal(nivel('Guilherme Correa'), 10);
    // DEV-385: o nível soma o custo do acento (agudo fora da tônica = 1), sem trocar de etapa.
    assert.equal(nivel('Guilherme Málickovski Correa'), 31);
    assert.equal(nivel('Guilherme Málickovski'), 41);
  });


  describe('Golden do Growth (16/10)', () => {
    it('Guilherme Malickovski Correa · 14/02/1990: melhor na etapa 2a é "Guilherme Málickovski" 93 N5 (DEV-260: Lição 9)', () => {
      const res = analisarNomesSocial([], 'Guilherme Malickovski Correa', '14/02/1990');
      assert.ok(res.melhorNome);
      assert.equal(res.melhorNome!.nomeCompleto, 'Guilherme Málickovski');
      // DEV-260: regra do curso (Lição 9 ausente desconta 2 pts: 95 -> 93)
      assert.equal(res.melhorNome!.score, 93);
      assert.equal(res.melhorNome!.etapa, 2);

      // Na etapa 1, o melhor disponível entre todas as opções de corte é Guilherme Correa (score 75, N4)
      const candEtapa1 = gerarCandidatosComNivel('Guilherme Malickovski Correa')
        .filter(c => etapaDoNivel(c.nivel) === 1)
        .map(c => analisarNomeSocial(c.nome, '14/02/1990'));
      candEtapa1.sort((a, b) => b.score - a.score);
      const melhorEtapa1 = candEtapa1[0];
      assert.ok(melhorEtapa1);
      assert.equal(melhorEtapa1!.nomeCompleto, 'Guilherme Correa');
      // DEV-260: regra do curso (Lição 9 ausente desconta 2 pts: 77 -> 75)
      assert.equal(melhorEtapa1!.score, 75);
    });


    it('Juliana Martins Rocha · 18/03/1992: Principal é "Juliana Rochã" 93; "Juliana Rocha" 91 vem logo depois (DEV-317)', () => {
      const res = analisarNomesSocial([], 'Juliana Martins Rocha', '18/03/1992');
      assert.ok(res.melhorNome);
      assert.equal(res.melhorNome!.nomeCompleto, 'Juliana Rochã');
      assert.equal(res.melhorNome!.score, 93);
      // DEV-385: "Martins Rochà" 94 (grave) é a Maior nota, mas grafia artificial não vira Principal.
      assert.equal(res.nomesCandidatos[1]!.nomeCompleto, 'Martins Rochà');
      assert.equal(res.nomesCandidatos[1]!.grafiaArtificial, true);
      // DEV-260: regra do curso (Lição 9 ausente desconta 2 pts: 93 -> 91)
      const rocha = res.nomesCandidatos.find((c) => c.nomeCompleto === 'Juliana Rocha');
      assert.equal(rocha?.score, 91);
    });

    it('Lucas Henrique Barbosa · 27/04/1991: melhor na etapa 2 é "Lucas Hénrique" 94 N5 (DEV-260: Lição 9)', () => {
      const res = analisarNomesSocial([], 'Lucas Henrique Barbosa', '27/04/1991');
      assert.ok(res.melhorNome);
      assert.equal(res.melhorNome!.nomeCompleto, 'Lucas Hénrique');
      // DEV-260: regra do curso (Lição 9 ausente desconta 2 pts: 96 -> 94)
      assert.equal(res.melhorNome!.score, 94);
      assert.equal(res.melhorNome!.etapa, 2);
    });

    it('Ana Paula Ferreira Lima · 23/07/1988: melhor na etapa 2 é "Ana Paula Férreira" 93 N5 (DEV-260: Lição 9)', () => {
      const res = analisarNomesSocial([], 'Ana Paula Ferreira Lima', '23/07/1988');
      assert.ok(res.melhorNome);
      assert.equal(res.melhorNome!.nomeCompleto, 'Ana Paula Férreira');
      // DEV-260: regra do curso (Lição 9 ausente desconta 2 pts: 95 -> 93)
      assert.equal(res.melhorNome!.score, 93);
      assert.equal(res.melhorNome!.etapa, 2);
    });
  });

  describe('Top 3 Diverso e Explicação', () => {
    it('o Top 3 tem sugestões distintas com explicação preenchida', () => {
      const res = analisarNomesSocial([], 'Guilherme Malickovski Correa', '14/02/1990');
      // DEV-304: vitrine inicial de 6 (Nome de Ouro + até 5)
      assert.ok(res.top3.length >= 3 && res.top3.length <= 5, `top3 com ${res.top3.length}`);

      for (const item of res.top3) {
        assert.ok(item.explicacao, `Sugestão ${item.nomeCompleto} deve ter explicacao`);
        assert.ok(item.tipoOpcao, `Sugestão ${item.nomeCompleto} deve ter tipoOpcao`);
        assert.ok(
          item.explicacao!.includes('documentos não mudam') || item.explicacao!.includes('assinatura'),
          'Deve conter orientação sobre assinatura ou documentos'
        );
      }

      // Tipos diversos no Top 3
      const tipos = res.top3.map(t => t.tipoOpcao);
      assert.ok(tipos.includes('mudanca_minima') || tipos.includes('encurtado'));

      // Etapa 3 (duplicações / último recurso) NÃO deve estar no Top 3 nem nas sugestões quando Etapas 1 e 2 resolvem
      for (const item of res.top3) {
        assert.notEqual(item.etapa, 3, `Sugestão ${item.nomeCompleto} não deve ser da Etapa 3 quando Etapas 1 e 2 já têm opções viáveis`);
      }
      for (const item of res.nomesCandidatos) {
        assert.notEqual(item.etapa, 3, `Candidato ${item.nomeCompleto} não deve ser da Etapa 3`);
      }
    });
  });
});

describe('DEV-373 · nome e assinatura têm sentidos distintos', () => {
  it('usa nome na explicação da grafia, sem remover a menção ao ato de assinar', () => {
    const explicacao = gerarExplicacaoSugestao('Lidia Nuvem', 'Lidia Neblina', 1);
    assert.match(explicacao, /grafia do nome/);
    assert.match(explicacao, /vale para a assinatura e o uso diário/);
    const grafiaUnica = gerarExplicacaoSugestao('Áâéêí Óôõú', 'Lidia Neblina', 1);
    assert.match(grafiaUnica, /deixa seu nome mais pessoal/);
  });

  it('chama de nome atual a linha de base que vem da grafia informada', () => {
    const resultado = analisarNomesSocial(['Lidia Nuvem'], 'Lidia Ficticia Neblina', '17/03/1994', {
      assinaturaAtual: 'Lidia Nuvem',
      somenteCandidatosInformados: true,
    });
    const base = [...resultado.nomesCandidatos, ...(resultado.comparacao ?? [])]
      .find((candidato) => candidato.nomeCompleto === 'Lidia Nuvem');
    assert.equal(base?.explicacao, 'Seu nome atual (linha de base para comparação).');
  });
});
