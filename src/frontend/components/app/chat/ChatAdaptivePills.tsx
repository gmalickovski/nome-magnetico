import React, { useMemo, useState } from 'react';
import { Pill } from '../../ui/Pill.js';
import { Button } from '../../ui/Button.js';
import { ChatBackButton } from './ChatBackButton.js';
import { canToggleChatChoice, toggleChatChoice } from './chat-interaction-pending.js';

export interface AdaptivePillOption {
  id: string;
  label: string;
}

export interface ChatAdaptivePillsProps {
  mode: 'single' | 'multi';
  options: AdaptivePillOption[];
  initialChoice?: { ids: string[]; text?: string };
  maxSelect?: number;
  minSelect?: number;
  allowOther?: boolean;
  otherMaxLength?: number;
  caption?: string;
  disabled?: boolean;
  onSubmitSingle: (optionId: string, label: string, otherText?: string) => void;
  onSubmitMulti: (ordered: AdaptivePillOption[], otherText?: string) => void;
  onToggleTrack?: (optionId: string, selected: boolean) => void;
  onLimitReached?: () => void;
  /** DEV-324: volta uma pergunta (círculo só com ícone, primeiro item da linha). */
  onBack?: () => void;
  /** Texto do campo livre ("Outro"). */
  otherPlaceholder?: string;
}

export function ChatAdaptivePills({
  mode,
  options,
  initialChoice,
  maxSelect,
  minSelect = 1,
  allowOther = false,
  otherMaxLength = 60,
  caption,
  disabled = false,
  onSubmitSingle,
  onSubmitMulti,
  onToggleTrack,
  onLimitReached,
  onBack,
  otherPlaceholder = 'Como te chamam?',
}: ChatAdaptivePillsProps) {
  const [selectedOrder, setSelectedOrder] = useState<string[]>(() =>
    [...new Set(initialChoice?.ids ?? [])]
      .filter((id) => options.some((option) => option.id === id))
      .reduce<string[]>((current, id) => toggleChatChoice(current, id, maxSelect), [])
  );
  const [otherActive, setOtherActive] = useState(Boolean(initialChoice?.text && allowOther));
  const [otherText, setOtherText] = useState(initialChoice?.text ?? '');
  const [otherId, setOtherId] = useState(initialChoice?.ids[0] ?? 'nome_outro');

  const atLimit = mode === 'multi' && maxSelect != null && selectedOrder.length >= maxSelect;

  const toggle = (id: string) => {
    if (disabled) return;
    if (mode === 'single') {
      const opt = options.find((o) => o.id === id);
      if (!opt) return;
      if (id === 'nome_outro' || id.endsWith('_outro')) {
        setOtherId(id);
        setOtherActive(true);
        return;
      }
      onSubmitSingle(id, opt.label);
      return;
    }

    const next = toggleChatChoice(selectedOrder, id, maxSelect);
    if (next === selectedOrder) { onLimitReached?.(); return; }
    for (const removed of selectedOrder.filter((choice) => !next.includes(choice))) {
      onToggleTrack?.(removed, false);
    }
    if (next.includes(id)) onToggleTrack?.(id, true);
    setSelectedOrder(next);
  };

  const selectedOptions = useMemo(
    () =>
      selectedOrder
        .map((id) => options.find((o) => o.id === id))
        .filter(Boolean) as AdaptivePillOption[],
    [options, selectedOrder]
  );

  const canContinueMulti =
    selectedOptions.length >= minSelect ||
    (allowOther && otherActive && otherText.trim().length > 0);

  const pillLabel = (opt: AdaptivePillOption) => {
    if (mode !== 'multi') return opt.label;
    const idx = selectedOrder.indexOf(opt.id);
    if (idx === -1) return opt.label;
    return `${idx + 1} ${opt.label}`;
  };

  const showCheck = mode === 'multi';

  if (mode === 'single' && otherActive && allowOther) {
    return (
      <div className="mt-3 flex flex-col gap-3 w-full">
        <div className="flex items-center gap-2 w-full">
          <ChatBackButton
            onClick={() => {
              setOtherActive(false);
              setOtherText('');
            }}
            disabled={disabled}
            label="Voltar às opções"
          />
        </div>
        <input
          type="text"
          maxLength={otherMaxLength}
          value={otherText}
          disabled={disabled}
          onChange={(e) => setOtherText(e.target.value.slice(0, otherMaxLength))}
          placeholder={otherPlaceholder}
          className="w-full rounded-2xl bg-[#1C1C1C] border border-[#D4AF37]/40 px-4 py-3 text-chat-ink text-sm focus:outline-none focus:border-[#D4AF37]"
        />
        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={disabled || otherText.trim().length < 1}
          className="w-full !rounded-full"
          onClick={() => onSubmitSingle(otherId, otherText.trim(), otherText.trim())}
        >
          Continuar
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-3 flex flex-col gap-3 w-full">
      {caption && <p className="nm-caption text-chat-muted">{caption}</p>}

      <div className="flex flex-wrap gap-2 items-center w-full">
        {onBack && <ChatBackButton onClick={onBack} disabled={disabled} />}
        <div className="contents" role="group">
        {options.map((opt) => {
          const selected = selectedOrder.includes(opt.id);
          const dimmed = mode === 'multi' && !canToggleChatChoice(selectedOrder, opt.id, maxSelect);
          return (
            <Pill
              key={opt.id}
              label={showCheck && selected ? `✓ ${pillLabel(opt)}` : pillLabel(opt)}
              size="lg"
              selected={selected}
              disabled={disabled || dimmed}
              onClick={() => toggle(opt.id)}
              className={dimmed ? '!opacity-40' : ''}
            />
          );
        })}
        </div>
      </div>

      {atLimit && options.some((option) => !canToggleChatChoice(selectedOrder, option.id, maxSelect)) && (
        <p role="status" className="nm-caption text-chat-muted">
          Limite de {maxSelect} opções atingido. Desmarque uma para trocar.
        </p>
      )}

      {mode === 'multi' && (
        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={disabled || !canContinueMulti}
          className={`w-full !rounded-full transition-opacity ${
            canContinueMulti ? '' : '!opacity-30 !border-[#D4AF37]/30'
          }`}
          onClick={() =>
            onSubmitMulti(
              selectedOptions,
              allowOther && otherText.trim() ? otherText.trim() : undefined
            )
          }
        >
          Continuar ({selectedOptions.length})
        </Button>
      )}
    </div>
  );
}

export default ChatAdaptivePills;
