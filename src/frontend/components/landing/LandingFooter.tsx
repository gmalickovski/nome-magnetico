import { articleHref } from '../../../shared/blog/preview-href';
import React from 'react';

const footerLink = 'text-brand-text-secondary hover:text-gray-300 text-sm transition-colors';

export function LandingFooter({ preview = false }: { preview?: boolean } = {}) {
  return (
    <footer className="bg-[#0a0a0a] border-t border-white/5 py-12 md:py-16 blog-footer">
      <div className="max-w-[1440px] 2xl:max-w-[1600px] mx-auto px-4 sm:px-6 md:px-10 lg:px-12 w-full">
        <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-8 mb-10">
          {/* Brand */}
          <div>
            <a href={articleHref('/', preview)}><img className="mb-4 h-10 w-auto" src="/logo-nm-header.svg" alt="Nome Magnético" /></a>
            <p className="nm-body">
              Numerologia Cabalística para descobrir a nota do seu nome e escolher versões sem bloqueios: para assinar, para o palco ou para o seu bebê.
            </p>
          </div>

          {/* Produtos */}
          <div>
            <p className="font-inter text-sm font-semibold text-[#E5E2E1] mb-4">Produtos</p>
            <ul className="space-y-2">
              <li><a href={articleHref('/harmonizacao', preview)} className={footerLink}>Harmonização Magnética</a></li>
              <li><a href={articleHref('/mapa-magnetico', preview)} className={footerLink}>Mapa Magnético</a></li>
              <li><a href={articleHref('/meu-ciclo', preview)} className={footerLink}>Meu Ciclo</a></li>
              <li><a href={articleHref('/precos', preview)} className={footerLink}>Preços</a></li>
            </ul>
          </div>

          {/* Ferramentas & Conteúdo */}
          <div>
            <p className="font-inter text-sm font-semibold text-[#E5E2E1] mb-4">Ferramentas</p>
            <ul className="space-y-2">
              <li><a href={articleHref('/analise-gratuita', preview)} className={footerLink}>Análise Gratuita</a></li>
              <li><a href={articleHref('/como-funciona-o-score', preview)} className={footerLink}>Como calculamos a nota</a></li>
              <li><a href={articleHref('/perguntas-frequentes', preview)} className={footerLink}>Perguntas Frequentes</a></li>
              <li><a href={articleHref('/blog', preview)} className={footerLink}>Blog</a></li>
              <li><a href={articleHref('/glossario', preview)} className={footerLink}>Glossário</a></li>
              <li><a href={articleHref('/suporte', preview)} className={footerLink}>Suporte</a></li>
              <li><a href={articleHref('/auth/login', preview)} className={footerLink}>Entrar</a></li>
            </ul>
          </div>

          {/* Legal */}
          <div>
            <p className="font-inter text-sm font-semibold text-[#E5E2E1] mb-4">Institucional</p>
            <ul className="space-y-2">
              <li><a href={articleHref('/sobre', preview)} className={footerLink}>Sobre Nós</a></li>
              <li><a href={articleHref('/privacidade', preview)} className={footerLink}>Política de Privacidade</a></li>
              <li><a href={articleHref('/termos', preview)} className={footerLink}>Termos de Uso</a></li>
              <li><a href={articleHref('/reembolso', preview)} className={footerLink}>Política de Reembolso</a></li>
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
