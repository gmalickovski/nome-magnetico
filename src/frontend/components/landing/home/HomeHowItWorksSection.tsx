import { Fragment } from 'react';
import { ChatSuggestionCard } from '../../shared/chat-ui/ChatSuggestionCard.js';
import { LandingSectionIntro, landingSectionShellClass, landingSectionSpacingClass } from '../LandingSectionIntro.js';
import { CHAT_SCRIPTS } from '../mockups/chat-scripts.js';
import { RESULT_SCRIPTS } from '../mockups/result-scripts.js';
import { HOME_COPY } from './home-copy.js';
import './home-how-it-works.css';

const examples = [
  { theme: 'social', label: 'Social' },
  { theme: 'artistico', label: 'Artístico' },
  { theme: 'bebe', label: 'Bebê' },
] as const;

function PathExample() {
  return (
    <div className="nm-how-frame space-y-4">
      <p className="text-lg font-semibold text-chat-ink">{CHAT_SCRIPTS.social.exchanges[0].jevPrompt}</p>
      <ul className="list-disc space-y-1 pl-5">
        {examples.map(({ theme }) => (
          <li key={theme} className="text-base leading-relaxed text-chat-ink">
            {CHAT_SCRIPTS[theme].pathLabel}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Seleção nativa: setas, Tab e troca de exemplo funcionam antes da hidratação. */
function SuggestionExample() {
  return (
    <fieldset className="nm-how-frame nm-how-examples">
      <legend className="sr-only">Exemplos de sugestões por caminho</legend>
      {examples.map(({ theme, label }, index) => {
        // As 3 sugestões iniciais, na ordem do chat: Principal primeiro.
        const cards = [...RESULT_SCRIPTS[theme].suggestions].sort((a, b) => Number(!!b.principal) - Number(!!a.principal));
        const id = `como-exemplo-${theme}`;
        return (
          <Fragment key={theme}>
            <input className="sr-only" type="radio" name="como-exemplo" id={id} defaultChecked={index === 0} />
            <label htmlFor={id}>{label}</label>
            <div className="nm-how-example space-y-3" aria-label={CHAT_SCRIPTS[theme].pathLabel}>
              {cards.map(example => (
                <ChatSuggestionCard key={example.card.nome} card={example.card} principal={example.principal}
                  maiorNota={example.maiorNota} selected={!!example.principal} interactive={false} />
              ))}
            </div>
          </Fragment>
        );
      })}
    </fieldset>
  );
}

function PdfExample() {
  return (
    <figure className="nm-how-frame">
      <figcaption className="mb-3 font-cinzel font-bold text-gold">Página de resumo do relatório</figcaption>
      <img src="/landing/pdf/social-2.webp" width={909} height={1286} loading="lazy" decoding="async"
        alt="Página de resumo do relatório de exemplo do Meu nome atual: nota, bloqueios e os 5 números antes e depois"
        className="mx-auto block h-auto w-full max-w-[420px] rounded-lg" />
    </figure>
  );
}

export function HomeHowItWorksSection() {
  const copy = HOME_COPY.howItWorks;
  const scenes = [<PathExample />, <SuggestionExample />, <PdfExample />];
  return (
    <section id="como-funciona" aria-label={copy.eyebrow}
      className={`relative bg-[#111111] scroll-mt-20 ${landingSectionSpacingClass}`}>
      <div className={landingSectionShellClass}>
        <LandingSectionIntro label={copy.eyebrow} title={copy.title} description={copy.description}
          className="mb-6 sm:mb-8" descriptionClassName="max-w-[58ch] !text-base lg:!text-lg" reduceMotion />
        <nav aria-label="Passos de Como funciona" className="flex flex-wrap items-center justify-center gap-2 mb-8 lg:mb-12">
          {copy.steps.map(step => (
            <a key={step.number} href={`#como-passo-${step.number}`} aria-label={`Passo ${step.number}: ${step.title}`}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-white/10 bg-[#1c1c1c] px-4 text-sm text-chat-ink hover:border-gold focus-visible:outline-gold">
              <span className="font-cinzel font-bold text-gold">{step.number}</span>
              <span className="hidden sm:inline">{step.title}</span>
            </a>
          ))}
        </nav>
        <div className="mx-auto max-w-7xl space-y-10 md:space-y-14">
          {copy.steps.map((step, index) => (
            <div key={step.number} id={`como-passo-${step.number}`} data-home-step={step.number}
              className="nm-how-row grid items-center gap-4 scroll-mt-24 lg:gap-12">
              <div className="min-w-0">
                <p className="nm-eyebrow text-gold mb-2">Passo {step.number}</p>
                <h3 className="nm-h3 text-chat-ink mb-3">{step.title}</h3>
                <p className="max-w-[52ch] text-base lg:text-lg leading-relaxed text-brand-text-secondary">{step.description}</p>
              </div>
              <div className="w-full min-w-0 max-w-xl lg:justify-self-center">{scenes[index]}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
