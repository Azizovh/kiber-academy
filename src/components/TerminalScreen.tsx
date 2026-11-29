import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import type { ScreenRequest } from '../engine/terminal/screens';

/*
 * Full-screen programs inside the terminal: nano, vim and less (course plan, Linux lesson 3). They take over the
 * terminal like the real ones and hand back the saved text (nano/vim) or nothing (less).
 *
 * Browser shortcuts that cannot be taken over (Ctrl+W closes the tab) are avoided: nano here uses ^O ^X ^K ^U ^G.
 */

interface Props {
  req: ScreenRequest;
  onDone: (saved: string | null) => void;
}

const lineCount = (t: string) => (t === '' ? 0 : t.replace(/\n$/, '').split('\n').length);

/** The character a key stands for; some layouts and tools report Shift+; and Shift+g instead of ":" and "G". */
function keyOf(e: KeyboardEvent): string {
  if (e.shiftKey && (e.key === ";" || e.code === "Semicolon")) return ":";
  if (e.shiftKey && e.key.length === 1 && /[a-z]/.test(e.key)) return e.key.toUpperCase();
  return e.key;
}

/** A shortcut as a button: phones have no Ctrl or Esc key. It keeps the focus where typing goes. */
function ScreenKey({ label, name, act, refocus }: { label: string; name: string; act: () => unknown; refocus: () => unknown }) {
  return (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => {
        act();
        refocus();
      }}
    >
      <b>{label}</b> {name}
    </button>
  );
}

function Nano({ req, onDone }: Props) {
  const [text, setTextState] = useState(req.content);
  const [status, setStatus] = useState(req.exists ? `[ Read ${lineCount(req.content)} lines ]` : '[ New File ]');
  const [asking, setAskingState] = useState(false);
  const [lastSaved, setLastSaved] = useState(req.content);
  // Keys can arrive before React renders (Ctrl+X then Y), so the state that key handling reads lives in refs.
  const textRef = useRef(req.content);
  const askingRef = useRef(false);
  const savedRef = useRef<string | null>(null);
  const lastSavedRef = useRef(req.content);
  const cutRef = useRef('');
  const caret = useRef<number | null>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => area.current?.focus(), []);
  useLayoutEffect(() => {
    if (caret.current !== null && area.current) area.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  const setText = (t: string) => {
    textRef.current = t;
    setTextState(t);
  };
  const setAsking = (v: boolean) => {
    askingRef.current = v;
    setAskingState(v);
  };
  const refocus = () => area.current?.focus();

  const write = () => {
    const t = textRef.current;
    if (req.readOnly) {
      setStatus(`[ Error writing ${req.name}: Permission denied ]`);
      return false;
    }
    savedRef.current = t;
    lastSavedRef.current = t;
    setLastSaved(t);
    setStatus(`[ Wrote ${lineCount(t)} line${lineCount(t) === 1 ? '' : 's'} ]`);
    return true;
  };
  const exit = () => {
    if (textRef.current !== lastSavedRef.current) setAsking(true);
    else onDone(savedRef.current);
  };
  const answer = (k: 'y' | 'n' | 'cancel') => {
    if (k === 'y') {
      if (write()) onDone(textRef.current);
      else setAsking(false);
    } else if (k === 'n') onDone(savedRef.current);
    else {
      setAsking(false);
      setStatus('[ Cancelled ]');
    }
  };
  // ^K cuts the current line, ^U pastes it back.
  const cutLine = () => {
    const el = area.current!;
    const t = textRef.current;
    const start = t.lastIndexOf('\n', el.selectionStart - 1) + 1;
    const endNl = t.indexOf('\n', el.selectionStart);
    const end = endNl === -1 ? t.length : endNl + 1;
    cutRef.current = t.slice(start, end);
    setText(t.slice(0, start) + t.slice(end));
    caret.current = start;
  };
  const paste = () => {
    const el = area.current!;
    const t = textRef.current;
    const at = el.selectionStart;
    setText(t.slice(0, at) + cutRef.current + t.slice(at));
    caret.current = at + cutRef.current.length;
  };
  const help = () => setStatus('Yordam: ^O saqlash · ^X chiqish · ^K qatorni kesish · ^U joylash');

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (askingRef.current) {
      e.preventDefault();
      const k = e.key.toLowerCase();
      if (k === 'y' || k === 'n') answer(k);
      else if (k === 'c' && e.ctrlKey) answer('cancel');
      return;
    }
    if (!e.ctrlKey) return;
    const actions: Record<string, () => unknown> = { o: write, x: exit, k: cutLine, u: paste, g: help };
    const act = actions[e.key.toLowerCase()];
    if (act) {
      e.preventDefault();
      act();
    }
  };

  // On a phone there is no Ctrl key: the shortcut bar is made of buttons.
  const key = (label: string, name: string, act: () => unknown) => <ScreenKey key={label} label={label} name={name} act={act} refocus={refocus} />;

  return (
    <div className="term-screen nano" role="dialog" aria-label={`nano: ${req.name}`}>
      <div className="screen-bar">
        <span>GNU nano 7.2</span>
        <span>{req.name}</span>
        <span>{text !== lastSaved ? 'Modified' : ''}</span>
      </div>
      <textarea ref={area} className="screen-text" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKey} spellCheck={false} aria-label="Fayl matni" />
      <div className="screen-status">{asking ? 'Save modified buffer?  Y Yes   N No   ^C Cancel' : status}</div>
      <div className="screen-keys">
        {asking ? (
          <>
            {key('Y', 'Yes', () => answer('y'))}
            {key('N', 'No', () => answer('n'))}
            {key('^C', 'Cancel', () => answer('cancel'))}
          </>
        ) : (
          <>
            {key('^G', 'Help', help)}
            {key('^O', 'Write Out', write)}
            {key('^K', 'Cut', cutLine)}
            {key('^U', 'Paste', paste)}
            {key('^X', 'Exit', exit)}
          </>
        )}
      </div>
    </div>
  );
}

function Vim({ req, onDone }: Props) {
  const [text, setTextState] = useState(req.content);
  const [mode, setModeState] = useState<'normal' | 'insert' | 'command'>('normal');
  const [cmd, setCmdState] = useState('');
  const [status, setStatus] = useState(`"${req.name}" ${req.exists ? `${lineCount(req.content)}L` : '[New]'}`);
  // Keys can arrive faster than React renders (":wq" typed at once), so the editor's state lives in refs too and every
  // key is handled by the one textarea, whatever the mode.
  const textRef = useRef(req.content);
  const modeRef = useRef<'normal' | 'insert' | 'command'>('normal');
  const cmdRef = useRef('');
  const savedRef = useRef<string | null>(null);
  const lastSavedRef = useRef(req.content);
  const pendingRef = useRef('');
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => area.current?.focus(), []);

  const setText = (t: string) => {
    textRef.current = t;
    setTextState(t);
  };
  const setMode = (m: 'normal' | 'insert' | 'command') => {
    modeRef.current = m;
    setModeState(m);
  };
  const setCmd = (c: string) => {
    cmdRef.current = c;
    setCmdState(c);
  };
  // The caret goes where a command put it: at once, and again after React has rendered a changed text (which moves
  // the caret to the end). No timers: keys can come faster than a timer fires, and hidden windows delay timers.
  const caret = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (caret.current !== null && area.current) area.current.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  });
  const place = (el: HTMLTextAreaElement, at: number) => {
    caret.current = at;
    el.setSelectionRange(at, at);
  };

  const runCommand = (c: string) => {
    const text = textRef.current;
    const write = () => {
      if (req.readOnly) {
        setStatus("E212: Can't open file for writing");
        return false;
      }
      savedRef.current = text;
      lastSavedRef.current = text;
      setStatus(`"${req.name}" ${lineCount(text)}L written`);
      return true;
    };
    const c2 = c.trim();
    setMode('normal');
    setCmd('');
    if (c2 === 'w' || c2 === 'w!') write();
    else if (c2 === 'wq' || c2 === 'x' || c2 === 'wq!') {
      if (write()) onDone(text);
    } else if (c2 === 'q') {
      if (text !== lastSavedRef.current) setStatus('E37: No write since last change (add ! to override)');
      else onDone(savedRef.current);
    } else if (c2 === 'q!') onDone(savedRef.current);
    else if (c2) setStatus(`E492: Not an editor command: ${c2}`);
  };

  const onKey = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    const k = keyOf(e);
    if (modeRef.current === 'command') {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (k === 'Enter') runCommand(cmdRef.current);
      else if (k === 'Escape') {
        setMode('normal');
        setCmd('');
      } else if (k === 'Backspace') {
        if (!cmdRef.current) setMode('normal');
        setCmd(cmdRef.current.slice(0, -1));
      } else if (k.length === 1) setCmd(cmdRef.current + k);
      return;
    }
    if (modeRef.current === 'insert') {
      if (k === 'Escape') {
        e.preventDefault();
        setMode('normal');
        setStatus('');
      }
      return;
    }
    // Normal mode: keys are commands, not text.
    if (e.ctrlKey || e.metaKey || k.startsWith('Arrow') || k === 'Home' || k === 'End' || k.startsWith('Page')) return;
    e.preventDefault();
    const el = e.currentTarget;
    const text = textRef.current;
    const at = el.selectionStart;
    const lineStart = text.lastIndexOf('\n', at - 1) + 1;
    const nl = text.indexOf('\n', at);
    const lineEnd = nl === -1 ? text.length : nl;
    const pending = pendingRef.current;
    pendingRef.current = '';
    if (k === ':') {
      setMode('command');
      setCmd('');
      return;
    }
    if (k === 'i' || k === 'a' || k === 'o' || k === 'O' || k === 'A' || k === 'I') {
      if (k === 'o') {
        setText(text.slice(0, lineEnd) + '\n' + text.slice(lineEnd));
        place(el, lineEnd + 1);
      } else if (k === 'O') {
        setText(text.slice(0, lineStart) + '\n' + text.slice(lineStart));
        place(el, lineStart);
      } else if (k === 'a') place(el, Math.min(at + 1, lineEnd));
      else if (k === 'A') place(el, lineEnd);
      else if (k === 'I') place(el, lineStart);
      setMode('insert');
      setStatus('-- INSERT --');
      return;
    }
    if (k === 'x') {
      if (at < text.length && text[at] !== '\n') setText(text.slice(0, at) + text.slice(at + 1));
      place(el, at);
    } else if (k === 'd') {
      if (pending === 'd') {
        const end = nl === -1 ? text.length : nl + 1;
        setText(text.slice(0, lineStart) + text.slice(end));
        place(el, lineStart);
      } else pendingRef.current = 'd';
    } else if (k === 'G') {
      // The last line, not the empty position after the file's final newline.
      const body = text.replace(/\n$/, '');
      place(el, body.lastIndexOf('\n') + 1);
    } else if (k === 'g') {
      if (pending === 'g') place(el, 0);
      else pendingRef.current = 'g';
    } else if (k === 'Escape') setStatus('');
    else if (k.length === 1) setStatus("(oddiy rejim: matn yozish uchun i, saqlab chiqish :wq, saqlamay chiqish :q!)");
  };

  return (
    <div className="term-screen vim" role="dialog" aria-label={`vim: ${req.name}`}>
      <textarea
        ref={area}
        className={`screen-text ${mode !== 'insert' ? 'normal' : ''}`}
        value={text}
        onChange={(e) => modeRef.current === 'insert' && setText(e.target.value)}
        onKeyDown={onKey}
        readOnly={mode !== 'insert'}
        spellCheck={false}
        aria-label="Fayl matni"
      />
      <div className="screen-status">{mode === 'command' ? `:${cmd}▏` : status}</div>
      <div className="screen-keys">
        <ScreenKey label="Esc" name="oddiy rejim" act={() => { setMode('normal'); setCmd(''); setStatus(''); }} refocus={() => area.current?.focus()} />
        <ScreenKey label=":wq" name="saqlab chiqish" act={() => runCommand('wq')} refocus={() => area.current?.focus()} />
        <ScreenKey label=":q!" name="saqlamay chiqish" act={() => runCommand('q!')} refocus={() => area.current?.focus()} />
      </div>
    </div>
  );
}

function Less({ req, onDone }: Props) {
  const box = useRef<HTMLPreElement>(null);
  const [search, setSearchState] = useState<string | null>(null);
  const [found, setFound] = useState('');
  const searchRef = useRef<string | null>(null);
  const lastQuery = useRef('');
  const lines = req.content.replace(/\n$/, '').split('\n');
  const lineH = 20;
  useEffect(() => box.current?.focus(), []);
  const setSearch = (s: string | null) => {
    searchRef.current = s;
    setSearchState(s);
  };

  const jumpTo = (q: string, fromLine: number) => {
    if (!q) return;
    for (let i = fromLine + 1; i < lines.length; i++) {
      if (lines[i]!.includes(q)) {
        box.current?.scrollTo({ top: i * lineH });
        setFound(`/${q}  (${i + 1}-qator)`);
        return;
      }
    }
    setFound('Pattern not found');
  };

  const onKey = (e: KeyboardEvent<HTMLPreElement>) => {
    const el = box.current!;
    const k = keyOf(e);
    if (searchRef.current !== null) {
      if (e.ctrlKey || e.metaKey) return;
      e.preventDefault();
      if (k === 'Enter') {
        lastQuery.current = searchRef.current;
        setSearch(null);
        jumpTo(lastQuery.current, Math.floor(el.scrollTop / lineH) - 1);
      } else if (k === 'Escape') setSearch(null);
      else if (k === 'Backspace') setSearch(searchRef.current.slice(0, -1));
      else if (k.length === 1) setSearch(searchRef.current + k);
      return;
    }
    const page = el.clientHeight - lineH;
    if (k === 'q') {
      e.preventDefault();
      onDone(null);
    } else if (k === ' ' || k === 'PageDown' || k === 'f') {
      e.preventDefault();
      el.scrollBy({ top: page });
    } else if (k === 'b' || k === 'PageUp') {
      e.preventDefault();
      el.scrollBy({ top: -page });
    } else if (k === 'j' || k === 'ArrowDown' || k === 'Enter') {
      e.preventDefault();
      el.scrollBy({ top: lineH });
    } else if (k === 'k' || k === 'ArrowUp') {
      e.preventDefault();
      el.scrollBy({ top: -lineH });
    } else if (k === 'G') {
      e.preventDefault();
      el.scrollTo({ top: el.scrollHeight });
    } else if (k === 'g') {
      e.preventDefault();
      el.scrollTo({ top: 0 });
    } else if (k === '/') {
      e.preventDefault();
      setFound('');
      setSearch('');
    } else if (k === 'n') {
      e.preventDefault();
      jumpTo(lastQuery.current, Math.floor(el.scrollTop / lineH));
    }
  };

  return (
    <div className="term-screen less" role="dialog" aria-label={`less: ${req.name}`}>
      <pre ref={box} className="screen-text" tabIndex={0} onKeyDown={onKey} style={{ lineHeight: `${lineH}px` }}>
        {req.content}
      </pre>
      <div className="screen-status">
        {search !== null ? `/${search}▏` : `${found || req.name}  · Space — keyingi sahifa, b — oldingi, /so'z — qidirish, n — keyingisi, q — chiqish`}
      </div>
      <div className="screen-keys">
        <ScreenKey label="Space" name="keyingi sahifa" act={() => box.current?.scrollBy({ top: box.current.clientHeight - lineH })} refocus={() => box.current?.focus()} />
        <ScreenKey label="b" name="oldingi" act={() => box.current?.scrollBy({ top: -(box.current.clientHeight - lineH) })} refocus={() => box.current?.focus()} />
        <ScreenKey label="q" name="chiqish" act={() => onDone(null)} refocus={() => undefined} />
      </div>
    </div>
  );
}

export function TerminalScreen(props: Props) {
  if (props.req.kind === 'nano') return <Nano {...props} />;
  if (props.req.kind === 'vim') return <Vim {...props} />;
  return <Less {...props} />;
}
