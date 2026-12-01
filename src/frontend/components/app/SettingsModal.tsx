import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { DateInput } from '../ui/DateInput';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Pill } from '../ui/Pill';
import { supabaseBrowser } from '../../lib/supabase-browser';
import { resetAnalytics } from '../../lib/analytics';

export type ProfileForm = {
  nome: string;
  email: string;
  phone: string;
  birth_name: string;
  birth_date: string;
  gender: string;
  email_verified_at: string | null;
};

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  profile: ProfileForm;
  setProfile: React.Dispatch<React.SetStateAction<ProfileForm>>;
  emailConfirmed: boolean;
  message: string;
  error: string;
  setMessage: (msg: string) => void;
  setError: (err: string) => void;
  loading: boolean;
  setLoading: (l: boolean) => void;
  saveAccount: (e: React.FormEvent) => Promise<void>;
  saveBirthData: (e: React.FormEvent) => Promise<void>;
  isAdmin?: boolean;
  notificationUnreadCount?: number;
  onNotificationsSeen?: () => void;
}

type TabType = 'perfil' | 'assinatura' | 'notificacoes' | 'analise' | 'seguranca' | 'privacidade';

type SubscriptionItem = {
  id: string;
  product_label: string;
  access_label: string;
  is_active: boolean;
  is_trial: boolean;
  ends_at: string;
  days_left: number;
};

type InternalMessage = {
  id: string;
  title: string;
  bodyMarkdown: string;
  createdAt: string;
  dismissedAt: string | null;
};

export function SettingsModal({
  open,
  onClose,
  profile,
  setProfile,
  emailConfirmed,
  message,
  error,
  setMessage,
  setError,
  loading,
  setLoading,
  saveAccount,
  saveBirthData,
  isAdmin,
  notificationUnreadCount = 0,
  onNotificationsSeen,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('notificacoes');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
  const [internalMessages, setInternalMessages] = useState<InternalMessage[]>([]);
  const [subscriptionLoading, setSubscriptionLoading] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [emailSendStatus, setEmailSendStatus] = useState<'idle' | 'sending' | 'sent'>('idle');
  
  // Confirmação de deleção
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteText, setDeleteText] = useState('');

  useEffect(() => {
    if (open) setActiveTab('notificacoes');
  }, [open]);

  useEffect(() => {
    if (!open || activeTab !== 'assinatura') return;
    setSubscriptionLoading(true);
    fetch('/api/user/subscriptions')
      .then(res => res.json())
      .then(data => setSubscriptions(data.subscriptions ?? []))
      .catch(() => setError('Erro ao carregar seus acessos.'))
      .finally(() => setSubscriptionLoading(false));
  }, [open, activeTab, setError]);

  useEffect(() => {
    if (!open || activeTab !== 'notificacoes') return;
    setNotificationLoading(true);
    fetch('/api/client-messages/history?markSeen=1')
      .then(res => res.json())
      .then(data => {
        setInternalMessages(data.messages ?? []);
        onNotificationsSeen?.();
      })
      .catch(() => setError('Erro ao carregar notificações.'))
      .finally(() => setNotificationLoading(false));
  }, [open, activeTab, setError, onNotificationsSeen]);

  async function resendConfirmation() {
    setEmailSendStatus('sending');
    setMessage('');
    setError('');
    try {
      const res = await fetch('/api/auth/resend-confirmation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ redirect: '/app' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Erro ao reenviar confirmação.');
      setEmailSendStatus('sent');
      setMessage('E-mail de confirmação enviado.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao reenviar confirmação.');
      setEmailSendStatus('idle');
    }
  }

  async function savePassword(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setMessage('');
    setError('');
    try {
      if (!emailConfirmed) {
        throw new Error('Confirme seu e-mail antes de alterar a senha.');
      }
      if (password.length < 8) throw new Error('A senha deve ter pelo menos 8 caracteres.');
      if (password !== passwordConfirm) throw new Error('As senhas não coincidem.');

      const { error: updateError } = await supabaseBrowser.auth.updateUser({ password });
      if (updateError) throw updateError;

      setPassword('');
      setPasswordConfirm('');
      setMessage('Senha atualizada com sucesso.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar senha.');
    } finally {
      setLoading(false);
    }
  }

  async function handleExportData() {
    try {
      window.location.href = '/api/user/export-data';
    } catch (err) {
      setError('Falha ao exportar dados.');
    }
  }

  async function handleDeleteAccount() {
    if (deleteText !== 'EXCLUIR') {
      setError('Por favor, digite EXCLUIR em maiúsculo para confirmar.');
      return;
    }
    
    setLoading(true);
    setError('');
    
    try {
      const res = await fetch('/api/user/account', {
        method: 'DELETE',
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error || 'Erro ao excluir conta.');
      
      // Se deu certo, desloga e redireciona
      resetAnalytics();
      await supabaseBrowser.auth.signOut();
      window.location.href = '/';
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro crítico ao excluir conta.');
      setLoading(false);
      setShowDeleteConfirm(false);
    }
  }

  if (!open) return null;

  const tabs: { id: TabType; label: string; icon: React.ReactNode }[] = [
    {
      id: 'notificacoes',
      label: 'Notificações',
      icon: (
        <span className="relative">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2a2 2 0 01-.6 1.4L4 17h5m6 0a3 3 0 01-6 0" />
          </svg>
          {notificationUnreadCount > 0 && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-[#111]" />}
        </span>
      )
    },
    {
      id: 'perfil',
      label: 'Meu Perfil',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
        </svg>
      )
    },
    {
      id: 'analise',
      label: 'Dados de Análise',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
        </svg>
      )
    },
    {
      id: 'seguranca',
      label: 'Segurança',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
        </svg>
      )
    },
    {
      id: 'assinatura',
      label: 'Assinatura',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 14h6m-7 4h8M7 4h10a2 2 0 012 2v14l-3-2-3 2-3-2-3 2V6a2 2 0 012-2z" />
        </svg>
      )
    },
    {
      id: 'privacidade',
      label: 'Privacidade e Dados',
      icon: (
        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
        </svg>
      )
    }
  ];

  const activeLabel = tabs.find(t => t.id === activeTab)?.label ?? '';

  return createPortal(
    <div
      className="fixed inset-0 z-[100000] flex items-center justify-center bg-black/70 p-0 sm:p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Configurações"
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}
    >
      {/* Folha flutuante: vidro sobre o fundo, sem borda, sombra ambiente */}
      <div className="flex h-full w-full flex-col overflow-hidden bg-[#131313]/90 shadow-[0_20px_50px_rgba(0,0,0,0.6)] backdrop-blur-[30px] sm:h-auto sm:max-h-[85vh] sm:max-w-4xl sm:rounded-2xl md:flex-row">

        {/* Navegação: pílulas (horizontal no celular, coluna no computador) */}
        <aside className="flex flex-shrink-0 flex-col bg-[#0e0e0e]/80 md:w-64">
          <div className="flex items-center justify-between px-5 pt-5 pb-3 md:px-6 md:pt-7">
            <div>
              <p className="font-inter text-[11px] font-medium uppercase tracking-[0.1em] text-[#d7c6ff]">Conta</p>
              <h2 className="mt-1 font-cinzel text-xl font-bold tracking-wide text-[#e5e2e1]">Configurações</h2>
            </div>
            <Button variant="ghost" size="icon" pill onClick={onClose} aria-label="Fechar" className="md:hidden">
              <CloseIcon />
            </Button>
          </div>

          <nav
            aria-label="Seções das configurações"
            className="custom-scrollbar flex gap-2 overflow-x-auto px-5 pb-4 md:flex-col md:overflow-visible md:px-4 md:pb-6"
          >
            {tabs.map(tab => (
              <Pill
                key={tab.id}
                size="lg"
                selected={activeTab === tab.id}
                onClick={() => { setActiveTab(tab.id); setMessage(''); setError(''); }}
                className="flex-shrink-0 gap-2.5 md:w-full md:justify-start"
              >
                {tab.icon}
                <span className="whitespace-nowrap">{tab.label}</span>
              </Pill>
            ))}
          </nav>
        </aside>

        {/* Conteúdo */}
        <section className="custom-scrollbar relative flex-1 overflow-y-auto bg-[#131313] px-5 py-6 md:px-10 md:py-8">
          <div className="mb-6 hidden items-start justify-between gap-4 md:flex">
            <p className="font-inter text-[11px] font-medium uppercase tracking-[0.1em] text-[#76746a]">{activeLabel}</p>
            <Button variant="ghost" size="icon" pill onClick={onClose} aria-label="Fechar" className="-mt-2 -mr-2">
              <CloseIcon />
            </Button>
          </div>

          {(message || error) && (
            <div
              role={error ? 'alert' : 'status'}
              className={`mb-6 rounded-2xl px-5 py-4 text-sm ${error ? 'bg-red-500/10 text-red-300' : 'bg-emerald-500/10 text-emerald-300'}`}
            >
              {error || message}
            </div>
          )}

          {/* ABA: PERFIL */}
          {activeTab === 'perfil' && (
            <div className="max-w-lg animate-fade-in">
              <SectionTitle>Meu Perfil</SectionTitle>
              <form onSubmit={saveAccount} className="space-y-5">
                <Input
                  label="Nome"
                  pill
                  value={profile.nome}
                  onChange={e => setProfile(prev => ({ ...prev, nome: e.target.value }))}
                  required
                />
                <Input
                  label="Telefone"
                  pill
                  value={profile.phone}
                  onChange={e => setProfile(prev => ({ ...prev, phone: e.target.value }))}
                  placeholder="Opcional"
                />
                <Input
                  label="E-mail"
                  pill
                  value={profile.email}
                  disabled
                  className="opacity-60"
                  hint="O e-mail não pode ser alterado no momento."
                />
                <Button type="submit" pill loading={loading} className="mt-2 w-full">
                  Salvar alterações
                </Button>
              </form>
            </div>
          )}

          {/* ABA: ASSINATURA */}
          {activeTab === 'assinatura' && (
            <div className="max-w-2xl animate-fade-in">
              <SectionTitle subtitle="Veja quais produtos estão ativos, quando vencem e quanto tempo ainda resta.">
                Assinatura e acessos
              </SectionTitle>
              {subscriptionLoading ? (
                <p className="text-sm text-[#76746a]">Carregando acessos...</p>
              ) : subscriptions.length === 0 ? (
                <Sheet><p className="text-sm text-[#76746a]">Nenhum produto ativo ou histórico de acesso encontrado.</p></Sheet>
              ) : (
                <div className="space-y-3">
                  {subscriptions.map(item => (
                    <Sheet key={item.id}>
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <p className="font-cinzel text-lg font-bold text-[#e5e2e1]">{item.product_label}</p>
                          <p className="mt-1 text-[11px] font-medium uppercase tracking-[0.1em] text-[#76746a]">{item.access_label}</p>
                        </div>
                        <span className={`w-fit rounded-full px-3 py-1 text-xs font-medium ${item.is_active ? 'bg-emerald-500/12 text-emerald-300' : 'bg-red-500/10 text-red-300'}`}>
                          {item.is_active ? `${item.days_left} dia${item.days_left === 1 ? '' : 's'} restantes` : 'Expirado'}
                        </span>
                      </div>
                      <p className="mt-3 text-sm text-[#e5e2e1]/70">Vencimento: {new Date(item.ends_at).toLocaleDateString('pt-BR')}</p>
                      {!emailConfirmed && (
                        <Button
                          type="button"
                          size="sm"
                          pill
                          onClick={resendConfirmation}
                          disabled={emailSendStatus === 'sending'}
                          className="mt-4"
                        >
                          {emailSendStatus === 'sending' ? 'Enviando...' : emailSendStatus === 'sent' ? 'E-mail enviado' : 'Verificar e-mail'}
                        </Button>
                      )}
                    </Sheet>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ABA: NOTIFICAÇÕES */}
          {activeTab === 'notificacoes' && (
            <div className="max-w-2xl animate-fade-in">
              <SectionTitle subtitle="Comunicados importantes enviados pelo Nome Magnético ficam salvos aqui.">
                Notificações
              </SectionTitle>
              {notificationLoading ? (
                <p className="text-sm text-[#76746a]">Carregando notificações...</p>
              ) : internalMessages.length === 0 ? (
                <Sheet><p className="text-sm text-[#76746a]">Nenhuma notificação por enquanto.</p></Sheet>
              ) : (
                <div className="space-y-3">
                  {internalMessages.map(item => (
                    <Sheet key={item.id} as="article">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <h4 className="font-cinzel text-lg font-bold text-[#e5e2e1]">{item.title}</h4>
                        <span className="text-xs text-[#76746a]">{new Date(item.createdAt).toLocaleDateString('pt-BR')}</span>
                      </div>
                      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[#e5e2e1]/70">{item.bodyMarkdown.replace(/[#*_`>-]/g, '').trim()}</p>
                    </Sheet>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ABA: DADOS DE ANÁLISE */}
          {activeTab === 'analise' && (
            <div className="max-w-lg animate-fade-in">
              <SectionTitle subtitle="Estes dados são usados como padrão ao gerar novas análises de numerologia.">
                Dados de análise
              </SectionTitle>
              <form onSubmit={saveBirthData} className="space-y-5">
                <Input
                  label="Nome completo de nascimento"
                  pill
                  value={profile.birth_name}
                  onChange={e => setProfile(prev => ({ ...prev, birth_name: e.target.value }))}
                  required
                />
                <div>
                  <FieldLabel>Data de nascimento</FieldLabel>
                  <DateInput
                    value={profile.birth_date}
                    onChangeValue={value => setProfile(prev => ({ ...prev, birth_date: value }))}
                    className="w-full rounded-full border border-white/10 bg-black/40 px-5 py-3 text-white placeholder-gray-500 transition duration-300 hover:border-white/20 focus:border-transparent focus:outline-none focus:ring-1 focus:ring-[#D4AF37]/50"
                    required
                  />
                </div>
                <div>
                  <FieldLabel>Gênero</FieldLabel>
                  <Select
                    pill
                    value={profile.gender}
                    onChange={value => setProfile(prev => ({ ...prev, gender: value }))}
                    options={[
                      { value: '', label: 'Não informar' },
                      { value: 'Masculino', label: 'Masculino' },
                      { value: 'Feminino', label: 'Feminino' },
                      { value: 'Neutro', label: 'Neutro' },
                    ]}
                  />
                </div>
                <Button type="submit" pill loading={loading} className="mt-2 w-full">
                  Salvar dados de análise
                </Button>
              </form>
            </div>
          )}

          {/* ABA: SEGURANÇA */}
          {activeTab === 'seguranca' && (
            <div className="max-w-lg animate-fade-in">
              <SectionTitle>Segurança</SectionTitle>
              <form onSubmit={savePassword} className="space-y-5">
                {!emailConfirmed && (
                  <div className="rounded-2xl bg-[#d7c6ff]/10 px-5 py-4 text-sm leading-relaxed text-[#d7c6ff]">
                    Confirme seu e-mail (clicando no link enviado no cadastro) para liberar a alteração de senha.
                  </div>
                )}
                <Input
                  label="Nova senha"
                  pill
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Mínimo de 8 caracteres"
                  autoComplete="new-password"
                  disabled={!emailConfirmed}
                />
                <Input
                  label="Confirmar nova senha"
                  pill
                  type="password"
                  value={passwordConfirm}
                  onChange={e => setPasswordConfirm(e.target.value)}
                  placeholder="Repita a nova senha"
                  autoComplete="new-password"
                  disabled={!emailConfirmed}
                />
                <Button type="submit" variant="secondary-gold" pill loading={loading} disabled={!emailConfirmed} className="mt-2 w-full">
                  Atualizar senha
                </Button>
              </form>
            </div>
          )}

          {/* ABA: PRIVACIDADE (LGPD) */}
          {activeTab === 'privacidade' && (
            <div className="max-w-xl animate-fade-in">
              <SectionTitle subtitle="Você tem controle sobre as informações que armazenamos, conforme a Lei Geral de Proteção de Dados (LGPD).">
                Privacidade e dados
              </SectionTitle>

              <Sheet className="mb-4">
                <div className="flex items-start gap-4">
                  <span className="shrink-0 rounded-full bg-[#D4AF37]/10 p-2.5 text-[#D4AF37]">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                  </span>
                  <div>
                    <h4 className="mb-1 text-base font-medium text-[#e5e2e1]">Exportar meus dados</h4>
                    <p className="mb-4 text-sm leading-relaxed text-[#e5e2e1]/70">
                      Baixe uma cópia (formato JSON) dos seus dados pessoais, análises geradas e histórico.
                    </p>
                    <Button variant="secondary" size="sm" pill onClick={handleExportData}>
                      Baixar arquivo JSON
                    </Button>
                  </div>
                </div>
              </Sheet>

              <Sheet className="bg-red-500/[0.06]">
                <div className="flex items-start gap-4">
                  <span className="shrink-0 rounded-full bg-red-500/10 p-2.5 text-red-400">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                    </svg>
                  </span>
                  <div className="flex-1">
                    <h4 className="mb-1 text-base font-medium text-red-300">Excluir conta permanentemente</h4>
                    <p className="mb-4 text-sm leading-relaxed text-[#e5e2e1]/70">
                      Ao excluir sua conta, suas análises, dados de pagamento e informações pessoais são apagados definitivamente dos nossos servidores. <strong className="text-[#e5e2e1]">Esta ação é irreversível.</strong>
                    </p>

                    {!showDeleteConfirm ? (
                      <Button variant="danger" size="sm" pill onClick={() => setShowDeleteConfirm(true)}>
                        Excluir minha conta
                      </Button>
                    ) : (
                      <div className="mt-4 rounded-2xl bg-[#0e0e0e] p-4">
                        <Input
                          label="Para confirmar, digite EXCLUIR"
                          pill
                          value={deleteText}
                          onChange={e => setDeleteText(e.target.value)}
                          placeholder="EXCLUIR"
                        />
                        <div className="mt-3 flex flex-wrap gap-2">
                          <Button
                            variant="danger"
                            size="sm"
                            pill
                            onClick={handleDeleteAccount}
                            disabled={deleteText !== 'EXCLUIR'}
                            loading={loading}
                            className="flex-1"
                          >
                            Confirmar exclusão
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            pill
                            onClick={() => { setShowDeleteConfirm(false); setDeleteText(''); setError(''); }}
                          >
                            Cancelar
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </Sheet>
            </div>
          )}
        </section>
      </div>
    </div>,
    document.body
  );
}

function CloseIcon() {
  return (
    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
    </svg>
  );
}

function SectionTitle({ children, subtitle }: { children: React.ReactNode; subtitle?: string }) {
  return (
    <header className="mb-6">
      <h3 className="font-cinzel text-2xl font-bold tracking-wide text-[#f2ca50]">{children}</h3>
      {subtitle && <p className="mt-2 text-sm leading-relaxed text-[#e5e2e1]/70">{subtitle}</p>}
    </header>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return <span className="mb-2 block text-sm font-medium text-gray-300">{children}</span>;
}

/** Folha empilhada: separa por camada de fundo, sem borda (regra "no-line"). */
function Sheet({
  children,
  className = '',
  as: Tag = 'div',
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'div' | 'article';
}) {
  return <Tag className={`rounded-2xl bg-[#1c1b1b] p-5 ${className}`}>{children}</Tag>;
}
