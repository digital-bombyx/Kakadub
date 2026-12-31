// Regenerates src/voices.json from rhasspy/piper-voices, pinned to one commit.
// Usage: node scripts/voices.mjs   (set NODE_USE_ENV_PROXY=1 and HTTPS_PROXY behind a proxy)
import { writeFileSync } from 'node:fs';

const REPO = 'https://huggingface.co/rhasspy/piper-voices';
const json = async (url) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      return url.endsWith('MODEL_CARD') ? await r.text() : await r.json();
    } catch (e) {
      if (i === 3) throw e;
      await new Promise((r) => setTimeout(r, 1000 * (i + 1)));
    }
  }
};

const { sha } = await json('https://huggingface.co/api/models/rhasspy/piper-voices');
const all = Object.entries(await json(`${REPO}/resolve/${sha}/voices.json`));
const out = [];
const skipped = [];

/** Nobody granted any rights: such voices are not offered at all. */
const NO_LICENSE = /^\W*(unknown|none)\b|all rights reserved|not licensed/i;
const NON_COMMERCIAL = /\bnc\b|non-?commercial/i;
/** Anything else, such as "See URL", is unclear: offered, but never preferred. */
const OPEN = /\bcc0\b|\bcc[- ]by\b|creative ?commons|attribution|public domain|\bmit\b|apache|\bbsd\b|gpl|unlicense/i;

async function add([key, v]) {
  const path = Object.keys(v.files).find((f) => f.endsWith('.onnx'));
  const dir = path.slice(0, path.lastIndexOf('/'));
  const [cfg, card] = await Promise.all([
    json(`${REPO}/resolve/${sha}/${path}.json`),
    json(`${REPO}/resolve/${sha}/${dir}/MODEL_CARD`).catch(() => ''),
  ]);
  // Voices with another phoneme type need their own text frontend.
  if ((cfg.phoneme_type ?? 'espeak') !== 'espeak') return skipped.push(`${key} (${cfg.phoneme_type})`);
  const license = card.match(/licen[sc]e:\s*(.+)/i)?.[1].trim() || 'Unknown';
  if (NO_LICENSE.test(license)) return skipped.push(`${key} (no licence)`);
  out.push({
    id: key,
    lang: v.language.family,
    region: v.language.region,
    name: v.name,
    quality: v.quality,
    path,
    size: v.files[path].size_bytes,
    license,
    ...(OPEN.test(license) && !NON_COMMERCIAL.test(license) ? {} : { restricted: true }),
  });
}

const queue = [...all];
await Promise.all(Array.from({ length: 16 }, async () => {
  while (queue.length) await add(queue.shift());
}));
out.sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(new URL('../src/voices.json', import.meta.url), JSON.stringify({ revision: sha, voices: out }, null, 1) + '\n');
console.log(`${out.length} voices, ${new Set(out.map((v) => v.lang)).size} languages; skipped: ${skipped.join(', ')}`);
