import React from 'react';

const footerLink = 'text-brand-text-secondary hover:text-gray-300 text-sm transition-colors';

export function LandingFooter() {
  return (
    <footer className="bg-[#0a0a0a] border-t border-white/5 py-12 md:py-16 blog-footer">
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-10 lg:px-12 w-full">
        <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-8 mb-10">
          {/* Brand */}
          <div>
            <a href="/"><img className="mb-4 h-10 w-auto" src="/logo-nm-header.svg" alt="Nome Magnético" /></a>
            <p className="nm-body">
              Numerologia Cabalística para descobrir a nota do seu nome e escolher versões sem bloqueios: para assinar, para o palco ou para o seu bebê.
            </p>
          </div>

          {/* Produtos */}
          <div>
            <p className="font-inter text-sm font-semibold text-[#E5E2E1] mb-4">Produtos</p>
            <ul className="space-y-2">
              <li><a href="/harmonizacao" className={footerLink}>Harmonização Magnética</a></li>
              <li><a href="/mapa-magnetico" className={footerLink}>Mapa Magnético</a></li>
              <li><a href="/meu-ciclo" className={footerLink}>Meu Ciclo</a></li>
              <li><a href="/precos" className={footerLink}>Preços</a></li>
            </ul>
          </div>

          {/* Ferramentas & Conteúdo */}
          <div>
            <p className="font-inter text-sm font-semibold text-[#E5E2E1] mb-4">Ferramentas</p>
            <ul className="space-y-2">
              <li><a href="/analise-gratuita" className={footerLink}>Análise Gratuita</a></li>
              <li><a href="/como-funciona-o-score" className={footerLink}>Como calculamos a nota</a></li>
              <li><a href="/perguntas-frequentes" className={footerLink}>Perguntas Frequentes</a></li>
              <li><a href="/blog" className={footerLink}>Blog</a></li>
              <li><a href="/glossario" className={footerLink}>Glossário</a></li>
              <li><a href="/suporte" className={footerLink}>Suporte</a></li>
              <li><a href="/auth/login" className={footerLink}>Entrar</a></li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <p className="font-inter text-sm font-semibold text-[#E5E2E1] mb-4">Institucional</p>
            <ul className="space-y-2">
              <li><a href="/sobre" className={footerLink}>Sobre Nós</a></li>
              <li><a href="/privacidade" className={footerLink}>Política de Privacidade</a></li>
              <li><a href="/termos" className={footerLink}>Termos de Uso</a></li>
              <li><a href="/reembolso" className={footerLink}>Política de Reembolso</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-white/5 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <div className="text-center md:text-left">
            <p className="nm-caption text-brand-text-secondary">
              &copy;{' '}{new Date().getFullYear()}{' '}Nome Magnético. Todos os direitos reservados.
            </p>
            <p className="nm-caption text-brand-text-secondary mt-1">
              Nome Magnético é um produto Studio MLK · CNPJ 63.865.049/0001-27
            </p>
          </div>
          <p className="nm-caption text-brand-text-secondary">
            Numerologia cabalística para fins educacionais e de autoconhecimento.
          </p>
        </div>
      </div>
    </footer>
  );
}
