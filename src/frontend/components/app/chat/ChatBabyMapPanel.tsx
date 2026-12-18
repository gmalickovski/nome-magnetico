import { ChatPathTriangle } from './ChatPathTriangle';
import { ReadingRadar } from './ReadingRadar';
import { computeContextualRadarAxes, motorRadarToRecord, type MotorRadarKey } from '../../../../shared/interactive-engine/motor-radar';
import { avaliarCandidatoLivre } from '../../../../backend/numerology/products/shared/avaliar-candidato';
import React from 'react';
import { explicacaoLicao9Bebe, leituraComplementarBebe } from '../../../../shared/nome-bebe/leitura-complementar';
import { QUALIDADE_LICAO_BEBE } from '../../../../backend/numerology/products/nome-bebe-chat/textos-pais';
import ReadingTopicCard from './ReadingTopicCard.js';
import type { LeituraNomeBebe, MapaBebe } from '../../../../shared/interactive-engine/ramos/bebe-mapa.js';
import type { DiaNome } from '../../../../shared/nome-bebe/calendario.js';
import { CalendarioDiasNome } from '../../shared/chat-ui/CalendarioDiasNome.js';
import type { CorNome } from '../../../../shared/nome-bebe/cores-nome.js';
import { compararComRegistro } from '../../../../shared/nome-bebe/comparacao-registro.js';
import { ChatScorePanelCard } from '../../shared/chat-ui/ChatAnalysisPanel.js';
import { ProductHarmonyStar } from '../../landing/ProductResultFrame.js';

/**
 * Painel lateral do caminho do bebê (DEV-359).
 *
 * Aparece conforme a entrevista avança: quem vai cuidar, data e Destino, sexo, sobrenomes
 * (com a leitura da sequência que já vem da família) e o estilo. Quando um nome é escolhido,
 * o painel padrão do nome entra acima deste.
 */

const SINTONIA: Record<'favoravel' | 'neutro' | 'desfavoravel', { rotulo: string; cor: string }> = {
  favoravel: { rotulo: 'Em sintonia com o Destino do bebê', cor: 'text-emerald-400' },
  neutro: { rotulo: 'Vibração neutra com o Destino do bebê', cor: 'text-amber-300' },
  desfavoravel: { rotulo: 'Ritmos diferentes, que se completam no convívio', cor: 'text-sky-300' },
};

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-[#141414] border border-[#D4AF37]/35 px-2.5 py-1 text-xs font-medium text-[#e5e2e1]">
      {children}
    </span>
  );
}

function Linha({ rotulo, valor }: { rotulo: string; valor: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-3 min-w-0">
      <span className="text-xs uppercase tracking-[0.1em] text-[#e5e2e1]/55 shrink-0">{rotulo}</span>
      <span className="text-sm text-[#e5e2e1] text-right min-w-0 break-words">{valor}</span>
    </div>
  );
}

export interface NomeBebeSelecionado {
  leitura: LeituraNomeBebe;
  nota: number;
  calendario?: DiaNome[];
  /** Bebê registrado com uma harmonização escolhida: a leitura do nome do registro. */
  registrado?: { leitura: LeituraNomeBebe; nota: number };
  /** Rótulo do card principal conforme a situação do bebê. */
  rotulo?: string;
}

function ListaCores({ cores }: { cores: CorNome[] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {cores.map((cor) => (
        <li
          key={cor.nome}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#141414] py-1 pl-1.5 pr-2.5 text-xs text-[#e5e2e1]"
        >
          <span
            aria-hidden="true"
            className="h-4 w-4 rounded-full ring-1 ring-white/30"
            style={{ background: cor.hex ?? 'linear-gradient(135deg, #F9DCE2, #DCEBF8, #F8EFC9)' }}
          />
          {cor.nome}
        </li>
      ))}
    </ul>
  );
}

function LinkComoCalculamos() {
  return (
    <a
      href="/como-funciona-o-score#manual-do-bebe"
      target="_blank"
      rel="noopener"
      className="nm-caption inline-block text-[#d7c6ff] underline underline-offset-2"
    >
      Como calculamos
    </a>
  );
}

/** Linha que diz o que a forma harmonizada muda, ou mantém, em relação ao nome registrado. */
function Comparado({ children }: { children: React.ReactNode }) {
  return <p className="nm-caption rounded-2xl bg-[#bea5ff]/10 px-3 py-2 text-[#d7c6ff]">{children}</p>;
}

const ROTULOS_RADAR_BEBE = {
  expressao: 'Nome e Destino',
  motivacao: 'Equilíbrio da Alma',
  destino: 'Sintonia de Destino',
  harmonia_triangulo: 'Impressão do nome',
  sequencias: 'Fluidez',
} satisfies Record<MotorRadarKey, string>;

const EIXOS_QUE_DEPENDEM_DA_DATA = ['expressao', 'destino'] as const;

function RadarBebe({ mapa, nome, nota, diaSimulado, comparado }: {
  mapa: MapaBebe; nome: string; nota: number; diaSimulado: string;
  comparado?: { nome: string; nota: number };
}) {
  // A previsão é uma data real fornecida pela família, não uma data de preenchimento.
  // Antes de escolher um dia, usamos dessa avaliação apenas os eixos que não dependem dele.
  const data = diaSimulado || mapa.data;
  const axes = React.useMemo(
    () => data ? motorRadarToRecord(computeContextualRadarAxes(nome, data)) : null,
    [nome, data],
  );
  const nomeBase = comparado?.nome;
  const eixosRegistro = React.useMemo(
    () => data && nomeBase ? motorRadarToRecord(computeContextualRadarAxes(nomeBase, data)) : null,
    [nomeBase, data],
  );
  if (!axes) return null;
  const aguardandoDia = mapa.modoJanela && !diaSimulado;
  return (
    <ReadingTopicCard
      eyebrow="Mapa Vibracional"
      title="Radar do nome do bebê"
      subtitle={mapa.modoJanela
        ? diaSimulado ? `Simulação de ${diaSimulado} · não é salva` : 'Leitura do nome sem fixar um dia de nascimento'
        : mapa.dataRotulo && data ? `${mapa.dataRotulo} · ${data}` : undefined}
    >
      {eixosRegistro && comparado && !aguardandoDia && (
        <p className="nm-caption text-[#e5e2e1]/75">
          Linha pontilhada: nome registrado ({comparado.nome}). Linha contínua: forma harmonizada ({nome}).
        </p>
      )}
      <ReadingRadar
        axes={eixosRegistro ?? axes}
        birthScore={comparado && eixosRegistro ? comparado.nota : nota}
        overlayAxes={eixosRegistro ? axes : null}
        overlayScore={eixosRegistro ? nota : null}
        showNumericLabels={Boolean(eixosRegistro)}
        labels={ROTULOS_RADAR_BEBE}
        glossaryLinks={false}
        unavailableAxes={aguardandoDia ? EIXOS_QUE_DEPENDEM_DA_DATA : undefined}
      />
      <p className="nm-caption text-[#e5e2e1]/75">
        Leitura simbólica do nome, em eixos de 0 a 100. Os valores não são previsão sobre a criança nem substituem a nota do nome.
      </p>
      {mapa.modoJanela && (
        <p className="nm-caption text-[#e5e2e1]/75">
          Os eixos Nome e Destino e Sintonia de Destino dependem do dia do nascimento. A simulação é temporária e não altera o registro nem o PDF.
        </p>
      )}
    </ReadingTopicCard>
  );
}

/** Leitura do nome escolhido, na mesma ordem do manual: estrela, dias, arcano, arquétipo e família. */
function NomeSelecionadoBebe({ selecionado, mapa }: { selecionado: NomeBebeSelecionado; mapa: MapaBebe }) {
  const { leitura, nota, calendario, registrado, rotulo = 'Nome escolhido' } = selecionado;
  const [dia, setDia] = React.useState('');
  const datas = calendario?.map(d => d.data) ?? [];
  const janela = mapa.modoJanela && datas.length > 1;
  const diasFavoraveis = calendario?.filter(d => d.status === 'bom').length ?? 0;
  const diaAtivo = janela && datas.includes(dia) ? dia : '';
  const dataDaNota = diaAtivo || (janela ? mapa.data : datas[0] ?? mapa.data);
  const leituraBase = React.useMemo(
    () => mapa.data ? avaliarCandidatoLivre(leitura.nome, mapa.data) : null,
    [leitura.nome, mapa.data],
  );
  const avaliacao = React.useMemo(
    () => !dataDaNota || dataDaNota === mapa.data ? leituraBase : avaliarCandidatoLivre(leitura.nome, dataDaNota),
    [leitura.nome, dataDaNota, mapa.data, leituraBase],
  );
  const complemento = leituraBase && leituraComplementarBebe(leituraBase, mapa.modoJanela);
  const explicacaoLicao9 = leituraBase && explicacaoLicao9Bebe(leituraBase.licoesCarmicas);
  const bloqueiosVida = leituraBase?.bloqueios.filter(b => b.triangulos.includes('vida')).map(b => b.codigo);
  const numeros = leitura.numeros.map(n => {
    if (n.rotulo === 'Destino' && avaliacao) return avaliacao.destino;
    if (n.rotulo === 'Missão' && avaliacao) return avaliacao.missao;
    return n.numero;
  });
  // Os cartões do bebê leem o nome escolhido. No registrado harmonizado, cada um compara com o registro,
  // como o painel do Nome Social. O nome da criança nos títulos continua sendo o do registro.
  const comparacao = registrado ? compararComRegistro(registrado.leitura, leitura) : null;
  const chamadoDe = registrado?.leitura.primeiroNome ?? leitura.primeiroNome;
  const chaveGrafia = (nome: string) => nome.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('pt-BR');
  const baseRadar = mapa.jaRegistrado && !mapa.modoJanela && rotulo === 'Forma harmonizada' &&
    registrado && mapa.nomeRegistrado &&
    chaveGrafia(mapa.nomeRegistrado) === chaveGrafia(registrado.leitura.nome) &&
    chaveGrafia(mapa.nomeRegistrado) !== chaveGrafia(leitura.nome)
    ? { nome: registrado.leitura.nome, nota: registrado.nota }
    : undefined;
  return (
    <>
      {registrado ? (
        <>
          <ChatScorePanelCard
            birth={{ nome: registrado.leitura.nome, score: registrado.nota }}
            harmonized={{ nome: leitura.nome, score: nota }}
            birthEyebrow="Nome registrado (nota hoje)"
            harmonizedEyebrow={rotulo}
          />
          <ReadingTopicCard
            eyebrow="Estrela Cabalística"
            subtitle={`Por dentro, o nome registrado; por fora, ${rotulo === 'Nome testado por você' ? 'o nome testado' : 'a forma harmonizada'}. O registro e o Destino não mudam.`}
            className="!overflow-visible"
          >
            <ProductHarmonyStar
              play
              variant="dual"
              birthName={registrado.leitura.nome}
              birthScore={registrado.nota}
              birthNums={registrado.leitura.numeros.map((n) => n.numero)}
              harmonizedName={leitura.nome}
              harmonizedScore={nota}
              harmonizedNums={leitura.numeros.map((n) => n.numero)}
            />
          </ReadingTopicCard>
        </>
      ) : (
        <ReadingTopicCard eyebrow={rotulo} title={leitura.nome}
          subtitle={`Nota ${avaliacao?.score ?? nota}${mapa.modoJanela ? diaAtivo ? ' · simulação de ' + diaAtivo : ' · cenário da data prevista' : ''}`}>
          {janela && (
            <label className="block text-sm">Janela de datas
              <select value={diaAtivo} onChange={event => setDia(event.target.value)} className="ml-2 bg-[#141414] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f2ca50]">
                <option value="">Cenário da data prevista</option>
                {datas.map(d => <option key={d} value={d}>{d}</option>)}
              </select>
            </label>
          )}
          <ProductHarmonyStar play variant="birth-only" birthName={leitura.nome}
            birthScore={avaliacao?.score ?? nota} birthNums={numeros} />
          {mapa.modoJanela && <p>Destino e Missão podem mudar quando a data de nascimento for confirmada.</p>}
          {janela && <p className="nm-caption text-[#e5e2e1]/75">Escolher um dia simula a nota, a estrela e o radar. A escolha é temporária: não muda os dados salvos, as outras leituras nem o PDF.</p>}
        </ReadingTopicCard>
      )}

      <RadarBebe mapa={mapa} nome={leitura.nome} nota={avaliacao?.score ?? nota}
        diaSimulado={diaAtivo} comparado={baseRadar} />
      <ChatPathTriangle nome={leitura.nome} />
      {calendario && calendario.length > 0 && (
        <ReadingTopicCard className="nm-calendario-card" eyebrow="Os dias possíveis do parto" subtitle={janela ? `${diasFavoraveis} de ${datas.length} dias favoráveis · não confirma a data de nascimento` : "Como este nome fica em cada dia"}>
          <CalendarioDiasNome comAjuda dias={calendario} dataPrevista={mapa.data ?? undefined} diaSelecionado={diaAtivo} />
        </ReadingTopicCard>
      )}

      {leituraBase && complemento && (
        <ReadingTopicCard eyebrow="Leitura complementar" title="Qualidades e pontos de atenção"
          subtitle={mapa.modoJanela ? 'Os débitos usam o cenário da data prevista, não o dia selecionado na simulação.' : undefined}>
          <dl className="space-y-3 text-sm">
            <div>
              <dt className="font-semibold text-[#f2ca50]">Lições cármicas · qualidades para cultivar</dt>
              <dd>{leituraBase.licoesCarmicas.length
                ? leituraBase.licoesCarmicas.map(l => QUALIDADE_LICAO_BEBE[l.numero] ?? String(l.numero)).join('; ')
                : 'Todos os números de 1 a 9 aparecem nas letras do nome.'}</dd>
              {explicacaoLicao9 && <dd className="mt-1">{explicacaoLicao9}</dd>}
            </div>
            <div>
              <dt className="font-semibold text-[#f2ca50]">Tendências ocultas</dt>
              <dd>{complemento.tendencias}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#f2ca50]">Débitos cármicos</dt>
              <dd>{complemento.debitos}</dd>
            </div>
            <div>
              <dt className="font-semibold text-[#f2ca50]">Bloqueios no Triângulo da Vida</dt>
              <dd>{bloqueiosVida?.length
                ? `${bloqueiosVida.join(', ')}. São sequências repetidas no cálculo do nome: pontos de atenção na leitura simbólica, não uma sentença sobre a criança.`
                : 'Não foram encontradas sequências de bloqueio no Triângulo da Vida.'}</dd>
            </div>
          </dl>
        </ReadingTopicCard>
      )}

      {leitura.arcano && (
        <ReadingTopicCard
          eyebrow="Arcano regente · ponta do Triângulo da Vida"
          subtitle={mapa.modoJanela ? "Comparações com Destino e Missão usam a data prevista" : undefined}
          title={`${leitura.arcano.numero} · ${leitura.arcano.nome}`}
        >
          {comparacao?.arcano && <Comparado>{comparacao.arcano}</Comparado>}
          <p className="text-sm font-semibold text-[#f2ca50]">No campo das emoções · {leitura.arcano.tema}</p>
          <p className="nm-card-text text-gray-300">{leitura.arcano.ladoEmocional}</p>
          <p className="nm-card-text text-gray-300">O que observar com carinho: {leitura.arcano.observar}</p>
          <p className="nm-card-text text-gray-300">Como acolher: {leitura.arcano.comoAcolher}</p>
          <ul className="flex flex-col gap-2">
            {leitura.arcano.conexoes.map((c) => (
              <li key={c.chave} className={`rounded-2xl p-3 ${c.repete ? 'bg-[#bea5ff]/10' : 'bg-[#141414]'}`}>
                <p className="text-sm font-semibold text-[#e5e2e1]">{c.titulo}</p>
                <p className="nm-caption text-[#e5e2e1]/70">{c.texto}</p>
              </li>
            ))}
          </ul>
          <LinkComoCalculamos />
        </ReadingTopicCard>
      )}

      <ReadingTopicCard
        eyebrow={`Arquétipo do bebê · Expressão ${leitura.arquetipo.expressao}`}
        title={leitura.arquetipo.nome}
      >
        {comparacao && <Comparado>{comparacao.arquetipo}</Comparado>}
        <p className="nm-card-text text-gray-300">{leitura.arquetipo.temperamento}</p>
        <p className="nm-card-text text-gray-300">Como apoiar: {leitura.arquetipo.comoApoiar}</p>
      </ReadingTopicCard>

      <ReadingTopicCard
        eyebrow="Cores do nome"
        title={`As cores de ${chamadoDe}`}
        subtitle="Inspiração para o quarto, o enxoval e as lembranças"
      >
        {comparacao && <Comparado>{comparacao.cores}</Comparado>}
        {registrado ? (
          <>
            <p className="nm-caption text-gray-300">Nome de registro · {registrado.leitura.nome}</p>
            <ListaCores cores={registrado.leitura.cores} />
            <p className="nm-caption text-gray-300">{rotulo === 'Nome testado por você' ? 'Nome testado' : 'Nome harmonizado'} · {leitura.nome}</p>
            <ListaCores cores={leitura.cores} />
          </>
        ) : <ListaCores cores={leitura.cores} />}
        <LinkComoCalculamos />
      </ReadingTopicCard>

      {leitura.convivencia && (
        <ReadingTopicCard
          eyebrow="Convivência em família · à parte da estrela"
          subtitle={mapa.modoJanela ? "As comparações com a data usam o cenário previsto" : undefined}
          title={`Vocês e ${chamadoDe}`}
          className="!bg-[#bea5ff]/10 !border-[#bea5ff]/40"
        >
          <div className="flex flex-wrap gap-1.5">
            {leitura.convivencia.numeros.map((x) => (
              <Chip key={x}>{x}</Chip>
            ))}
          </div>
          {comparacao && <Comparado>{comparacao.convivencia}</Comparado>}
          <p className="nm-card-text text-gray-300">{leitura.convivencia.texto}</p>
          <p className="nm-card-text text-gray-300">{leitura.convivencia.dica}</p>
        </ReadingTopicCard>
      )}
    </>
  );
}

export function ChatBabyMapIntro() {
  return (
    <ReadingTopicCard eyebrow="Mapa do bebê" title="Por onde começamos">
      <p className="nm-card-text text-gray-300">
        Começamos pelos nomes de nascimento de quem vai cuidar do bebê. O painel mostra a Expressão
        e a Motivação de cada pessoa e, quando vocês informarem a data, o Destino do bebê.
      </p>
    </ReadingTopicCard>
  );
}

export interface ChatBabyMapPanelProps {
  mapa: MapaBebe;
  selecionado?: NomeBebeSelecionado | null;
}

export function ChatBabyMapPanel({ mapa, selecionado = null }: ChatBabyMapPanelProps) {
  const nomeSemLeitura = mapa.nomeParaTriangulo || mapa.nomeRegistrado;
  return (
    <div className="flex flex-col gap-4" data-nm-baby-map="true">
      {selecionado && <NomeSelecionadoBebe key={selecionado.leitura.nome} selecionado={selecionado} mapa={mapa} />}
      {!selecionado && nomeSemLeitura && <ChatPathTriangle nome={nomeSemLeitura} />}
      {(mapa.situacaoRotulo || mapa.data || mapa.sexoRotulo || mapa.nomeRegistrado) && (
        <ReadingTopicCard eyebrow={mapa.origem === 'salva' ? "Dados usados" : "Mapa do bebê"} subtitle={mapa.origem === 'salva' ? undefined : "Atualiza a cada resposta da conversa"}>
          <div className="flex flex-col gap-2.5">
            {mapa.situacaoRotulo && <Linha rotulo="Situação" valor={mapa.situacaoRotulo} />}
            {mapa.data && mapa.dataRotulo && <Linha rotulo={mapa.dataRotulo} valor={mapa.data} />}
            {mapa.sexoRotulo && <Linha rotulo="Sexo" valor={mapa.sexoRotulo} />}
            {mapa.nomeRegistrado && <Linha rotulo="Nome registrado" valor={mapa.nomeRegistrado} />}
          </div>
        </ReadingTopicCard>
      )}

      {mapa.destino && (
        <ReadingTopicCard
          eyebrow={mapa.modoJanela ? "Destino · cenário da data prevista" : "Destino do bebê"}
          title={mapa.destino.titulo}
          count={mapa.destino.numero}
          subtitle={mapa.modoJanela ? "Leitura da data prevista; o dia real pode mudar esse número" : "Vem da data de nascimento e não muda com o nome"}
        >
          <p className="nm-card-text text-gray-300">{mapa.destino.resumo}</p>
          {mapa.modoJanela && mapa.destinosJanela && mapa.janelaDias ? (
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.1em] text-[#e5e2e1]/55">
                Nos {mapa.janelaDias} dias possíveis do parto
              </p>
              <div className="flex flex-wrap gap-1.5">
                {mapa.destinosJanela.map((d) => (
                  <Chip key={d.numero}>
                    Destino {d.numero} · {d.dias} {d.dias === 1 ? 'dia' : 'dias'}
                  </Chip>
                ))}
              </div>
              <p className="nm-caption text-[#e5e2e1]/60">
                Como a data ainda pode mudar, cada nome é testado em todos esses dias.
              </p>
            </div>
          ) : null}
          {mapa.expressoesQueCombinam.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.1em] text-[#e5e2e1]/55">
                Expressões que combinam com o Destino {mapa.destino.numero}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {mapa.expressoesQueCombinam.map((n) => (
                  <span
                    key={n}
                    className="inline-flex h-8 min-w-8 items-center justify-center rounded-full bg-emerald-500/10 border border-emerald-400/40 px-2 font-cinzel font-bold text-emerald-300"
                  >
                    {n}
                  </span>
                ))}
              </div>
              <p className="nm-caption text-[#e5e2e1]/60">
                O sistema procura nomes cuja Expressão fique em ressonância com esse caminho.
              </p>
            </div>
          )}
        </ReadingTopicCard>
      )}

      {mapa.pais.length > 0 && (
        <ReadingTopicCard eyebrow="Quem vai cuidar" subtitle="Números do nome de nascimento de cada um">
          <div className="flex flex-col gap-3">
            {mapa.pais.map((p) => (
              <div key={p.papel} className="space-y-0.5">
                <p className="text-sm font-semibold text-[#f2ca50]">
                  {p.papel} · {p.nome}
                </p>
                <p className="text-sm text-[#e5e2e1]/85">
                  Expressão {p.expressao} · Motivação {p.motivacao}
                </p>
                {p.sintonia && (
                  <p className={`text-xs ${SINTONIA[p.sintonia].cor}`}>{SINTONIA[p.sintonia].rotulo}</p>
                )}
              </div>
            ))}
          </div>
        </ReadingTopicCard>
      )}

      {mapa.sobrenomes.length > 0 && (
        <ReadingTopicCard eyebrow="Sobrenomes da família" subtitle="Base para as sugestões. Nomes digitados usam a grafia informada.">
          <div className="flex flex-col gap-2">
            {mapa.sobrenomes.map((s) => (
              <div key={s.sobrenome} className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-semibold text-[#e5e2e1]">{s.sobrenome}</span>
                <span className="text-xs text-[#e5e2e1]/70">
                  {s.expressao > 0 ? `Expressão ${s.expressao}` : ''}
                  {s.sequencias.length > 0 ? (
                    <span className="text-amber-300"> · traz a sequência {s.sequencias.join(', ')}</span>
                  ) : (
                    <span className="text-emerald-400"> · sem sequência</span>
                  )}
                </span>
              </div>
            ))}
          </div>
          {mapa.sobrenomesSequencia.length > 0 && (
            <div className="rounded-2xl bg-amber-400/[0.07] p-3 space-y-1.5">
              <p className="text-sm text-amber-200 leading-relaxed">
                A sequência {mapa.sobrenomesSequencia.join(', ')} já vem do sobrenome e aparece em qualquer primeiro
                nome. Como nenhuma sugestão pode ter bloqueio, o sistema sugere nomes com os outros sobrenomes.
              </p>
              {mapa.combinacoesLivres.length > 0 && (
                <p className="nm-caption text-[#e5e2e1]/70">
                  Livre de sequência: {mapa.combinacoesLivres.join(' · ')}.
                </p>
              )}
            </div>
          )}
        </ReadingTopicCard>
      )}

      {(mapa.estilos.length > 0 || mapa.nomesPensados.length > 0) && (
        <ReadingTopicCard eyebrow="Preferências">
          {mapa.estilos.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.1em] text-[#e5e2e1]/55">Estilo</p>
              <div className="flex flex-wrap gap-1.5">
                {mapa.estilos.map((e) => (
                  <Chip key={e}>{e}</Chip>
                ))}
              </div>
            </div>
          )}
          {mapa.nomesPensados.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs uppercase tracking-[0.1em] text-[#e5e2e1]/55">Nomes que vocês pensaram</p>
              <div className="flex flex-wrap gap-1.5">
                {mapa.nomesPensados.map((n) => (
                  <Chip key={n}>{n}</Chip>
                ))}
              </div>
            </div>
          )}
        </ReadingTopicCard>
      )}
    </div>
  );
}

export default ChatBabyMapPanel;
