import React from 'react';
import ReadingTopicCard from './ReadingTopicCard.js';
import type { LeituraNomeBebe, MapaBebe } from '../../../../shared/interactive-engine/ramos/bebe-mapa.js';
import type { DiaNome } from '../../../../shared/nome-bebe/calendario.js';
import { CalendarioDiasNome } from '../../shared/chat-ui/CalendarioDiasNome.js';
import type { CorNome } from '../../../../shared/nome-bebe/cores-nome.js';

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

/** Leitura do nome escolhido, na mesma ordem do manual: estrela, dias, arcano, arquétipo e família. */
function NomeSelecionadoBebe({ selecionado }: { selecionado: NomeBebeSelecionado }) {
  const { leitura, nota, calendario, registrado, rotulo = 'Nome escolhido' } = selecionado;
  // No bebê registrado, arcano, arquétipo, cores e família leem o nome do registro, como no manual.
  const essencia = registrado?.leitura ?? leitura;
  return (
    <>
      <ReadingTopicCard eyebrow={rotulo} title={leitura.nome} subtitle={`Nota ${nota} · os cinco números da estrela`}>
        <ul className="grid grid-cols-5 gap-1.5">
          {leitura.numeros.map((n) => (
            <li key={n.rotulo} className="flex min-w-0 flex-col items-center gap-0.5 rounded-xl bg-[#141414] px-1 py-2">
              <span className="font-cinzel text-lg font-bold text-[#f2ca50]">{n.numero}</span>
              <span className="text-[10px] text-[#e5e2e1]/70">{n.rotulo}</span>
            </li>
          ))}
        </ul>
      </ReadingTopicCard>

      {registrado && (
        <ReadingTopicCard
          eyebrow="O que muda"
          title="Do registrado ao harmonizado"
          subtitle="O registro e o Destino continuam os mesmos"
        >
          <p className="text-sm text-[#e5e2e1]/70">
            {registrado.leitura.nome} → <span className="font-semibold text-[#f2ca50]">{leitura.nome}</span>
          </p>
          <div className="flex flex-col gap-2">
            <Linha rotulo="Nota" valor={`${registrado.nota} → ${nota}`} />
            {leitura.numeros
              .filter((n) => n.rotulo !== 'Destino')
              .map((n) => (
                <Linha
                  key={n.rotulo}
                  rotulo={n.rotulo}
                  valor={`${registrado.leitura.numeros.find((x) => x.rotulo === n.rotulo)?.numero ?? '–'} → ${n.numero}`}
                />
              ))}
          </div>
        </ReadingTopicCard>
      )}

      {calendario && calendario.length > 0 && (
        <ReadingTopicCard eyebrow="Os dias possíveis do parto" subtitle="Como este nome fica em cada dia">
          <CalendarioDiasNome dias={calendario} />
        </ReadingTopicCard>
      )}

      {essencia.arcano && (
        <ReadingTopicCard
          eyebrow="Arcano regente · ponta do Triângulo da Vida"
          title={`${essencia.arcano.numero} · ${essencia.arcano.nome}`}
        >
          <p className="text-sm font-semibold text-[#f2ca50]">No campo das emoções · {essencia.arcano.tema}</p>
          <p className="nm-card-text text-gray-300">{essencia.arcano.ladoEmocional}</p>
          <p className="nm-card-text text-gray-300">O que observar com carinho: {essencia.arcano.observar}</p>
          <p className="nm-card-text text-gray-300">Como acolher: {essencia.arcano.comoAcolher}</p>
          <ul className="flex flex-col gap-2">
            {essencia.arcano.conexoes.map((c) => (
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
        eyebrow={`Arquétipo do bebê · Expressão ${essencia.arquetipo.expressao}`}
        title={essencia.arquetipo.nome}
      >
        <p className="nm-card-text text-gray-300">{essencia.arquetipo.temperamento}</p>
        <p className="nm-card-text text-gray-300">Como apoiar: {essencia.arquetipo.comoApoiar}</p>
      </ReadingTopicCard>

      <ReadingTopicCard
        eyebrow="Cores do nome"
        title={`As cores de ${essencia.primeiroNome}`}
        subtitle="Inspiração para o quarto, o enxoval e as lembranças"
      >
        <ListaCores cores={essencia.cores} />
        <LinkComoCalculamos />
      </ReadingTopicCard>

      {essencia.convivencia && (
        <ReadingTopicCard
          eyebrow="Convivência em família · à parte da estrela"
          title={`Vocês e ${essencia.primeiroNome}`}
          className="!bg-[#bea5ff]/10 !border-[#bea5ff]/40"
        >
          <div className="flex flex-wrap gap-1.5">
            {essencia.convivencia.numeros.map((x) => (
              <Chip key={x}>{x}</Chip>
            ))}
          </div>
          <p className="nm-card-text text-gray-300">{essencia.convivencia.texto}</p>
          <p className="nm-card-text text-gray-300">{essencia.convivencia.dica}</p>
        </ReadingTopicCard>
      )}
    </>
  );
}

export interface ChatBabyMapPanelProps {
  mapa: MapaBebe;
  selecionado?: NomeBebeSelecionado | null;
}

export function ChatBabyMapPanel({ mapa, selecionado = null }: ChatBabyMapPanelProps) {
  return (
    <div className="flex flex-col gap-4" data-nm-baby-map="true">
      {selecionado && <NomeSelecionadoBebe selecionado={selecionado} />}
      {(mapa.situacaoRotulo || mapa.data || mapa.sexoRotulo || mapa.nomeRegistrado) && (
        <ReadingTopicCard eyebrow="Mapa do bebê" subtitle="Atualiza a cada resposta da conversa">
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
          eyebrow="Destino do bebê"
          title={mapa.destino.titulo}
          count={mapa.destino.numero}
          subtitle="Vem da data de nascimento e não muda com o nome"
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
        <ReadingTopicCard eyebrow="Sobrenomes da família" subtitle="Eles vão em todos os nomes testados">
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
