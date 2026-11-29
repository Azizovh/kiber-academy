/*
 * Real PHP 8.3 (php-wasm, WebAssembly, ~23 MB) for the terminal's `php` and the hidden tests of PHP labs.
 * Loaded on demand, like Pyodide: in the browser it runs in a Web Worker (php.worker.ts) that is terminated on
 * Ctrl+C or after PHP_TIME_LIMIT seconds — php-wasm does not enforce max_execution_time; in tests (Node) and where a
 * worker cannot start it runs in-process. Each run gets a snapshot of the lab's files and returns the changes.
 */

import type { ShellState } from '../terminal/shell';
import { PHP_TIME_LIMIT, runPhpIn, type PhpDone, type PhpRequest } from './phpCore';
import { applyChanges, snapshot } from './python';

export type PhpIn = { type: 'init' } | { type: 'run'; id: number; req: PhpRequest };
export type PhpOut = { type: 'ready' } | { type: 'failed'; message: string } | { type: 'done'; id: number; done: PhpDone };

export interface PhpRun {
  out: string;
  err: string;
  code: number;
}

export const PHP_VERSION = '8.3.36';

let mode: 'worker' | 'inline' | null = null;
let loading: Promise<void> | null = null;
let worker: Worker | null = null;
let workerReady: Promise<void> | null = null;
let inlineLoader: unknown = null;
let seq = 0;
let current: { id: number; done: (d: PhpDone) => void; kill: (why: 'stop' | 'timeout') => void } | null = null;

const canUseWorker = () => typeof window !== 'undefined' && typeof Worker !== 'undefined';

function spawnWorker(): Promise<void> {
  return new Promise((resolve, reject) => {
    let w: Worker;
    try {
      w = new Worker(new URL('./php.worker.ts', import.meta.url), { type: 'module' });
    } catch (err) {
      reject(err);
      return;
    }
    worker = w;
    w.onmessage = (e: MessageEvent<PhpOut>) => {
      const msg = e.data;
      if (msg.type === 'ready') resolve();
      else if (msg.type === 'failed') reject(new Error(msg.message));
      else if (current && msg.id === current.id) current.done(msg.done);
    };
    w.onerror = (e) => {
      e.preventDefault();
      reject(new Error(e.message || 'PHP worker could not start'));
    };
    w.postMessage({ type: 'init' } satisfies PhpIn);
  });
}

async function loadInline(): Promise<void> {
  if (typeof window === 'undefined') {
    // Tests: the Node build of the same PHP. A variable keeps Vite from bundling it into the page.
    const pkg = '@php-wasm/node-8-3';
    const mod = (await import(/* @vite-ignore */ pkg)) as { getPHPLoaderModule: () => Promise<unknown> };
    inlineLoader = await mod.getPHPLoaderModule();
  } else inlineLoader = await import('php-wasm-8-3');
  mode = 'inline';
}

/** Downloads PHP once; later calls return the same promise. */
export function loadPhp(): Promise<void> {
  if (mode) return Promise.resolve();
  loading ??= (async () => {
    if (canUseWorker()) {
      try {
        workerReady = spawnWorker();
        await workerReady;
        mode = 'worker';
        return;
      } catch (err) {
        console.warn('[php] worker unavailable, running in the page:', err);
        worker?.terminate();
        worker = null;
      }
    }
    await loadInline();
  })();
  return loading;
}

export const phpReady = () => mode !== null;

function kill(why: 'stop' | 'timeout'): boolean {
  if (mode !== 'worker' || !current) return false;
  const job = current;
  current = null;
  worker?.terminate();
  worker = null;
  workerReady = spawnWorker().catch(async (err) => {
    console.warn('[php] worker restart failed, running in the page:', err);
    await loadInline();
  });
  job.kill(why);
  return true;
}

/** Throws the running PHP program away (Ctrl+C). Returns false when nothing was running. */
export const stopPhp = () => kill('stop');

let queue: Promise<unknown> = Promise.resolve();
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

const NOT_LOADED: PhpRun = { out: '', err: 'php: PHP hali yuklanmagan — bu lab PHP bilan ishlamaydi yoki sahifani qayta ochish kerak.', code: 1 };

const KILLED = {
  stop: '^C',
  timeout: `PHP Fatal error:  Maximum execution time of ${PHP_TIME_LIMIT} seconds exceeded (dastur to'xtatildi — cheksiz sikl bormi?)`,
};

/** Runs `php ARGS` in the lab's file system and applies the files the program created, changed or deleted. */
export function runPhp(state: ShellState, args: string[]): Promise<PhpRun> {
  if (!mode) return Promise.resolve(NOT_LOADED);
  return enqueue(async () => {
    if (mode === 'worker') await workerReady;
    const req: PhpRequest = { snap: snapshot(state), args, cwd: state.cwd };
    const finish = (d: PhpDone): PhpRun => {
      applyChanges(state, d.changes);
      return { out: d.out, err: d.err, code: d.code };
    };
    if (mode === 'inline') return finish(await runPhpIn(inlineLoader, req));
    return new Promise<PhpRun>((resolve) => {
      const id = ++seq;
      const timer = setTimeout(() => kill('timeout'), PHP_TIME_LIMIT * 1000);
      current = {
        id,
        done: (d) => {
          clearTimeout(timer);
          current = null;
          resolve(finish(d));
        },
        kill: (why) => {
          clearTimeout(timer);
          resolve({ out: '', err: KILLED[why], code: why === 'stop' ? 130 : 255 });
        },
      };
      worker!.postMessage({ type: 'run', id, req } satisfies PhpIn);
    });
  });
}
