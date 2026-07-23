// Cross-browser settings persisted in extension storage. Read by the content
// script and the popup; written by the popup. Uses the promise-based API
// (browser.* on Firefox, chrome.* on Chromium MV3).

export interface Settings {
  /** Override Ctrl/Cmd+C so copying a selection yields Markdown. */
  overrideCopy: boolean;
}

export const DEFAULT_SETTINGS: Settings = { overrideCopy: false };

const KEY = 'settings';

type ChangeListener = (
  changes: Record<string, chrome.storage.StorageChange>,
  areaName: string
) => void;
interface ChangedEvent {
  addListener(cb: ChangeListener): void;
}

const ext = (globalThis as unknown) as { browser?: typeof chrome };

const local = (ext.browser?.storage?.local ?? chrome.storage.local) as chrome.storage.StorageArea;
const changed = (ext.browser?.storage?.onChanged ?? chrome.storage.onChanged) as unknown as ChangedEvent;

export async function getSettings(): Promise<Settings> {
  const stored = (await local.get(KEY)) as { settings?: Partial<Settings> };
  return { ...DEFAULT_SETTINGS, ...(stored.settings ?? {}) };
}

export async function setSettings(patch: Partial<Settings>): Promise<void> {
  const current = await getSettings();
  await local.set({ [KEY]: { ...current, ...patch } });
}

export function onSettingsChanged(cb: (settings: Settings) => void): void {
  changed.addListener((changes, areaName) => {
    if (areaName === 'local' && changes[KEY]) {
      cb({ ...DEFAULT_SETTINGS, ...((changes[KEY].newValue as Partial<Settings>) ?? {}) });
    }
  });
}
