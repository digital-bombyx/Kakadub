import { browser } from 'wxt/browser';
import { clearFiles } from '@/src/engine/store';
import { t } from '@/src/i18n';

const $ = (id: string) => document.getElementById(id)!;
const button = $('clear') as HTMLButtonElement;

async function refresh() {
  const { usage = 0 } = await navigator.storage.estimate();
  $('storage').textContent = `${t('storage')}: ${Math.round(usage / 1e6)} ${t('mb')}`;
  button.disabled = usage < 1e6;
}

$('hint').textContent = t('popupHint');
$('privacy').textContent = t('popupPrivacy');
button.textContent = t('clear');
button.addEventListener('click', async () => {
  button.disabled = true;
  await clearFiles();
  await browser.runtime.sendMessage({ t: 'engine-idle' }).catch(() => {});
  await refresh();
});
void refresh();
