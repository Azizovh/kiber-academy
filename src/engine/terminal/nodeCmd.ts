/*
 * node: JavaScript for the course plan's programming module (m0, JavaScript lesson). The learner's code runs in the page
 * itself, so it can use the simulator directly: require('fs') reads and writes the lab's files, fetch() asks the lab's
 * simulated hosts, process.argv carries the arguments. Loops get a guard (a counter and a clock) so an endless loop
 * stops with an error instead of freezing the page; window, document and the page's storage are hidden from the code.
 * Output follows Node: console.log of objects looks like util.inspect, an uncaught error ends with "Node.js v20.18.0".
 */

import { fail, ok, type AsyncCommand, type CmdCtx, type CmdResult } from './shell';
import { getNode, resolvePath, dirname, basename } from './fs';
import { writeFile } from './files';
import { fetchPage } from './net';

export const NODE_VERSION = 'v20.18.0';
const LOOP_LIMIT = 1_000_000;
const TIME_LIMIT_MS = 3000;

class ExitSignal {
  constructor(readonly code: number) {}
}

/** util.inspect, the parts console.log shows for plain data. */
export function inspect(v: unknown, depth = 0, seen = new Set<unknown>()): string {
  if (typeof v === 'string') return depth === 0 ? v : `'${v.replace(/'/g, "\\'")}'`;
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v) + (typeof v === 'bigint' ? 'n' : '');
  if (v === undefined) return 'undefined';
  if (v === null) return 'null';
  if (typeof v === 'function') return `[Function: ${v.name || '(anonymous)'}]`;
  if (typeof v === 'symbol') return v.toString();
  if (v instanceof Error) return `${v.name}: ${v.message}`;
  if (seen.has(v)) return '[Circular *1]';
  if (depth > 2) return Array.isArray(v) ? '[Array]' : '[Object]';
  seen.add(v);
  const inner = (x: unknown) => inspect(x, depth + 1, seen);
  const key = (k: string) => (/^[A-Za-z_$][\w$]*$/.test(k) ? k : `'${k}'`);
  let open = '{';
  let close = '}';
  let parts: string[];
  if (Array.isArray(v)) {
    open = '[';
    close = ']';
    parts = v.map(inner);
  } else if (v instanceof Map) {
    open = `Map(${v.size}) {`;
    parts = [...v.entries()].map(([k, x]) => `${inner(k)} => ${inner(x)}`);
  } else if (v instanceof Set) {
    open = `Set(${v.size}) {`;
    parts = [...v].map(inner);
  } else parts = Object.entries(v as Record<string, unknown>).map(([k, x]) => `${key(k)}: ${inner(x)}`);
  seen.delete(v);
  if (!parts.length) return `${open}${close}`;
  const flat = `${open} ${parts.join(', ')} ${close}`;
  // Like util.inspect: a long top-level value is broken into one entry per line.
  return flat.length > 72 && depth === 0 ? `${open}\n  ${parts.join(',\n  ')}\n${close}` : flat;
}

/** Adds a guard call at the start of every loop body with braces (for, while, do). */
export function guardLoops(src: string): string {
  return src
    .replace(/\b(for|while)\s*\(((?:[^()]|\((?:[^()]|\([^()]*\))*\))*)\)\s*\{/g, (m) => `${m}__guard();`)
    .replace(/\bdo\s*\{/g, 'do {__guard();');
}

interface RunOpts {
  ctx: CmdCtx;
  /** Absolute path of the main file (or a pseudo path for -e). */
  file: string;
  source: string;
  argv: string[];
}

export function runJs({ ctx, file, source, argv }: RunOpts): Promise<CmdResult> {
  const out: string[] = [];
  const err: string[] = [];
  const timers: { at: number; fn: () => void }[] = [];
  let steps = 0;
  const started = Date.now();
  const guard = () => {
    steps++;
    if (steps > LOOP_LIMIT || (steps % 1000 === 0 && Date.now() - started > TIME_LIMIT_MS)) throw new RangeError('Sikl juda uzoq aylandi (cheksiz sikl?) — dastur to\'xtatildi');
  };
  const print = (target: string[]) => (...args: unknown[]) => target.push(args.map((a) => inspect(a)).join(' '));
  const console_ = { log: print(out), info: print(out), warn: print(err), error: print(err), table: (d: unknown) => out.push(inspect(d)) };

  const readFile = (p: string) => {
    const abs = resolvePath(ctx.state.cwd, p, ctx.state.home);
    const node = getNode(ctx.state.root, abs);
    if (!node) throw Object.assign(new Error(`ENOENT: no such file or directory, open '${p}'`), { code: 'ENOENT' });
    if (node.type === 'dir') throw Object.assign(new Error(`EISDIR: illegal operation on a directory, read`), { code: 'EISDIR' });
    return node.content;
  };
  const fs = {
    readFileSync: (p: string) => readFile(p),
    writeFileSync: (p: string, data: unknown) => {
      const problem = writeFile(ctx, p, String(data), false);
      if (problem) throw new Error(`EACCES: ${problem}`);
    },
    appendFileSync: (p: string, data: unknown) => {
      const problem = writeFile(ctx, p, String(data), true);
      if (problem) throw new Error(`EACCES: ${problem}`);
    },
    existsSync: (p: string) => getNode(ctx.state.root, resolvePath(ctx.state.cwd, p, ctx.state.home)) !== null,
    readdirSync: (p: string) => {
      const node = getNode(ctx.state.root, resolvePath(ctx.state.cwd, p, ctx.state.home));
      if (!node || node.type !== 'dir') throw new Error(`ENOENT: no such file or directory, scandir '${p}'`);
      return Object.keys(node.children).sort();
    },
  };
  const path = {
    join: (...parts: string[]) => parts.join('/').replace(/\/+/g, '/'),
    basename: (p: string) => basename(p),
    dirname: (p: string) => dirname(p),
    extname: (p: string) => /\.[^./]+$/.exec(p)?.[0] ?? '',
    resolve: (...parts: string[]) => resolvePath(ctx.state.cwd, parts.join('/'), ctx.state.home),
  };
  /** fetch against the lab's simulated network; resolves at once (the network is simulated). */
  const fetch_ = (url: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) => {
    const headers = Object.fromEntries(Object.entries(init.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
    const res = fetchPage(ctx, url, { method: (init.method ?? 'GET').toUpperCase(), headers, body: init.body ?? '' });
    if ('error' in res) return Promise.reject(new TypeError(`fetch failed (${res.error.replace(/^curl: \(\d+\) /, '')})`));
    const h = Object.fromEntries(Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), v]));
    return Promise.resolve({
      status: res.status,
      ok: res.status >= 200 && res.status < 300,
      headers: { get: (k: string) => h[k.toLowerCase()] ?? null },
      text: () => Promise.resolve(res.body),
      json: () => Promise.resolve(JSON.parse(res.body)),
    });
  };

  const cache = new Map<string, unknown>();
  const load = (abs: string, src: string, args: string[]): unknown => {
    if (/^\s*(import|export)\s/m.test(src)) throw new SyntaxError('Cannot use import statement outside a module (bu simulyatorda CommonJS: require va module.exports)');
    const module = { exports: {} as unknown };
    const require = (name: string) => {
      if (name === 'fs' || name === 'node:fs') return fs;
      if (name === 'path' || name === 'node:path') return path;
      if (name === 'process' || name === 'node:process') return process;
      if (!name.startsWith('.') && !name.startsWith('/')) throw Object.assign(new Error(`Cannot find module '${name}'\n(Bu simulyatorda faqat fs, path va o'z fayllaringiz: require('./fayl.js'))`), { code: 'MODULE_NOT_FOUND' });
      let target = resolvePath(dirname(abs), name, ctx.state.home);
      if (!getNode(ctx.state.root, target) && getNode(ctx.state.root, `${target}.js`)) target = `${target}.js`;
      if (cache.has(target)) return cache.get(target);
      const exportsOf = load(target, readFile(target), args);
      cache.set(target, exportsOf);
      return exportsOf;
    };
    const process = { argv: ['/usr/bin/node', ...args], env: { HOME: ctx.state.home, USER: ctx.state.user }, cwd: () => ctx.state.cwd, exit: (code = 0) => { throw new ExitSignal(code); }, platform: 'linux', version: NODE_VERSION };
    const setTimeout_ = (fn: () => void, ms = 0) => {
      timers.push({ at: ms, fn });
      return timers.length;
    };
    // Globals of the page are shadowed: the code sees Node's world, not the app.
    const fn = new Function(
      'require', 'module', 'exports', 'console', 'process', 'fetch', 'setTimeout', '__guard', '__filename', '__dirname',
      'window', 'document', 'localStorage', 'sessionStorage', 'indexedDB', 'globalThis', 'self', 'parent', 'top', 'XMLHttpRequest', 'navigator', 'location',
      `"use strict";\nreturn (async () => {\n${guardLoops(src)}\n})();`,
    );
    const done = fn(require, module, module.exports, console_, process, fetch_, setTimeout_, guard, abs, dirname(abs));
    cache.set(abs, module.exports);
    pending.push(done);
    return module.exports;
  };
  const pending: Promise<unknown>[] = [];

  const finish = (code: number, e?: unknown): CmdResult => {
    if (e !== undefined && !(e instanceof ExitSignal)) {
      const error = e as { name?: string; message?: string };
      err.push(`${file}`, '', `${error?.name ?? 'Error'}: ${error?.message ?? String(e)}`, '', `Node.js ${NODE_VERSION}`);
      code = 1;
    }
    const text = out.join('\n');
    return { out: text, ...(err.length ? { err: err.join('\n') } : {}), code };
  };

  try {
    load(file, source, [file, ...argv]);
  } catch (e) {
    return Promise.resolve(finish(e instanceof ExitSignal ? e.code : 1, e));
  }
  // Promise chains the code started without await (fetch(...).then(...)) settle in microtasks after the main body:
  // let a bounded number of them run, as Node's event loop would before exiting.
  const drain = async () => {
    for (let i = 0; i < 50; i++) await Promise.resolve();
  };
  return Promise.all(pending)
    .then(drain)
    .then(() => {
      // Timers run after the main code, in order of their delay (no real waiting).
      for (const t of [...timers].sort((a, b) => a.at - b.at)) t.fn();
    })
    .then(drain)
    .then(() => finish(0))
    .catch((e) => finish(e instanceof ExitSignal ? e.code : 1, e));
}

export const node: AsyncCommand = (args, ctx) => {
  if (args[0] === '--version' || args[0] === '-v') return ok(NODE_VERSION);
  if (!args.length) return fail("node: bu simulyatorda interaktiv > rejim yo'q. Kodni faylga yozing va ishga tushiring:\n  node app.js\nyoki bir qatorli kod:  node -e \"console.log(2 + 2)\"");
  if (args[0] === '-e' || args[0] === '-p') {
    const code = args[1];
    if (code === undefined) return fail('node: -e requires an argument');
    const src = args[0] === '-p' ? `console.log(${code})` : code;
    return runJs({ ctx, file: '[eval]', source: src, argv: args.slice(2) });
  }
  if (args[0]!.startsWith('-')) return fail(`node: bad option: ${args[0]}`);
  const abs = resolvePath(ctx.state.cwd, args[0]!, ctx.state.home);
  const n = getNode(ctx.state.root, abs) ?? getNode(ctx.state.root, `${abs}.js`);
  if (!n) return fail(`node:internal/modules/cjs/loader:1228\n  throw err;\n  ^\n\nError: Cannot find module '${abs}'\n\nNode.js ${NODE_VERSION}`);
  if (n.type === 'dir') return fail(`Error: Cannot find module '${abs}' (bu katalog)\n\nNode.js ${NODE_VERSION}`);
  return runJs({ ctx, file: abs, source: n.content, argv: args.slice(1) });
};
