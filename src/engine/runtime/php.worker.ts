/*
 * The PHP Web Worker: the WebAssembly PHP lives here, so an endless loop never freezes the page — the page
 * terminates this worker after PHP_TIME_LIMIT seconds (or on Ctrl+C) and starts a new one.
 */

import { runPhpIn } from './phpCore';
import type { PhpIn, PhpOut } from './php';

const post = (msg: PhpOut) => (self as unknown as Worker).postMessage(msg);
let loader: unknown = null;

self.onmessage = async (e: MessageEvent<PhpIn>) => {
  const msg = e.data;
  if (msg.type === 'init') {
    try {
      // The asyncify build runs in every browser and Electron; `php-wasm-8-3` is an alias set in vite.config.ts.
      loader = await import('php-wasm-8-3');
      post({ type: 'ready' });
    } catch (err) {
      post({ type: 'failed', message: String((err as Error)?.message ?? err) });
    }
    return;
  }
  if (!loader) return;
  try {
    post({ type: 'done', id: msg.id, done: await runPhpIn(loader, msg.req) });
  } catch (err) {
    post({ type: 'done', id: msg.id, done: { out: '', err: `php: ${String((err as Error)?.message ?? err)}`, code: 255, changes: { dirs: [], files: [], deleted: [] } } });
  }
};
