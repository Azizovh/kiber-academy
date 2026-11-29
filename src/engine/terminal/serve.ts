/*
 * Servers the learner starts on this machine (course plan, Linux lesson 14): `python3 -m http.server` and `nc -l`.
 *
 * Nothing runs in parallel (see jobs.ts). A server started with `&` registers itself here; curl/wget to localhost
 * then read files from the directory it serves, and `nc 127.0.0.1 PORT < file` delivers the file to the listener
 * (into the file its `> out` redirect named, or into the job's output for `fg`). In the foreground a server would
 * block the terminal, so the command explains how to start it in the background instead.
 */

import { getNode, resolvePath } from './fs';
import { nowMs, writeFile } from './files';
import { fail, ok, type CmdCtx, type CmdResult } from './shell';

export interface LocalServers {
  /** port -> absolute directory served by python3 -m http.server */
  http: Record<number, { dir: string; pid: number }>;
  /** port -> nc listener; `outFile` is where its stdout was redirected (absolute), if anywhere */
  nc: Record<number, { pid: number; outFile?: string }>;
  /** port -> ssh forward: -L leads to host:port behind the bastion, -D is a SOCKS proxy into the bastion's network. */
  fwd?: Record<number, Forward>;
}

export type Forward = { kind: 'L'; host: string; port: number; via: string; pid: number } | { kind: 'D'; via: string; pid: number };

/** The live ssh forward on 127.0.0.1:PORT, if any (net.ts: curl to localhost and curl --socks5). */
export function forwardAt(state: CmdCtx['state'], port: number): Forward | null {
  const f = state.servers?.fwd?.[port];
  return f && alive(state, f.pid) ? f : null;
}

/**
 * ssh -L/-D started in the background (`ssh -f -N ...` or `... &`): opens 127.0.0.1:PORT and records where it leads.
 * Returns the lines ssh prints, or an error.
 */
export function openForward(
  ctx: CmdCtx,
  spec: { kind: 'L'; host: string; port: number; via: string } | { kind: 'D'; via: string },
  localPort: number,
  cmd: string,
): string | null {
  if (portInUse(ctx.state, localPort)) return `bind [127.0.0.1]:${localPort}: Address already in use\nchannel_setup_fwd_listener_tcpip: cannot listen to port: ${localPort}`;
  const pid = ctx.state.system.nextPid++;
  ctx.state.system.sockets.push({ proto: 'tcp', local: `127.0.0.1:${localPort}`, pid });
  ctx.state.system.procs.push({ pid, ppid: 1, user: ctx.user, cmd, cpu: 0, mem: 0.2, start: new Date(nowMs(ctx)).toISOString().slice(11, 16) });
  const all = servers(ctx.state);
  all.fwd ??= {};
  all.fwd[localPort] = { ...spec, pid } as Forward;
  return null;
}

export function servers(state: CmdCtx['state']): LocalServers {
  state.servers ??= { http: {}, nc: {} };
  return state.servers;
}

/** kill PID, killall and pkill remove the process row; the server is gone with it. */
const alive = (state: CmdCtx['state'], pid: number) => state.system.procs.some((p) => p.pid === pid);

const ADDR_IN_USE = (port: number) => `OSError: [Errno 98] Address already in use (port ${port})`;

function portInUse(state: CmdCtx['state'], port: number): boolean {
  return state.system.sockets.some((s) => s.proto === 'tcp' && s.local.endsWith(`:${port}`));
}

/** Socket and process rows, so ss/netstat/ps show the server; the pid is the one addJob is about to hand out. */
function register(ctx: CmdCtx, port: number, cmd: string): number {
  const pid = ctx.state.system.nextPid;
  ctx.state.system.sockets.push({ proto: 'tcp', local: `0.0.0.0:${port}`, pid });
  ctx.state.system.procs.push({ pid, ppid: 1, user: ctx.user, cmd, cpu: 0, mem: 0.3, start: new Date(nowMs(ctx)).toISOString().slice(11, 16) });
  return pid;
}

function unregister(state: CmdCtx['state'], pid: number) {
  state.system.sockets = state.system.sockets.filter((s) => s.pid !== pid);
  state.system.procs = state.system.procs.filter((p) => p.pid !== pid);
  const job = state.jobs.find((j) => j.pid === pid);
  if (job) job.running = false;
}

/** Called when a job is killed (kill %n, kill PID): a server's port closes with it. */
export function stopServer(state: CmdCtx['state'], pid: number) {
  const s = state.servers;
  if (!s) return;
  for (const [port, h] of Object.entries(s.http)) if (h.pid === pid) delete s.http[Number(port)];
  for (const [port, l] of Object.entries(s.nc)) if (l.pid === pid) delete s.nc[Number(port)];
  for (const [port, f] of Object.entries(s.fwd ?? {})) if (f.pid === pid) delete s.fwd![Number(port)];
  state.system.sockets = state.system.sockets.filter((x) => x.pid !== pid);
  state.system.procs = state.system.procs.filter((p) => p.pid !== pid);
}

const FOREGROUND_NOTE = (example: string) =>
  `(Haqiqiy terminal shu yerda kutib qoladi — server ishlab turadi, Ctrl+C bilan to'xtaydi. Simulyatorda boshqa buyruq yozishingiz uchun uni fonda ishga tushiring:\n  ${example})`;

/* ── python3 -m http.server ───────────────────────────────────────────── */

export function httpServer(args: string[], ctx: CmdCtx): CmdResult {
  let port = 8000;
  let bind = '0.0.0.0';
  let dir = ctx.state.cwd;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '--bind' || a === '-b') bind = args[++i] ?? bind;
    else if (a === '--directory' || a === '-d') dir = resolvePath(ctx.state.cwd, args[++i] ?? '.', ctx.state.home);
    else if (/^\d+$/.test(a)) port = Number(a);
  }
  const node = getNode(ctx.state.root, dir);
  if (!node || node.type !== 'dir') return fail(`FileNotFoundError: [Errno 2] No such file or directory: '${dir}'`);
  if (port < 1024 && ctx.user !== 'root') return fail('PermissionError: [Errno 13] Permission denied\n(1024 dan kichik portlarni faqat root ocha oladi — 8000 kabi port tanlang)');
  const banner = `Serving HTTP on ${bind} port ${port} (http://${bind}:${port}/) ...`;
  if (!ctx.state.background) return ok(`${banner}\n${FOREGROUND_NOTE(`python3 -m http.server ${port} &`)}`);
  if (portInUse(ctx.state, port)) return fail(ADDR_IN_USE(port));
  const pid = register(ctx, port, `python3 -m http.server ${port}`);
  servers(ctx.state).http[port] = { dir, pid };
  return ok(banner);
}

function stamp(ctx: CmdCtx): string {
  const d = new Date(nowMs(ctx));
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  return `${String(d.getUTCDate()).padStart(2, '0')}/${mon}/${d.getUTCFullYear()} ${d.toISOString().slice(11, 19)}`;
}

/** curl/wget to localhost:PORT. Null when no python server listens there. */
export function serveLocal(ctx: CmdCtx, port: number, path: string, method: string): { status: number; headers: Record<string, string>; body: string } | null {
  const srv = ctx.state.servers?.http[port];
  if (!srv || !alive(ctx.state, srv.pid)) return null;
  const clean = decodeURIComponent(path.replace(/[?#].*$/, '')) || '/';
  const abs = resolvePath(srv.dir, '.' + clean, srv.dir);
  // http.server never serves outside its directory.
  const inside = abs === srv.dir || abs.startsWith(srv.dir === '/' ? '/' : srv.dir + '/');
  const node = inside ? getNode(ctx.state.root, abs) : null;
  const server = 'SimpleHTTP/0.6 Python/3.12.3';
  let res: { status: number; headers: Record<string, string>; body: string };
  if (method !== 'GET' && method !== 'HEAD') {
    res = { status: 501, headers: { Server: server, 'Content-Type': 'text/html;charset=utf-8' }, body: `<h1>Error response</h1>\n<p>Error code: 501</p>\n<p>Message: Unsupported method ('${method}').</p>` };
  } else if (!node) {
    res = { status: 404, headers: { Server: server, 'Content-Type': 'text/html;charset=utf-8' }, body: '<h1>Error response</h1>\n<p>Error code: 404</p>\n<p>Message: File not found.</p>' };
  } else if (node.type === 'dir') {
    const names = Object.keys(node.children).sort().map((n) => (node.children[n]!.type === 'dir' ? n + '/' : n));
    const body = [`<!DOCTYPE HTML>`, `<html><head><title>Directory listing for ${clean}</title></head>`, `<body><h1>Directory listing for ${clean}</h1>`, '<hr>', '<ul>', ...names.map((n) => `<li><a href="${n}">${n}</a></li>`), '</ul>', '<hr>', '</body></html>'].join('\n');
    res = { status: 200, headers: { Server: server, 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': String(body.length) }, body };
  } else {
    const type = /\.html?$/.test(abs) ? 'text/html' : /\.(sh|txt|py|conf|log)$/.test(abs) ? 'text/plain' : 'application/octet-stream';
    res = { status: 200, headers: { Server: server, 'Content-Type': type, 'Content-Length': String(node.content.length) }, body: node.content.replace(/\n$/, '') };
  }
  // The server's access log, what `fg` shows: who asked for what.
  const job = ctx.state.jobs.find((j) => j.pid === srv.pid);
  if (job) job.out += `${job.out ? '\n' : ''}127.0.0.1 - - [${stamp(ctx)}] "${method} ${path} HTTP/1.1" ${res.status} -`;
  return res;
}

/* ── nc -l and sending to it ───────────────────────────────────────────── */

export function ncListen(args: string[], ctx: CmdCtx): CmdResult {
  const flags = args.filter((a) => a.startsWith('-')).join('');
  const pi = args.indexOf('-p');
  const portWord = pi >= 0 ? args[pi + 1] : [...args].reverse().find((a) => /^\d+$/.test(a));
  // -lvnp 4444: the port follows the flag group that ends in p.
  const port = Number(portWord ?? args.find((a, i) => /^-[a-z]*p$/.test(args[i - 1] ?? '') && /^\d+$/.test(a)));
  if (!port) return fail('Ishlatilishi: nc -lvnp PORT   (tinglash: -l, batafsil: -v, DNS so\'ramaslik: -n, port: -p)');
  if (port < 1024 && ctx.user !== 'root') return fail(`Can't grab 0.0.0.0:${port} with bind : Permission denied`);
  const line = flags.includes('v') ? `listening on [any] ${port} ...` : '';
  if (!ctx.state.background) return { out: '', ...(line ? { err: `${line}\n${FOREGROUND_NOTE(`nc -lvnp ${port} > qabul.txt &`)}` } : { err: FOREGROUND_NOTE(`nc -lvnp ${port} > qabul.txt &`) }), code: 0 };
  if (portInUse(ctx.state, port)) return fail(`Can't grab 0.0.0.0:${port} with bind : Address already in use`);
  const pid = register(ctx, port, `nc ${args.join(' ')}`);
  servers(ctx.state).nc[port] = { pid, outFile: ctx.state.background.outFile };
  return { out: '', ...(line ? { err: line } : {}), code: 0 };
}

/** `nc 127.0.0.1 PORT` with stdin: hands the data to a local listener. Null when nothing listens there. */
export function ncSend(ctx: CmdCtx, port: number, verbose: boolean): CmdResult | null {
  const l = ctx.state.servers?.nc[port];
  if (!l || !alive(ctx.state, l.pid)) return null;
  const data = ctx.stdin === null ? '' : ctx.stdin + (ctx.stdinNoNewline || ctx.stdin === '' ? '' : '\n');
  const job = ctx.state.jobs.find((j) => j.pid === l.pid);
  const from = `connect to [127.0.0.1] from localhost [127.0.0.1] ${40000 + (ctx.state.system.nextPid % 20000)}`;
  if (l.outFile) {
    // The listener's shell opened the file when it started; the received bytes land there.
    const problem = writeFile(ctx, l.outFile, data, true);
    if (problem) return fail(`nc: ${problem}`);
    if (job) job.out += `${job.out ? '\n' : ''}${from}`;
  } else if (job) {
    job.out += `${job.out ? '\n' : ''}${from}\n${data.replace(/\n$/, '')}`;
  }
  // Without -k a listener takes one connection, then exits.
  delete servers(ctx.state).nc[port];
  unregister(ctx.state, l.pid);
  return ok(verbose ? `localhost [127.0.0.1] ${port} open` : '');
}

