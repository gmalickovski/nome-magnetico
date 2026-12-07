import React, { useRef, useState } from 'react';
import { TurnstileWidget } from '../landing/TurnstileWidget';
import { Button } from '../ui/Button';
import { ToastContainer, useToast } from '../ui/Toast';

const TURNSTILE_SITE_KEY = import.meta.env.PUBLIC_TURNSTILE_SITE_KEY ?? '';

const SUBJECT_OPTIONS = [
  'Pagamento, reembolso ou acesso',
  'Dúvida sobre os planos',
  'Como funciona a numerologia',
  'Informações gerais',
  'Parceria ou imprensa',
  'Outros',
];

interface PublicContactFormProps {
  /** E-mail da conta quando há sessão: o servidor usa a conta, não o que for digitado (DEV-366). */
  loggedInEmail?: string | null;
}

export function PublicContactForm({ loggedInEmail = null }: PublicContactFormProps) {
  const isLoggedIn = Boolean(loggedInEmail);
  const [form, setForm] = useState({ nome: '', email: '', assunto: '', mensagem: '' });
  const submitting = useRef(false);
  const website = useRef<HTMLInputElement>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [challengeAttempt, setChallengeAttempt] = useState(0);
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);
  const [ticketNumber, setTicketNumber] = useState<string | null>(null);
  const { toasts, addToast, removeToast } = useToast();

  const isValid =
    (isLoggedIn || (form.nome.trim() !== '' && form.email.trim() !== '')) &&
    form.assunto !== '' &&
    form.mensagem.trim().length >= 10;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValid || submitting.current) return;

    submitting.current = true;
    setLoading(true);
    try {
      const res = await fetch('/api/support/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(isLoggedIn ? {} : { nome: form.nome.trim(), email: form.email.trim() }),
          assunto: form.assunto,
          mensagem: form.mensagem.trim(),
          website: website.current?.value ?? '',
          turnstile_token: turnstileToken || undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        setTicketNumber(typeof data.ticketNumber === 'string' && data.ticketNumber ? data.ticketNumber : null);
        setSent(true);
      } else {
        const data = await res.json().catch(() => ({}));
        addToast(data.error ?? 'Erro ao enviar. Tente novamente.', 'error');
      }
    } catch {
      addToast('Erro de conexão. Tente novamente.', 'error');
    } finally {
      setTurnstileToken('');
      setChallengeAttempt((attempt) => attempt + 1);
      submitting.current = false;
      setLoading(false);
    }
  }

  if (sent) {
    return (
      <div className="bg-white/5 border border-emerald-500/30 rounded-2xl p-10 text-center">
        <div className="text-5xl mb-4">✅</div>
        <h3 className="font-cinzel text-2xl font-bold text-white mb-3">Dúvida enviada!</h3>
        {ticketNumber && (
          <p className="text-[#D4AF37] font-medium mb-3">Seu chamado é {ticketNumber}.</p>
        )}
        <p className="text-gray-400 max-w-sm mx-auto">
          {isLoggedIn
            ? 'Recebemos sua mensagem e responderemos em até 24 horas úteis no e-mail da sua conta.'
            : 'Recebemos sua mensagem e responderemos em até 24 horas úteis no email informado.'}
        </p>
        {isLoggedIn && (
          <a href="/app/suporte" className="mt-4 inline-block text-sm text-[#D4AF37] hover:underline">
            Acompanhar em Meus chamados
          </a>
        )}
        <button
          onClick={() => {
            setSent(false);
            setTicketNumber(null);
            setForm({ nome: '', email: '', assunto: '', mensagem: '' });
          }}
          className="mt-8 text-sm text-[#D4AF37] hover:underline"
        >
          Enviar outra dúvida
        </button>
      </div>
    );
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="space-y-5">
        {isLoggedIn ? (
          <div className="rounded-xl bg-[#D4AF37]/10 px-4 py-3 text-sm text-gray-300 leading-relaxed">
            Você está conectado como <strong className="text-gray-100">{loggedInEmail}</strong>. O chamado fica
            registrado na sua conta e a resposta vai para esse e-mail. Você também pode acompanhar em{' '}
            <a href="/app/suporte" className="text-[#D4AF37] hover:underline">Meus chamados</a>.
          </div>
        ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div>
            <label className="block text-sm font-medium text-[#D4AF37] mb-2">
              Nome <span className="text-red-400">*</span>
            </label>
            <input
              type="text"
              value={form.nome}
              onChange={e => setForm(prev => ({ ...prev, nome: e.target.value }))}
              placeholder="Seu nome completo"
              className="w-full bg-[#111111] border border-gray-700 rounded-xl px-4 py-3 text-gray-200 text-sm
                focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50 focus:border-transparent
                placeholder-gray-600 transition-colors hover:border-gray-600"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#D4AF37] mb-2">
              Email <span className="text-red-400">*</span>
            </label>
            <input
              type="email"
              value={form.email}
              onChange={e => setForm(prev => ({ ...prev, email: e.target.value }))}
              placeholder="seu@email.com"
              className="w-full bg-[#111111] border border-gray-700 rounded-xl px-4 py-3 text-gray-200 text-sm
                focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50 focus:border-transparent
                placeholder-gray-600 transition-colors hover:border-gray-600"
            />
          </div>
        </div>
        )}

        <div>
          <label className="block text-sm font-medium text-[#D4AF37] mb-2">
            Assunto <span className="text-red-400">*</span>
          </label>
          <div className="relative">
            <select
              title="Selecione o assunto"
              value={form.assunto}
              onChange={e => setForm(prev => ({ ...prev, assunto: e.target.value }))}
              className="w-full appearance-none bg-[#111111] border border-gray-700 rounded-xl pl-4 pr-10 py-3 text-sm text-gray-200
                focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50 focus:border-transparent
                transition-colors hover:border-gray-600"
              style={{
                backgroundImage: `url("data:image/svg+xml;charset=UTF-8,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23a0a0a0' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3e%3cpolyline points='6 9 12 15 18 9'%3e%3c/polyline%3e%3c/svg%3e")`,
                backgroundRepeat: 'no-repeat',
                backgroundPosition: 'right 1rem center',
                backgroundSize: '1em',
              }}
            >
              <option value="" disabled>Selecione um assunto</option>
              {SUBJECT_OPTIONS.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-[#D4AF37] mb-2">
            Mensagem <span className="text-red-400">*</span>
          </label>
          <textarea
            value={form.mensagem}
            onChange={e => setForm(prev => ({ ...prev, mensagem: e.target.value }))}
            placeholder="Como podemos ajudar? Descreva sua dúvida com detalhes..."
            rows={5}
            className="w-full bg-[#111111] border border-gray-700 rounded-xl px-4 py-3 text-gray-200 text-sm resize-none
              focus:outline-none focus:ring-2 focus:ring-[#D4AF37]/50 focus:border-transparent
              placeholder-gray-600 transition-colors hover:border-gray-600"
          />
          {form.mensagem.length > 0 && form.mensagem.length < 10 && (
            <p className="text-xs text-red-400 mt-1">Mínimo de 10 caracteres</p>
          )}
        </div>

        <div className="absolute left-[-9999px] top-auto h-0 w-0 overflow-hidden" aria-hidden="true">
          <label>Website <input ref={website} name="website" type="text" tabIndex={-1} autoComplete="off" /></label>
        </div>
        {TURNSTILE_SITE_KEY && (
          <TurnstileWidget key={challengeAttempt} siteKey={TURNSTILE_SITE_KEY} onToken={setTurnstileToken} />
        )}

        <Button
          type="submit"
          loading={loading}
          disabled={!isValid || loading}
          className={`w-full py-3 ${!isValid ? 'opacity-50 cursor-not-allowed grayscale' : ''}`}
        >
          {loading ? 'Enviando...' : 'Enviar Dúvida'}
        </Button>
      </form>

      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </>
  );
}
