import assert from 'node:assert/strict';
import test from 'node:test';

test('the survey can check again after no match, without duplicate or stale lookups', async () => {
  const saved = new Map<string, string>([['nm-cookie-consent', 'all']]);
  const timers: Array<() => void> = [];
  const display: string[] = [];
  const matchingSurvey = {
    id: 'survey-test',
    name: 'NM satisfação v1',
    type: 'api' as const,
    questions: [{ id: 'rating-test', type: 'rating' }, { id: 'open-test', type: 'open' }],
  };
  const lookups: Array<(definitions: Array<typeof matchingSurvey>) => void> = [];
  const localWindow = Object.assign(new EventTarget(), {
    setTimeout(callback: () => void, delay: number) {
      assert.equal(delay, 20_000);
      return timers.push(callback);
    },
    posthog: {
      getActiveMatchingSurveys(callback: (definitions: Array<typeof matchingSurvey>) => void) {
        lookups.push(callback);
      },
      capture(event: string) { display.push(event); },
    },
  });
  class LocalElement {
    dataset = { person: 'fixture' };
    isConnected = true;
    form?: EventTarget & { querySelector(): EventTarget; remove(): void };

    querySelector(selector: string) {
      if (selector === 'template') return { content: { cloneNode: () => ({}) } };
      return selector === 'form' ? this.form : null;
    }
    append() {
      this.form = Object.assign(new EventTarget(), {
        querySelector: () => new EventTarget(),
        remove: () => { this.form = undefined; },
      });
    }
  }
  const globals = {
    HTMLElement: LocalElement,
    window: localWindow,
    document: Object.assign(new EventTarget(), { querySelector: () => null }),
    navigator: {},
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => { saved.set(key, value); },
    },
  };
  const previous = Object.entries(globals).map(([key, value]) => {
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    return [key, descriptor] as const;
  });
  const fire = (name = 'nm-paid-pdf-received') => localWindow.dispatchEvent(new Event(name));
  const runTimer = () => {
    const callback = timers.shift();
    assert.ok(callback, 'expected an eligibility timer');
    callback();
  };
  try {
    const { SatisfactionSurvey } = await import('./satisfaction-survey');
    const survey = new SatisfactionSurvey();
    survey.connectedCallback();

    fire();
    fire();
    assert.equal(timers.length, 1, 'coalesce events before the timer');
    runTimer();
    fire();
    assert.equal(timers.length, 0, 'do not check again while matching is in flight');
    assert.equal(lookups.length, 1);
    lookups[0]([]);
    assert.deepEqual(display, []);

    fire();
    runTimer();
    assert.equal(lookups.length, 2, 'new completion must recheck after no eligible survey');
    saved.set('nm-cookie-consent', 'essential');
    fire('nm-cookie-preferences-changed');
    fire();
    assert.equal(timers.length, 0, 'do not schedule without consent');
    saved.set('nm-cookie-consent', 'all');
    fire('nm-cookie-preferences-changed');
    fire();
    runTimer();
    assert.equal(lookups.length, 3);

    lookups[1]([matchingSurvey]);
    fire();
    assert.deepEqual(display, [], 'old callback cannot show after revoke/reaccept');
    assert.equal(timers.length, 0, 'old callback did not unlock the newer lookup');
    lookups[2]([matchingSurvey]);
    lookups[2]([matchingSurvey]);
    assert.deepEqual(display, ['survey shown']);
    fire();
    assert.equal(timers.length, 0, 'no further lookup after one presentation');
    survey.disconnectedCallback();
  } finally {
    for (const [key, descriptor] of previous) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
