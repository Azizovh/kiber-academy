/*
 * Network services of the simulated hosts and the client tools that talk to them (course plan, network and protocol
 * lessons): nmap with NSE script results, ipcalc, smbclient, snmpwalk, ldapsearch, nc dialogues with SMTP, POP3, IMAP,
 * FTP, HTTP and Telnet, and FTP for curl. Every answer comes from the lab's `NetHost` data, so it is the same on every
 * run; nothing here guesses passwords or exploits anything — the tools show what a service reveals to an auditor.
 */

import { fail, ok, type CmdCtx, type CmdResult, type Command } from './shell';
import { resolveHost, unreachable, type NetHost } from './net';
import { writeFile } from './files';

export interface SmbShare {
  name: string;
  type?: 'Disk' | 'IPC' | 'Printer';
  comment?: string;
  /** Readable without a login (null session). */
  anonymous?: boolean;
  files?: Record<string, string>;
}

export interface HostServices {
  /** Open UDP ports: port → service name and version. */
  udp?: Record<number, string>;
  /** TCP ports a firewall drops: nmap shows them as "filtered". */
  filtered?: number[];
  /** NSE results: "PORT/script" → output lines (shown under the port, as nmap prints them). */
  nse?: Record<string, string>;
  /** nmap -O guess. */
  os?: string;
  ftp?: { anonymous: boolean; accounts?: Record<string, string>; files: Record<string, string>; banner?: string };
  smtp?: { domain: string; vrfy: boolean; openRelay: boolean; users?: string[] };
  /** POP3/IMAP: whether a password may be sent before STARTTLS. */
  mail?: { plaintextLogin: boolean };
  smb?: { shares: SmbShare[]; nullSession: boolean; signing: 'required' | 'enabled but not required'; accounts?: Record<string, string> };
  snmp?: { communities: string[]; walk: [string, string][] };
  ldap?: { base: string; anonymous: boolean; accounts?: Record<string, string>; entries: Record<string, string | string[]>[] };
}

const HEAD = 'Starting Nmap 7.95 ( https://nmap.org ) at 2026-11-18 10:20 UTC';

const SERVICE_NAMES: Record<number, string> = {
  20: 'ftp-data', 21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'domain', 80: 'http', 88: 'kerberos-sec', 110: 'pop3', 111: 'rpcbind',
  135: 'msrpc', 139: 'netbios-ssn', 143: 'imap', 161: 'snmp', 162: 'snmptrap', 389: 'ldap', 443: 'https', 445: 'microsoft-ds', 465: 'smtps',
  587: 'submission', 636: 'ldapssl', 993: 'imaps', 995: 'pop3s', 1433: 'ms-sql-s', 3306: 'mysql', 3389: 'ms-wbt-server', 5432: 'postgresql',
  5985: 'wsman', 5986: 'wsmans', 6379: 'redis', 8080: 'http-proxy', 3128: 'squid-http', 1080: 'socks',
};

const svc = (h: NetHost) => h as NetHost & HostServices;

function parsePorts(spec: string): number[] {
  if (spec === '-') return Array.from({ length: 65535 }, (_, i) => i + 1);
  const out = new Set<number>();
  for (const part of spec.split(',')) {
    const [a, b] = part.split('-').map(Number);
    if (!a) continue;
    for (let p = a; p <= (b ?? a); p++) out.add(p);
  }
  return [...out];
}

/* ── nmap ──────────────────────────────────────────────────────────────── */

export const nmap: Command = (args, ctx) => {
  let portSpec = '';
  let scripts: string[] = [];
  let outFile = '';
  let grepFile = '';
  let allBase = '';
  const flags = new Set<string>();
  const targets: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-p') portSpec = args[++i] ?? '';
    else if (/^-p[\d-]/.test(a)) portSpec = a.slice(2);
    else if (a === '--script') scripts = (args[++i] ?? '').split(',');
    else if (a.startsWith('--script=')) scripts = a.slice(9).split(',');
    else if (a === '-oN') outFile = args[++i] ?? '';
    else if (a === '-oG') grepFile = args[++i] ?? '';
    else if (a === '-oA') allBase = args[++i] ?? '';
    else if (a === '--top-ports' || a === '-iL') i++;
    else if (a.startsWith('-')) flags.add(a);
    else targets.push(a);
  }
  const target = targets[0];
  if (!target) return fail('Ishlatilishi: nmap [-sn] [-sV] [-sC] [-sU] [-O] [-Pn] [-p PORTLAR] [--script NOM] NISHON\n(Faqat o\'z laboratoriyangiz yoki yozma ruxsat berilgan tarmoqda!)');
  const udp = flags.has('-sU');
  const versions = flags.has('-sV') || flags.has('-A');
  const defaults = flags.has('-sC') || flags.has('-A');
  const osScan = flags.has('-O') || flags.has('-A');
  // SYN and OS scans send raw packets: nmap needs root for them (-sT, the full connect scan, does not).
  if ((flags.has('-sS') || osScan || udp) && ctx.user !== 'root') return fail('You requested a scan type which requires root privileges.\nQUITTING!\n(sudo nmap ... — yoki root talab qilmaydigan -sT)');
  if (allBase) {
    outFile = `${allBase}.nmap`;
    grepFile = `${allBase}.gnmap`;
  }
  const grep: string[] = [`# Nmap 7.95 scan initiated Wed Nov 18 10:20:00 2026 as: nmap ${args.join(' ')}`];
  const out: string[] = [HEAD];

  if (flags.has('-sn')) {
    const m = /^(\d+\.\d+\.\d+)\.\d+\/24$/.exec(target);
    if (!m) return ok(`${HEAD}\nNmap done: 0 hosts up`);
    const up = ctx.state.net.hosts.filter((h) => h.ip.startsWith(`${m[1]}.`) && h.ping !== false && !unreachable(ctx, h));
    const self = ctx.state.net.ip.startsWith(`${m[1]}.`) ? [{ ip: ctx.state.net.ip, names: [ctx.state.host] }] : [];
    const all = [...self, ...up].sort((a, b) => Number(a.ip.split('.')[3]) - Number(b.ip.split('.')[3]));
    for (const h of all) out.push(`Nmap scan report for ${h.names[0] && h.names[0] !== h.ip ? `${h.names[0]} (${h.ip})` : h.ip}`, 'Host is up (0.00031s latency).');
    out.push(`Nmap done: 256 IP addresses (${all.length} hosts up) scanned in 2.41 seconds`);
    return save(ctx, outFile, out.join('\n'));
  }

  const found = resolveHost(ctx, target);
  if (!found) return ok(`${HEAD}\nFailed to resolve "${target}".\nWARNING: No targets were specified, so 0 hosts scanned.\nNmap done: 0 IP addresses (0 hosts up) scanned in 0.04 seconds`);
  if (found === 'self') return ok(`${HEAD}\n(O'z mashinangizdagi ochiq portlar uchun: ss -tulpn)`);
  const h = svc(found);
  if (unreachable(ctx, h) || (h.ping === false && !flags.has('-Pn'))) {
    out.push('Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn', 'Nmap done: 1 IP address (0 hosts up) scanned in 3.04 seconds');
    return save(ctx, outFile, out.join('\n'));
  }

  const open = udp ? h.udp ?? {} : h.ports ?? {};
  const filtered = new Set(udp ? [] : h.filtered ?? []);
  const proto = udp ? 'udp' : 'tcp';
  const ports = (portSpec ? parsePorts(portSpec) : [...Object.keys(open).map(Number), ...filtered]).filter((p, i, a) => a.indexOf(p) === i).sort((a, b) => a - b);
  const shown = portSpec && ports.length <= 30 ? ports : ports.filter((p) => open[p] || filtered.has(p));
  const scanned = portSpec ? ports.length : 1000;
  out.push(`Nmap scan report for ${h.names[0]} (${h.ip})`, 'Host is up (0.00040s latency).');
  const hidden = scanned - shown.length;
  if (hidden > 0) out.push(`Not shown: ${hidden} ${udp ? 'open|filtered udp ports (no-response)' : 'closed tcp ports (reset)'}`);
  if (!shown.length) out.push(`All ${scanned} scanned ports on ${h.names[0]} (${h.ip}) are in ignored states.`);
  else out.push(`PORT${' '.repeat(6)}STATE${' '.repeat(4)}SERVICE${' '.repeat(7)}${versions ? 'VERSION' : ''}`.trimEnd());
  for (const p of shown) {
    const state = open[p] ? 'open' : filtered.has(p) ? 'filtered' : 'closed';
    const name = SERVICE_NAMES[p] ?? 'unknown';
    out.push(`${`${p}/${proto}`.padEnd(10)}${state.padEnd(9)}${name.padEnd(14)}${versions && open[p] ? open[p] : ''}`.trimEnd());
    if (!open[p]) continue;
    for (const [key, text] of Object.entries(h.nse ?? {})) {
      const [port, script] = key.split('/');
      if (Number(port) !== p) continue;
      const wanted = defaults ? CATEGORY.default(script!) : scripts.some((s) => s === script || s === 'all' || (s.endsWith('*') && script!.startsWith(s.slice(0, -1))) || s === script!.split('-')[0] || (CATEGORY[s]?.(script!) ?? false));
      if (!wanted) continue;
      // nmap: the first line follows the script name, the block's last line starts with "|_".
      const body = text.split('\n');
      body.forEach((l, i) => out.push(`${i === body.length - 1 ? '|_' : '| '}${i === 0 ? `${script}: ` : ''}${l}`));
    }
  }
  if (osScan && h.os) out.push(`OS details: ${h.os}`, 'Network Distance: 1 hop');
  grep.push(`Host: ${h.ip} (${h.names[0]})\tStatus: Up`);
  const grepPorts = shown.map((p) => `${p}/${open[p] ? 'open' : filtered.has(p) ? 'filtered' : 'closed'}/${proto}//${SERVICE_NAMES[p] ?? 'unknown'}//${versions && open[p] ? open[p] : ''}/`);
  grep.push(`Host: ${h.ip} (${h.names[0]})\tPorts: ${grepPorts.join(', ')}`, '# Nmap done at Wed Nov 18 10:20:13 2026 -- 1 IP address (1 host up) scanned in 12.84 seconds');
  if (grepFile) {
    const problem = writeFile(ctx, grepFile, grep.join('\n') + '\n', false);
    if (problem) return fail(`Failed to open greppable output file ${grepFile} for writing: ${problem}`);
  }
  if (allBase) {
    const xmlPorts = shown.filter((p) => open[p]).map((p) => `<port protocol="${proto}" portid="${p}"><state state="open"/><service name="${SERVICE_NAMES[p] ?? 'unknown'}"/></port>`).join('');
    writeFile(ctx, `${allBase}.xml`, `<?xml version="1.0"?>\n<nmaprun scanner="nmap" args="nmap ${args.join(' ')}">\n<host><address addr="${h.ip}"/><ports>${xmlPorts}</ports></host>\n</nmaprun>\n`, false);
  }
  out.push('', `Nmap done: 1 IP address (1 host up) scanned in ${versions || scripts.length || defaults ? '12.84' : '0.52'} seconds`);
  return save(ctx, outFile, out.join('\n'));
};

/** NSE categories, by the scripts' names (the lab data names real nmap scripts). */
const CATEGORY: Record<string, (script: string) => boolean> = {
  default: (s) => !/vuln|brute|dos|exploit|empty-password/.test(s),
  safe: (s) => !/vuln|brute|dos|exploit|empty-password/.test(s),
  vuln: (s) => /vuln|backdoor/.test(s),
  auth: (s) => /-anon|empty-password|auth/.test(s),
  discovery: (s) => /enum|title|info|headers|ssl-cert|security-mode|syst/.test(s),
};

function save(ctx: CmdCtx, file: string, text: string): CmdResult {
  if (file) {
    const problem = writeFile(ctx, file, text + '\n', false);
    if (problem) return fail(`Failed to open normal output file ${file} for writing: ${problem}`);
  }
  return ok(text);
}

/* ── ipcalc ────────────────────────────────────────────────────────────── */

const toInt = (ip: string) => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0);
const toIp = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
const bits = (n: number, prefix: number) => {
  const b = (n >>> 0).toString(2).padStart(32, '0');
  const dotted = `${b.slice(0, 8)}.${b.slice(8, 16)}.${b.slice(16, 24)}.${b.slice(24)}`;
  const cut = prefix + Math.floor(prefix / 8) - (prefix % 8 === 0 && prefix > 0 ? 1 : 0);
  return prefix === 0 || prefix === 32 ? dotted : `${dotted.slice(0, cut + (prefix % 8 === 0 ? 1 : 0))} ${dotted.slice(cut + (prefix % 8 === 0 ? 1 : 0))}`;
};

export const ipcalc: Command = (args) => {
  const spec = args.filter((a) => !a.startsWith('-')).join('/').replace(/\/+/g, '/');
  const m = /^(\d+\.\d+\.\d+\.\d+)(?:\/(\d+|\d+\.\d+\.\d+\.\d+))?$/.exec(spec);
  if (!m || m[1]!.split('.').some((o) => Number(o) > 255)) return fail('INVALID ADDRESS\nIshlatilishi: ipcalc 192.168.10.37/26   (yoki ipcalc 192.168.10.37 255.255.255.192)');
  const ip = toInt(m[1]!);
  let prefix = 24;
  if (m[2]?.includes('.')) prefix = (toInt(m[2]) >>> 0).toString(2).replace(/0+$/, '').length;
  else if (m[2]) prefix = Number(m[2]);
  if (prefix > 32) return fail(`INVALID MASK: /${prefix}`);
  const mask = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const network = (ip & mask) >>> 0;
  const broadcast = (network | (~mask >>> 0)) >>> 0;
  const hosts = prefix >= 31 ? (prefix === 31 ? 2 : 1) : 2 ** (32 - prefix) - 2;
  const first = Number(m[1]!.split('.')[0]);
  const cls = first < 128 ? 'A' : first < 192 ? 'B' : first < 224 ? 'C' : 'D';
  const priv = toIp(network).startsWith('10.') || /^172\.(1[6-9]|2\d|3[01])\./.test(toIp(network)) || toIp(network).startsWith('192.168.');
  const row = (label: string, value: string, n: number) => `${label.padEnd(11)}${value.padEnd(21)}${bits(n, prefix)}`;
  return ok(
    [
      row('Address:', toIp(ip), ip),
      `${'Netmask:'.padEnd(11)}${`${toIp(mask)} = ${prefix}`.padEnd(21)}${bits(mask, prefix)}`,
      row('Wildcard:', toIp(~mask >>> 0), ~mask >>> 0),
      '=>',
      row('Network:', `${toIp(network)}/${prefix}`, network),
      row('HostMin:', toIp(prefix >= 31 ? network : network + 1), prefix >= 31 ? network : network + 1),
      row('HostMax:', toIp(prefix >= 31 ? broadcast : broadcast - 1), prefix >= 31 ? broadcast : broadcast - 1),
      row('Broadcast:', toIp(broadcast), broadcast),
      `${'Hosts/Net:'.padEnd(11)}${String(hosts).padEnd(21)}Class ${cls}${priv ? ', Private Internet' : ''}`,
    ].join('\n'),
  );
};

/* ── smbclient ─────────────────────────────────────────────────────────── */

export const smbclient: Command = (args, ctx) => {
  let list = '';
  let cmd = '';
  let user = '';
  let anon = false;
  let service = '';
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-L') list = args[++i] ?? '';
    else if (a === '-c') cmd = args[++i] ?? '';
    else if (a === '-U') user = args[++i] ?? '';
    else if (a === '-N' || a === '--no-pass') anon = true;
    else if (!a.startsWith('-')) service = a;
  }
  const hostPart = (list || service).replace(/^\/\/|^\\\\/, '').split(/[/\\]/)[0] ?? '';
  if (!hostPart) return fail('Ishlatilishi: smbclient -L //HOST -N   |   smbclient //HOST/SHARE -N -c \'ls\'');
  const h0 = resolveHost(ctx, hostPart);
  if (!h0 || h0 === 'self' || unreachable(ctx, h0)) return fail(`do_connect: Connection to ${hostPart} failed (Error NT_STATUS_HOST_UNREACHABLE)`);
  const h = svc(h0);
  if (!h.smb || !h.ports?.[445]) return fail(`do_connect: Connection to ${hostPart} failed (Error NT_STATUS_CONNECTION_REFUSED)`);
  const [u, p] = user.split('%');
  const loggedIn = !!u && !!h.smb.accounts && h.smb.accounts[u] === p;
  if (user && !loggedIn) return fail('session setup failed: NT_STATUS_LOGON_FAILURE');
  if (!loggedIn && !h.smb.nullSession) return fail('session setup failed: NT_STATUS_ACCESS_DENIED');
  if (!loggedIn && !anon) return fail("Password for [WORKGROUP\\talaba]:\n(Parolsiz kirish — null session — uchun -N qo'shing)");
  if (list) {
    const rows = h.smb.shares.map((s) => `\t${s.name.padEnd(16)}${(s.type ?? 'Disk').padEnd(10)}${s.comment ?? ''}`);
    return ok(['', '\tSharename       Type      Comment', '\t---------       ----      -------', ...rows, 'SMB1 disabled -- no workgroup available'].join('\n'));
  }
  const shareName = service.replace(/^\/\/|^\\\\/, '').split(/[/\\]/)[1] ?? '';
  const share = h.smb.shares.find((s) => s.name.toLowerCase() === shareName.toLowerCase());
  if (!share) return fail('tree connect failed: NT_STATUS_BAD_NETWORK_NAME');
  if (!loggedIn && !share.anonymous) return fail('tree connect failed: NT_STATUS_ACCESS_DENIED');
  const files = share.files ?? {};
  const out: string[] = [];
  for (const c of cmd.split(';').map((x) => x.trim()).filter(Boolean)) {
    const [verb, ...rest] = c.split(/\s+/);
    if (verb === 'ls' || verb === 'dir') {
      out.push('  .                                   D        0  Mon Nov 16 09:00:00 2026', '  ..                                  D        0  Mon Nov 16 09:00:00 2026');
      for (const [name, content] of Object.entries(files)) out.push(`  ${name.padEnd(36)}N ${String(content.length).padStart(8)}  Mon Nov 16 09:00:00 2026`);
      out.push('', '\t\t20511312 blocks of size 1024. 16219340 blocks available');
    } else if (verb === 'get') {
      const name = rest[0] ?? '';
      if (files[name] === undefined) return fail(`NT_STATUS_OBJECT_NAME_NOT_FOUND opening remote file \\${name}`);
      const problem = writeFile(ctx, rest[1] ?? name, files[name]!, false);
      if (problem) return fail(problem);
      out.push(`getting file \\${name} of size ${files[name]!.length} as ${rest[1] ?? name}`);
    } else return fail(`${verb}: command not found (simulyatorda: ls, get FAYL)`);
  }
  if (!cmd) out.push("(Interaktiv smb: \\> rejimi simulyatorda yo'q — buyruqni -c bilan bering: -c 'ls' yoki -c 'get FAYL')");
  return ok(out.join('\n'));
};

/* ── snmpwalk ──────────────────────────────────────────────────────────── */

export const snmpwalk: Command = (args, ctx) => {
  let community = '';
  let version = '';
  const words: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-c') community = args[++i] ?? '';
    else if (a === '-v') version = args[++i] ?? '';
    else if (/^-v\d/.test(a)) version = a.slice(2);
    else if (!a.startsWith('-')) words.push(a);
  }
  const [host, oid = ''] = words;
  if (!host || !version || !community) return fail('Ishlatilishi: snmpwalk -v2c -c COMMUNITY HOST [OID]\n(Faqat o\'z qurilmangiz yoki ruxsat berilgan tarmoqda.)');
  const h0 = resolveHost(ctx, host);
  if (!h0 || h0 === 'self' || unreachable(ctx, h0)) return fail(`snmpwalk: Unknown host (${host})`);
  const h = svc(h0);
  if (!h.snmp || !h.udp?.[161] || !h.snmp.communities.includes(community)) return fail(`Timeout: No Response from ${host}`);
  const rows = h.snmp.walk.filter(([o]) => !oid || o.startsWith(oid) || o.includes(`::${oid}`) || o.includes(oid));
  return ok(rows.map(([o, v]) => `${o} = ${v}`).join('\n') || `${oid} = No Such Object available on this agent at this OID`);
};

/* ── ldapsearch ────────────────────────────────────────────────────────── */

export const ldapsearch: Command = (args, ctx) => {
  let uri = '';
  let base = '';
  let bindDn = '';
  let password = '';
  let simple = false;
  const rest: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-H') uri = args[++i] ?? '';
    else if (a === '-h') uri = `ldap://${args[++i] ?? ''}`;
    else if (a === '-b') base = args[++i] ?? '';
    else if (a === '-D') bindDn = args[++i] ?? '';
    else if (a === '-w') password = args[++i] ?? '';
    else if (a === '-x') simple = true;
    else if (a === '-LLL' || a === '-s' || a === '-W') {
      if (a === '-s') i++;
    } else if (!a.startsWith('-')) rest.push(a);
  }
  if (!uri) return fail('Ishlatilishi: ldapsearch -x -H ldap://HOST -b "dc=...,dc=..." [FILTR] [ATRIBUTLAR]');
  if (!simple) return fail('SASL/GSSAPI authentication started\nldap_sasl_interactive_bind: Local error (-2)\n(Oddiy bog\'lanish uchun -x qo\'shing)');
  const host = uri.replace(/^ldaps?:\/\//, '').split(/[:/]/)[0] ?? '';
  const h0 = resolveHost(ctx, host);
  if (!h0 || h0 === 'self' || unreachable(ctx, h0) || !h0.ports?.[389]) return fail(`ldap_sasl_bind(SIMPLE): Can't contact LDAP server (-1)`);
  const h = svc(h0);
  if (!h.ldap) return fail(`ldap_sasl_bind(SIMPLE): Can't contact LDAP server (-1)`);
  if (bindDn && h.ldap.accounts?.[bindDn] !== password) return fail('ldap_bind: Invalid credentials (49)');
  const [filterRaw = '(objectClass=*)', ...attrs] = rest[0]?.startsWith('(') ? rest : ['(objectClass=*)', ...rest];
  const head = ['# extended LDIF', '#', '# LDAPv3', `# base <${base}> with scope subtree`, `# filter: ${filterRaw}`, `# requesting: ${attrs.length ? attrs.join(' ') : 'ALL'}`, '#', ''];
  if (!bindDn && !h.ldap.anonymous) return ok([...head, '# search result', 'search: 2', 'result: 50 Insufficient access', '', '# numResponses: 1'].join('\n'));
  const fm = /^\(([\w-]+)=(.*)\)$/.exec(filterRaw);
  const matches = (e: Record<string, string | string[]>) => {
    if (!String(e.dn).toLowerCase().endsWith(base.toLowerCase())) return false;
    if (!fm) return true;
    const want = new RegExp(`^${fm[2]!.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`, 'i');
    const key = Object.keys(e).find((k) => k.toLowerCase() === fm[1]!.toLowerCase());
    if (!key) return fm[2] === '*' && fm[1]!.toLowerCase() === 'objectclass';
    return ([] as string[]).concat(e[key]!).some((v) => want.test(v));
  };
  const hits = h.ldap.entries.filter(matches);
  const blocks = hits.map((e) => {
    const lines = [`# ${String(e.dn).split(',').slice(0, 2).map((p) => p.split('=')[1]).join(', ')}`, `dn: ${e.dn}`];
    for (const [k, v] of Object.entries(e)) {
      if (k === 'dn' || (attrs.length && !attrs.some((a) => a.toLowerCase() === k.toLowerCase()))) continue;
      for (const one of ([] as string[]).concat(v)) lines.push(`${k}: ${one}`);
    }
    return lines.join('\n');
  });
  return ok([...head, ...blocks.flatMap((b) => [b, '']), '# search result', 'search: 2', 'result: 0 Success', '', `# numResponses: ${hits.length + 1}`, `# numEntries: ${hits.length}`].join('\n'));
};

/* ── protocol dialogues over nc ────────────────────────────────────────── */

/** What a server answers to the lines a learner pipes into `nc HOST PORT`. Null when the port has no dialogue. */
export function dialog(ctx: CmdCtx, h0: NetHost, port: number, input: string | null): string | null {
  const h = svc(h0);
  const name = h.names[0] ?? h.ip;
  const banner = h.ports?.[port] ?? '';
  const lines = (input ?? '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const out: string[] = [];
  if (port === 25 || port === 587) {
    const s = h.smtp ?? { domain: name, vrfy: false, openRelay: false };
    out.push(`220 ${name} ESMTP ${banner.split(' ')[0] ?? 'Postfix'}`);
    for (const l of lines) {
      const [verb = '', ...rest] = l.split(/\s+/);
      const arg = rest.join(' ');
      switch (verb.toUpperCase()) {
        case 'HELO':
          out.push(`250 ${name}`);
          break;
        case 'EHLO':
          out.push(`250-${name}`, '250-PIPELINING', '250-SIZE 10240000', ...(s.vrfy ? ['250-VRFY'] : []), '250-ETRN', '250-STARTTLS', '250-ENHANCEDSTATUSCODES', '250 8BITMIME');
          break;
        case 'VRFY': {
          if (!s.vrfy) out.push('502 5.5.1 VRFY command is disabled');
          else if ((s.users ?? []).includes(arg.replace(/@.*/, ''))) out.push(`252 2.0.0 ${arg}`);
          else out.push(`550 5.1.1 <${arg}>: Recipient address rejected: User unknown in local recipient table`);
          break;
        }
        case 'MAIL':
          out.push('250 2.1.0 Ok');
          break;
        case 'RCPT': {
          const addr = /<([^>]+)>/.exec(arg)?.[1] ?? arg.replace(/^TO:/i, '');
          const local = addr.toLowerCase().endsWith(`@${s.domain.toLowerCase()}`);
          out.push(local || s.openRelay ? '250 2.1.5 Ok' : `554 5.7.1 <${addr}>: Relay access denied`);
          break;
        }
        case 'STARTTLS':
          out.push('220 2.0.0 Ready to start TLS', '(Bu yerdan keyin trafik shifrlanadi — nc uni davom ettira olmaydi; openssl s_client -starttls smtp ishlating.)');
          return out.join('\n');
        case 'QUIT':
          out.push('221 2.0.0 Bye');
          return out.join('\n');
        default:
          out.push('502 5.5.2 Error: command not recognized');
      }
    }
    return out.join('\n');
  }
  if (port === 110) {
    const plain = h.mail?.plaintextLogin ?? false;
    out.push('+OK Dovecot (Debian) ready.');
    for (const l of lines) {
      const verb = l.split(/\s+/)[0]!.toUpperCase();
      if (verb === 'CAPA') out.push('+OK', 'CAPA', 'TOP', 'UIDL', 'RESP-CODES', 'PIPELINING', 'AUTH-RESP-CODE', 'STLS', ...(plain ? ['USER', 'SASL PLAIN'] : []), '.');
      else if (verb === 'USER') out.push(plain ? '+OK' : '-ERR [AUTH] Plaintext authentication disallowed on non-secure (SSL/TLS) connections.');
      else if (verb === 'PASS') out.push(plain ? '-ERR [AUTH] Authentication failed.' : '-ERR [AUTH] Plaintext authentication disallowed on non-secure (SSL/TLS) connections.');
      else if (verb === 'QUIT') {
        out.push('+OK Logging out.');
        break;
      } else out.push('-ERR Unknown command.');
    }
    return out.join('\n');
  }
  if (port === 143) {
    const plain = h.mail?.plaintextLogin ?? false;
    const caps = `IMAP4rev1 SASL-IR LOGIN-REFERRALS ID ENABLE IDLE LITERAL+ STARTTLS ${plain ? 'AUTH=PLAIN' : 'LOGINDISABLED'}`;
    out.push(`* OK [CAPABILITY ${caps}] Dovecot (Debian) ready.`);
    for (const l of lines) {
      const [tag = '*', verb = ''] = l.split(/\s+/);
      const v = verb.toUpperCase();
      if (v === 'CAPABILITY') out.push(`* CAPABILITY ${caps}`, `${tag} OK Pre-login capabilities listed, post-login capabilities have more.`);
      else if (v === 'LOGIN') out.push(plain ? `${tag} NO [AUTHENTICATIONFAILED] Authentication failed.` : `* BAD [ALERT] Plaintext authentication not allowed without SSL/TLS, but your client did it anyway. If anyone was listening, the password was exposed.`, ...(plain ? [] : [`${tag} NO [PRIVACYREQUIRED] Plaintext authentication disallowed on non-secure (SSL/TLS) connections.`]));
      else if (v === 'LOGOUT') {
        out.push('* BYE Logging out', `${tag} OK Logout completed.`);
        break;
      } else out.push(`${tag} BAD Error in IMAP command received by server.`);
    }
    return out.join('\n');
  }
  if (port === 21) {
    const f = h.ftp;
    out.push(`220 (${f?.banner ?? banner})`);
    let user = '';
    for (const l of lines) {
      const [verb = '', arg = ''] = l.split(/\s+/);
      const v = verb.toUpperCase();
      if (v === 'USER') {
        user = arg;
        out.push(user === 'anonymous' && f?.anonymous ? '331 Please specify the password.' : '331 Please specify the password.');
      } else if (v === 'PASS') {
        const okLogin = (user === 'anonymous' && f?.anonymous) || (f?.accounts && f.accounts[user] === arg);
        out.push(okLogin ? '230 Login successful.' : '530 Login incorrect.');
      } else if (v === 'SYST') out.push('215 UNIX Type: L8');
      else if (v === 'FEAT') out.push('211-Features:', ' EPRT', ' EPSV', ' MDTM', ' PASV', ' SIZE', ' UTF8', '211 End');
      else if (v === 'QUIT') {
        out.push('221 Goodbye.');
        break;
      } else out.push('500 Unknown command.');
    }
    return out.join('\n');
  }
  if (port === 23) return `${banner.includes('Debian') || !banner ? 'Debian GNU/Linux 12' : banner}\n${name} login: \n(Telnet hamma narsani — login va parolni ham — ochiq matnda yuboradi. Simulyatorda kirilmaydi.)`;
  if (port === 80 || port === 8080 || port === 5985) {
    const first = lines[0];
    if (!first) return null;
    const [method = 'GET', path = '/'] = first.split(/\s+/);
    return rawHttp(ctx, h, port, method, path);
  }
  return null;
}

/** A raw HTTP exchange (nc host 80 with a request line): status line, headers, body. */
function rawHttp(ctx: CmdCtx, h: NetHost, port: number, method: string, path: string): string {
  const page = h.web?.[path] ?? h.web?.[path.replace(/\/$/, '') || '/'];
  const server = (h.ports?.[port] ?? '').replace(' ', '/');
  if (page === undefined) return `HTTP/1.1 404 Not Found\nServer: ${server}\nContent-Type: text/html\nConnection: close\n\n<html><body><h1>404 Not Found</h1></body></html>`;
  const p = typeof page === 'string' ? { body: page } : typeof page === 'function' ? page({ method, path, query: '', headers: {}, body: '', cookies: {}, client: ctx.state.net.ip }) : page;
  const status = p.status ?? 200;
  const reason: Record<number, string> = { 200: 'OK', 204: 'No Content', 301: 'Moved Permanently', 302: 'Found', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed' };
  const headers = { Server: server, 'Content-Type': 'text/html', ...p.headers, 'Content-Length': String(p.body.length), Connection: 'close' };
  return [`HTTP/1.1 ${status} ${reason[status] ?? ''}`.trim(), ...Object.entries(headers).map(([k, v]) => `${k}: ${v}`), '', method === 'HEAD' ? '' : p.body].join('\n').trimEnd();
}

/* ── FTP for curl and wget ─────────────────────────────────────────────── */

/** curl ftp://HOST/PATH: a directory listing or a file. */
export function ftpFetch(ctx: CmdCtx, url: string, user: string | null): { error: string } | { body: string; listing: boolean } {
  const m = /^ftp:\/\/(?:([^:@/]+)(?::([^@/]*))?@)?([^/:]+)(?::\d+)?(\/.*)?$/.exec(url);
  if (!m) return { error: 'curl: (3) URL rejected: Malformed input to a URL function' };
  const host = m[3]!;
  const path = decodeURIComponent(m[4] ?? '/');
  const [login, pass] = user ? user.split(':') : m[1] ? [m[1], m[2] ?? ''] : ['anonymous', 'anonymous@'];
  const h0 = resolveHost(ctx, host);
  if (!h0) return { error: `curl: (6) Could not resolve host: ${host}` };
  if (h0 === 'self' || unreachable(ctx, h0) || !h0.ports?.[21]) return { error: `curl: (7) Failed to connect to ${host} port 21 after 0 ms: Couldn't connect to server` };
  const f = svc(h0).ftp;
  if (!f) return { error: `curl: (8) Weird server reply` };
  const allowed = (login === 'anonymous' && f.anonymous) || (!!f.accounts && f.accounts[login!] === pass);
  if (!allowed) return { error: 'curl: (67) Access denied: 530' };
  if (f.files[path] !== undefined) return { body: f.files[path]!, listing: false };
  const dir = path.endsWith('/') ? path : `${path}/`;
  const children = new Map<string, { dir: boolean; size: number }>();
  for (const [p, content] of Object.entries(f.files)) {
    if (!p.startsWith(dir)) continue;
    const rest = p.slice(dir.length);
    const [first, ...more] = rest.split('/');
    if (!first) continue;
    children.set(first, more.length ? { dir: true, size: 4096 } : { dir: false, size: content.length });
  }
  if (!children.size) return { error: `curl: (78) The file does not exist` };
  const body = [...children.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([n, c]) => `${c.dir ? 'drwxr-xr-x' : '-rw-r--r--'}    ${c.dir ? 2 : 1} 0        0        ${String(c.size).padStart(8)} Nov 16 09:00 ${n}`)
    .join('\n');
  return { body, listing: true };
}
