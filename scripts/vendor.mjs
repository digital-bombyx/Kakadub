// The Bergamot worker loads its neighbours by relative URL, so it is shipped as-is.
import { cpSync, mkdirSync } from 'node:fs';
mkdirSync('public/bergamot', { recursive: true });
for (const f of ['translator-worker.js', 'bergamot-translator-worker.js', 'bergamot-translator-worker.wasm'])
  cpSync(`node_modules/@browsermt/bergamot-translator/worker/${f}`, `public/bergamot/${f}`);
