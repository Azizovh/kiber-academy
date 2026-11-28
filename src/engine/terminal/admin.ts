/*
 * System-administration commands of the course plan's Linux lessons that the simulator lacked: printf, locate,
 * whereis, chgrp, umask, getcap/setcap, top/htop, killall/pkill, service, hostnamectl, printenv, lsblk, mount,
 * at/atq/atrm, dpkg and mousepad. Output follows the real tools (Debian/Kali), limited to what the lessons read.
 */

import { getNode, walk, type FsNode } from './fs';
import { fail, ok, type CmdCtx, type Command } from './shell';
import { locate, parseFlags } from './commands';
import { nowMs } from './files';
import { procName, stopProcess, sys } from './system';
import { CATALOG, info } from './users';
import { sha256Hex } from './text';

/* ── printf ──────────────────────────────────────────────────────── */

function unescape(s: string): string {
  return s.replace(/\\(n|t|r|\\|"|a|0[0-7]{0,3}|x[0-9a-fA-F]{1,2})/g, (_m, c: string) => {
    if (c === 'n') return '\n';
    if (c === 't') return '\t';
    if (c === 'r') return '\r';
    if (c === '\\') return '\\';
    if (c === '"') return '"';
    if (c === 'a') return '\u0007';
    if (c.startsWith('x')) return String.fromCharCode(parseInt(c.slice(1), 16));
    return String.fromCharCode(parseInt(c, 8) || 0);
  });
}

export const printf: Command = (args) => {
  if (!args.length) return fail('printf: usage: printf [-v var] format [arguments]', 2);
  const [format, ...values] = args;
  let i = 0;
  let out = '';
  const errors: string[] = [];
  const once = () =>
    unescape(format!).replace(/%([-+ 0#]*)(\d+)?(?:\.(\d+))?([sdifxXocb%])/g, (_m, flags: string, width?: string, prec?: string, conv?: string) => {
      if (conv === '%') return '%';
      const v = values[i++] ?? '';
      let s: string;
      const num = () => {
        if (v === '') return 0;
        const n = Number(v);
        if (Number.isNaN(n)) {
          errors.push(`printf: ${v}: invalid number`);
          return 0;
        }
        return n;
      };
      switch (conv) {
        case 's':
          s = prec !== undefined ? v.slice(0, Number(prec)) : v;
          break;
        case 'b':
          s = unescape(v);
          break;
        case 'c':
          s = v[0] ?? '';
          break;
        case 'f':
          s = num().toFixed(prec !== undefined ? Number(prec) : 6);
          break;
        case 'x':
          s = Math.trunc(num()).toString(16);
          break;
        case 'X':
          s = Math.trunc(num()).toString(16).toUpperCase();
          break;
        case 'o':
          s = Math.trunc(num()).toString(8);
          break;
        default:
          s = String(Math.trunc(num()));
      }
      if (width) {
        const w = Number(width);
        s = flags.includes('-') ? s.padEnd(w) : s.padStart(w, flags.includes('0') && conv !== 's' ? '0' : ' ');
      }
      return s;
    });
  out += once();
  // Extra arguments reuse the format, as in bash: printf "%s\n" a b c prints three lines.
  while (i > 0 && i < values.length) out += once();
  const err = errors.join('\n');
  if (out.endsWith('\n')) return { out: out.slice(0, -1), ...(err ? { err } : {}), code: err ? 1 : 0 };
  return { out, ...(err ? { err } : {}), code: err ? 1 : 0, noNewline: true };
};

/* ── locate / whereis ────────────────────────────────────────────── */

function globRe(pattern: string, flags = ''): RegExp {
  const src = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${src}$`, flags);
}

export const locateCmd: Command = (args, ctx) => {
  const { flags, values, rest } = parseFlags(args, 'n');
  if (!rest.length) return fail('locate: no pattern to search for specified');
  const insensitive = flags.has('i');
  const limit = values.n ? Number(values.n) : Infinity;
  const paths: string[] = [];
  for (const { path } of walk(ctx.state.root, '/')) {
    if (path === '/' || path.startsWith('/proc')) continue;
    paths.push(path);
  }
  const hits = paths.filter((p) =>
    rest.some((pat) => {
      if (/[*?]/.test(pat)) return globRe(pat, insensitive ? 'i' : '').test(p) || globRe(`*/${pat}`, insensitive ? 'i' : '').test(p);
      return insensitive ? p.toLowerCase().includes(pat.toLowerCase()) : p.includes(pat);
    }),
  );
  if (flags.has('c')) return ok(String(hits.length));
  if (!hits.length) return { out: '', code: 1 };
  return ok(hits.slice(0, limit).join('\n'));
};

const SBIN = new Set(['useradd', 'usermod', 'userdel', 'iptables', 'ip', 'mount', 'lsblk', 'service', 'setcap', 'getcap', 'dpkg', 'sshd', 'tcpdump', 'netstat', 'ifconfig']);
const BUILTIN = new Set(['cd', 'echo', 'export', 'unset', 'read', 'set', 'source', 'alias', 'history', 'jobs', 'fg', 'bg', 'exit', 'type', 'test']);

export const whereis: Command = (args, ctx) => {
  if (!args.length) return fail('whereis [options] [-BMS <dir>... -f] <name>');
  const known = new Set(ctx.commandNames());
  return ok(
    args
      .filter((a) => !a.startsWith('-'))
      .map((name) => {
        if (BUILTIN.has(name) && !known.has(name)) return `${name}:`;
        if (!known.has(name)) return `${name}:`;
        const dir = SBIN.has(name) ? '/usr/sbin' : '/usr/bin';
        return `${name}: ${dir}/${name} /usr/share/man/man${SBIN.has(name) ? 8 : 1}/${name}.${SBIN.has(name) ? 8 : 1}.gz`;
      })
      .join('\n'),
  );
};

/* ── chgrp / umask / capabilities ────────────────────────────────── */

export const chgrp: Command = (args, ctx) => {
  const { flags, rest } = parseFlags(args);
  const [group, ...files] = rest;
  if (!group || !files.length) return fail("chgrp: missing operand\nTry 'chgrp --help' for more information.");
  const apply = (node: FsNode) => {
    node.group = group;
    if (flags.has('R') && node.type === 'dir') for (const child of Object.values(node.children)) apply(child);
  };
  for (const p of files) {
    const { node } = locate(ctx, p);
    if (!node) return fail(`chgrp: cannot access '${p}': No such file or directory`);
    // Only root, or the owner changing to a group of their own, may do this; the simulator allows the owner.
    if (ctx.user !== 'root' && node.owner !== ctx.user) return fail(`chgrp: changing group of '${p}': Operation not permitted`);
    apply(node);
  }
  return ok();
};

const octal4 = (n: number) => n.toString(8).padStart(4, '0');

export const umask: Command = (args, ctx) => {
  if (!args.length) return ok(octal4(ctx.state.umask));
  if (args[0] === '-S') {
    const allowed = 0o777 & ~ctx.state.umask;
    const part = (shift: number) => ['r', 'w', 'x'].filter((_, i) => allowed & (1 << (shift + 2 - i))).join('');
    return ok(`u=${part(6)},g=${part(3)},o=${part(0)}`);
  }
  if (!/^[0-7]{1,4}$/.test(args[0]!)) return fail(`bash: umask: ${args[0]}: octal number out of range`);
  ctx.state.umask = parseInt(args[0]!, 8) & 0o777;
  return ok();
};

export const getcap: Command = (args, ctx) => {
  const { flags, rest } = parseFlags(args);
  if (!rest.length) return fail('usage: getcap [-v] [-r] [-h] <filename> [<filename> ...]');
  const lines: string[] = [];
  for (const p of rest) {
    const { abs, node } = locate(ctx, p);
    if (!node) {
      lines.push(`Failed to get capabilities of file '${p}' (No such file or directory)`);
      continue;
    }
    if (flags.has('r')) {
      for (const { path, node: n } of walk(ctx.state.root, abs)) if (n.type === 'file' && n.caps) lines.push(`${path} ${n.caps}`);
      continue;
    }
    if (node.type === 'file' && node.caps) lines.push(`${p} ${node.caps}`);
  }
  return ok(lines.join('\n'));
};

export const setcap: Command = (args, ctx) => {
  if (ctx.user !== 'root') return fail('unable to set CAP_SETFCAP effective capability: Operation not permitted\n(setcap root huquqi bilan ishlaydi: sudo setcap ...)');
  if (args[0] === '-r') {
    const { node } = locate(ctx, args[1] ?? '');
    if (!node || node.type !== 'file') return fail(`Failed to set capabilities on file '${args[1] ?? ''}' (No such file or directory)`);
    delete node.caps;
    return ok();
  }
  const [spec, file] = args;
  const m = /^(cap_[a-z_]+(?:,cap_[a-z_]+)*)([+=])([eip]+)$/.exec(spec ?? '');
  if (!m || !file) return fail("usage: setcap [-q] [-v] [-n <rootid>] (-r|-|<caps>) <filename> [ ... (-r|-|<capsN>) <filenameN> ]\nNote <filename> must be a regular (non-symlink) file.");
  const { node } = locate(ctx, file);
  if (!node || node.type !== 'file') return fail(`Failed to set capabilities on file '${file}' (No such file or directory)`);
  node.caps = `${m[1]}=${[...m[3]!].sort((a, b) => 'eip'.indexOf(a) - 'eip'.indexOf(b)).join('')}`;
  return ok();
};

/* ── top / htop / killall / pkill / service ──────────────────────── */

function topTable(ctx: CmdCtx): string[] {
  const i = info(ctx);
  const procs = [...sys(ctx).procs].sort((a, b) => (b.cpu ?? 0) - (a.cpu ?? 0));
  const clock = new Date(nowMs(ctx)).toISOString().slice(11, 19);
  const cpu = procs.reduce((s, p) => s + (p.cpu ?? 0), 0);
  const mem = i.memMb;
  return [
    `top - ${clock} up ${i.uptime},  ${i.sessions.length} user,  load average: ${i.load}`,
    `Tasks: ${String(procs.length).padStart(3)} total,   1 running, ${String(Math.max(0, procs.length - 1)).padStart(3)} sleeping,   0 stopped,   0 zombie`,
    `%Cpu(s): ${Math.min(99.9, cpu).toFixed(1).padStart(4)} us,  0.7 sy,  0.0 ni, ${Math.max(0, 100 - cpu - 0.7).toFixed(1).padStart(4)} id,  0.0 wa,  0.0 hi,  0.0 si,  0.0 st`,
    `MiB Mem : ${mem.total.toFixed(1).padStart(8)} total, ${(mem.total - mem.used).toFixed(1).padStart(8)} free, ${mem.used.toFixed(1).padStart(8)} used,      0.0 buff/cache`,
    `MiB Swap: ${mem.swapTotal.toFixed(1).padStart(8)} total, ${(mem.swapTotal - mem.swapUsed).toFixed(1).padStart(8)} free, ${mem.swapUsed.toFixed(1).padStart(8)} used. ${(mem.total - mem.used).toFixed(1).padStart(8)} avail Mem`,
    '',
    '    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND',
    ...procs.map(
      (p) =>
        `${String(p.pid).padStart(7)} ${p.user.slice(0, 8).padEnd(8)}  20   0 ${String(10000 + p.pid * 7).padStart(7)} ${String(2000 + p.pid).padStart(6)} ${String(1000 + (p.pid % 900)).padStart(6)} ${(p.cpu ?? 0) > 1 ? 'R' : 'S'} ${(p.cpu ?? 0).toFixed(1).padStart(5)} ${(p.mem ?? 0.1).toFixed(1).padStart(5)}   0:00.00 ${procName(p)}`,
    ),
  ];
}

export const top: Command = (args, ctx) => {
  const table = topTable(ctx);
  if (args.includes('-b') || args.includes('-n')) return ok(table.join('\n'));
  return ok(`${table.join('\n')}\n(Haqiqiy top ekranni har 3 soniyada yangilaydi: chiqish — q, CPU bo'yicha saralash — P, xotira — M. Bu yerda bir lahzalik ko'rinish.)`);
};

export const htop: Command = (_args, ctx) => {
  const table = topTable(ctx);
  return ok(
    [
      '  CPU[|||                       8.2%]   Tasks: ' + (table.length - 7) + ' total',
      '  Mem[|||||||          ' + `${info(ctx).memMb.used}M/${info(ctx).memMb.total}M]   Load average: ${info(ctx).load}`,
      '',
      ...table.slice(6),
      '',
      "(htop — rangli, interaktiv top: F9 jarayonni to'xtatadi, F6 saralaydi, q chiqadi. Bu yerda bir lahzalik ko'rinish.)",
    ].join('\n'),
  );
};

function signalOf(args: string[]): { sig: string; rest: string[] } {
  const rest: string[] = [];
  let sig = 'TERM';
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-s') sig = args[++i] ?? sig;
    else if (/^-(\d+|[A-Z]+)$/.test(a)) sig = a.slice(1);
    else rest.push(a);
  }
  return { sig, rest };
}

function killWhere(ctx: CmdCtx, test: (cmd: string, proc: string) => boolean): { killed: number; denied: number } {
  const state = sys(ctx);
  let killed = 0;
  let denied = 0;
  for (const p of [...state.procs]) {
    if (!test(p.cmd, procName(p))) continue;
    if (ctx.user !== 'root' && p.user !== ctx.user) {
      denied++;
      continue;
    }
    if (state.procs.some((x) => x.pid === p.pid)) {
      stopProcess(state, p.pid);
      killed++;
    }
  }
  return { killed, denied };
}

export const killall: Command = (args, ctx) => {
  const { rest } = signalOf(args);
  if (!rest.length) return fail('Usage: killall [OPTION]... [--] NAME...');
  const errors: string[] = [];
  for (const name of rest) {
    const r = killWhere(ctx, (_cmd, proc) => proc === name);
    if (r.denied && !r.killed) errors.push(`${name}(${r.denied}): Operation not permitted`);
    else if (!r.killed && !r.denied) errors.push(`${name}: no process found`);
  }
  return errors.length ? fail(errors.join('\n')) : ok();
};

export const pkill: Command = (args, ctx) => {
  const { rest } = signalOf(args);
  const full = rest.includes('-f');
  const patterns = rest.filter((a) => a !== '-f');
  if (!patterns.length) return fail("pkill: no matching criteria specified\nTry `pkill --help' for more information.", 2);
  let re: RegExp;
  try {
    re = new RegExp(patterns[0]!);
  } catch {
    return fail(`pkill: invalid regular expression: ${patterns[0]}`, 2);
  }
  const r = killWhere(ctx, (cmd, proc) => re.test(full ? cmd : proc));
  if (r.denied && !r.killed) return fail(`pkill: killing pid failed: Operation not permitted`);
  return r.killed ? ok() : { out: '', code: 1 };
};

export const service: Command = (args, ctx) => {
  if (args[0] === '--status-all') {
    return ok(sys(ctx).services.map((s) => ` [ ${s.active === 'active' ? '+' : '-'} ]  ${s.name}`).join('\n'));
  }
  const [name, action] = args;
  if (!name || !action) return fail('Usage: service < option > | --status-all | [ service_name [ command | --full-restart ] ]');
  // service is the older front end; on systemd machines it calls systemctl.
  return ctx.run(['systemctl', action, name], ctx.user);
};

/* ── system information ──────────────────────────────────────────── */

export const hostnamectl: Command = (args, ctx) => {
  if (args[0] === 'set-hostname') {
    if (ctx.user !== 'root') return fail('Could not set static hostname: Access denied\n(sudo hostnamectl set-hostname NOM)');
    if (!args[1]) return fail('Too few arguments.');
    ctx.state.host = args[1];
    return ok();
  }
  const osRelease = getNode(ctx.state.root, '/etc/os-release');
  const pretty = osRelease?.type === 'file' ? /PRETTY_NAME="([^"]+)"/.exec(osRelease.content)?.[1] : undefined;
  return ok(
    [
      ` Static hostname: ${ctx.state.host}`,
      '       Icon name: computer-vm',
      '         Chassis: vm',
      `      Machine ID: ${sha256Hex(`machine-${ctx.state.host}`).slice(0, 32)}`,
      '  Virtualization: oracle',
      `Operating System: ${pretty ?? 'Kali GNU/Linux Rolling'}`,
      '          Kernel: Linux 6.8.11-amd64',
      '    Architecture: x86-64',
    ].join('\n'),
  );
};

function environment(ctx: CmdCtx): Record<string, string> {
  return {
    SHELL: '/bin/bash',
    HOME: ctx.state.home,
    USER: ctx.state.user,
    LOGNAME: ctx.state.user,
    PWD: ctx.state.cwd,
    PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
    LANG: 'en_US.UTF-8',
    TERM: 'xterm-256color',
    ...Object.fromEntries(Object.entries(ctx.state.vars).filter(([k]) => /^[A-Z_][A-Z0-9_]*$/.test(k))),
  };
}

export const printenv: Command = (args, ctx) => {
  const env = environment(ctx);
  if (!args.length) return ok(Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n'));
  const values = args.map((k) => env[k]);
  return { out: values.filter((v) => v !== undefined).join('\n'), code: values.every((v) => v !== undefined) ? 0 : 1 };
};

export const lsblk: Command = (args) => {
  const fs = args.includes('-f');
  if (fs) {
    return ok(
      [
        'NAME   FSTYPE FSVER LABEL UUID                                 FSAVAIL FSUSE% MOUNTPOINTS',
        'sda                                                                           ',
        '├─sda1 ext4   1.0         3f6b2c1e-8d4a-4f0e-9c3b-1a2b3c4d5e6f   61.2G    18% /',
        '└─sda5 swap   1           9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d                [SWAP]',
        'sr0                                                                           ',
      ].join('\n'),
    );
  }
  return ok(
    [
      'NAME   MAJ:MIN RM  SIZE RO TYPE MOUNTPOINTS',
      'sda      8:0    0   80G  0 disk ',
      '├─sda1   8:1    0   79G  0 part /',
      '└─sda5   8:5    0  975M  0 part [SWAP]',
      'sr0     11:0    1 1024M  0 rom  ',
    ].join('\n'),
  );
};

export const mount: Command = (args, ctx) => {
  if (!args.length || args[0] === '-l') {
    return ok(
      [
        '/dev/sda1 on / type ext4 (rw,relatime,errors=remount-ro)',
        'proc on /proc type proc (rw,nosuid,nodev,noexec,relatime)',
        'sysfs on /sys type sysfs (rw,nosuid,nodev,noexec,relatime)',
        'tmpfs on /run type tmpfs (rw,nosuid,nodev,noexec,relatime,size=402940k,mode=755)',
        'tmpfs on /dev/shm type tmpfs (rw,nosuid,nodev)',
        'tmpfs on /tmp type tmpfs (rw,nosuid,nodev,size=2014704k)',
      ].join('\n'),
    );
  }
  if (ctx.user !== 'root') return fail('mount: only root can do that\n(sudo mount ...)');
  return fail("mount: simulyatorda yangi qurilma ulanmaydi — mavjud ulanishlarni ko'rish: mount yoki lsblk");
};

/* ── at / atq / atrm ─────────────────────────────────────────────── */

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const atDate = (ms: number) => {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${DAYS[d.getUTCDay()]} ${MON[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:00 ${d.getUTCFullYear()}`;
};

function parseAtTime(spec: string, now: number): number | null {
  const s = spec.trim().toLowerCase();
  const rel = /^now\s*\+\s*(\d+)\s*(minute|hour|day|week)s?$/.exec(s);
  if (rel) return now + Number(rel[1]) * { minute: 60_000, hour: 3_600_000, day: 86_400_000, week: 604_800_000 }[rel[2] as 'minute']!;
  if (s === 'now') return now;
  const named: Record<string, string> = { midnight: '00:00', noon: '12:00', teatime: '16:00' };
  const parts = s.split(/\s+/);
  const clock = named[parts[0]!] ?? parts[0]!;
  const m = /^(\d{1,2}):?(\d{2})?\s*(am|pm)?$/.exec(clock);
  if (!m) return null;
  let h = Number(m[1]);
  const min = Number(m[2] ?? 0);
  if (m[3] === 'pm' && h < 12) h += 12;
  if (m[3] === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  const d = new Date(now);
  let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h, min);
  if (parts[1] === 'tomorrow' || t <= now) t += 86_400_000;
  return t;
}

export const at: Command = (args, ctx) => {
  if (args[0] === '-l') return atq([], ctx);
  if (args[0] === '-r' || args[0] === '-d') return atrm(args.slice(1), ctx);
  if (!args.length) return fail('Garbled time');
  const when = parseAtTime(args.join(' '), nowMs(ctx));
  if (when === null) return fail('syntax error. Last token seen: ' + args[args.length - 1] + '\nGarbled time');
  const cmd = (ctx.stdin ?? '').trim();
  if (!cmd) return fail("at: buyruqlar standart kirishdan o'qiladi. Simulyatorda ularni | bilan bering:\n  echo 'tar czf /tmp/zaxira.tgz ~/hujjatlar' | at now + 5 minutes");
  const jobs = ctx.state.atJobs;
  const id = (jobs.reduce((m, j) => Math.max(m, j.id), 0) || 0) + 1;
  jobs.push({ id, when, cmd, user: ctx.user });
  return { out: '', err: `warning: commands will be executed using /bin/sh\njob ${id} at ${atDate(when)}`, code: 0 };
};

export const atq: Command = (_args, ctx) =>
  ok(
    ctx.state.atJobs
      .filter((j) => ctx.user === 'root' || j.user === ctx.user)
      .map((j) => `${j.id}\t${atDate(j.when)} a ${j.user}`)
      .join('\n'),
  );

export const atrm: Command = (args, ctx) => {
  if (!args.length) return fail('Usage: atrm job [job ...]');
  const errors: string[] = [];
  for (const a of args) {
    const job = ctx.state.atJobs.find((j) => String(j.id) === a);
    if (!job) errors.push(`Warning: deleting job ${a}: Cannot find jobid ${a}`);
    else if (ctx.user !== 'root' && job.user !== ctx.user) errors.push(`Warning: deleting job ${a}: Not owner`);
    else ctx.state.atJobs = ctx.state.atJobs.filter((j) => j !== job);
  }
  return errors.length ? fail(errors.join('\n')) : ok();
};

/* ── dpkg / mousepad ─────────────────────────────────────────────── */

export const dpkg: Command = (args, ctx) => {
  const installed = ctx.state.packages;
  const [flag, ...rest] = args;
  switch (flag) {
    case '-l':
    case '--list': {
      const pattern = rest[0];
      const names = [...installed].sort().filter((n) => !pattern || globRe(pattern).test(n));
      if (!names.length) return fail(`dpkg-query: no packages found matching ${pattern}`);
      return ok(
        [
          'Desired=Unknown/Install/Remove/Purge/Hold',
          '| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend',
          '|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)',
          '||/ Name           Version      Architecture Description',
          '+++-==============-============-============-=================================',
          ...names.map((n) => `ii  ${n.padEnd(14)} 1.0          amd64        ${CATALOG[n] ?? '-'}`),
        ].join('\n'),
      );
    }
    case '-s':
    case '--status': {
      const n = rest[0] ?? '';
      if (!installed.has(n)) return fail(`dpkg-query: package '${n}' is not installed and no information is available`);
      return ok(`Package: ${n}\nStatus: install ok installed\nPriority: optional\nArchitecture: amd64\nVersion: 1.0\nDescription: ${CATALOG[n] ?? n}`);
    }
    case '-L':
    case '--listfiles': {
      const n = rest[0] ?? '';
      if (!installed.has(n)) return fail(`dpkg-query: package '${n}' is not installed`);
      return ok(['/.', '/usr', '/usr/bin', `/usr/bin/${n}`, '/usr/share/doc', `/usr/share/doc/${n}`, `/usr/share/doc/${n}/copyright`].join('\n'));
    }
    case '-i':
    case '--install': {
      if (ctx.user !== 'root') return fail('dpkg: error: requested operation requires superuser privilege\n(sudo dpkg -i FAYL.deb)', 2);
      const file = rest[0] ?? '';
      const { node } = locate(ctx, file);
      if (!node) return fail(`dpkg: error: cannot access archive '${file}': No such file or directory`, 2);
      if (!file.endsWith('.deb')) return fail(`dpkg-deb: error: '${file}' is not a Debian format archive`, 2);
      const name = file.slice(file.lastIndexOf('/') + 1).replace(/_.*$/, '').replace(/\.deb$/, '');
      installed.add(name);
      return ok(`Selecting previously unselected package ${name}.\n(Reading database ... 312745 files and directories currently installed.)\nPreparing to unpack ${file} ...\nUnpacking ${name} (1.0) ...\nSetting up ${name} (1.0) ...`);
    }
    case '-r':
    case '--remove': {
      if (ctx.user !== 'root') return fail('dpkg: error: requested operation requires superuser privilege', 2);
      const n = rest[0] ?? '';
      if (!installed.has(n)) return ok(`dpkg: warning: ignoring request to remove ${n} which isn't installed`);
      installed.delete(n);
      return ok(`(Reading database ... )\nRemoving ${n} (1.0) ...`);
    }
    default:
      return fail('Type dpkg --help for help about installing and deinstalling packages [*];\nUse apt for user-friendly package management.\n(dpkg -l | -s PAKET | -L PAKET | -i FAYL.deb | -r PAKET)', 2);
  }
};

export const mousepad: Command = () =>
  fail("(mousepad:4242): Gtk-WARNING **: cannot open display: \n(mousepad — Kali ish stolidagi grafik matn muharriri; terminalda ochilmaydi. Terminalda: nano FAYL)");


/** seq [-s SEP] [-w] [FIRST [INCREMENT]] LAST */
export const seq: Command = (args) => {
  let sep = '\n';
  let width = false;
  const nums: number[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-s') sep = args[++i] ?? sep;
    else if (a === '-w') width = true;
    else if (/^-?\d+(\.\d+)?$/.test(a)) nums.push(Number(a));
    else return fail(`seq: invalid floating point argument: '${a}'\nTry 'seq --help' for more information.`);
  }
  if (!nums.length || nums.length > 3) return fail("seq: missing operand\nTry 'seq --help' for more information.");
  const [first, step, last] = nums.length === 1 ? [1, 1, nums[0]!] : nums.length === 2 ? [nums[0]!, 1, nums[1]!] : [nums[0]!, nums[1]!, nums[2]!];
  if (step === 0) return fail("seq: invalid Zero increment value: '0'");
  const out: string[] = [];
  for (let n = first; step > 0 ? n <= last : n >= last; n += step) {
    out.push(String(n));
    if (out.length > 100_000) break;
  }
  const w = Math.max(...out.map((s) => s.length));
  return ok((width ? out.map((s) => s.padStart(w, '0')) : out).join(sep));
};
