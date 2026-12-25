import assert from 'node:assert/strict';
import { it } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Analysis } from '../../../../backend/db/analyses';
import { buildSavedAnalysesItems } from '../../../../backend/numerology/saved-analyses-view';
import { computeContextualRadarAxes, motorRadarToRecord } from '../../../../shared/interactive-engine/motor-radar';
import { montarLeituraNomeArtistico, montarMapaArtistico } from '../../../../shared/interactive-engine/ramos/artistico-mapa';
import { ChatArtisticPanel } from './ChatArtisticPanel';

const civil='Ana Vale Silva', nome='Luna Clara', data='14/02/1990';
const axes=(x:string) => motorRadarToRecord(computeContextualRadarAxes(x,data,null));
function salvo(tipoNomeArtistico:'proximo'|'diferente', ranking?: Record<string,string>) {
  const fixture = { id:'a-1', user_id:'u-1', status:'complete', product_type:'nome_social',
    nome_completo:nome, data_nascimento:'1990-02-14', score:83, score_v3:83, score_version:'v3', is_free:false,
    frequencias_numeros:{ selectedNomeSocial:nome, ranking, perfilChat:{ motivo:'artistico', areaArtistica:'cantor', tipoNomeArtistico } },
    created_at:'2026-12-18T00:00:00Z',
  } as unknown as Analysis;
  return buildSavedAnalysesItems([fixture], { isAdmin:false, profileBirthName:'Nome Atual da Conta', profileBirthDate:'1975-06-30' })
    .find(a => a.id===fixture.id)!.panelData;
}

it('DEV-510: próximo e totalmente novo comparam o civil da análise, sem alterar a estrela', () => {
  for (const tipoNomeArtistico of ['proximo','diferente'] as const) {
    const painel = salvo(tipoNomeArtistico, { nomeNascimento:civil, dataNascimento:data });
    assert.deepEqual(painel.artisticSelected?.radar, axes(nome));
    assert.deepEqual(painel.artisticSelected?.radarNascimento?.axes, axes(civil));
    assert.equal(Boolean(painel.artisticBirth), tipoNomeArtistico==='proximo');
    const html=renderToStaticMarkup(createElement(ChatArtisticPanel,{mapa:painel.artisticMap!, selecionado:painel.artisticSelected,nascimento:painel.artisticBirth}));
    assert.match(html,/Nome de nascimento × nome artístico escolhido/);
    const expected = ['expressao', 'motivacao', 'destino', 'harmonia_triangulo', 'sequencias'].map(key => {
      const k = key as keyof ReturnType<typeof axes>;
      const delta = Math.round(axes(nome)[k] * 100) - Math.round(axes(civil)[k] * 100);
      return delta < 0 ? `−${Math.abs(delta)}` : delta > 0 ? `+${delta}` : '0';
    });
    assert.deepEqual([...html.matchAll(/class="nm-radar-value"[^>]+>([+−]?\d+)</g)].map(m => m[1]), expected);
    assert.doesNotMatch(html,/Sem nome de nascimento confirmado|Nome Atual da Conta/);
  }
});

it('DEV-510: análise antiga sem nome civil confirmado mostra só a série escolhida', () => {
  const p=salvo('diferente',{ dataNascimento:data });
  assert.equal(p.artisticSelected?.radarNascimento, undefined);
  const html=renderToStaticMarkup(createElement(ChatArtisticPanel,{mapa:p.artisticMap!, selecionado:p.artisticSelected}));
  assert.match(html,/Sem nome de nascimento confirmado/);
  assert.doesNotMatch(html, /Variação|Nome Atual da Conta/);
});

it('DEV-510: novas leituras do chat usam o civil confirmado, independentemente da área', () => {
  const leitura=montarLeituraNomeArtistico(nome,data,{tipoNomeArtistico:'diferente'},civil)!;
  assert.deepEqual(leitura.radarNascimento?.axes, axes(civil));
  const html=renderToStaticMarkup(createElement(ChatArtisticPanel,{mapa:montarMapaArtistico({}), selecionado:leitura, compararNascimento:false}));
  assert.match(html,/Nome de nascimento × nome artístico escolhido/);
  assert.doesNotMatch(html,/Estrela comparativa/);
});
