import React from 'react';
import * as Sentry from '@sentry/astro';
import type { CaminhoChat, FluxoFront } from '../../lib/report-front-error.js';

interface Props {
  fluxo: FluxoFront;
  caminho?: CaminhoChat | null;
  /** Texto curto de onde quebrou, só para o Sentry (ex.: `NomeSocialChat`). */
  ilha: string;
  /** Tela menor para painéis dentro de outra ilha. */
  compacto?: boolean;
  children: React.ReactNode;
}

interface State {
  quebrou: boolean;
}

/**
 * Error boundary das ilhas principais (DEV-380). Sem ele, um erro de render some com a ilha
 * e a pessoa fica com a tela vazia. Mostra mensagem amigável com botão de recarregar e avisa
 * o Sentry com a tag do fluxo.
 */
export class FluxoErrorBoundary extends React.Component<Props, State> {
  state: State = { quebrou: false };

  static getDerivedStateFromError(): State {
    return { quebrou: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    try {
      Sentry.withScope((scope) => {
        scope.setTag('fluxo', this.props.fluxo);
        scope.setTag('etapa', 'render');
        scope.setTag('ilha', this.props.ilha);
        if (this.props.caminho) scope.setTag('caminho', this.props.caminho);
        // Só o nome dos componentes; o stack de props/valores fica de fora.
        scope.setExtra('component_stack', (info.componentStack ?? '').slice(0, 800));
        Sentry.captureException(error);
      });
    } catch {
      // Reportar nunca pode quebrar a tela de erro.
    }
  }

  private recarregar = () => {
    window.location.reload();
  };

  render(): React.ReactNode {
    if (!this.state.quebrou) return this.props.children;
    return (
      <div
        role="alert"
        className={`flex flex-col items-center justify-center gap-4 rounded-2xl bg-[#1c1b1b] text-center text-[#e5e2e1] ${
          this.props.compacto ? 'p-6' : 'mx-auto my-12 max-w-md p-8'
        }`}
      >
        <p className="font-cinzel text-lg tracking-wide text-[#f2ca50]">Algo saiu do lugar por aqui</p>
        <p className="text-sm font-light text-[#e5e2e1]/80">
          Não foi possível mostrar esta parte agora. Recarregue a página para continuar; o que você já fez fica guardado.
        </p>
        <button
          type="button"
          onClick={this.recarregar}
          className="min-h-11 rounded-full bg-[#D4AF37] px-6 py-2 text-sm font-semibold text-[#131313] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#bea5ff]"
        >
          Recarregar
        </button>
      </div>
    );
  }
}

export default FluxoErrorBoundary;
