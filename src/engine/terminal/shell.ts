import { buildFs, canAccess, chownTree, getNode, resolvePath, dirname, type FsDir, type FsSpec } from './fs';
import { COMMANDS } from './commands';
import { createNet, type NetSpec, type NetState } from './net';
import { createSystem, type SystemSpec, type SystemState } from './system';
import { createPackages, type SysInfoSpec } from './users';
import { createWin, type WinSpec, type WinState } from '../pwsh/state';
import { completePs, runPsLine } from '../pwsh';
import { createDocker, type DockerSpec, type DockerState } from './docker';
import { createK8s, type K8sSpec, type K8sState } from './kube';
import { createRepos, type GitRepoSpec, type GitState } from './git';
import type { NpmSpec } from './codesec';
import { createSiem, type SiemSpec, type SiemState } from '../siem/types';
import { buildDatabase } from '../runtime/sql';
import { isPromise, type Maybe } from './maybe';
import { runScriptFile, runSource, type BashHost } from './bash';

export interface ShellInit {
  fs: FsSpec;
  user?: string;
  host?: string;
  /** Defaults to the user's home directory. */
  cwd?: string;
  /** Running processes, services and sockets (ps, systemctl, ss). */
  system?: SystemSpec;
  /** Extra hosts on the simulated network (ip, ping, curl, dig, nc). */
  net?: NetSpec;
  /** Sessions, logins, memory and installed packages (who, last, free, apt). */
  sysinfo?: SysInfoSpec;
  /** A Windows machine: the terminal becomes PowerShell and `fs` is the C: drive. */
  windows?: WinSpec;
  /** A Docker engine with images and containers (docker, trivy). */
  docker?: DockerSpec;
  /** A Kubernetes cluster kubectl talks to. */
  k8s?: K8sSpec;
  /** Git repositories (their working trees are written into `fs`). */
  git?: GitRepoSpec[];
  /** Advisories npm audit checks package-lock.json against. */
  npm?: NpmSpec;
  /** A SIEM (Splunk indexes, Sentinel tables) the lab's SIEM pane searches. */
  siem?: SiemSpec;
  /** SQLite database files to create: absolute path -> SQL script (needs loadSql() first; see runtime/sql.ts). */
  sqlite?: Record<string, string>;
  /** whois answers: domain or IP -> the registry text (documentation ranges and example domains have defaults). */
  whois?: Record<string, string>;
}

export interface ShellState {
  root: FsDir;
  cwd: string;
  prevCwd: string;
  user: string;
  host: string;
  home: string;
  history: string[];
  system: SystemState;
  net: NetState;
  sysinfo: SysInfoSpec;
  packages: Set<string>;
  /** Shell variables set with NAME=value (also inside scripts). */
  vars: Record<string, string>;
  /** Present when the terminal is PowerShell on a Windows machine. */
  win?: WinState;
  docker?: DockerState;
  k8s?: K8sState;
  git?: GitState;
  npm?: NpmSpec;
  siem?: SiemState;
  /** Shell functions defined in this session (bash.ts). */
  funcs?: Record<string, unknown>;
  /** File-creation mask (umask); new files get 0666 & ~umask, directories 0777 & ~umask. */
  umask: number;
  /** Background jobs started with `cmd &` (jobs.ts). */
  jobs: { id: number; pid: number; cmd: string; out: string; running: boolean }[];
  /** Commands queued with `at` (admin.ts). */
  atJobs: { id: number; when: number; cmd: string; user: string }[];
  /** Counter behind deterministic "random" values (openssl rand): a replayed lab gives the same bytes. */
  randCounter: number;
  whois: Record<string, string>;
  /** Set by the terminal: asks the learner for a line (bash `read`); resolves null on Ctrl+C. */
  requestInput?: (prompt: string) => Promise<string | null>;
  /** Set by the terminal: output of a running line, shown before the line finishes (a script waiting in read). */
  liveOutput?: (text: string, err: boolean) => void;
  /** Servers started in the background on this machine (serve.ts). */
  servers?: import('./serve').LocalServers;
  /** Set while a `cmd &` line runs; outFile is where its stdout goes (nc -l > file). */
  background?: { outFile?: string };
  /** Set by the terminal: opens a full-screen program (nano, vim, less); resolves the saved text or null. */
  requestScreen?: (req: import('./screens').ScreenRequest) => Promise<string | null>;
  /** Set by the lab page: a file was saved from a full-screen editor (journalled like a code-editor save). */
  onFileSaved?: (path: string, content: string) => void;
  /** Result sets of the last sqlite3 run (lab checks compare rows, whatever the output mode was). */
  sqliteLast?: { file: string; sql: string; results: SqlResultSet[] };
}

export interface SqlResultSet {
  columns: string[];
  rows: (string | number | null | Uint8Array)[][];
}

export interface CmdResult {
  out: string;
  /** Error text; shown in the terminal even inside a pipeline. */
  err?: string;
  code: number;
  clear?: boolean;
  /** Output does not end a line (echo -n); the next command in a pipe then gets no trailing newline. */
  noNewline?: boolean;
  /** The terminal already showed this output while it ran (python3 live output): do not show it live again. */
  streamed?: boolean;
}

export interface CmdCtx {
  state: ShellState;
  /** Effective user (root under sudo). */
  user: string;
  stdin: string | null;
  /** Run another command line as `user` (used by sudo). */
  run: (argv: string[], user: string) => CmdResult;
  /** Like run, but may wait when the caller can (sudo nano opens the editor as root). */
  runMaybe: (argv: string[], user: string) => Maybe<CmdResult>;
  commandNames: () => string[];
  /** Output goes to a pipe or a file, not the screen (ls then prints one name per line, as the real one does). */
  piped?: boolean;
  /** Real programs print a final newline; piped text here has it stripped. True when the previous stage was echo -n. */
  stdinNoNewline?: boolean;
  /** The caller can wait for a Promise (the terminal does; sudo, find -exec, xargs and execLine cannot). */
  allowAsync?: boolean;
}

export type Command = (args: string[], ctx: CmdCtx) => CmdResult;
/** A command that may have to wait (python3 runs in a Web Worker). */
export type AsyncCommand = (args: string[], ctx: CmdCtx) => Maybe<CmdResult>;
/** A lab-specific command; returning a string means success with that output. */
export type CustomCommand = (args: string[], ctx: CmdCtx) => CmdResult | string;

export interface ExecResult {
  output: string;
  code: number;
  clear: boolean;
}

export const ok = (out = ''): CmdResult => ({ out, code: 0 });
export const fail = (err: string, code = 1): CmdResult => ({ out: '', err, code });

export function createShell(init: ShellInit): ShellState {
  const user = init.user ?? 'talaba';
  const home = init.windows ? `/Users/${user}` : user === 'root' ? '/root' : `/home/${user}`;
  const root = buildFs(init.fs);
  const homeNode = getNode(root, home);
  if (homeNode) chownTree(homeNode, user);
  for (const [path, script] of Object.entries(init.sqlite ?? {})) {
    const parent = getNode(root, dirname(path));
    if (!parent || parent.type !== 'dir') throw new Error(`sqlite: no directory for ${path}`);
    parent.children[path.slice(path.lastIndexOf('/') + 1)] = { type: 'file', content: buildDatabase(script), mode: 0o644, owner: user };
  }
  const tmp = getNode(root, '/tmp');
  // /tmp: everyone may write, only the owner may delete (sticky bit), as on a real system.
  if (tmp) tmp.mode = 0o1777;
  return {
    root,
    cwd: init.cwd ?? (homeNode ? home : '/'),
    prevCwd: init.cwd ?? (homeNode ? home : '/'),
    user,
    host: init.host ?? (init.windows ? init.windows.computer ?? 'WIN-LAB' : 'kali'),
    home,
    history: [],
    system: createSystem(init.system),
    net: createNet(init.net),
    sysinfo: init.sysinfo ?? {},
    packages: createPackages(init.sysinfo),
    vars: {},
    umask: 0o022,
    jobs: [],
    atJobs: [],
    randCounter: 0,
    whois: init.whois ?? {},
    ...(init.windows ? { win: createWin(init.windows, user) } : {}),
    ...(init.docker ? { docker: createDocker(init.docker) } : {}),
    ...(init.k8s ? { k8s: createK8s(init.k8s) } : {}),
    ...(init.git ? { git: createRepos(init.git, root) } : {}),
    ...(init.npm ? { npm: JSON.parse(JSON.stringify(init.npm)) as NpmSpec } : {}),
    ...(init.siem ? { siem: createSiem(init.siem) } : {}),
  };
}

export function promptPath(state: ShellState): string {
  if (state.win) return 'C:' + (state.cwd === '/' ? '\\' : state.cwd.replace(/\//g, '\\'));
  if (state.cwd === state.home) return '~';
  if (state.cwd.startsWith(state.home + '/')) return '~' + state.cwd.slice(state.home.length);
  return state.cwd;
}

/* ── globbing ────────────────────────────────────────────────────────── */

function globToRegExp(glob: string): RegExp {
  const src = glob.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]');
  return new RegExp(`^${src}$`);
}

/** Expands * and ? in the last path component; an unmatched pattern stays as typed, as in bash. */
function glob(state: ShellState, text: string): string[] {
  const slash = text.lastIndexOf('/');
  const dirPart = slash === -1 ? '' : text.slice(0, slash + 1);
  const pattern = slash === -1 ? text : text.slice(slash + 1);
  if (!/[*?]/.test(pattern)) return [text];
  const dirNode = getNode(state.root, resolvePath(state.cwd, dirPart || '.', state.home));
  if (!dirNode || dirNode.type !== 'dir') return [text];
  const re = globToRegExp(pattern);
  const matches = Object.keys(dirNode.children)
    .filter((name) => re.test(name) && (pattern.startsWith('.') || !name.startsWith('.')))
    .sort()
    .map((name) => dirPart + name);
  return matches.length ? matches : [text];
}

/* ── execution ───────────────────────────────────────────────────────── */

/** Runs one simple command: a lab command, a script file, or an entry of COMMANDS. */
function runArgv(
  state: ShellState,
  argv: string[],
  user: string,
  stdin: string | null,
  custom: Record<string, CustomCommand>,
  depth = 0,
  piped = false,
  stdinNoNewline = false,
  allowAsync = false,
): Maybe<CmdResult> {
  const [name, ...args] = argv;
  if (!name) return ok();
  const ctx: CmdCtx = {
    state,
    user,
    stdin,
    // sudo, find -exec and xargs use the result at once, so what they run has to be synchronous.
    run: (innerArgv, asUser) => runArgv(state, innerArgv, asUser, stdin, custom, depth, piped, false, false) as CmdResult,
    runMaybe: (innerArgv, asUser) => runArgv(state, innerArgv, asUser, stdin, custom, depth, piped, false, allowAsync),
    commandNames: () => [...new Set([...Object.keys(COMMANDS), ...Object.keys(custom)])].sort(),
    piped,
    stdinNoNewline,
    allowAsync,
  };
  if ((name === 'bash' || name === 'sh') && args.length && !args[0]!.startsWith('-')) {
    return runScriptFile(hostFor(state, custom), args[0]!, args.slice(1), user, depth, false, allowAsync, !piped);
  }
  if (name.includes('/')) return runScriptFile(hostFor(state, custom), name, args, user, depth, true, allowAsync, !piped);
  const lab = custom[name];
  if (lab) {
    const res = lab(args, ctx);
    return typeof res === 'string' ? ok(res) : res;
  }
  const cmd = COMMANDS[name];
  if (!cmd) return fail(`${name}: command not found\n(bunday buyruq yo'q — ro'yxat uchun: help)`, 127);
  return cmd(args, ctx);
}

function writeRedirect(state: ShellState, redirect: { path: string; append: boolean }, text: string): string | null {
  const abs = resolvePath(state.cwd, redirect.path, state.home);
  const parent = getNode(state.root, dirname(abs));
  if (!parent || parent.type !== 'dir') return `bash: ${redirect.path}: No such file or directory`;
  const name = abs.slice(abs.lastIndexOf('/') + 1);
  const existing = parent.children[name];
  const body = text === '' ? '' : text + '\n';
  // The shell itself opens the file, so `sudo cmd > file` still writes as the plain user.
  if (existing) {
    if (existing.type === 'dir') return `bash: ${redirect.path}: Is a directory`;
    if (!canAccess(existing, state.user, 'w')) return `bash: ${redirect.path}: Permission denied`;
    existing.content = redirect.append ? existing.content + body : body;
  } else {
    if (!canAccess(parent, state.user, 'w')) return `bash: ${redirect.path}: Permission denied`;
    parent.children[name] = { type: 'file', content: body, mode: 0o666 & ~state.umask, owner: state.user };
  }
  return null;
}

/** What the bash interpreter (bash.ts) needs from this machine. */
function hostFor(state: ShellState, custom: Record<string, CustomCommand>): BashHost {
  return {
    state,
    custom,
    runArgv: (argv, user, stdin, depth, piped, stdinNoNewline, allowAsync) => runArgv(state, argv, user, stdin, custom, depth, piped, stdinNoNewline, allowAsync),
    writeFile: (path, text, append) => writeRedirect(state, { path, append }, text),
    glob: (pattern) => glob(state, pattern),
  };
}

function startLine(state: ShellState, line: string, custom: Record<string, CustomCommand>, allowAsync: boolean): Maybe<ExecResult> {
  const trimmed = line.trim();
  if (!trimmed) return { output: '', code: 0, clear: false };
  state.history.push(trimmed);
  if (state.win) return runPsLine(state, trimmed);
  return runSource(hostFor(state, custom), trimmed, { user: state.user, allowAsync });
}

/** Execute one command line; mutates `state`. Synchronous: a command that would have to wait (python3) refuses. */
export function execLine(
  state: ShellState,
  line: string,
  custom: Record<string, CustomCommand> = {},
): ExecResult {
  const res = startLine(state, line, custom, false);
  if (isPromise(res)) throw new Error('execLine: a command went asynchronous although allowAsync was false');
  return res;
}

/** Execute one command line where waiting is possible (the terminal, lab solutions): python3 works here. */
export async function execLineAsync(
  state: ShellState,
  line: string,
  custom: Record<string, CustomCommand> = {},
): Promise<ExecResult> {
  return startLine(state, line, custom, true);
}

/** Tab completion: the completed line, or the candidates when ambiguous. */
export function complete(
  state: ShellState,
  line: string,
  custom: Record<string, CustomCommand> = {},
): { line: string; options: string[] } {
  if (state.win) return completePs(state, line);
  const m = /(?:^|[\s|;&>])([^\s|;&>]*)$/.exec(line);
  const word = m ? m[1]! : '';
  const before = line.slice(0, line.length - word.length);
  const isCommand = /(^|[|;&]\s*)$/.test(before) || /^\s*sudo\s+$/.test(before);

  let candidates: string[];
  let base = '';
  if (isCommand && !word.includes('/')) {
    candidates = [...new Set([...Object.keys(COMMANDS), ...Object.keys(custom)])];
  } else {
    const slash = word.lastIndexOf('/');
    base = slash === -1 ? '' : word.slice(0, slash + 1);
    const dirNode = getNode(state.root, resolvePath(state.cwd, base || '.', state.home));
    if (!dirNode || dirNode.type !== 'dir') return { line, options: [] };
    candidates = Object.entries(dirNode.children).map(([name, n]) => (n.type === 'dir' ? name + '/' : name));
  }
  const prefix = word.slice(base.length);
  const hits = candidates.filter((c) => c.startsWith(prefix) && (prefix.startsWith('.') || !c.startsWith('.'))).sort();
  if (!hits.length) return { line, options: [] };
  if (hits.length === 1) {
    const hit = hits[0]!;
    return { line: before + base + hit + (hit.endsWith('/') ? '' : ' '), options: [] };
  }
  let common = hits[0]!;
  for (const h of hits) while (!h.startsWith(common)) common = common.slice(0, -1);
  return { line: before + base + common, options: common.length > prefix.length ? [] : hits };
}
