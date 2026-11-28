/*
 * The bash language of the simulator: lexer, parser and interpreter. Commands themselves live in COMMANDS (shell.ts
 * runs them through `host.runArgv`); this file handles everything around them — lists (; && ||), pipelines, all
 * redirections (> >> < 2> 2>&1 &>), quoting, $VAR / ${VAR:-x} / $(cmd) / `cmd` / $((expr)), globbing and word
 * splitting, if/elif/else, for (list and C-style), while/until, functions, { } and ( ), and the builtins that need the
 * interpreter: [ test [[ read break continue return exit local export unset shift set true false : source.
 *
 * Execution is "maybe asynchronous" (maybe.ts): a line without python3 or an interactive `read` runs synchronously.
 * Loops have a step budget so an endless `while true` stops instead of freezing the page.
 */

import { canAccess, getNode, resolvePath } from './fs';
import type { CmdResult, CustomCommand, ExecResult, ShellState } from './shell';
import { andThen, each, type Maybe } from './maybe';
import { addJob, runsUntilStopped } from './jobs';

/* ── lexer ───────────────────────────────────────────────────────── */

type Quote = 'n' | 's' | 'd';
type Part =
  | { k: 'lit'; s: string; q: Quote }
  | { k: 'param'; name: string; op?: string; arg?: string; q: Quote }
  | { k: 'cmd'; src: string; q: Quote }
  | { k: 'arith'; src: string; q: Quote };

export interface Word {
  parts: Part[];
}

interface Redir {
  fd: number;
  op: '>' | '>>' | '<' | '>&' | '&>';
  target?: Word;
  dup?: number;
}

type Tok =
  | { t: 'word'; w: Word }
  | { t: 'op'; s: string }
  | { t: 'redir'; r: Redir }
  | { t: 'arith'; src: string };

const SYNTAX = (tok: string) => `bash: syntax error near unexpected token \`${tok}'`;

/** Index of the `close` that ends a region starting after an opener, skipping quotes and nested pairs. */
function findClose(src: string, from: number, open: string, close: string): number {
  let depth = 1;
  for (let i = from; i < src.length; i++) {
    const c = src[i]!;
    if (c === '\\') {
      i++;
      continue;
    }
    if (c === "'" || c === '"') {
      const end = src.indexOf(c, i + 1);
      if (end === -1) return -1;
      i = end;
      continue;
    }
    if (src.startsWith(close, i)) {
      depth--;
      if (depth === 0) return i;
      i += close.length - 1;
      continue;
    }
    if (src.startsWith(open, i)) {
      depth++;
      i += open.length - 1;
    }
  }
  return -1;
}

/** `$...` at src[i]; null when the dollar is literal. */
function lexDollar(src: string, i: number, q: Quote): { part: Part; end: number } | null | string {
  const next = src[i + 1];
  if (src.startsWith('$((', i)) {
    const end = findClose(src, i + 3, '(', ')');
    if (end === -1 || src[end + 1] !== ')') return "yopilmagan $((";
    return { part: { k: 'arith', src: src.slice(i + 3, end), q }, end: end + 2 };
  }
  if (next === '(') {
    const end = findClose(src, i + 2, '(', ')');
    if (end === -1) return 'yopilmagan $(';
    return { part: { k: 'cmd', src: src.slice(i + 2, end), q }, end: end + 1 };
  }
  if (next === '{') {
    const end = src.indexOf('}', i + 2);
    if (end === -1) return 'yopilmagan ${';
    const body = src.slice(i + 2, end);
    if (body.startsWith('#') && body.length > 1) return { part: { k: 'param', name: body.slice(1), op: '#', q }, end: end + 1 };
    const m = /^([A-Za-z_]\w*|\d+|[@#?*$!])(:?[-=+?]|##?|%%?|\/\/?)?(.*)$/s.exec(body);
    if (!m) return `bash: \${${body}}: bad substitution`;
    return { part: { k: 'param', name: m[1]!, ...(m[2] ? { op: m[2], arg: m[3] } : {}), q }, end: end + 1 };
  }
  const name = /^([A-Za-z_]\w*|[0-9@#?*$!])/.exec(src.slice(i + 1));
  if (!name) return null;
  return { part: { k: 'param', name: name[1]!, q }, end: i + 1 + name[1]!.length };
}

function lexDouble(src: string, start: number): { parts: Part[]; end: number } | string {
  const parts: Part[] = [];
  let lit = '';
  const flush = () => {
    if (lit) parts.push({ k: 'lit', s: lit, q: 'd' });
    lit = '';
  };
  for (let i = start; i < src.length; ) {
    const c = src[i]!;
    if (c === '"') {
      flush();
      return { parts, end: i };
    }
    if (c === '\\' && i + 1 < src.length && '$`"\\\n'.includes(src[i + 1]!)) {
      if (src[i + 1] !== '\n') lit += src[i + 1];
      i += 2;
      continue;
    }
    if (c === '$') {
      const r = lexDollar(src, i, 'd');
      if (typeof r === 'string') return r;
      if (r) {
        flush();
        parts.push(r.part);
        i = r.end;
        continue;
      }
    }
    if (c === '`') {
      const end = src.indexOf('`', i + 1);
      if (end === -1) return 'yopilmagan `';
      flush();
      parts.push({ k: 'cmd', src: src.slice(i + 1, end), q: 'd' });
      i = end + 1;
      continue;
    }
    lit += c;
    i++;
  }
  return "yopilmagan qo'shtirnoq";
}

export function lex(src: string): Tok[] | string {
  const toks: Tok[] = [];
  let parts: Part[] = [];
  let lit = '';
  let inWord = false;
  const flushLit = () => {
    if (lit) parts.push({ k: 'lit', s: lit, q: 'n' });
    lit = '';
  };
  const endWord = () => {
    flushLit();
    if (inWord) toks.push({ t: 'word', w: { parts } });
    parts = [];
    inWord = false;
  };
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (c === '\\' && src[i + 1] === '\n') {
      i += 2;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r') {
      endWord();
      i++;
      continue;
    }
    if (c === '\n') {
      endWord();
      toks.push({ t: 'op', s: '\n' });
      i++;
      continue;
    }
    if (c === '#' && !inWord) {
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (c === "'") {
      const end = src.indexOf("'", i + 1);
      if (end === -1) return "yopilmagan qo'shtirnoq";
      flushLit();
      parts.push({ k: 'lit', s: src.slice(i + 1, end), q: 's' });
      inWord = true;
      i = end + 1;
      continue;
    }
    if (c === '"') {
      const r = lexDouble(src, i + 1);
      if (typeof r === 'string') return r;
      flushLit();
      parts.push(...(r.parts.length ? r.parts : [{ k: 'lit' as const, s: '', q: 'd' as const }]));
      inWord = true;
      i = r.end + 1;
      continue;
    }
    if (c === '\\') {
      if (i + 1 < src.length) {
        flushLit();
        parts.push({ k: 'lit', s: src[i + 1]!, q: 's' });
        inWord = true;
      }
      i += 2;
      continue;
    }
    if (c === '$') {
      const r = lexDollar(src, i, 'n');
      if (typeof r === 'string') return r;
      if (r) {
        flushLit();
        parts.push(r.part);
        inWord = true;
        i = r.end;
        continue;
      }
    }
    if (c === '`') {
      const end = src.indexOf('`', i + 1);
      if (end === -1) return 'yopilmagan `';
      flushLit();
      parts.push({ k: 'cmd', src: src.slice(i + 1, end), q: 'n' });
      inWord = true;
      i = end + 1;
      continue;
    }
    if (!inWord && src.startsWith('((', i)) {
      const end = findClose(src, i + 2, '(', ')');
      if (end !== -1 && src[end + 1] === ')') {
        toks.push({ t: 'arith', src: src.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }
    // Redirections: [n]> [n]>> < &> [n]>&m
    let fd = -1;
    let j = i;
    if (!inWord && /[0-9]/.test(c) && (src[i + 1] === '>' || src[i + 1] === '<')) {
      fd = Number(c);
      j = i + 1;
    }
    const rc = src[j];
    if (src.startsWith('&>', j) && fd === -1) {
      endWord();
      toks.push({ t: 'redir', r: { fd: 1, op: '&>' } });
      i = j + 2;
      continue;
    }
    if (rc === '>' || rc === '<') {
      endWord();
      if (rc === '<') {
        if (src[j + 1] === '<') return "bash: heredoc (<<) bu simulyatorda yo'q — matnni faylga yozing yoki echo ... | buyruq ishlating";
        toks.push({ t: 'redir', r: { fd: fd === -1 ? 0 : fd, op: '<' } });
        i = j + 1;
        continue;
      }
      if (src[j + 1] === '&' && /[0-9]/.test(src[j + 2] ?? '')) {
        toks.push({ t: 'redir', r: { fd: fd === -1 ? 1 : fd, op: '>&', dup: Number(src[j + 2]) } });
        i = j + 3;
        continue;
      }
      const append = src[j + 1] === '>';
      toks.push({ t: 'redir', r: { fd: fd === -1 ? 1 : fd, op: append ? '>>' : '>' } });
      i = j + (append ? 2 : 1);
      continue;
    }
    const op = ['&&', '||', ';;', '|', '&', ';', '(', ')'].find((o) => src.startsWith(o, i));
    if (op) {
      endWord();
      toks.push({ t: 'op', s: op });
      i += op.length;
      continue;
    }
    lit += c;
    inWord = true;
    i++;
  }
  endWord();
  return toks;
}

/* ── parser ──────────────────────────────────────────────────────── */

interface Assign {
  name: string;
  value: Word;
}

type Cmd =
  | { k: 'simple'; assigns: Assign[]; words: Word[]; redirs: Redir[] }
  | { k: 'if'; clauses: { cond: List; body: List }[]; orElse?: List; redirs: Redir[] }
  | { k: 'for'; name: string; items: Word[] | null; body: List; redirs: Redir[] }
  | { k: 'cfor'; init: string; cond: string; step: string; body: List; redirs: Redir[] }
  | { k: 'while'; until: boolean; cond: List; body: List; redirs: Redir[] }
  | { k: 'group'; body: List; subshell: boolean; redirs: Redir[] }
  | { k: 'func'; name: string; body: Cmd }
  | { k: 'arith'; src: string; redirs: Redir[] };

interface Pipeline {
  neg: boolean;
  cmds: Cmd[];
}
interface AndOr {
  first: Pipeline;
  rest: { op: '&&' | '||'; p: Pipeline }[];
  /** Ended with `&`: runs as a background job. */
  bg?: boolean;
}
export type List = AndOr[];

const RESERVED = new Set(['if', 'then', 'elif', 'else', 'fi', 'for', 'in', 'do', 'done', 'while', 'until', 'case', 'esac', 'function', '{', '}', '!']);

/** The plain text of a word that is one unquoted literal (reserved words, names), else null. */
function plain(w: Word): string | null {
  return w.parts.length === 1 && w.parts[0]!.k === 'lit' && w.parts[0]!.q === 'n' ? w.parts[0]!.s : null;
}

const wordText = (w: Word): string =>
  w.parts.map((p) => (p.k === 'lit' ? p.s : p.k === 'param' ? `$${p.name}` : p.k === 'cmd' ? `$(${p.src})` : `$((${p.src}))`)).join('');

export function parse(src: string): List | string {
  const toks = lex(src);
  if (typeof toks === 'string') return toks;
  let pos = 0;
  const peek = (): Tok | undefined => toks[pos];
  const isWord = (t: Tok | undefined, text: string) => t?.t === 'word' && plain(t.w) === text;
  const isOp = (t: Tok | undefined, s: string) => t?.t === 'op' && t.s === s;
  const skipNl = () => {
    while (isOp(peek(), '\n')) pos++;
  };
  const tokName = (t: Tok | undefined): string =>
    !t ? 'newline' : t.t === 'op' ? (t.s === '\n' ? 'newline' : t.s) : t.t === 'word' ? wordText(t.w) : t.t === 'redir' ? '>' : '((';
  let error: string | null = null;
  const fail = (t: Tok | undefined): never => {
    error ??= SYNTAX(tokName(t));
    throw new Error(error);
  };
  const expectWord = (text: string) => {
    skipNl();
    if (!isWord(peek(), text)) fail(peek());
    pos++;
  };
  const atStop = (stops: Set<string>) => {
    const t = peek();
    if (!t) return true;
    if (t.t === 'op' && t.s === ')') return true;
    return t.t === 'word' && stops.has(plain(t.w) ?? '\u0000');
  };

  const redirsAfter = (into: Redir[]) => {
    while (peek()?.t === 'redir') {
      const r = (peek() as { r: Redir }).r;
      pos++;
      if (r.op !== '>&') {
        const target = peek();
        if (target?.t !== 'word') fail(target);
        r.target = (target as { w: Word }).w;
        pos++;
      }
      into.push({ ...r });
    }
  };

  const parseList = (stops: Set<string>): List => {
    const list: List = [];
    skipNl();
    while (!atStop(stops)) {
      list.push(parseAndOr(stops));
      const t = peek();
      if (isOp(t, '&')) list[list.length - 1]!.bg = true;
      if (isOp(t, ';') || isOp(t, '\n') || isOp(t, '&')) {
        pos++;
        skipNl();
        continue;
      }
      break;
    }
    return list;
  };

  const parseAndOr = (stops: Set<string>): AndOr => {
    const first = parsePipeline(stops);
    const rest: AndOr['rest'] = [];
    for (;;) {
      const t = peek();
      if (isOp(t, '&&') || isOp(t, '||')) {
        pos++;
        skipNl();
        rest.push({ op: (t as { s: '&&' | '||' }).s, p: parsePipeline(stops) });
      } else break;
    }
    return { first, rest };
  };

  const parsePipeline = (stops: Set<string>): Pipeline => {
    let neg = false;
    if (isWord(peek(), '!')) {
      neg = true;
      pos++;
    }
    const cmds = [parseCommand(stops)];
    while (isOp(peek(), '|')) {
      pos++;
      skipNl();
      cmds.push(parseCommand(stops));
    }
    return { neg, cmds };
  };

  const parseCommand = (stops: Set<string>): Cmd => {
    const t = peek();
    if (!t) fail(t);
    if (t!.t === 'arith') {
      pos++;
      const redirs: Redir[] = [];
      redirsAfter(redirs);
      return { k: 'arith', src: t!.src, redirs };
    }
    if (t!.t === 'op' && t!.s === '(') {
      pos++;
      const body = parseList(new Set());
      if (!isOp(peek(), ')')) fail(peek());
      pos++;
      const redirs: Redir[] = [];
      redirsAfter(redirs);
      return { k: 'group', body, subshell: true, redirs };
    }
    if (t!.t === 'op') fail(t);
    const word = t!.t === 'word' ? plain(t!.w) : null;
    if (word === 'if') return parseIf();
    if (word === 'for') return parseFor();
    if (word === 'while' || word === 'until') return parseWhile(word === 'until');
    if (word === 'case') {
      error = "bash: case ... esac bu simulyatorda hali yo'q — if/elif bilan yozing";
      throw new Error(error);
    }
    if (word === '{') {
      pos++;
      const body = parseList(new Set(['}']));
      expectWord('}');
      const redirs: Redir[] = [];
      redirsAfter(redirs);
      return { k: 'group', body, subshell: false, redirs };
    }
    if (word === 'function') {
      pos++;
      const nameTok = peek();
      const name = nameTok?.t === 'word' ? plain(nameTok.w) : null;
      if (!name) fail(nameTok);
      pos++;
      if (isOp(peek(), '(')) {
        pos++;
        if (!isOp(peek(), ')')) fail(peek());
        pos++;
      }
      skipNl();
      return { k: 'func', name: name!, body: parseCommand(stops) };
    }
    if (word && /^[A-Za-z_][\w-]*$/.test(word) && isOp(toks[pos + 1], '(') && isOp(toks[pos + 2], ')')) {
      pos += 3;
      skipNl();
      return { k: 'func', name: word, body: parseCommand(stops) };
    }
    if (word && RESERVED.has(word) && word !== '!') fail(t);
    return parseSimple();
  };

  const parseSimple = (): Cmd => {
    const assigns: Assign[] = [];
    const words: Word[] = [];
    const redirs: Redir[] = [];
    let doubleBracket = false;
    for (;;) {
      const t = peek();
      if (!t) break;
      if (doubleBracket) {
        // Inside [[ ]] the operators && || ( ) < > are words for the test, not shell syntax.
        if (t.t === 'word') {
          words.push(t.w);
          pos++;
          if (plain(t.w) === ']]') doubleBracket = false;
          continue;
        }
        if (t.t === 'op' && ['&&', '||', '(', ')'].includes(t.s)) {
          words.push({ parts: [{ k: 'lit', s: t.s, q: 'n' }] });
          pos++;
          continue;
        }
        if (t.t === 'redir' && (t.r.op === '<' || t.r.op === '>')) {
          words.push({ parts: [{ k: 'lit', s: t.r.op, q: 'n' }] });
          pos++;
          continue;
        }
        fail(t);
      }
      if (t.t === 'redir') {
        redirsAfter(redirs);
        continue;
      }
      if (t.t !== 'word') break;
      const text = plain(t.w);
      const m = !words.length && t.w.parts[0]?.k === 'lit' && t.w.parts[0].q === 'n' ? /^([A-Za-z_]\w*)=/.exec(t.w.parts[0].s) : null;
      if (m) {
        const first = t.w.parts[0] as { s: string };
        const rest = first.s.slice(m[0].length);
        assigns.push({ name: m[1]!, value: { parts: [...(rest ? [{ k: 'lit' as const, s: rest, q: 'n' as const }] : []), ...t.w.parts.slice(1)] } });
        pos++;
        continue;
      }
      if (!words.length && text === '[[') doubleBracket = true;
      words.push(t.w);
      pos++;
    }
    if (!assigns.length && !words.length && !redirs.length) fail(peek());
    return { k: 'simple', assigns, words, redirs };
  };

  const parseIf = (): Cmd => {
    pos++;
    const clauses: { cond: List; body: List }[] = [];
    const cond = parseList(new Set(['then']));
    expectWord('then');
    clauses.push({ cond, body: parseList(new Set(['elif', 'else', 'fi'])) });
    let orElse: List | undefined;
    for (;;) {
      skipNl();
      if (isWord(peek(), 'elif')) {
        pos++;
        const c = parseList(new Set(['then']));
        expectWord('then');
        clauses.push({ cond: c, body: parseList(new Set(['elif', 'else', 'fi'])) });
        continue;
      }
      if (isWord(peek(), 'else')) {
        pos++;
        orElse = parseList(new Set(['fi']));
      }
      break;
    }
    expectWord('fi');
    const redirs: Redir[] = [];
    redirsAfter(redirs);
    return { k: 'if', clauses, ...(orElse ? { orElse } : {}), redirs };
  };

  const parseDoBody = (): List => {
    skipNl();
    if (isOp(peek(), ';')) {
      pos++;
      skipNl();
    }
    expectWord('do');
    const body = parseList(new Set(['done']));
    expectWord('done');
    return body;
  };

  const parseFor = (): Cmd => {
    pos++;
    const t = peek();
    if (t?.t === 'arith') {
      pos++;
      const [init = '', cond = '', step = ''] = t.src.split(';');
      const body = parseDoBody();
      const redirs: Redir[] = [];
      redirsAfter(redirs);
      return { k: 'cfor', init, cond, step, body, redirs };
    }
    const name = t?.t === 'word' ? plain(t.w) : null;
    if (!name || !/^[A-Za-z_]\w*$/.test(name)) fail(t);
    pos++;
    let items: Word[] | null = null;
    skipNl();
    if (isWord(peek(), 'in')) {
      pos++;
      items = [];
      while (peek()?.t === 'word') {
        items.push((peek() as { w: Word }).w);
        pos++;
      }
    }
    const body = parseDoBody();
    const redirs: Redir[] = [];
    redirsAfter(redirs);
    return { k: 'for', name: name!, items, body, redirs };
  };

  const parseWhile = (until: boolean): Cmd => {
    pos++;
    const cond = parseList(new Set(['do']));
    expectWord('do');
    const body = parseList(new Set(['done']));
    expectWord('done');
    const redirs: Redir[] = [];
    redirsAfter(redirs);
    return { k: 'while', until, cond, body, redirs };
  };

  try {
    const list = parseList(new Set());
    if (pos < toks.length) fail(peek());
    return list;
  } catch (e) {
    return error ?? String((e as Error).message);
  }
}

/* ── interpreter ─────────────────────────────────────────────────── */

export interface BashHost {
  state: ShellState;
  custom: Record<string, CustomCommand>;
  /** Runs one external/simple command (COMMANDS, lab commands, `bash file`, `./file`). */
  runArgv(argv: string[], user: string, stdin: string | null, depth: number, piped: boolean, stdinNoNewline: boolean, allowAsync: boolean): Maybe<CmdResult>;
  /** Writes a redirect target; returns an error message or null. */
  writeFile(path: string, text: string, append: boolean): string | null;
  glob(pattern: string): string[];
}

/** Collects output lines; text after `echo -n` continues the same line, as on a terminal. */
function lineSink(parts: string[]): Io {
  let glue = false;
  return {
    out: (t, nn) => {
      if (glue && parts.length) parts[parts.length - 1] += t;
      else parts.push(t);
      glue = !!nn;
    },
    err: (t) => {
      parts.push(t);
      glue = false;
    },
    clear: () => {
      parts.length = 0;
      glue = false;
    },
  };
}

/** Where output goes: the screen (in order) or a capture buffer ($(...), a pipe, a redirect). */
interface Io {
  /** noNewline: the text does not end its line (echo -n), so the next output continues it. */
  out(text: string, noNewline?: boolean, streamed?: boolean): void;
  err(text: string): void;
  clear(): void;
}

interface Ctx {
  host: BashHost;
  user: string;
  positional: string[];
  depth: number;
  allowAsync: boolean;
  /** Lines `read` consumes: a pipe into a loop, or `< file` on it. */
  stream: { lines: string[] } | null;
  errexit: { on: boolean };
  /** > 0 inside if/while conditions and && || chains, where set -e does not fire. */
  cond: number;
  locals: Map<string, string | undefined>[];
  budget: { steps: number };
  /** Output goes into $(...), not to the screen: commands behave as when piped (ls one per line, no live output). */
  captured: boolean;
}

interface Res {
  code: number;
  flow?: 'break' | 'continue' | 'return' | 'exit';
  n?: number;
}

const STEP_LIMIT = 20000;
const LOOP_LIMIT = 10000;
const OK: Res = { code: 0 };

function funcs(state: ShellState): Record<string, Cmd> {
  state.funcs ??= {};
  return state.funcs as Record<string, Cmd>;
}

function getVar(ctx: Ctx, name: string): string | undefined {
  const st = ctx.host.state;
  if (/^\d+$/.test(name)) return ctx.positional[Number(name)];
  switch (name) {
    case '@':
    case '*':
      return ctx.positional.slice(1).join(' ');
    case '#':
      return String(Math.max(0, ctx.positional.length - 1));
    case '?':
      return st.vars['?'] ?? '0';
    case '$':
      return '4242';
    case '!':
      return '';
    case 'HOME':
      return st.home;
    case 'USER':
      return st.user;
    case 'PWD':
      return st.cwd;
    case 'PATH':
    case 'SHELL':
      // What env prints; a learner may still set their own value.
      if (st.vars[name] === undefined) return name === 'PATH' ? '/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin' : '/bin/bash';
  }
  for (let i = ctx.locals.length - 1; i >= 0; i--) if (ctx.locals[i]!.has(name)) return ctx.locals[i]!.get(name);
  return st.vars[name];
}

function setVar(ctx: Ctx, name: string, value: string) {
  for (let i = ctx.locals.length - 1; i >= 0; i--) {
    if (ctx.locals[i]!.has(name)) {
      ctx.locals[i]!.set(name, value);
      return;
    }
  }
  ctx.host.state.vars[name] = value;
}

/* arithmetic: integers, + - * / % **, comparisons, && || !, assignment (= += -= *= /=), ++ -- */
function arith(ctx: Ctx, src: string): number {
  const toks = src.match(/\d+|[A-Za-z_]\w*|\$[A-Za-z_]\w*|\$\d|\*\*|\+\+|--|[+\-*/%]=|==|!=|<=|>=|&&|\|\||[-+*/%()<>!=?:]/g) ?? [];
  let i = 0;
  const read = (name: string) => {
    const v = getVar(ctx, name.replace(/^\$/, ''));
    const n = parseInt(v ?? '0', 10);
    return Number.isNaN(n) ? 0 : n;
  };
  const prec: Record<string, number> = { '||': 1, '&&': 2, '==': 3, '!=': 3, '<': 4, '<=': 4, '>': 4, '>=': 4, '+': 5, '-': 5, '*': 6, '/': 6, '%': 6, '**': 7 };
  const unary = (): number => {
    const t = toks[i++];
    if (t === undefined) throw new Error('syntax error: operand expected');
    if (t === '(') {
      const v = expr(0);
      if (toks[i++] !== ')') throw new Error("syntax error: ')' expected");
      return v;
    }
    if (t === '!') return unary() ? 0 : 1;
    if (t === '-') return -unary();
    if (t === '+') return unary();
    if (t === '++' || t === '--') {
      const name = toks[i++]!;
      const v = read(name) + (t === '++' ? 1 : -1);
      setVar(ctx, name.replace(/^\$/, ''), String(v));
      return v;
    }
    if (/^\d+$/.test(t)) return parseInt(t, 10);
    if (/^\$?[A-Za-z_]\w*$|^\$\d$/.test(t)) {
      const name = t.replace(/^\$/, '');
      const nx = toks[i];
      if (nx === '++' || nx === '--') {
        i++;
        const v = read(name);
        setVar(ctx, name, String(v + (nx === '++' ? 1 : -1)));
        return v;
      }
      if (nx === '=' || (nx && /^[+\-*/%]=$/.test(nx))) {
        i++;
        const rhs = expr(0);
        const cur = read(name);
        const v = nx === '=' ? rhs : nx === '+=' ? cur + rhs : nx === '-=' ? cur - rhs : nx === '*=' ? cur * rhs : nx === '/=' ? Math.trunc(cur / rhs) : cur % rhs;
        setVar(ctx, name, String(v));
        return v;
      }
      return read(name);
    }
    throw new Error(`syntax error: operand expected (error token is "${t}")`);
  };
  const expr = (min: number): number => {
    let left = unary();
    for (;;) {
      const op = toks[i];
      if (op === '?') {
        i++;
        const a = expr(0);
        if (toks[i++] !== ':') throw new Error("syntax error: ':' expected");
        const b = expr(0);
        left = left ? a : b;
        continue;
      }
      const p = op ? prec[op] : undefined;
      if (p === undefined || p < min) return left;
      i++;
      const right = expr(op === '**' ? p : p + 1);
      switch (op) {
        case '+': left += right; break;
        case '-': left -= right; break;
        case '*': left *= right; break;
        case '/': if (right === 0) throw new Error('division by 0'); left = Math.trunc(left / right); break;
        case '%': if (right === 0) throw new Error('division by 0'); left %= right; break;
        case '**': left = left ** right; break;
        case '==': left = left === right ? 1 : 0; break;
        case '!=': left = left !== right ? 1 : 0; break;
        case '<': left = left < right ? 1 : 0; break;
        case '<=': left = left <= right ? 1 : 0; break;
        case '>': left = left > right ? 1 : 0; break;
        case '>=': left = left >= right ? 1 : 0; break;
        case '&&': left = left && right ? 1 : 0; break;
        case '||': left = left || right ? 1 : 0; break;
      }
    }
  };
  if (!toks.length) return 0;
  const v = expr(0);
  if (i < toks.length) throw new Error(`syntax error in expression (error token is "${toks[i]}")`);
  return v;
}

/* expansion */

interface Seg {
  text: string;
  split: boolean;
  glob: boolean;
  /** "$@" in double quotes: one field per argument. */
  fields?: string[];
}

function paramValue(ctx: Ctx, p: Extract<Part, { k: 'param' }>, io: Io): Maybe<string> {
  const v = getVar(ctx, p.name);
  if (p.op === '#' && p.arg === undefined) return String((v ?? '').length);
  if (!p.op) return v ?? '';
  // ${v#pat} ${v##pat} ${v%pat} ${v%%pat}: strip the shortest/longest glob match from the start/end;
  // ${v/a/b} ${v//a/b}: replace the first/every match.
  if (/^(##?|%%?|\/\/?)$/.test(p.op)) {
    const op = p.op;
    return andThen(expandScalar(ctx, lexWordLoose(p.arg ?? ''), io), (arg) => {
      const val = v ?? '';
      if (op.startsWith('/')) {
        const slash = arg.indexOf('/');
        const pat = slash === -1 ? arg : arg.slice(0, slash);
        const rep = slash === -1 ? '' : arg.slice(slash + 1);
        if (!pat) return val;
        const re = new RegExp(globSource(pat), op === '//' ? 'g' : '');
        return val.replace(re, () => rep);
      }
      const longest = op.length === 2;
      const fromStart = op.startsWith('#');
      const lengths = Array.from({ length: val.length + 1 }, (_, i) => i);
      const order = longest ? lengths.reverse() : lengths;
      for (const n of order) {
        const piece = fromStart ? val.slice(0, n) : val.slice(val.length - n);
        if (globMatch(piece, arg)) return fromStart ? val.slice(n) : val.slice(0, val.length - n);
      }
      return val;
    });
  }
  const unsetOrEmpty = p.op.startsWith(':') ? !v : v === undefined;
  const kind = p.op.replace(':', '');
  if (kind === '+') return unsetOrEmpty ? '' : expandScalar(ctx, lexWordLoose(p.arg ?? ''), io);
  if (!unsetOrEmpty) return v!;
  return andThen(expandScalar(ctx, lexWordLoose(p.arg ?? ''), io), (def) => {
    if (kind === '=') setVar(ctx, p.name, def);
    if (kind === '?') io.err(`bash: ${p.name}: ${def || 'parameter null or not set'}`);
    return def;
  });
}

/** A default value inside ${x:-...} is itself a word (it may hold $vars); lex it without splitting. */
function lexWordLoose(src: string): Word {
  const toks = lex(`"${src.replace(/"/g, '\\"')}"`);
  if (typeof toks === 'string' || toks[0]?.t !== 'word') return { parts: [{ k: 'lit', s: src, q: 'd' }] };
  return toks[0].w;
}

function captureCmd(ctx: Ctx, src: string, io: Io): Maybe<string> {
  const out: string[] = [];
  const sink = lineSink(out);
  const sub: Io = { out: sink.out, err: (t) => io.err(t), clear: () => undefined };
  const list = parse(src);
  if (typeof list === 'string') {
    io.err(list);
    return '';
  }
  return andThen(execList(list, { ...ctx, stream: null, captured: true }, sub), (res) => {
    ctx.host.state.vars['?'] = String(res.code);
    return out.join('\n').replace(/\n+$/, '');
  });
}

function partSegs(ctx: Ctx, part: Part, io: Io): Maybe<Seg> {
  if (part.k === 'lit') return { text: part.s, split: false, glob: part.q === 'n' && /[*?[]/.test(part.s) };
  const quoted = part.q !== 'n';
  if (part.k === 'param') {
    if ((part.name === '@' || part.name === '*') && part.q === 'd' && !part.op) {
      const args = ctx.positional.slice(1);
      return part.name === '@' ? { text: '', split: false, glob: false, fields: args } : { text: args.join(' '), split: false, glob: false };
    }
    return andThen(paramValue(ctx, part, io), (text) => ({ text, split: !quoted, glob: !quoted && /[*?]/.test(text) }));
  }
  if (part.k === 'cmd') return andThen(captureCmd(ctx, part.src, io), (text) => ({ text, split: !quoted, glob: false }));
  try {
    return { text: String(arith(ctx, part.src)), split: false, glob: false };
  } catch (e) {
    io.err(`bash: ${part.src}: ${(e as Error).message}`);
    return { text: '0', split: false, glob: false };
  }
}

function segsOf(ctx: Ctx, w: Word, io: Io): Maybe<Seg[]> {
  const segs: Seg[] = [];
  return andThen(
    each(w.parts.length, (i) => andThen(partSegs(ctx, w.parts[i]!, io), (s) => void segs.push(s))),
    () => {
      // ~ at the start of an unquoted word is the home directory.
      const first = w.parts[0];
      if (first?.k === 'lit' && first.q === 'n' && (first.s === '~' || first.s.startsWith('~/'))) segs[0] = { ...segs[0]!, text: ctx.host.state.home + first.s.slice(1) };
      return segs;
    },
  );
}

/** Expands a word to fields: splitting unquoted expansions on whitespace, then globbing. */
function expandWord(ctx: Ctx, w: Word, io: Io): Maybe<string[]> {
  return andThen(segsOf(ctx, w, io), (segs) => {
    type Field = { text: string; glob: boolean };
    const fields: Field[] = [];
    let cur = null as Field | null;
    const add = (text: string, g: boolean) => {
      cur = { text: (cur?.text ?? '') + text, glob: (cur?.glob ?? false) || g };
    };
    const end = () => {
      if (cur) fields.push(cur);
      cur = null;
    };
    const hasQuoted = w.parts.some((p) => p.q !== 'n');
    for (const s of segs) {
      if (s.fields) {
        for (let i = 0; i < s.fields.length; i++) {
          if (i > 0) end();
          add(s.fields[i]!, false);
        }
        continue;
      }
      if (!s.split) {
        add(s.text, s.glob);
        continue;
      }
      const pieces = s.text.split(/[ \t\n]+/);
      for (let i = 0; i < pieces.length; i++) {
        if (i > 0) end();
        if (pieces[i]) add(pieces[i]!, s.glob);
      }
    }
    if (cur) fields.push(cur);
    if (!fields.length && hasQuoted && !segs.some((s) => s.fields)) fields.push({ text: '', glob: false });
    return fields.flatMap((f) => (f.glob ? ctx.host.glob(f.text) : [f.text]));
  });
}

function expandWords(ctx: Ctx, words: Word[], io: Io): Maybe<string[]> {
  const out: string[] = [];
  return andThen(
    each(words.length, (i) => andThen(expandWord(ctx, words[i]!, io), (f) => void out.push(...f))),
    () => out,
  );
}

/** A word as one string: no splitting or globbing (assignment values, redirect targets, case words). */
function expandScalar(ctx: Ctx, w: Word, io: Io): Maybe<string> {
  return andThen(segsOf(ctx, w, io), (segs) => segs.map((s) => (s.fields ? s.fields.join(' ') : s.text)).join(''));
}

/* test / [ / [[ */

function fileTest(ctx: Ctx, op: string, path: string): boolean {
  const st = ctx.host.state;
  const node = getNode(st.root, resolvePath(st.cwd, path, st.home));
  switch (op) {
    case '-e':
      return !!node;
    case '-f':
      return node?.type === 'file';
    case '-d':
      return node?.type === 'dir';
    case '-s':
      return node?.type === 'file' && node.content.length > 0;
    case '-r':
      return !!node && canAccess(node, ctx.user, 'r');
    case '-w':
      return !!node && canAccess(node, ctx.user, 'w');
    case '-x':
      return !!node && canAccess(node, ctx.user, 'x');
    case '-L':
    case '-h':
      return node?.type === 'file' && node.link !== undefined;
  }
  return false;
}

const FILE_OPS = new Set(['-e', '-f', '-d', '-s', '-r', '-w', '-x', '-L', '-h']);
const INT_OPS = new Set(['-eq', '-ne', '-lt', '-le', '-gt', '-ge']);

/** A shell glob (* ? [..]) as a regular-expression source. */
function globSource(pattern: string): string {
  return pattern.replace(/[.+^${}()|\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
}

function globMatch(text: string, pattern: string): boolean {
  return new RegExp(`^${globSource(pattern)}$`, 's').test(text);
}

/** Evaluates test arguments. Throws a message for bad syntax (exit code 2). */
function evalTest(ctx: Ctx, args: string[], extended: boolean): boolean {
  let i = 0;
  const peekA = () => args[i];
  const or = (): boolean => {
    let v = and();
    while (peekA() === '-o' || peekA() === '||') {
      i++;
      const r = and();
      v = v || r;
    }
    return v;
  };
  const and = (): boolean => {
    let v = not();
    while (peekA() === '-a' || peekA() === '&&') {
      i++;
      const r = not();
      v = v && r;
    }
    return v;
  };
  const not = (): boolean => {
    if (peekA() === '!') {
      i++;
      return !not();
    }
    return primary();
  };
  const primary = (): boolean => {
    const a = args[i];
    if (a === undefined) throw new Error('argument expected');
    if (a === '(') {
      i++;
      const v = or();
      if (args[i++] !== ')') throw new Error("')' expected");
      return v;
    }
    const op = args[i + 1];
    if (op !== undefined && args[i + 2] !== undefined && (INT_OPS.has(op) || ['=', '==', '!=', '<', '>', '=~'].includes(op))) {
      const b = args[i + 2]!;
      i += 3;
      if (INT_OPS.has(op)) {
        if (!/^-?\d+$/.test(a.trim())) throw new Error(`${a}: integer expression expected`);
        if (!/^-?\d+$/.test(b.trim())) throw new Error(`${b}: integer expression expected`);
        const x = parseInt(a, 10);
        const y = parseInt(b, 10);
        return op === '-eq' ? x === y : op === '-ne' ? x !== y : op === '-lt' ? x < y : op === '-le' ? x <= y : op === '-gt' ? x > y : x >= y;
      }
      if (op === '=~') return new RegExp(b).test(a);
      if (op === '<') return a < b;
      if (op === '>') return a > b;
      const eq = extended ? globMatch(a, b) : a === b;
      return op === '!=' ? !eq : eq;
    }
    if (FILE_OPS.has(a) && args[i + 1] !== undefined) {
      i += 2;
      return fileTest(ctx, a, args[i - 1]!);
    }
    if ((a === '-z' || a === '-n') && args[i + 1] !== undefined) {
      i += 2;
      return a === '-z' ? args[i - 1] === '' : args[i - 1] !== '';
    }
    i++;
    return a !== '';
  };
  if (!args.length) return false;
  const v = or();
  if (i < args.length) throw new Error(`${args[i]}: unexpected argument`);
  return v;
}

/* builtins */

const BUILTINS = new Set(['[', 'test', '[[', 'read', 'break', 'continue', 'return', 'local', 'shift', 'set', 'true', 'false', ':', 'source', '.']);

function builtin(ctx: Ctx, argv: string[], io: Io, stdin: string | null, inScript: boolean): Maybe<Res> | null {
  const [name, ...args] = argv;
  switch (name) {
    case 'true':
    case ':':
      return OK;
    case 'false':
      return { code: 1 };
    case 'test':
    case '[':
    case '[[': {
      let a = args;
      const close = name === '[' ? ']' : name === '[[' ? ']]' : null;
      if (close) {
        if (a[a.length - 1] !== close) {
          io.err(`bash: ${name}: missing \`${close}'`);
          return { code: 2 };
        }
        a = a.slice(0, -1);
      }
      try {
        return { code: evalTest(ctx, a, name === '[[') ? 0 : 1 };
      } catch (e) {
        io.err(`bash: ${name}: ${(e as Error).message}`);
        return { code: 2 };
      }
    }
    case 'break':
    case 'continue':
      return { code: 0, flow: name, n: Math.max(1, parseInt(args[0] ?? '1', 10) || 1) };
    case 'return':
      return { code: parseInt(args[0] ?? getVar(ctx, '?') ?? '0', 10) || 0, flow: 'return' };
    case 'local': {
      const scope = ctx.locals[ctx.locals.length - 1];
      if (!scope) {
        io.err('bash: local: can only be used in a function');
        return { code: 1 };
      }
      for (const a of args) {
        const eq = a.indexOf('=');
        if (eq === -1) scope.set(a, scope.get(a) ?? '');
        else scope.set(a.slice(0, eq), a.slice(eq + 1));
      }
      return OK;
    }
    case 'shift': {
      const n = parseInt(args[0] ?? '1', 10) || 1;
      ctx.positional = [ctx.positional[0] ?? '', ...ctx.positional.slice(1 + n)];
      return OK;
    }
    case 'set': {
      if (args.includes('-e')) ctx.errexit.on = true;
      if (args.includes('+e')) ctx.errexit.on = false;
      if (!args.length) io.out(Object.entries(ctx.host.state.vars).filter(([k]) => k !== '?').map(([k, v]) => `${k}=${v}`).sort().join('\n'));
      return OK;
    }
    case 'source':
    case '.': {
      if (!args[0]) {
        io.err(`bash: ${name}: filename argument required`);
        return { code: 2 };
      }
      const st = ctx.host.state;
      const node = getNode(st.root, resolvePath(st.cwd, args[0], st.home));
      if (!node || node.type !== 'file') {
        io.err(`bash: ${args[0]}: No such file or directory`);
        return { code: 1 };
      }
      const list = parse(node.content);
      if (typeof list === 'string') {
        io.err(`${args[0]}: ${list}`);
        return { code: 2 };
      }
      return andThen(execList(list, ctx, io), (r) => (r.flow === 'return' ? { code: r.code } : r));
    }
    case 'read':
      return readBuiltin(ctx, args, io, stdin);
  }
  void inScript;
  return null;
}

function readBuiltin(ctx: Ctx, args: string[], io: Io, stdin: string | null): Maybe<Res> {
  let prompt = '';
  const names: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-p') prompt = args[++i] ?? '';
    else if (a === '-r' || a === '-s') continue;
    else names.push(a);
  }
  if (!names.length) names.push('REPLY');
  const assign = (line: string | null): Res => {
    if (line === null) {
      for (const n of names) setVar(ctx, n, '');
      return { code: 1 };
    }
    const fields = line.trim().split(/[ \t]+/);
    names.forEach((n, i) => setVar(ctx, n, i === names.length - 1 ? fields.slice(i).join(' ') : (fields[i] ?? '')));
    return OK;
  };
  if (stdin !== null) return assign(stdin === '' ? null : (stdin.split('\n')[0] ?? null));
  if (ctx.stream) return assign(ctx.stream.lines.length ? ctx.stream.lines.shift()! : null);
  const st = ctx.host.state;
  if (!ctx.allowAsync || !st.requestInput) return assign(null);
  return st.requestInput(prompt).then((line) => {
    // The typed answer stays on screen after the prompt, as in a terminal.
    if (line !== null) io.out(prompt + line);
    return line === null ? { code: 130, flow: 'exit' as const } : assign(line);
  });
}

/* execution */

function tick(ctx: Ctx, io: Io): Res | null {
  if (++ctx.budget.steps > STEP_LIMIT) {
    io.err(`bash: ${STEP_LIMIT} tadan ortiq buyruq bajarildi (cheksiz tsikl bo'lishi mumkin) — to'xtatildi`);
    return { code: 1, flow: 'exit' };
  }
  return null;
}

/** The words of a command as typed, for `jobs`. */
function cmdText(cmd: Cmd): string {
  if (cmd.k === 'simple') return [...cmd.assigns.map((a) => `${a.name}=${wordText(a.value)}`), ...cmd.words.map(wordText)].join(' ');
  return cmd.k === 'cfor' ? 'for ((...))' : cmd.k;
}

function aoText(ao: AndOr): string {
  const pipe = (p: Pipeline) => (p.neg ? '! ' : '') + p.cmds.map(cmdText).join(' | ');
  return [pipe(ao.first), ...ao.rest.map((r) => `${r.op} ${pipe(r.p)}`)].join(' ');
}

/** `cmd &`: runs now with its output kept for fg; prints "[1] 4243" like bash. */
function execBackground(ao: AndOr, ctx: Ctx, io: Io): Maybe<Res> {
  const kept: string[] = [];
  const sink = lineSink(kept);
  // Servers started this way (nc -l, python3 -m http.server) register themselves; nc -l > file needs the file.
  const head = ao.first.cmds[0];
  const outRedir = head?.k === 'simple' ? head.redirs.find((r) => (r.op === '>' || r.op === '>>') && r.fd === 1 && r.target) : undefined;
  const st = ctx.host.state;
  const before = st.background;
  st.background = { outFile: outRedir?.target ? resolvePath(st.cwd, wordText(outRedir.target), st.home) : undefined };
  return andThen(execAndOr(ao, { ...ctx, captured: true }, { ...sink, clear: () => undefined }), () => {
    st.background = before;
    const first = ao.first.cmds[0];
    const argv = first?.k === 'simple' ? first.words.map(wordText) : [];
    io.out(addJob({ state: ctx.host.state }, aoText(ao), kept.filter(Boolean).join('\n'), runsUntilStopped(argv)));
    return OK;
  });
}

function execList(list: List, ctx: Ctx, io: Io): Maybe<Res> {
  let last: Res = OK;
  return andThen(
    each(list.length, (i) =>
      andThen(list[i]!.bg ? execBackground(list[i]!, ctx, io) : execAndOr(list[i]!, ctx, io), (r) => {
        last = r;
        if (r.flow) return true;
        if (r.code !== 0 && ctx.errexit.on && ctx.cond === 0) {
          last = { code: r.code, flow: 'exit' };
          return true;
        }
      }),
    ),
    () => last,
  );
}

function execAndOr(ao: AndOr, ctx: Ctx, io: Io): Maybe<Res> {
  const chained = ao.rest.length > 0;
  let last: Res = OK;
  const steps = [{ op: '&&' as const, p: ao.first }, ...ao.rest];
  return andThen(
    each(steps.length, (i) => {
      const step = steps[i]!;
      if (i > 0 && ((step.op === '&&' && last.code !== 0) || (step.op === '||' && last.code === 0))) return;
      // Inside a chain only the last pipeline may trigger set -e.
      const isCondition = chained && i < steps.length - 1;
      if (isCondition) ctx.cond++;
      return andThen(execPipeline(step.p, ctx, io), (r) => {
        if (isCondition) ctx.cond--;
        last = r;
        ctx.host.state.vars['?'] = String(r.code);
        if (r.flow) return true;
      });
    }),
    () => last,
  );
}

function execPipeline(p: Pipeline, ctx: Ctx, io: Io): Maybe<Res> {
  if (p.neg) ctx.cond++;
  let stdin: string | null = null;
  let noNewline = false;
  let last: Res = OK;
  return andThen(
    each(p.cmds.length, (i) => {
      const isLast = i === p.cmds.length - 1;
      if (isLast && p.cmds.length === 1) {
        return andThen(execCmd(p.cmds[i]!, ctx, io, null, false, false), (r) => {
          last = r;
        });
      }
      // A stage's stdout feeds the next stage; its errors still reach the screen.
      const out: string[] = [];
      let stageNoNewline = false;
      const stageIo: Io = isLast ? io : { out: (t) => out.push(t), err: (t) => io.err(t), clear: () => io.clear() };
      return andThen(execCmd(p.cmds[i]!, ctx, stageIo, stdin, !isLast, noNewline, (nn) => (stageNoNewline = nn)), (r) => {
        last = r;
        stdin = out.join('\n');
        noNewline = stageNoNewline;
        if (r.flow === 'exit') return true;
      });
    }),
    () => {
      if (p.neg) {
        ctx.cond--;
        return { ...last, code: last.code === 0 ? 1 : 0 };
      }
      return last;
    },
  );
}

/** Applies a command's redirects to its result; returns an error message when a target cannot be used. */
function withRedirects(ctx: Ctx, redirs: Redir[], io: Io): Maybe<{ io: Io; stdin: string | null | undefined; finish: () => string | null; error?: string }> {
  const targets: (string | null)[] = [];
  return andThen(
    each(redirs.length, (i) => {
      const r = redirs[i]!;
      if (!r.target) {
        targets.push(null);
        return;
      }
      return andThen(expandScalar(ctx, r.target, io), (t) => void targets.push(t));
    }),
    () => {
      const st = ctx.host.state;
      let stdin: string | null | undefined;
      let outDest: { path: string; append: boolean } | 'err' | null = null;
      let errDest: { path: string; append: boolean } | 'out' | null = null;
      for (let i = 0; i < redirs.length; i++) {
        const r = redirs[i]!;
        const t = targets[i];
        if (r.op === '<') {
          if (t === '/dev/null') {
            stdin = '';
            continue;
          }
          const node = getNode(st.root, resolvePath(st.cwd, t!, st.home));
          if (!node) return { io, stdin, finish: () => null, error: `bash: ${t}: No such file or directory` };
          if (node.type === 'dir') return { io, stdin, finish: () => null, error: `bash: ${t}: Is a directory` };
          if (!canAccess(node, ctx.user, 'r')) return { io, stdin, finish: () => null, error: `bash: ${t}: Permission denied` };
          stdin = node.content.replace(/\n$/, '');
          continue;
        }
        if (r.op === '>&') {
          if (r.fd === 2 && r.dup === 1) errDest = 'out';
          else if (r.fd === 1 && r.dup === 2) outDest = 'err';
          continue;
        }
        const dest = { path: t!, append: r.op === '>>' };
        if (r.op === '&>') {
          outDest = dest;
          errDest = 'out';
        } else if (r.fd === 2) errDest = dest;
        else outDest = dest;
      }
      if (!outDest && !errDest) return { io, stdin, finish: () => null };
      const outBuf: string[] = [];
      const errBuf: string[] = [];
      const order: ('o' | 'e')[] = [];
      const capture: Io = {
        out: (t) => {
          outBuf.push(t);
          order.push('o');
        },
        err: (t) => {
          errBuf.push(t);
          order.push('e');
        },
        clear: () => io.clear(),
      };
      const finish = (): string | null => {
        // Errors merged into stdout (2>&1) keep their place among the output lines.
        let oi = 0;
        let ei = 0;
        const toOut: string[] = [];
        const toErr: string[] = [];
        for (const k of order) {
          if (k === 'o') {
            const t = outBuf[oi++]!;
            (outDest === 'err' ? toErr : toOut).push(t);
          } else {
            const t = errBuf[ei++]!;
            (errDest === 'out' ? (outDest === 'err' ? toErr : toOut) : toErr).push(t);
          }
        }
        const write = (dest: { path: string; append: boolean }, lines: string[]): string | null => {
          if (dest.path === '/dev/null') return null;
          return ctx.host.writeFile(dest.path, lines.join('\n'), dest.append);
        };
        const outFile = outDest && outDest !== 'err' ? outDest : null;
        const errFile = errDest && errDest !== 'out' ? errDest : null;
        if (outFile) {
          const problem = write(outFile, toOut);
          if (problem) return problem;
        } else for (const t of toOut) io.out(t);
        if (errFile) {
          const problem = write(errFile, toErr);
          if (problem) return problem;
        } else for (const t of toErr) io.err(t);
        return null;
      };
      return { io: capture, stdin, finish };
    },
  );
}

function execCmd(cmd: Cmd, ctx: Ctx, io: Io, stdin: string | null, piped: boolean, stdinNoNewline: boolean, reportNoNewline?: (nn: boolean) => void): Maybe<Res> {
  const stop = tick(ctx, io);
  if (stop) return stop;
  if (cmd.k === 'func') {
    funcs(ctx.host.state)[cmd.name] = cmd.body;
    return OK;
  }
  return andThen(withRedirects(ctx, cmd.redirs, io), (rd) => {
    if (rd.error) {
      io.err(rd.error);
      return { code: 1 };
    }
    const input = rd.stdin !== undefined ? rd.stdin : stdin;
    const done = (r: Maybe<Res>) =>
      andThen(r, (res) => {
        const problem = rd.finish();
        if (problem) {
          io.err(problem);
          return { ...res, code: 1 };
        }
        return res;
      });
    // Output redirected to a file counts as piped, as it did before bash.ts (ls > f lists one name per line).
    const toFile = rd.io !== io || ctx.captured;
    if (cmd.k === 'simple') return done(execSimple(cmd, ctx, rd.io, input, piped || toFile, stdinNoNewline, reportNoNewline));
    // A compound command reading a pipe or a file: `read` inside consumes it line by line.
    const inner: Ctx = input !== null && input !== undefined ? { ...ctx, stream: { lines: input === '' ? [] : input.split('\n') } } : ctx;
    return done(execCompound(cmd, inner, rd.io));
  });
}

function execCompound(cmd: Exclude<Cmd, { k: 'simple' } | { k: 'func' }>, ctx: Ctx, io: Io): Maybe<Res> {
  switch (cmd.k) {
    case 'arith':
      try {
        return { code: arith(ctx, cmd.src) !== 0 ? 0 : 1 };
      } catch (e) {
        io.err(`bash: ((: ${cmd.src}: ${(e as Error).message}`);
        return { code: 1 };
      }
    case 'group':
      if (!cmd.subshell) return execList(cmd.body, ctx, io);
      {
        // A subshell keeps its variable and directory changes to itself.
        const st = ctx.host.state;
        const saved = { vars: { ...st.vars }, cwd: st.cwd };
        return andThen(execList(cmd.body, { ...ctx, errexit: { ...ctx.errexit } }, io), (r) => {
          st.vars = saved.vars;
          st.cwd = saved.cwd;
          return { code: r.code };
        });
      }
    case 'if': {
      let result: Res | null = null;
      return andThen(
        each(cmd.clauses.length, (i) => {
          const clause = cmd.clauses[i]!;
          ctx.cond++;
          return andThen(execList(clause.cond, ctx, io), (c) => {
            ctx.cond--;
            if (c.flow) {
              result = c;
              return true;
            }
            if (c.code === 0) {
              return andThen(execList(clause.body, ctx, io), (r) => {
                result = r;
                return true;
              });
            }
          });
        }),
        () => {
          if (result) return result;
          return cmd.orElse ? execList(cmd.orElse, ctx, io) : OK;
        },
      );
    }
    case 'for':
      return andThen(cmd.items ? expandWords(ctx, cmd.items, io) : ctx.positional.slice(1), (items) => {
        if (items.length > LOOP_LIMIT) {
          io.err(`bash: for: ${LOOP_LIMIT} tadan ortiq element`);
          return { code: 1 };
        }
        let last: Res = OK;
        return andThen(
          each(items.length, (i) => {
            setVar(ctx, cmd.name, items[i]!);
            return andThen(execList(cmd.body, ctx, io), (r) => loopStep(r, (x) => (last = x)));
          }),
          () => finishLoop(last),
        );
      });
    case 'cfor': {
      try {
        if (cmd.init.trim()) arith(ctx, cmd.init);
      } catch (e) {
        io.err(`bash: ((: ${(e as Error).message}`);
        return { code: 1 };
      }
      let last: Res = OK;
      return andThen(
        each(LOOP_LIMIT + 1, (i) => {
          if (i === LOOP_LIMIT) {
            io.err(`bash: tsikl ${LOOP_LIMIT} martadan ortiq aylandi — to'xtatildi`);
            last = { code: 1 };
            return true;
          }
          if (cmd.cond.trim() && arith(ctx, cmd.cond) === 0) return true;
          return andThen(execList(cmd.body, ctx, io), (r) => {
            const stop = loopStep(r, (x) => (last = x));
            if (stop) return true;
            if (cmd.step.trim()) arith(ctx, cmd.step);
          });
        }),
        () => finishLoop(last),
      );
    }
    case 'while': {
      let last: Res = OK;
      return andThen(
        each(LOOP_LIMIT + 1, (i) => {
          if (i === LOOP_LIMIT) {
            io.err(`bash: tsikl ${LOOP_LIMIT} martadan ortiq aylandi (cheksiz tsikl bo'lishi mumkin) — to'xtatildi`);
            last = { code: 1 };
            return true;
          }
          ctx.cond++;
          return andThen(execList(cmd.cond, ctx, io), (c) => {
            ctx.cond--;
            if (c.flow) {
              last = c;
              return true;
            }
            if ((c.code === 0) === cmd.until) return true;
            return andThen(execList(cmd.body, ctx, io), (r) => loopStep(r, (x) => (last = x)));
          });
        }),
        () => finishLoop(last),
      );
    }
  }
}

/** Handles break/continue inside a loop body; returns true to leave the loop. */
function loopStep(r: Res, set: (r: Res) => void): boolean | void {
  if (r.flow === 'break') {
    set(r.n && r.n > 1 ? { code: 0, flow: 'break', n: r.n - 1 } : { code: 0 });
    return true;
  }
  if (r.flow === 'continue') {
    if (r.n && r.n > 1) {
      set({ code: 0, flow: 'continue', n: r.n - 1 });
      return true;
    }
    set({ code: 0 });
    return;
  }
  set(r);
  if (r.flow) return true;
}

const finishLoop = (r: Res): Res => r;

function execSimple(
  cmd: Extract<Cmd, { k: 'simple' }>,
  ctx: Ctx,
  io: Io,
  stdin: string | null,
  piped: boolean,
  stdinNoNewline: boolean,
  reportNoNewline?: (nn: boolean) => void,
): Maybe<Res> {
  return andThen(expandWords(ctx, cmd.words, io), (argv) => {
    const values: string[] = [];
    return andThen(
      each(cmd.assigns.length, (i) => andThen(expandScalar(ctx, cmd.assigns[i]!.value, io), (v) => void values.push(v))),
      () => {
        if (!argv.length) {
          cmd.assigns.forEach((a, i) => setVar(ctx, a.name, values[i]!));
          // An assignment's status is that of its last $(...), as in bash.
          return { code: cmd.assigns.some((a) => a.value.parts.some((p) => p.k === 'cmd')) ? Number(ctx.host.state.vars['?'] ?? 0) : 0 };
        }
        // NAME=value cmd: the variable exists only while cmd runs.
        const st = ctx.host.state;
        const saved = cmd.assigns.map((a) => [a.name, st.vars[a.name]] as const);
        cmd.assigns.forEach((a, i) => (st.vars[a.name] = values[i]!));
        const restore = () => {
          for (const [k, v] of saved) {
            if (v === undefined) delete st.vars[k];
            else st.vars[k] = v;
          }
        };
        return andThen(runNamed(argv, ctx, io, stdin, piped, stdinNoNewline, reportNoNewline), (r) => {
          restore();
          return r;
        });
      },
    );
  });
}

function runNamed(argv: string[], ctx: Ctx, io: Io, stdin: string | null, piped: boolean, stdinNoNewline: boolean, reportNoNewline?: (nn: boolean) => void): Maybe<Res> {
  const name = argv[0]!;
  const fn = funcs(ctx.host.state)[name];
  if (fn) {
    if (ctx.depth >= MAX_DEPTH) {
      io.err(`bash: ${name}: maximum function nesting level exceeded`);
      return { code: 1 };
    }
    const inner: Ctx = { ...ctx, positional: [ctx.positional[0] ?? name, ...argv.slice(1)], locals: [...ctx.locals, new Map()], depth: ctx.depth + 1 };
    const body = fn.k === 'func' ? fn.body : fn;
    return andThen(
      body.k === 'simple' ? execSimple(body, inner, io, stdin, piped, stdinNoNewline) : execCompound(body as Exclude<Cmd, { k: 'simple' } | { k: 'func' }>, stdin !== null ? { ...inner, stream: { lines: stdin ? stdin.split('\n') : [] } } : inner, io),
      (r) => (r.flow === 'return' ? { code: r.code } : r),
    );
  }
  if (BUILTINS.has(name)) {
    const r = builtin(ctx, argv, io, stdin, ctx.depth > 0);
    if (r) return r;
  }
  if (name === 'exit' && ctx.depth > 0) return { code: parseInt(argv[1] ?? getVar(ctx, '?') ?? '0', 10) || 0, flow: 'exit' };
  return andThen(ctx.host.runArgv(argv, ctx.user, stdin, ctx.depth, piped, stdinNoNewline, ctx.allowAsync), (res) => {
    if (res.clear) io.clear();
    if (res.err) io.err(res.err);
    if (res.out) io.out(res.out, res.noNewline, res.streamed);
    reportNoNewline?.(!!res.noNewline);
    return { code: res.code };
  });
}

const MAX_DEPTH = 25;

/* entry points */

function newCtx(host: BashHost, user: string, positional: string[], depth: number, allowAsync: boolean): Ctx {
  return { host, user, positional, depth, allowAsync, stream: null, errexit: { on: false }, cond: 0, locals: [], budget: { steps: 0 }, captured: false };
}

/** Runs a typed command line (or any source) and collects what reaches the screen. */
export function runSource(host: BashHost, src: string, opts: { user: string; positional?: string[]; depth?: number; allowAsync: boolean }): Maybe<ExecResult> {
  const list = parse(src);
  if (typeof list === 'string') return { output: list.startsWith('bash:') ? list : `xato: ${list}`, code: 2, clear: false };
  const parts: string[] = [];
  let clear = false;
  const sink = lineSink(parts);
  // The terminal shows top-level output as it happens, so a prompt printed before `read` is visible while waiting.
  // Only lines the terminal runs (asynchronously) stream; lab checks call execLine and must stay invisible.
  const live = opts.allowAsync ? host.state.liveOutput : undefined;
  const io: Io = {
    out: (t, nn, streamed) => {
      sink.out(t, nn);
      if (live && !streamed) live(t, false);
    },
    err: (t) => {
      sink.err(t);
      live?.(t, true);
    },
    clear: () => {
      clear = true;
      sink.clear();
    },
  };
  const ctx = newCtx(host, opts.user, opts.positional ?? ['bash'], opts.depth ?? 0, opts.allowAsync);
  return andThen(execList(list, ctx, io), (r) => {
    host.state.vars['?'] = String(r.code);
    return { output: parts.filter((p) => p !== '').join('\n'), code: r.code, clear };
  });
}

/**
 * Runs a script file: `bash file args` or `./file args`. Its screen output (errors in place) becomes the command's
 * stdout, so a script can be piped like any command.
 */
export function runScriptFile(host: BashHost, path: string, args: string[], user: string, depth: number, direct: boolean, allowAsync: boolean, toScreen = false): Maybe<CmdResult> {
  const st = host.state;
  const abs = resolvePath(st.cwd, path, st.home);
  const node = getNode(st.root, abs);
  if (!node) return { out: '', err: `bash: ${path}: No such file or directory`, code: 127 };
  if (node.type === 'dir') return { out: '', err: `bash: ${path}: Is a directory`, code: 126 };
  if (!canAccess(node, user, 'r')) return { out: '', err: `bash: ${path}: Permission denied`, code: 126 };
  // Running ./script needs the execute bit; "bash script" only needs to read it.
  if (direct && !canAccess(node, user, 'x')) return { out: '', err: `bash: ${path}: Permission denied\n(Bajarish ruxsati yo'q: chmod +x ${path})`, code: 126 };
  if (depth >= 5) return { out: '', err: "bash: skriptlar juda chuqur chaqirildi (ehtimol skript o'zini chaqiryapti)", code: 1 };
  const list = parse(node.content);
  if (typeof list === 'string') return { out: '', err: `${path}: ${list}`, code: 2 };
  const parts: string[] = [];
  const sink = lineSink(parts);
  // A script whose output goes to the screen shows it as it runs (a question before `read` must be visible).
  const live = toScreen && allowAsync ? host.state.liveOutput : undefined;
  const io: Io = {
    out: (t, nn, streamed) => {
      sink.out(t, nn);
      if (live && !streamed) live(t, false);
    },
    err: (t) => {
      sink.err(t);
      live?.(t, true);
    },
    clear: () => undefined,
  };
  const ctx = newCtx(host, user, [path, ...args], depth + 1, allowAsync);
  return andThen(execList(list, ctx, io), (r) => ({ out: parts.filter((p) => p !== '').join('\n'), code: r.code, ...(live ? { streamed: true } : {}) }));
}

