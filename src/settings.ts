import { browser } from 'wxt/browser';
import { normalizeLang, targetLanguages } from './languages';

export interface Settings {
  target: string;
  /** Chosen voice per target language. */
  voices: Record<string, string>;
  /** Volume of the voice-over, 0–1. */
  dubVolume: number;
  /** How much of the original sound remains under the voice-over, 0–1. */
  originalVolume: number;
  auto: boolean;
}

export async function loadSettings(): Promise<Settings> {
  const ui = normalizeLang(navigator.language);
  const defaults: Settings = {
    target: targetLanguages().includes(ui) ? ui : 'en',
    voices: {},
    dubVolume: 1,
    originalVolume: 0.15,
    auto: false,
  };
  const { settings } = await browser.storage.local.get('settings');
  return { ...defaults, ...(settings as Partial<Settings> | undefined) };
}

export const saveSettings = (settings: Settings) => browser.storage.local.set({ settings });
