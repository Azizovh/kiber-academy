/*
 * netstat, scp, ssh and ssh-keygen on the simulated network (net.ts hosts, system.ts sockets). ssh does not open a
 * remote terminal — it shows what a first connection and port forwarding look like and says so; scp copies to and from
 * files a lab puts on a host.
 */

import { fail, ok, type CmdCtx, type Command } from './shell';
import { locate } from './commands';
import { writeFile } from './files';
import { openForward } from './serve';
import { resolveHost } from './net';
import { procName, sys } from './system';
import { sha256Hex } from './text';

/* ── netstat ─────────────────────────────────────────────────────── */

export const netstat: Command = (args, ctx) => {
  const flags = args.filter((a) => a.startsWith('-')).join('').replace(/-/g, '');
  if (flags.includes('r')) {
    const n = ctx.state.net;
    return ok(
      [
        'Kernel IP routing table',
        'Destination     Gateway         Genmask         Flags   MSS Window  irtt Iface',
        `0.0.0.0         ${n.gateway.padEnd(15)} 0.0.0.0         UG        0 0          0 ${n.iface}`,
        `${n.ip.replace(/\.\d+$/, '.0').padEnd(15)} 0.0.0.0         255.255.255.0   U         0 0          0 ${n.iface}`,
      ].join('\n'),
    );
  }
  if (flags.includes('i')) {
    return ok(['Kernel Interface table', 'Iface      MTU    RX-OK RX-ERR RX-DRP RX-OVR    TX-OK TX-ERR TX-DRP TX-OVR Flg', `${ctx.state.net.iface.padEnd(9)} 1500    48211      0      0 0         31877      0      0      0 BMRU`, 'lo       65536     1820      0      0 0          1820      0      0      0 LRU'].join('\n'));
  }
  const tcp = flags.includes('t') || !flags.includes('u');
  const udp = flags.includes('u') || (!flags.includes('t') && flags.includes('a'));
  const showProc = flags.includes('p');
  const state = sys(ctx);
  const rows = state.sockets
    .filter((s) => (s.proto === 'tcp' && tcp) || (s.proto === 'udp' && udp))
    .map((s) => {
      const p = state.procs.find((x) => x.pid === s.pid);
      const visible = showProc && p && (ctx.user === 'root' || p.user === ctx.user);
      const local = s.local.replace(/^\[::\]/, ':::').replace(/^\*:/, '0.0.0.0:');
      const foreign = local.startsWith(':::') ? ':::*' : '0.0.0.0:*';
      const proc = showProc ? (visible ? `${p!.pid}/${procName(p!)}` : '-') : '';
      return `${(local.startsWith(':::') ? `${s.proto}6` : s.proto).padEnd(6)}${'0'.padStart(6)}${'0'.padStart(7)} ${local.padEnd(23)} ${foreign.padEnd(23)} ${(s.proto === 'tcp' ? 'LISTEN' : '').padEnd(11)} ${proc}`.trimEnd();
    });
  const header = `Proto Recv-Q Send-Q Local Address           Foreign Address         State       ${showProc ? 'PID/Program name' : ''}`.trimEnd();
  const note = showProc && ctx.user !== 'root' ? "\n(Not all processes could be identified, non-owned process info\n will not be shown, you would have to be root to see it all.)" : '';
  return ok([`Active Internet connections (${flags.includes('l') ? 'only servers' : 'servers and established'})`, header, ...rows].join('\n') + note);
};

/* ── ssh / scp / ssh-keygen ──────────────────────────────────────── */

function target(spec: string): { user: string | null; host: string; path: string | null } {
  const m = /^(?:([^@\s]+)@)?([^:\s]+)(?::(.*))?$/.exec(spec);
  return { user: m?.[1] ?? null, host: m?.[2] ?? spec, path: m?.[3] ?? null };
}

/** A stable, made-up host key fingerprint (the simulator has no real keys). */
const fingerprint = (host: string) => btoa(sha256Hex(`hostkey:${host}`).slice(0, 32)).replace(/=+$/, '');

function reach(ctx: CmdCtx, host: string): { ok: true; name: string; files: Record<string, string> } | { ok: false; err: string } {
  const h = resolveHost(ctx, host);
  if (h === 'self') return { ok: true, name: host, files: {} };
  if (!h) return { ok: false, err: `ssh: Could not resolve hostname ${host}: Name or service not known` };
  if (!h.ports?.[22]) return { ok: false, err: `ssh: connect to host ${host} port 22: Connection refused` };
  h.files ??= {};
  return { ok: true, name: h.ip, files: h.files };
}

export const ssh: Command = (args, ctx) => {
  const forwards: string[] = [];
  let port = '22';
  let detach = false;
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-L' || a === '-R' || a === '-D') forwards.push(`${a} ${args[++i] ?? ''}`);
    else if (a === '-p') port = args[++i] ?? '22';
    else if (a === '-i' || a === '-o' || a === '-l') i++;
    else if (/^-[NTfvq]+$/.test(a)) {
      if (a.includes('f')) detach = true;
    } else rest.push(a);
  }
  const [dest, ...remoteCmd] = rest;
  if (!dest) return fail('usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]\n           [-c cipher_spec] [-D [bind_address:]port] [-E log_file] [-e escape_char]\n           [-L address] [-p port] [-R address] [-i identity_file] destination [command [argument ...]]', 255);
  const t = target(dest);
  const r = reach(ctx, t.host);
  if (!r.ok) return fail(port === '22' ? r.err : r.err.replace('port 22', `port ${port}`), 255);
  const lines = [
    `The authenticity of host '${t.host} (${r.name})' can't be established.`,
    `ED25519 key fingerprint is SHA256:${fingerprint(t.host)}.`,
    'This key is not known by any other names.',
    'Are you sure you want to continue connecting (yes/no/[fingerprint])? yes',
    `Warning: Permanently added '${t.host}' (ED25519) to the list of known hosts.`,
  ];
  // A tunnel stays open only when ssh keeps running: -f (ssh goes to the background itself) or `ssh ... &`.
  const keep = detach || !!ctx.state.background;
  for (const f of forwards) {
    const [flag, spec] = f.split(' ');
    const parts = (spec ?? '').split(':').filter((x, i, all) => !(all.length === 4 && i === 0 && /^(127\.0\.0\.1|localhost)$/.test(x)));
    if (flag === '-L') {
      lines.push(`(Local forwarding: o'z kompyuteringizdagi localhost:${parts[0]} → ${t.host} orqali ${parts.slice(1).join(':')} ga boradi)`);
      if (keep && parts.length === 3) {
        const problem = openForward(ctx, { kind: 'L', host: parts[1]!, port: Number(parts[2]), via: t.host }, Number(parts[0]), `ssh ${args.join(' ')}`);
        if (problem) return fail(problem, 255);
      }
    } else if (flag === '-R') lines.push(`(Remote forwarding: ${t.host} dagi ${parts[0]}-port → sizning tomoningizdagi ${parts.slice(1).join(':')} ga boradi)`);
    else {
      lines.push(`(Dynamic forwarding: localhost:${parts[0]} — SOCKS proxy: curl --socks5 127.0.0.1:${parts[0]} ... yoki proxychains orqali ${t.host} tarmog'iga chiqasiz)`);
      if (keep) {
        const problem = openForward(ctx, { kind: 'D', via: t.host }, Number(parts[0]), `ssh ${args.join(' ')}`);
        if (problem) return fail(problem, 255);
      }
    }
  }
  if (forwards.length) {
    lines.push(
      keep
        ? "(Tunnel ochiq: ssh fonda ishlayapti. Ko'rish: ss -tln yoki ps aux | grep ssh; yopish: kill PID.)"
        : "(Haqiqiy ssh -N bilan shu yerda tunnelni ochiq ushlab kutadi. Simulyatorda boshqa buyruq yozishingiz uchun -f qo'shing: ssh -f -N -L ...)",
    );
    return ok(lines.join('\n'));
  }
  lines.push(
    remoteCmd.length
      ? `(Simulyatsiya: "${remoteCmd.join(' ')}" masofada bajarilmaydi — o'quv tarmog'idagi xizmatlarni nc, curl va scp bilan tekshiring.)`
      : "(Simulyatsiya: masofaviy terminal ochilmaydi. Haqiqiy tizimda endi parol yoki kalit so'raladi va sessiya boshlanadi; chiqish — exit.)",
  );
  return ok(lines.join('\n'));
};

export const scp: Command = (args, ctx) => {
  const recursive = args.includes('-r');
  const paths = args.filter((a, i) => !a.startsWith('-') && args[i - 1] !== '-P' && args[i - 1] !== '-i');
  if (paths.length < 2) return fail('usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]\n           [-i identity_file] [-J destination] [-l limit] [-o ssh_option] [-P port]\n           [-S program] [-X sftp_option] source ... target', 1);
  const dest = paths[paths.length - 1]!;
  const sources = paths.slice(0, -1);
  const remoteDest = dest.includes(':') ? target(dest) : null;
  const lines: string[] = [];
  for (const src of sources) {
    const remoteSrc = src.includes(':') ? target(src) : null;
    const name = (remoteSrc?.path ?? src).replace(/\/$/, '').split('/').pop()!;
    let content: string;
    if (remoteSrc) {
      const r = reach(ctx, remoteSrc.host);
      if (!r.ok) return fail(r.err, 1);
      const path = remoteSrc.path || '.';
      const found = r.files[path] ?? r.files[`/home/${remoteSrc.user ?? ctx.state.user}/${path}`];
      if (found === undefined) return fail(`scp: ${path}: No such file or directory`, 1);
      content = found;
    } else {
      const { node } = locate(ctx, src);
      if (!node) return fail(`scp: stat local "${src}": No such file or directory`, 1);
      if (node.type === 'dir' && !recursive) return fail(`scp: omitting directory '${src}' (papka uchun: scp -r)`, 1);
      content = node.type === 'file' ? node.content : '';
    }
    if (remoteDest) {
      const r = reach(ctx, remoteDest.host);
      if (!r.ok) return fail(r.err, 1);
      const destPath = !remoteDest.path || remoteDest.path.endsWith('/') ? `${remoteDest.path ?? ''}${name}` : remoteDest.path;
      r.files[destPath.startsWith('/') ? destPath : `/home/${remoteDest.user ?? ctx.state.user}/${destPath}`] = content;
    } else {
      const { node } = locate(ctx, dest);
      const out = node?.type === 'dir' ? `${dest.replace(/\/$/, '')}/${name}` : dest;
      const problem = writeFile(ctx, out, content, false);
      if (problem) return fail(`scp: ${problem}`, 1);
    }
    const size = new TextEncoder().encode(content).length;
    const human = size < 1024 ? `${size}` : `${(size / 1024).toFixed(1)}KB`;
    lines.push(`${name.padEnd(46)}100% ${human.padStart(6)}   ${(size / 1024 / 0.5).toFixed(1)}KB/s   00:00`);
  }
  return ok(lines.join('\n'));
};

export const sshKeygen: Command = (args, ctx) => {
  let type = 'ed25519';
  let file = `${ctx.state.home}/.ssh/id_${type}`;
  let comment = `${ctx.state.user}@${ctx.state.host}`;
  let fileSet = false;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-t') type = args[++i] ?? type;
    else if (a === '-f') {
      file = args[++i] ?? file;
      fileSet = true;
    } else if (a === '-C') comment = args[++i] ?? comment;
    else if (a === '-N' || a === '-b') i++;
  }
  if (!fileSet) file = `${ctx.state.home}/.ssh/id_${type}`;
  if (!['ed25519', 'rsa', 'ecdsa'].includes(type)) return fail(`unknown key type ${type}`);
  // The key text is a stand-in: a real key comes from a random source; this one is derived so labs replay the same.
  const seed = sha256Hex(`${file}:${comment}:${ctx.state.randCounter++}`);
  const pub = `ssh-${type} AAAAC3NzaC1lZDI1NTE5AAAAI${btoa(seed.slice(0, 32)).replace(/=+$/, '')} ${comment}`;
  const priv = `-----BEGIN OPENSSH PRIVATE KEY-----\n${btoa(seed + seed).replace(/(.{70})/g, '$1\n')}\n-----END OPENSSH PRIVATE KEY-----\n`;
  ctx.run(['mkdir', '-p', file.slice(0, file.lastIndexOf('/')) || '.'], ctx.user);
  const p1 = writeFile(ctx, file, priv, false);
  if (p1) return fail(`Saving key "${file}" failed: ${p1.split(': ').pop()}`);
  writeFile(ctx, `${file}.pub`, pub + '\n', false);
  const { node } = locate(ctx, file);
  if (node) node.mode = 0o600;
  return ok(
    [
      `Generating public/private ${type} key pair.`,
      `Your identification has been saved in ${file}`,
      `Your public key has been saved in ${file}.pub`,
      'The key fingerprint is:',
      `SHA256:${btoa(seed.slice(32, 64)).replace(/=+$/, '')} ${comment}`,
      "(Simulyatsiya: kalit matni tasodifiy emas. Haqiqiy kalit ssh-keygen tasodifiy manbadan yaratadi; maxfiy kalit (.pub siz) hech kimga berilmaydi.)",
    ].join('\n'),
  );
};
