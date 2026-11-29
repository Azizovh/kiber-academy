/*
 * Web reconnaissance tools of the course plan (recon lessons 6–8): whatweb, nikto, ffuf, gobuster and fping. They send
 * real requests to the lab's simulated hosts (net.ts fetchPage), so every result follows from the lab's own pages and
 * headers — nothing is looked up or invented. Use them only on the lab network or with written permission.
 */

import { fail, ok, type CmdCtx, type CmdResult, type Command } from './shell';
import { fetchPage, resolveHost, unreachable, type FetchResult } from './net';
import { locate } from './commands';
import { writeFile } from './files';

const LAB_ONLY = "(Faqat o'z laboratoriyangiz yoki yozma ruxsat berilgan sayt uchun.)";

function words(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

function lineCount(text: string): number {
  return text === '' ? 1 : text.split('\n').length;
}

function readList(ctx: CmdCtx, spec: string): string[] | string {
  const path = spec.split(':')[0]!;
  const { node } = locate(ctx, path);
  if (!node) return `${path}: no such file or directory`;
  if (node.type === 'dir') return `${path}: is a directory`;
  return node.content.split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
}

function codes(spec: string): (code: number) => boolean {
  const parts = spec.split(',').map((p) => p.trim());
  if (parts.includes('all')) return () => true;
  return (c) =>
    parts.some((p) => {
      const [a, b] = p.split('-').map(Number);
      return b === undefined ? c === a : c >= a! && c <= b;
    });
}

/* ── whatweb ───────────────────────────────────────────────────────────── */

export const whatweb: Command = (args, ctx) => {
  const targets = args.filter((a) => !a.startsWith('-'));
  if (!targets.length) return fail(`Usage: whatweb [options] <URLs>\n${LAB_ONLY}`);
  const out: string[] = [];
  for (const t of targets) {
    const url = /^https?:\/\//.test(t) ? t : `http://${t}`;
    const res = fetchPage(ctx, url);
    if ('error' in res) {
      out.push(`ERROR Opening: ${url} - ${res.error.replace(/^curl: \(\d+\) /, '')}`);
      continue;
    }
    const h = res.headers;
    const title = /<title>([^<]*)<\/title>/i.exec(res.body)?.[1];
    const generator = /<meta[^>]+name=["']generator["'][^>]+content=["']([^"']+)["']/i.exec(res.body)?.[1];
    const parts = [
      `HTTPServer[${h.Server ?? ''}]`,
      `IP[${res.ip}]`,
      ...(h['X-Powered-By'] ? [`X-Powered-By[${h['X-Powered-By']}]`] : []),
      ...(generator ? [`MetaGenerator[${generator}]`] : []),
      ...(title !== undefined ? [`Title[${title}]`] : []),
      ...(h['Set-Cookie'] ? [`Cookies[${h['Set-Cookie'].split('=')[0]}]`, ...(/httponly/i.test(h['Set-Cookie']) ? [`HttpOnly[${h['Set-Cookie'].split('=')[0]}]`] : [])] : []),
      ...(h['X-Frame-Options'] ? [`X-Frame-Options[${h['X-Frame-Options']}]`] : []),
      ...(h.Location ? [`RedirectLocation[${h.Location}]`] : []),
    ];
    out.push(`${url} [${res.status} ${REASON[res.status] ?? ''}] ${parts.join(', ')}`.replace(' ]', ']'));
  }
  return ok(out.join('\n'));
};

const REASON: Record<number, string> = { 200: 'OK', 301: 'Moved Permanently', 302: 'Found', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 500: 'Internal Server Error' };

/* ── nikto ─────────────────────────────────────────────────────────────── */

/** Paths nikto's database checks that matter for the course; reported only when the lab site really serves them. */
const NIKTO_PATHS: [string, string][] = [
  ['/.git/HEAD', 'Git HEAD file found. Full repo details may be present.'],
  ['/.env', 'Environment file found. It may contain credentials.'],
  ['/backup.zip', 'Potentially interesting backup/cert file found.'],
  ['/backup.sql', 'Potentially interesting backup/cert file found.'],
  ['/phpinfo.php', 'Output from the phpinfo() function was found.'],
  ['/server-status', 'Apache server-status interface found (protected by an allow/deny directive?).'],
  ['/admin/', 'This might be interesting.'],
  ['/wp-login.php', 'WordPress login found.'],
  ['/.DS_Store', 'Apache on Mac OSX will serve the .DS_Store file, which contains sensitive information.'],
];

export const nikto: Command = (args, ctx) => {
  const hi = args.findIndex((a) => a === '-h' || a === '-host');
  const target = hi >= 0 ? args[hi + 1] : undefined;
  if (!target) return fail(`- Nikto v2.5.0\n+ ERROR: No host (-host) specified\n${LAB_ONLY}`);
  const url = (/^https?:\/\//.test(target) ? target : `http://${target}`).replace(/\/$/, '');
  const root = fetchPage(ctx, `${url}/`);
  if ('error' in root) return fail(`- Nikto v2.5.0\n+ ERROR: Unable to connect to ${target}`);
  const out = [
    '- Nikto v2.5.0',
    '---------------------------------------------------------------------------',
    `+ Target IP:          ${root.ip}`,
    `+ Target Hostname:    ${root.host}`,
    `+ Target Port:        ${root.port}`,
    '+ Start Time:         2026-11-18 10:20:00 (GMT0)',
    '---------------------------------------------------------------------------',
    `+ Server: ${root.headers.Server ?? 'No banner retrieved'}`,
  ];
  const h = root.headers;
  if (h['X-Powered-By']) out.push(`+ /: Retrieved x-powered-by header: ${h['X-Powered-By']}.`);
  if (!h['X-Frame-Options']) out.push('+ /: The anti-clickjacking X-Frame-Options header is not present.');
  if (!h['X-Content-Type-Options']) out.push('+ /: The X-Content-Type-Options header is not set. This could allow the user agent to render the content of the site in a different fashion to the MIME type.');
  if (!h['Strict-Transport-Security'] && root.port === 443) out.push('+ /: The site uses TLS and the Strict-Transport-Security HTTP header is not defined.');
  const robots = fetchPage(ctx, `${url}/robots.txt`);
  if (!('error' in robots) && robots.status === 200) {
    const entries = robots.body.split('\n').filter((l) => /^(dis)?allow:/i.test(l.trim())).length;
    out.push(`+ /robots.txt: contains ${entries} entr${entries === 1 ? 'y' : 'ies'} which should be manually viewed.`);
  }
  for (const [path, text] of NIKTO_PATHS) {
    const r = fetchPage(ctx, `${url}${path}`);
    if (!('error' in r) && r.status !== 404) {
      out.push(`+ ${path}: ${text}`);
    }
  }
  out.push(`+ ${NIKTO_PATHS.length + 2} requests: 0 error(s) and ${out.length - 8} item(s) reported on remote host`, '+ End Time:           2026-11-18 10:20:14 (GMT0) (14 seconds)', '---------------------------------------------------------------------------', '+ 1 host(s) tested');
  return ok(out.join('\n'));
};

/* ── ffuf ──────────────────────────────────────────────────────────────── */

interface Hit {
  word: string;
  url: string;
  res: FetchResult;
}

export const ffuf: Command = (args, ctx) => {
  let url = '';
  let list = '';
  let mc = '200-299,301,302,307,401,403,405,500';
  let fc = '';
  let fs = '';
  let fw = '';
  let exts: string[] = [];
  let silent = false;
  let recursion = false;
  let outFile = '';
  const headers: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-u') url = args[++i] ?? '';
    else if (a === '-w') list = args[++i] ?? '';
    else if (a === '-mc') mc = args[++i] ?? mc;
    else if (a === '-fc') fc = args[++i] ?? '';
    else if (a === '-fs') fs = args[++i] ?? '';
    else if (a === '-fw') fw = args[++i] ?? '';
    else if (a === '-e') exts = (args[++i] ?? '').split(',').filter(Boolean).map((e) => (e.startsWith('.') ? e : `.${e}`));
    else if (a === '-H') {
      const [k, ...v] = (args[++i] ?? '').split(':');
      if (k) headers[k.trim().toLowerCase()] = v.join(':').trim();
    } else if (a === '-s') silent = true;
    else if (a === '-recursion') recursion = true;
    else if (a === '-o') outFile = args[++i] ?? '';
    else if (a === '-t' || a === '-of' || a === '-rate' || a === '-recursion-depth') i++;
  }
  if (!url || !list) return fail(`Encountered error(s): 1 errors occured.\n\t* -u flag or -request flag is required\nIshlatilishi: ffuf -u http://HOST/FUZZ -w ROYXAT.txt [-mc 200,301] [-fc 404] [-fs HAJM] [-e .php,.bak]\n${LAB_ONLY}`);
  if (!url.includes('FUZZ') && !Object.values(headers).some((v) => v.includes('FUZZ'))) return fail('Encountered error(s): 1 errors occured.\n\t* Keyword FUZZ defined, but not found in headers, method, URL or POST data.');
  const wordlist = readList(ctx, list);
  if (typeof wordlist === 'string') return fail(`Encountered error(s): 1 errors occured.\n\t* ${wordlist}`);
  const match = codes(mc);
  const filterCode = fc ? codes(fc) : () => false;
  const sizes = new Set(fs.split(',').filter(Boolean).map(Number));
  const wordFilter = new Set(fw.split(',').filter(Boolean).map(Number));
  const hits: Hit[] = [];
  const queue = [url];
  for (let q = 0; q < queue.length && q < 5; q++) {
    const base = queue[q]!;
    for (const w of wordlist) {
      for (const word of [w, ...exts.map((e) => w + e)]) {
        const target = base.split('FUZZ').join(word);
        const h: Record<string, string> = {};
        for (const [k, v] of Object.entries(headers)) h[k] = v.split('FUZZ').join(word);
        const res = fetchPage(ctx, target, { headers: h });
        if ('error' in res) return fail(`Encountered error(s): 1 errors occured.\n\t* ${res.error.replace(/^curl: \(\d+\) /, '')}`);
        if (!match(res.status) || filterCode(res.status) || sizes.has(res.body.length) || wordFilter.has(words(res.body))) continue;
        hits.push({ word: q > 0 ? `${base.replace(/^https?:\/\/[^/]+\//, '').replace(/FUZZ$/, '')}${word}` : word, url: target, res });
        if (recursion && res.status === 301 && (res.headers.Location ?? '').endsWith('/')) queue.push(`${target}/FUZZ`);
      }
    }
  }
  const rows = hits.map((x) => `${x.word.padEnd(24)}[Status: ${x.res.status}, Size: ${x.res.body.length}, Words: ${words(x.res.body)}, Lines: ${lineCount(x.res.body)}, Duration: 4ms]`);
  if (outFile) writeFile(ctx, outFile, JSON.stringify({ commandline: `ffuf ${args.join(' ')}`, results: hits.map((x) => ({ input: { FUZZ: x.word }, status: x.res.status, length: x.res.body.length, url: x.url })) }, null, 2) + '\n', false);
  if (silent) return ok(hits.map((x) => x.word).join('\n'));
  const head = [
    '',
    '        /\'___\\  /\'___\\           /\'___\\',
    '       /\\ \\__/ /\\ \\__/  __  __  /\\ \\__/',
    '       \\ \\ ,__\\\\ \\ ,__\\/\\ \\/\\ \\ \\ \\ ,__\\',
    '        \\ \\ \\_/ \\ \\ \\_/\\ \\ \\_\\ \\ \\ \\ \\_/',
    '         \\ \\_\\   \\ \\_\\  \\ \\____/  \\ \\_\\',
    '          \\/_/    \\/_/   \\/___/    \\/_/',
    '',
    '       v2.1.0',
    '________________________________________________',
    '',
    ` :: Method           : GET`,
    ` :: URL              : ${url}`,
    ...Object.entries(headers).map(([k, v]) => ` :: Header           : ${k.replace(/(^|-)([a-z])/g, (_m, d: string, c: string) => d + c.toUpperCase())}: ${v}`),
    ` :: Wordlist         : FUZZ: ${list.split(':')[0]}`,
    ...(exts.length ? [` :: Extensions       : ${exts.join(' ')}`] : []),
    ` :: Matcher          : Response status: ${mc}`,
    ...(fc ? [` :: Filter           : Response status: ${fc}`] : []),
    ...(fs ? [` :: Filter           : Response size: ${fs}`] : []),
    '________________________________________________',
    '',
  ];
  return ok([...head, ...rows, `:: Progress: [${wordlist.length * (1 + exts.length)}/${wordlist.length * (1 + exts.length)}] :: Job [1/${Math.min(queue.length, 5)}] :: 0 req/sec :: Duration: [0:00:01] :: Errors: 0 ::`].join('\n'));
};

/* ── gobuster ──────────────────────────────────────────────────────────── */

export const gobuster: Command = (args, ctx) => {
  const [mode, ...rest] = args;
  let url = '';
  let domain = '';
  let list = '';
  let exts: string[] = [];
  let blacklist = '404';
  let status = '';
  let appendDomain = false;
  let quiet = false;
  for (let i = 0; i < rest.length; i++) {
    const a = rest[i]!;
    if (a === '-u' || a === '--url') url = (rest[++i] ?? '').replace(/\/$/, '');
    else if (a === '-d' || a === '--domain') domain = rest[++i] ?? '';
    else if (a === '-w' || a === '--wordlist') list = rest[++i] ?? '';
    else if (a === '-x' || a === '--extensions') exts = (rest[++i] ?? '').split(',').filter(Boolean).map((e) => e.replace(/^\./, ''));
    else if (a === '-b' || a === '--status-codes-blacklist') blacklist = rest[++i] ?? '';
    else if (a === '-s' || a === '--status-codes') status = rest[++i] ?? '';
    else if (a === '--append-domain') appendDomain = true;
    else if (a === '-q' || a === '--quiet') quiet = true;
    else if (a === '-t' || a === '--threads') i++;
  }
  const usage = `Ishlatilishi: gobuster dir -u URL -w ROYXAT [-x php,bak]  |  gobuster dns -d DOMEN -w ROYXAT  |  gobuster vhost -u URL -w ROYXAT --append-domain\n${LAB_ONLY}`;
  if (!list) return fail(`Error: required flag(s) "wordlist" not set\n${usage}`);
  const wordlist = readList(ctx, list);
  if (typeof wordlist === 'string') return fail(`Error: error on parsing arguments: wordlist file "${list}" does not exist`);
  const header = (lines: string[]) =>
    quiet
      ? []
      : ['===============================================================', 'Gobuster v3.6', 'by OJ Reeves (@TheColonial) & Christian Mehlmauer (@firefart)', '===============================================================', ...lines, '===============================================================', 'Starting gobuster', '==============================================================='];
  const footer = quiet ? [] : ['===============================================================', 'Finished', '==============================================================='];
  if (mode === 'dir') {
    if (!url) return fail(`Error: required flag(s) "url" not set\n${usage}`);
    const keep = status ? codes(status) : (() => { const bad = codes(blacklist); return (c: number) => !bad(c); })();
    const out: string[] = [];
    for (const w of wordlist) {
      for (const word of [w, ...exts.map((e) => `${w}.${e}`)]) {
        const res = fetchPage(ctx, `${url}/${word}`);
        if ('error' in res) return fail(`Error: error on running gobuster: unable to connect to ${url}/: ${res.error.replace(/^curl: \(\d+\) /, '')}`);
        if (!keep(res.status)) continue;
        out.push(`/${word.padEnd(20)} (Status: ${res.status}) [Size: ${res.body.length}]${res.headers.Location ? ` [--> ${res.headers.Location}]` : ''}`);
      }
    }
    return ok([...header([`[+] Url:                     ${url}`, `[+] Wordlist:                ${list}`, `[+] Negative Status codes:   ${blacklist}`, ...(exts.length ? [`[+] Extensions:              ${exts.join(',')}`] : [])]), ...out, ...footer].join('\n'));
  }
  if (mode === 'dns') {
    if (!domain) return fail(`Error: required flag(s) "domain" not set\n${usage}`);
    const out: string[] = [];
    for (const w of wordlist) {
      const name = `${w}.${domain}`;
      const h = resolveHost(ctx, name);
      if (h && h !== 'self') out.push(`Found: ${name}`);
    }
    return ok([...header([`[+] Domain:     ${domain}`, `[+] Wordlist:   ${list}`]), ...out, ...footer].join('\n'));
  }
  if (mode === 'vhost') {
    if (!url) return fail(`Error: required flag(s) "url" not set\n${usage}`);
    const host = url.replace(/^https?:\/\//, '').split(/[/:]/)[0]!;
    const base = fetchPage(ctx, `${url}/`);
    if ('error' in base) return fail(`Error: error on running gobuster: unable to connect to ${url}/`);
    const out: string[] = [];
    for (const w of wordlist) {
      const vh = appendDomain ? `${w}.${host}` : w;
      const res = fetchPage(ctx, `${url}/`, { headers: { host: vh } });
      if ('error' in res) continue;
      // A name the server does not know gets its default site: same size, so it is not reported.
      if (res.body.length !== base.body.length || res.status !== base.status) out.push(`Found: ${vh} Status: ${res.status} [Size: ${res.body.length}]`);
    }
    return ok([...header([`[+] Url:          ${url}`, `[+] Wordlist:     ${list}`, `[+] Append Domain: ${appendDomain}`]), ...out, ...footer].join('\n'));
  }
  return fail(`Error: unknown command "${mode ?? ''}" for "gobuster"\n${usage}`);
};

/* ── fping ─────────────────────────────────────────────────────────────── */

export const fping: Command = (args, ctx) => {
  const alive = args.includes('-a');
  const gi = args.indexOf('-g');
  let targets = args.filter((a, i) => !a.startsWith('-') && !(gi >= 0 && i === gi + 1));
  if (gi >= 0) {
    const m = /^(\d+\.\d+\.\d+)\.\d+\/24$/.exec(args[gi + 1] ?? '');
    if (!m) return fail('fping: simulyatorda -g faqat /24 tarmoq bilan: fping -a -g 10.10.10.0/24');
    targets = Array.from({ length: 254 }, (_, i) => `${m[1]}.${i + 1}`);
  }
  if (!targets.length) return fail('Usage: fping [options] [targets...]\n   -a   show targets that are alive\n   -g   generate target list (fping -g 10.10.10.0/24)');
  const lines: string[] = [];
  for (const t of targets) {
    const h = resolveHost(ctx, t);
    const up = h === 'self' || (!!h && h.ping !== false && !unreachable(ctx, h));
    if (up) lines.push(alive ? t : `${t} is alive`);
    else if (!alive && gi < 0) lines.push(h ? `${t} is unreachable` : `${t}: Name or service not known`);
  }
  const res: CmdResult = ok(lines.join('\n'));
  return lines.length || alive ? res : { ...res, code: 1 };
};
