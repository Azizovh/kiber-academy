import { useEffect, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react';
import { RotateCcw, Square } from 'lucide-react';
import {
  complete,
  createShell,
  execLineAsync,
  promptPath,
  type CustomCommand,
  type ExecResult,
  type ShellInit,
  type ShellState,
} from '../engine/terminal/shell';
import { stopPython, watchPythonOutput } from '../engine/runtime/python';
import { stopPhp } from '../engine/runtime/php';
import type { LabCheckCtx } from '../content/types';
import type { ScreenRequest } from '../engine/terminal/screens';
import { TerminalScreen } from './TerminalScreen';

type Entry =
  | { kind: 'cmd'; user: string; host: string; path: string; text: string; ps?: boolean }
  | { kind: 'out'; text: string; err: boolean }
  | { kind: 'note'; text: string }
  | { kind: 'ok'; text: string }
  | { kind: 'warn'; text: string };

/** Lines of a running program kept on screen; the finished output (up to 3000 lines) replaces them. */
const LIVE_MAX = 200;

/** What a lab says after a command: a success line, or advice (a failed hidden test) in amber. */
export type CommandMessage = string | { warn: string } | void;

interface Props {
  init: () => ShellInit;
  commands?: Record<string, CustomCommand>;
  /** Called after every command; a returned string is printed as a green success line, { warn } in amber. */
  onCommand?: (ctx: LabCheckCtx) => CommandMessage | Promise<CommandMessage>;
  onReset?: () => void;
  banner?: string;
  height?: number;
  autoFocus?: boolean;
  /** Stretch to the parent's height (workspace layouts) instead of a fixed height. */
  fill?: boolean;
  /** Share the shell with another pane (the SIEM view of the same lab); created here when empty. */
  shellRef?: MutableRefObject<ShellState | null>;
  /** Share the list of executed lines with another pane, so lab checks see SIEM searches too. */
  linesRef?: MutableRefObject<string[]>;
  /** A file saved from nano or vim (the lab page journals it like a code-editor save). */
  onFileSaved?: (path: string, content: string) => void;
}

function Prompt({ user, host, path, ps }: { user: string; host: string; path: string; ps?: boolean }) {
  if (ps) {
    return (
      <span className="term-prompt">
        <span className="p">PS {path}</span>&gt;
      </span>
    );
  }
  return (
    <span className="term-prompt">
      <span className="u">
        {user}@{host}
      </span>
      :<span className="p">{path}</span>$
    </span>
  );
}

export function TerminalView({ init, commands, onCommand, onReset, banner, height, autoFocus = true, fill = false, shellRef, linesRef, onFileSaved }: Props) {
  const ownShell = useRef<ShellState | null>(null);
  const shell = shellRef ?? ownShell;
  if (!shell.current) shell.current = createShell(init());
  // A Windows lab gets PowerShell's own banner: its help command is Get-Help, not help.
  const bannerText = shell.current.win
    ? "PowerShell 7.4.6 · KiberAkademiya o'quv terminali. Yordam: Get-Help  ·  to'ldirish: Tab  ·  tarix: ↑ ↓"
    : banner;
  const ownLines = useRef<string[]>([]);
  const lines = linesRef ?? ownLines;
  const [entries, setEntries] = useState<Entry[]>(() => (bannerText ? [{ kind: 'note', text: bannerText }] : []));
  const [value, setValue] = useState('');
  const [cursor, setCursor] = useState<number | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  // The line still running (python3 waits for its worker); input is closed until it finishes.
  const [running, setRunning] = useState<string | null>(null);
  // The "running" row appears only for programs that take a moment, so quick commands do not flicker.
  const [showBusy, setShowBusy] = useState(false);
  // Bumped by reset: a run that finishes on the old machine is dropped.
  const runToken = useRef(0);
  // What a running program has printed so far; replaced by the finished output when it ends.
  const [live, setLive] = useState<{ text: string; err: boolean }[]>([]);
  // A running script waits in `read`: the input line asks for its answer.
  const [asking, setAsking] = useState<{ prompt: string; resolve: (line: string | null) => void } | null>(null);
  // nano, vim or less has taken over the terminal.
  const [screen, setScreen] = useState<{ req: ScreenRequest; resolve: (saved: string | null) => void } | null>(null);
  // Live lines of the running line (python3 output, a script's output before `read`). They can arrive by the
  // thousand, so they are collected here and rendered at most every 50 ms, keeping the last LIVE_MAX. Refs, not effect
  // locals: a line starts printing before React has rendered its "running" state, and development mode runs effects
  // and state updaters twice. (A timer, not requestAnimationFrame: that one never fires in a hidden window.)
  const pendingLive = useRef<{ text: string; err: boolean }[]>([]);
  const liveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushLive = () => {
    if (liveTimer.current) clearTimeout(liveTimer.current);
    liveTimer.current = null;
    const add = pendingLive.current.splice(0);
    if (add.length) setLive((l) => [...l, ...add].slice(-LIVE_MAX));
  };
  const pushLive = (text: string, err: boolean) => {
    pendingLive.current.push({ text, err });
    liveTimer.current ??= setTimeout(flushLive, 50);
  };
  const dropLive = () => {
    if (liveTimer.current) clearTimeout(liveTimer.current);
    liveTimer.current = null;
    pendingLive.current = [];
    setLive([]);
  };

  // The machine may be replaced (reset, a lab's shared shell): hook it up to this terminal on every render.
  shell.current.liveOutput = pushLive;
  shell.current.requestInput = (prompt) =>
    new Promise((resolve) => {
      // What the script printed so far must be on screen before it waits.
      flushLive();
      setAsking({ prompt, resolve });
    });
  shell.current.requestScreen = (req) => new Promise((resolve) => setScreen({ req, resolve }));
  shell.current.onFileSaved = onFileSaved;

  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight });
  }, [entries, showBusy, live]);

  useEffect(() => {
    if (!running) {
      setShowBusy(false);
      dropLive();
      return;
    }
    const t = setTimeout(() => setShowBusy(true), 300);
    const stop = watchPythonOutput((stream, text) => pushLive(text, stream === 'err'));
    return () => {
      clearTimeout(t);
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  const state = shell.current;

  const reset = () => {
    runToken.current++;
    stopPython();
    stopPhp();
    asking?.resolve(null);
    setAsking(null);
    screen?.resolve(null);
    setScreen(null);
    setRunning(null);
    shell.current = createShell(init());
    lines.current = [];
    setEntries(bannerText ? [{ kind: 'note', text: bannerText }] : []);
    setValue('');
    setCursor(null);
    onReset?.();
    input.current?.focus();
  };

  const run = async (line: string) => {
    const s = shell.current!;
    const echo: Entry = { kind: 'cmd', user: s.user, host: s.host, path: promptPath(s), ps: !!s.win, text: line };
    if (!line.trim()) {
      setEntries((e) => [...e, echo]);
      return;
    }
    const token = ++runToken.current;
    // A quick earlier line may have left live lines behind (it finished before React rendered it as running).
    dropLive();
    setRunning(line);
    let result: ExecResult;
    try {
      result = await execLineAsync(s, line, commands);
    } catch (err) {
      result = { output: String((err as Error)?.message ?? err), code: 1, clear: false };
    }
    if (token !== runToken.current) return;
    lines.current.push(line.trim());
    const added: Entry[] = [echo];
    if (result.output) added.push({ kind: 'out', text: result.output, err: result.code !== 0 });
    const message = await onCommand?.({ state: s, line: line.trim(), output: result.output, lines: [...lines.current] });
    if (token !== runToken.current) return;
    if (typeof message === 'string' && message) added.push({ kind: 'ok', text: message });
    else if (message && typeof message === 'object') added.push({ kind: 'warn', text: message.warn });
    setEntries((e) => (result.clear ? added.slice(1) : [...e, ...added]));
    setRunning(null);
    input.current?.focus();
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const history = shell.current!.history;
    if (asking) {
      // The script's read gets the typed line; Ctrl+C ends the script, as in a terminal.
      if (e.key === 'Enter') {
        e.preventDefault();
        asking.resolve(value);
        setAsking(null);
        setValue('');
      } else if (e.key === 'c' && e.ctrlKey && !window.getSelection()?.toString()) {
        e.preventDefault();
        asking.resolve(null);
        setAsking(null);
        setValue('');
      } else if (e.key === 'Tab' || e.key === 'ArrowUp' || e.key === 'ArrowDown') e.preventDefault();
      return;
    }
    if (running) {
      // Only Ctrl+C works while a program runs, as in a real terminal.
      if (e.key === 'c' && e.ctrlKey && !window.getSelection()?.toString()) {
        e.preventDefault();
        stopPython();
        stopPhp();
      } else if (e.key === 'Enter' || e.key === 'Tab') e.preventDefault();
      return;
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      void run(value);
      setValue('');
      setCursor(null);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!history.length) return;
      const next = cursor === null ? history.length - 1 : Math.max(0, cursor - 1);
      setCursor(next);
      setValue(history[next]!);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cursor === null) return;
      const next = cursor + 1;
      if (next >= history.length) {
        setCursor(null);
        setValue('');
      } else {
        setCursor(next);
        setValue(history[next]!);
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const res = complete(shell.current!, value, commands);
      setValue(res.line);
      if (res.options.length) {
        const s = shell.current!;
        setEntries((en) => [
          ...en,
          { kind: 'cmd', user: s.user, host: s.host, path: promptPath(s), ps: !!s.win, text: value },
          { kind: 'note', text: res.options.join('  ') },
        ]);
      }
    } else if (e.key === 'l' && e.ctrlKey) {
      e.preventDefault();
      setEntries([]);
    } else if (e.key === 'c' && e.ctrlKey && !window.getSelection()?.toString()) {
      e.preventDefault();
      const s = shell.current!;
      setEntries((en) => [...en, { kind: 'cmd', user: s.user, host: s.host, path: promptPath(s), ps: !!s.win, text: value + '^C' }]);
      setValue('');
      setCursor(null);
    }
  };

  const focusInput = () => {
    // Keep text selection (for copying output) working.
    if (!window.getSelection()?.toString()) input.current?.focus();
  };

  const closeScreen = (saved: string | null) => {
    screen?.resolve(saved);
    setScreen(null);
    setTimeout(() => input.current?.focus(), 0);
  };

  return (
    <div className={`term-win ${fill ? 'fill' : ''}`}>
      <div className="term-bar">
        <i />
        <i />
        <i />
        <span>{state.win ? `PowerShell 7 — ${state.user}@${state.host}${state.win.elevated ? ' (Administrator)' : ''}` : `${state.user}@${state.host}: ${promptPath(state)}`}</span>
        <button onClick={reset} title="Terminalni boshlang'ich holatga qaytarish">
          <RotateCcw aria-hidden /> Qayta boshlash
        </button>
      </div>
      {screen && <TerminalScreen req={screen.req} onDone={closeScreen} />}
      <div
        className="term-body"
        hidden={!!screen}
        ref={body}
        onClick={focusInput}
        style={height && !fill ? ({ '--term-h': `${height}px` } as React.CSSProperties) : undefined}
      >
        {entries.map((entry, i) => {
          if (entry.kind === 'cmd') {
            return (
              <div key={i} className="term-line">
                <Prompt user={entry.user} host={entry.host} path={entry.path} ps={entry.ps} />
                <pre>{entry.text}</pre>
              </div>
            );
          }
          if (entry.kind === 'out') {
            return (
              <pre key={i} className={`term-out ${entry.err ? 'err' : ''}`}>
                {entry.text}
              </pre>
            );
          }
          return (
            <pre key={i} className={entry.kind === 'ok' ? 'term-ok' : entry.kind === 'warn' ? 'term-warn' : 'term-note'}>
              {entry.text}
            </pre>
          );
        })}
        <div className="term-line">
          <Prompt user={state.user} host={state.host} path={promptPath(state)} ps={!!state.win} />
          {asking ? (
            <pre>{running}</pre>
          ) : (
          <input
            ref={input}
            className="term-input"
            value={running ?? value}
            readOnly={running !== null}
            onChange={(e) => {
              setValue(e.target.value);
              setCursor(null);
            }}
            onKeyDown={onKey}
            autoFocus={autoFocus}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            aria-label="Terminal buyrug'i"
          />
          )}
        </div>
        {running && live.length > 0 && (
          <pre className="term-out term-live" aria-live="off">
            {live.map((l, i) => (
              <span key={i} className={l.err ? 'err' : undefined}>
                {l.text}
                {'\n'}
              </span>
            ))}
          </pre>
        )}
        {asking && (
          <div className="term-line">
            {asking.prompt && <pre className="term-ask">{asking.prompt}</pre>}
            <input
              ref={input}
              className="term-input"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              onKeyDown={onKey}
              autoFocus
              autoCapitalize="off"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label={asking.prompt ? `Skript so'rayapti: ${asking.prompt}` : "Skript javob kutyapti (read)"}
            />
          </div>
        )}
        {(showBusy || live.length > 0) && running && !asking && !screen && (
          <div className="term-busy" role="status">
            <span>Dastur ishlayapti…</span>
            <button type="button" className="term-stop" onClick={() => { stopPython(); stopPhp(); }}>
              <Square aria-hidden /> To'xtatish (Ctrl+C)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
