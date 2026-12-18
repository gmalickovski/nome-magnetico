import { readLocalStorage, readSessionStorage, removeLocalStorage, removeSessionStorage, writeLocalStorage, writeSessionStorage } from '../../utils/browser-storage';

// BaseLayout.astro reads the same keys before any third-party script may run.
const REVISION = 'nm-adsense-revocation';
const GRANT = 'nm-adsense-grant';
const TAB_BLOCK = 'nm-adsense-tab-block';
const NOTICE = 'nm-adsense-save-notice';
const INITIAL = 'initial';

export function beginAdSensePreference(allow: boolean): string | null {
  if (allow) return readLocalStorage(REVISION) ?? INITIAL;
  // A grant started before this action can only write its old revision, never
  // overwrite the revocation. Keep the local block separate from analytics.
  const revocation = window.crypto.getRandomValues(new Uint32Array(4)).join('-');
  writeLocalStorage(REVISION, revocation);
  if (readLocalStorage(REVISION) === null) {
    // A new key can fail in a full store even when removing an old grant works.
    removeLocalStorage(GRANT);
    writeLocalStorage(REVISION, revocation);
  }
  if (readLocalStorage(REVISION) !== revocation) writeSessionStorage(TAB_BLOCK, '1');
  return null;
}

export function finishAdSensePreference(revision: string | null, saved: boolean): void {
  if (revision !== null && saved && (readLocalStorage(REVISION) ?? INITIAL) === revision) {
    writeLocalStorage(GRANT, revision);
    if (readLocalStorage(GRANT) === revision) removeSessionStorage(TAB_BLOCK);
  }
  if (revision === null && !saved && document.getElementById('nm-adsense-script')) {
    writeSessionStorage(NOTICE, '1');
  }
  // Same-tab replacement waits for the bounded keepalive POST to settle, so
  // saving preferences and displaying an error aren't lost on navigation.
  window.dispatchEvent(new Event('nm-adsense-preference-settled'));
}

export function takeAdSenseSaveNotice(): boolean {
  if (readSessionStorage(NOTICE) !== '1') return false;
  removeSessionStorage(NOTICE);
  return true;
}

export function hasUnconfirmedAdSenseRevocation(): boolean {
  const revision = readLocalStorage(REVISION);
  return readSessionStorage(TAB_BLOCK) === '1'
    || (revision !== null && readLocalStorage(GRANT) !== revision);
}
