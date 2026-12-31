import { normalizeLang } from '../lang-codes.ts';

export type FileType = 'model' | 'lex' | 'vocab' | 'srcvocab' | 'trgvocab';

export interface ModelFile {
  type: FileType;
  url: string;
  /** Download size; an estimate where the registry does not state it. */
  size: number;
  /** SHA-256 of the unpacked file. The public registry only has it for models. */
  hash?: string;
}

export interface Model {
  from: string;
  to: string;
  version: string;
  files: ModelFile[];
}

export class PairError extends Error {}

const CDN = 'https://firefox-settings-attachments.cdn.mozilla.net/';

/** Firefox Remote Settings: one record per file. */
export function parseRemoteSettings(json: any): Model[] {
  const sets = new Map<string, Model>();
  for (const r of json.data) {
    const filter: string = r.filter_expression ?? '';
    // Leave out nightly experiments and the reduced Android models.
    if (filter.includes('channel') || filter.includes("OS == 'Android'")) continue;
    const key = [r.sourceLanguage, r.targetLanguage, r.version, r.architecture, filter].join('/');
    const set: Model = sets.get(key) ?? { from: normalizeLang(r.sourceLanguage), to: normalizeLang(r.targetLanguage), version: r.version, files: [] };
    set.files.push({ type: r.fileType, url: CDN + r.attachment.location, size: r.attachment.size, hash: r.decompressedHash });
    sets.set(key, set);
  }
  return [...sets.values()];
}

const REGISTRY_TYPES: Record<string, FileType> = {
  model: 'model',
  lexicalShortlist: 'lex',
  vocab: 'vocab',
  srcVocab: 'srcvocab',
  trgVocab: 'trgvocab',
};

/** Mozilla's public model registry. */
export function parseRegistry(json: any): Model[] {
  return Object.values<any[]>(json.models)
    .flat()
    .filter((m) => /^Release(?! Android)/.test(m.releaseStatus ?? ''))
    .map((m) => ({
      from: normalizeLang(m.sourceLanguage),
      to: normalizeLang(m.targetLanguage),
      version: '0',
      files: Object.entries<any>(m.files)
        .filter(([k]) => REGISTRY_TYPES[k])
        .map(([k, f]) => ({
          type: REGISTRY_TYPES[k]!,
          url: `${json.baseUrl}/${f.path}`,
          size: Math.round((f.uncompressedSize ?? 1e6) * 0.7),
          hash: f.uncompressedHash,
        })),
    }));
}

export function selectModel(models: Model[], from: string, to: string): Model {
  const has = (m: Model, t: FileType) => m.files.some((f) => f.type === t);
  const best = models
    .filter((m) => m.from === from && m.to === to && has(m, 'model') && has(m, 'lex') && (has(m, 'vocab') || (has(m, 'srcvocab') && has(m, 'trgvocab'))))
    .sort((a, b) => b.version.localeCompare(a.version, 'en', { numeric: true }))[0];
  if (!best) throw new PairError(`${from} → ${to}`);
  return best;
}
