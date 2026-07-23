// Popup script: reflects and edits the extension settings.

import { getSettings, setSettings } from '../shared/settings.ts';

const checkbox = document.getElementById('overrideCopy') as HTMLInputElement | null;
const notice = document.getElementById('notice');

async function init(): Promise<void> {
  if (!checkbox) return;
  const settings = await getSettings();
  checkbox.checked = settings.overrideCopy;
  checkbox.addEventListener('change', () => {
    void setSettings({ overrideCopy: checkbox.checked });
    notice?.removeAttribute('hidden');
  });
}

void init();
