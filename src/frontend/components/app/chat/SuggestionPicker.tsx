import React, { useEffect, useRef, useState } from 'react';
import { rotuloTecnicaProxima } from '../../../../shared/tecnica-nome-artistico';
import type { CandidateSuggestion } from './chat-types.js';
import { Pill } from '../../ui/Pill.js';
import { toggleSelection } from './selection.js';
import {
  ChatSuggestionCard,
  ChatSuggestionSectionHeader,
} from '../../shared/chat-ui/ChatSuggestionCard.js';
import { mapCandidateToHarmonySuggestion } from './harmony-suggestion-mapper.js';
import { ChatBackButton } from './ChatBackButton.js';
import { rolarNoPainel } from './rolar-no-painel.js';
import { dividirPorSecao, temSecoesArtisticas } from './artistic-suggestions-client.js';
import { CalendarioDiasNome } from '../../shared/chat-ui/CalendarioDiasNome.js';

export interface SuggestionPickerProps {
  suggestions: CandidateSuggestion[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onRegenerate: () => void;
  isRegenerating?: boolean;
  regenerateNotice?: string | null;
  canRegenerate?: boolean;
  extraActionSlot?: React.ReactNode;
  extraNoticeSlot?: React.ReactNode;
  /** DEV-317: área "Teste um nome seu" (texto, campo e avisos). Fica sempre no fim, depois do "Gerar mais". */
  manualSlot?: React.ReactNode;
  sexoBebePrevisto?: 'menina' | 'menino' | 'indefinido';
  /** DEV-317: muda quando a análise termina; rola até o início das sugestões. */
  scrollSistemaToken?: number;
  /** DEV-317: card a mostrar inteiro depois de testar um nome. */
  scrollCandidato?: { id: string; n: number } | null;
  /** DEV-324: volta ao palpite. */
  onBack?: () => void;
  /** DEV-326: no caminho do bebê não há palpite; o rótulo do botão é outro. */
  backLabel?: string;
  /** DEV-326: o teste de nome usa o nome de nascimento do usuário; não se aplica ao bebê. */
  semTesteManual?: boolean;
  className?: string;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function SuggestionPicker({
  suggestions,
  selectedId,
  onSelect,
  onRegenerate,
  isRegenerating = false,
  regenerateNotice = null,
  canRegenerate = true,
  extraActionSlot,
  extraNoticeSlot,
  manualSlot,
  sexoBebePrevisto,
  scrollSistemaToken = 0,
  scrollCandidato = null,
  onBack,
  backLabel = 'Voltar ao palpite',
  semTesteManual = false,
  className = '',
}: SuggestionPickerProps) {
  const sistemaRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!scrollSistemaToken) return;
    const id = window.setTimeout(() => {
      // DEV-371: rola só o painel do chat, com respiro abaixo do header.
      rolarNoPainel(sistemaRef.current, { bloco: 'start' });
    }, 120);
    return () => window.clearTimeout(id);
  }, [scrollSistemaToken]);
  const registrado = suggestions.filter((s) => s.grupoBebe === 'seu' && s.origem !== 'manual');
  const sistema = suggestions.filter((s) => s.origem !== 'manual' && s.grupoBebe !== 'seu');
  const manuais = suggestions.filter((s) => s.origem === 'manual');
  const [manuaisAbertos, setManuaisAbertos] = useState(true);
  const [sistemaAberto, setSistemaAberto] = useState(true);
  useEffect(() => {
    if (!scrollCandidato) return;
    setManuaisAbertos(true);
    const id = window.setTimeout(() => {
      rolarNoPainel(document.getElementById(`candidate-${scrollCandidato.id}`), { bloco: 'center' });
    }, 160);
    return () => window.clearTimeout(id);
  }, [scrollCandidato]);
  const totalManuais = useRef(manuais.length);
  useEffect(() => {
    // Nome novo testado: abre a lista para a pessoa ver o card na hora.
    if (manuais.length > totalManuais.current) setManuaisAbertos(true);
    totalManuais.current = manuais.length;
  }, [manuais.length]);
  const rootRef = useRef<HTMLDivElement>(null);
  const [stagger, setStagger] = useState(false);
  const [touchPulseId, setTouchPulseId] = useState<string | null>(null);

  useEffect(() => {
    if (prefersReducedMotion()) {
      setStagger(true);
      return;
    }
    setStagger(true);
  }, [suggestions.length]);

  const handleCardClick = (id: string) => {
    setTouchPulseId(id);
    window.setTimeout(() => setTouchPulseId(null), 120);
    const nextSelected = toggleSelection(selectedId, id);
    onSelect(nextSelected);
  };

  // DEV-317: a ordem vem do motor (Principal, Maior nota e depois a ordem de tentativas). Não reordenar.
  const renderCard = (sug: CandidateSuggestion, index: number) => {
    const isCurrentSelected = selectedId === sug.id;
    const touchPulse = touchPulseId === sug.id;
    const card = mapCandidateToHarmonySuggestion(sug);
    const nomeNeutro = (sexoBebePrevisto === 'menina' || sexoBebePrevisto === 'menino')
      && sug.origem === 'gerado' && sug.grupoBebe === 'neutro';
    const destaque = sug.secao && sug.destaque ? `Referência do método: ${sug.destaque}` : sug.destaque;
    const tecnica = sug.secao === 'proximo' ? rotuloTecnicaProxima(sug.tecnica) : undefined;
    return (
      <ChatSuggestionCard
        key={sug.id}
        id={`candidate-${sug.id}`}
        card={card}
        selected={isCurrentSelected}
        touchPulse={touchPulse}
        principal={Boolean(sug.principal)}
        maiorNota={Boolean(sug.maiorNota)}
        origem={sug.origem === 'manual' ? 'manual' : 'gerado'}
        destaque={nomeNeutro ? ['Nome neutro', destaque].filter(Boolean).join(' · ') : destaque}
        rodape={tecnica ? <p className="nm-card-text text-chat-ink">Técnica: {tecnica}</p> : sug.calendario?.length ? <CalendarioDiasNome dias={sug.calendario} /> : undefined}
        stagger={stagger}
        delayIndex={index}
        onSelect={() => handleCardClick(sug.id)}
      />
    );
  };

  const cabecalho = (
    id: string,
    titulo: string,
    total: number,
    aberto: boolean,
    alternar: () => void,
    controla: string,
    cor: string,
  ) => (
    <div className="flex items-center justify-between gap-3">
      <h3 id={id} className={`font-cinzel text-base sm:text-lg font-bold ${cor}`}>
        {titulo}
        {total > 0 && <span className="ml-2 font-inter text-xs font-medium text-chat-muted">({total})</span>}
      </h3>
      {total > 0 && (
        <button
          type="button"
          onClick={alternar}
          aria-expanded={aberto}
          aria-controls={controla}
          aria-label={`${aberto ? 'Esconder' : 'Mostrar'} ${titulo}`}
          title={aberto ? 'Esconder' : 'Mostrar'}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-chat-ink transition-colors duration-300 hover:bg-white/5"
        >
          <svg
            className={`h-5 w-5 transition-transform duration-300 ${aberto ? 'rotate-180' : ''}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            strokeWidth={1.75}
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
          </svg>
        </button>
      )}
    </div>
  );

  return (
    <div ref={rootRef} className={`w-full space-y-4 ${className}`}>
      {registrado.length > 0 && (
        <section aria-labelledby="baby-registered-name-title" className="rounded-2xl bg-[#161616] p-4 sm:p-5 space-y-3">
          <h3 id="baby-registered-name-title" className="font-cinzel text-base font-bold text-gold">Nome registrado</h3>
          {registrado.map((sug, i) => renderCard(sug, i))}
        </section>
      )}
      <section
        ref={sistemaRef}
        data-nm-sugestoes-sistema=""
        aria-labelledby="system-names-title"
        className="scroll-mt-3 rounded-2xl bg-[#161616] p-4 sm:p-5 space-y-4"
      >
        {cabecalho('system-names-title', 'Sugestões do sistema', sistema.length, sistemaAberto, () => setSistemaAberto((v) => !v), 'system-names-list', 'text-gold')}
        {sistemaAberto && (
          <div id="system-names-list" className="w-full min-w-0 flex flex-col gap-3 sm:gap-3.5">
            {sistema.some((s) => s.principal || s.maiorNota) && (
              <p className="text-sm leading-relaxed text-chat-muted">
                <strong className="text-chat-ink">Principal</strong> é a maior nota entre os nomes que seguem suas escolhas no chat.{' '}
                <strong className="text-chat-ink">Maior nota</strong> é a mais alta entre todas as sugestões, mesmo com acento, corte ou fora das suas preferências. Um nome pode receber os dois selos.
              </p>
            )}
            {temSecoesArtisticas(sistema) ? (
              // DEV-321: ramo artístico, duas seções (próximos do nascimento e nomes novos).
              (() => {
                const s = dividirPorSecao(sistema);
                const grupo = (titulo: string, dica: string, itens: typeof sistema, inicio: number) =>
                  itens.length > 0 && (
                    <div className="flex flex-col gap-3 sm:gap-3.5" role="group" aria-label={titulo}>
                      <ChatSuggestionSectionHeader titulo={titulo} count={itens.length} dica={dica} />
                      {itens.map((sug, i) => renderCard(sug, inicio + i))}
                    </div>
                  );
                return (
                  <>
                    {grupo('Nomes artísticos próximos do seu', 'Formas do seu próprio nome, pensadas para o palco.', s.proximos, 0)}
                    {grupo('Nomes totalmente novos', 'Nomes criados para o seu estilo e testados no seu mapa.', s.novos, s.proximos.length)}
                    {s.outros.map((sug, i) => renderCard(sug, s.proximos.length + s.novos.length + i))}
                  </>
                );
              })()
            ) : (
              sistema.map((sug, index) => renderCard(sug, index))
            )}
          </div>
        )}

        {regenerateNotice && (
          <p className="text-xs text-amber-300/90 leading-relaxed px-0.5" role="status">
            {regenerateNotice}
          </p>
        )}

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-start gap-3 pt-1">
          {onBack && (
            <ChatBackButton
              onClick={onBack}
              disabled={isRegenerating}
              label={backLabel}
              className="self-start"
            />
          )}
          <Pill
            label={isRegenerating ? 'Gerando novas opções...' : 'Gerar outras opções'}
            size="lg"
            disabled={isRegenerating || !canRegenerate}
            onClick={onRegenerate}
            className="w-full sm:w-auto shrink-0"
          />
          {extraActionSlot}
        </div>
        {!canRegenerate && sistema.length > 0 && (
          <p className="text-xs text-chat-muted leading-relaxed">Você já viu todas as sugestões desta rodada.</p>
        )}
        {extraNoticeSlot}
      </section>

      {manualSlot && !semTesteManual && (
        <section aria-labelledby="manual-names-title" className="rounded-2xl bg-[#161616] p-4 sm:p-5 space-y-4">
          {cabecalho('manual-names-title', 'Suas sugestões', manuais.length, manuaisAbertos, () => setManuaisAbertos((v) => !v), 'manual-names-list', 'text-gold')}
          {manualSlot}
          {manuais.length > 0 && manuaisAbertos && (
            <div id="manual-names-list" className="w-full min-w-0 flex flex-col gap-3 sm:gap-3.5">
              {[...manuais].reverse().map((sug, index) => renderCard(sug, index))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default SuggestionPicker;
