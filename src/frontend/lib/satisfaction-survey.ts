type Definition = { id: string; name: string; type: string; current_iteration?: number; questions: { id: string; type: string }[] };
type SurveySdk = {
  getActiveMatchingSurveys(callback: (surveys: Definition[]) => void): void;
  capture(name: string, properties: Record<string, unknown>): void;
};

function consent() {
  try { return localStorage.getItem('nm-cookie-consent') === 'all'; }
  catch { return false; }
}

export class SatisfactionSurvey extends HTMLElement {
  private listeners?: AbortController;
  private timer?: number;
  private lookup?: symbol;
  private generation = 0;
  private get key() { return 'nm-survey-satisfaction-v1:' + this.dataset.person; }
  private get sdk() { return (window as Window & { posthog?: SurveySdk }).posthog; }

  connectedCallback() {
    this.listeners = new AbortController();
    const options = { signal: this.listeners.signal };
    window.addEventListener('nm-paid-pdf-received', this.schedule, options);
    window.addEventListener('consentGranted', this.onResult, options);
    window.addEventListener('pageshow', this.onResult, options);
    window.addEventListener('pagehide', this.cancel, options);
    window.addEventListener('storage', this.preferences, options);
    window.addEventListener('nm-cookie-preferences-changed', this.preferences, options);
    document.addEventListener('astro:page-load', this.onResult, options);
    this.onResult();
  }

  disconnectedCallback() { this.listeners?.abort(); this.cancel(); }

  private onResult = () => { if (document.querySelector('[data-free-result-complete]')) this.schedule(); };
  private preferences = () => { if (!consent()) this.cancel(); else this.onResult(); };
  private cancel = () => {
    clearTimeout(this.timer);
    this.timer = undefined;
    this.lookup = undefined;
    this.generation++;
    this.querySelector('form')?.remove();
  };

  private schedule = () => {
    if (!consent() || this.timer !== undefined || this.lookup || !this.dataset.person) return;
    try { if (localStorage.getItem(this.key)) return; }
    catch { return; }

    const generation = this.generation;
    this.timer = window.setTimeout(() => {
      this.timer = undefined;
      const sdk = this.sdk;
      if (!consent() || generation !== this.generation || !sdk) return;

      const lookup = Symbol();
      this.lookup = lookup;
      const finish = () => {
        if (this.lookup === lookup) this.lookup = undefined;
      };
      let handled = false;
      const onMatch = (surveys: Definition[]) => {
        if (handled || this.lookup !== lookup) return;
        handled = true;
        const survey = surveys.find(s => s.type === 'api' && s.name === 'NM satisfação v1');
        if (!survey || survey.questions.length !== 2 || !survey.questions.every(q => q.id)
          || survey.questions[0].type !== 'rating' || survey.questions[1].type !== 'open') {
          finish();
          return;
        }
        const show = () => {
          if (!this.isConnected || generation !== this.generation || !consent()) return;
          try {
            if (localStorage.getItem(this.key)) return;
            localStorage.setItem(this.key, 'shown');
          } catch { return; }
          const template = this.querySelector('template')!;
          this.append(template.content.cloneNode(true));
          const form = this.querySelector('form')!;
          const metadata = { $survey_id: survey.id, $survey_iteration: survey.current_iteration ?? 0 };
          form.querySelector('.close')!.addEventListener('click', () => {
            if (consent()) this.sdk?.capture('survey dismissed', metadata);
            this.cancel();
          });
          form.addEventListener('submit', e => {
            e.preventDefault();
            if (consent() && form.reportValidity()) {
              const values = new FormData(form);
              const comment = String(values.get('comment') ?? '').trim().slice(0, 240);
              this.sdk?.capture('survey sent', {
                ...metadata,
                $survey_submission_id: crypto.randomUUID(),
                $survey_completed: true,
                ['$survey_response_' + survey.questions[0].id]: String(values.get('score')),
                ...(comment && { ['$survey_response_' + survey.questions[1].id]: comment }),
              });
            }
            this.cancel();
          });
          this.sdk?.capture('survey shown', { ...metadata, $set: { nm_satisfaction_v1_shown: true } });
        };
        if (navigator.locks) {
          void navigator.locks.request(this.key, show).then(finish, finish);
        } else {
          try { show(); } finally { finish(); }
        }
      };
      try { sdk.getActiveMatchingSurveys(onMatch); }
      catch { finish(); }
    }, 20_000);
  };
}
