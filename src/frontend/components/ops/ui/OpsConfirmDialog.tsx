import React from 'react';
import { Modal } from '../../ui/Modal';

export interface OpsConfirmDialogProps {
  open: boolean;
  title: string;
  effect: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'default';
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Modal de confirmação operacional explicando o efeito da ação antes de confirmar. */
export function OpsConfirmDialog({
  open,
  title,
  effect,
  confirmLabel,
  cancelLabel = 'Cancelar',
  tone = 'default',
  busy = false,
  onConfirm,
  onCancel,
}: OpsConfirmDialogProps) {
  return (
    <Modal open={open} onClose={onCancel} title={title} closeDisabled={busy}>
      <div className="space-y-6">
        <p className="text-sm leading-relaxed text-[#e5e2e1]/85">{effect}</p>
        <div className="flex flex-wrap justify-end gap-3">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="min-h-11 rounded-full bg-white/5 px-5 text-sm font-medium text-[#e5e2e1] transition-colors hover:bg-white/10 disabled:opacity-40"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`min-h-11 rounded-full px-5 text-sm font-medium transition-colors disabled:opacity-40 ${
              tone === 'danger'
                ? 'bg-red-500/20 text-red-200 hover:bg-red-500/30'
                : 'bg-[#D4AF37] text-[#1A1A1A] hover:bg-[#f2ca50]'
            }`}
          >
            {busy ? 'Processando…' : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

export default OpsConfirmDialog;
