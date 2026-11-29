import { basename, canAccess, getNode, resolvePath, type FsDir } from './fs';
import { nowMs } from './files';
import { fail, ok, type CmdCtx, type CmdResult, type Command } from './shell';
import { forwardAt, ncListen, ncSend, serveLocal } from './serve';
import { dialog, ftpFetch, type HostServices } from './services';

/*
 * A small simulated network, the same in every lab unless the lab adds to it: this machine, a router, a web
 * server, a database server and one "internet" site. Hosts, open ports, banners, web pages and DNS records are data;
 * the commands only read them. Every address is from a documentation or private range.
 */

export interface WebPage {
  status?: number;
  headers?: Record<string, string>;
  body: string;
}

export interface NetHost extends HostServices {
  ip: string;
  names: string[];
  /** DNS: IPv6 addresses (AAAA). */
  aaaa?: string[];
  /** DNS: this name is an alias (CNAME) of another host name; queries follow it. */
  cname?: string;
  /** DNS: the zone's SOA record, on the zone apex host. */
  soa?: string;
  /** DNS server: the zone it is authoritative for and the records AXFR returns when transfers are allowed. */
  zone?: { name: string; axfr: boolean; records: string[] };
  /** DNS server: answers names outside its own zone (an open resolver when it faces the internet). */
  recursion?: boolean;
  /** Internal host: reachable only through these hosts (a bastion via ssh -L/-D, or a proxy). */
  via?: string[];
  /** A proxy server on this host. */
  proxy?: { port: number; kind: 'http' | 'socks5' };
  /** port → service banner, e.g. 22: 'OpenSSH 9.6p1 Debian' */
  ports?: Record<number, string>;
  /** Web pages by path (served on 80/443 when open). */
  web?: Record<string, string | WebPage | ((req: HttpRequest) => WebPage)>;
  /** false: the host does not answer ping (firewall), though its ports may still be open. */
  ping?: boolean;
  mx?: string[];
  txt?: string[];
  ns?: string[];
  /** Files on the host that scp can fetch (absolute path -> content); uploads land here too. */
  files?: Record<string, string>;
  /** The TLS certificate openssl s_client shows (defaults from the host name). */
  tls?: {
    subject?: string;
    issuer?: string;
    notBefore?: string;
    notAfter?: string;
    san?: string[];
    protocol?: string;
    /** Protocol versions the server accepts (default TLSv1.2 and TLSv1.3). */
    versions?: string[];
    /** Intermediate certificates between the server certificate and the root CA. */
    chain?: { subject: string; issuer: string }[];
  };
}

export interface NetSpec {
  ip?: string;
  iface?: string;
  gateway?: string;
  hosts?: NetHost[];
}

export interface NetState {
  ip: string;
  prefix: number;
  iface: string;
  gateway: string;
  hosts: NetHost[];
}

const SITE_HTML = `<!doctype html>
<html>
<head><title>Laboratoriya serveri</title></head>
<body>
  <h1>srv.lab</h1>
  <p>Bu — o'quv tarmog'idagi veb-server.</p>
  <!-- TODO: /admin sahifasini parol bilan himoyalash -->
</body>
</html>`;

const DEFAULT_HOSTS: NetHost[] = [
  {
    ip: '10.10.10.1',
    names: ['gateway', 'router.lab'],
    ports: { 53: 'dnsmasq 2.89', 80: 'lighttpd 1.4.69' },
    web: { '/': '<html><body><h1>Router</h1><form>Login: <input name="user"></form></body></html>' },
  },
  {
    ip: '10.10.10.20',
    names: ['srv.lab', 'www.lab'],
    ports: { 22: 'OpenSSH 9.6p1 Debian', 80: 'nginx 1.24.0', 443: 'nginx 1.24.0' },
    web: {
      '/': { headers: { 'Content-Type': 'text/html; charset=utf-8', Server: 'nginx/1.24.0' }, body: SITE_HTML },
      '/robots.txt': 'User-agent: *\nDisallow: /admin/\nDisallow: /backup/',
      '/admin/': { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="admin"' }, body: '401 Authorization Required' },
      '/api/status': { headers: { 'Content-Type': 'application/json' }, body: '{"status":"ok","version":"2.3.1","uptime":187200}' },
      '/old': { status: 301, headers: { Location: 'http://srv.lab/' }, body: '' },
    },
  },
  { ip: '10.10.10.30', names: ['db.lab'], ports: { 5432: 'PostgreSQL 16' }, ping: false },
  {
    ip: '203.0.113.80',
    names: ['example.com', 'www.example.com'],
    ports: { 80: 'ECS', 443: 'ECS' },
    web: { '/': '<!doctype html>\n<html><head><title>Example Domain</title></head>\n<body><h1>Example Domain</h1><p>This domain is for use in documentation examples.</p></body></html>' },
    mx: ['10 mail.example.com.'],
    txt: ['"v=spf1 -all"'],
    ns: ['a.iana-servers.net.', 'b.iana-servers.net.'],
  },
  { ip: '203.0.113.81', names: ['mail.example.com'], ports: { 25: 'Postfix smtpd' } },
];

export function createNet(spec: NetSpec | undefined): NetState {
  const [ip, prefix] = (spec?.ip ?? '10.10.10.2/24').split('/');
  const extra = spec?.hosts ?? [];
  const hosts = [...extra, ...DEFAULT_HOSTS.filter((h) => !extra.some((e) => e.ip === h.ip))];
  return { ip: ip!, prefix: Number(prefix ?? 24), iface: spec?.iface ?? 'eth0', gateway: spec?.gateway ?? '10.10.10.1', hosts };
}

function net(ctx: CmdCtx): NetState {
  return ctx.state.net;
}

export function resolveHost(ctx: CmdCtx, name: string): NetHost | 'self' | null {
  const n = name.toLowerCase().replace(/\.$/, '');
  if (n === 'localhost' || n === '127.0.0.1' || n === net(ctx).ip || n === ctx.state.host) return 'self';
  return net(ctx).hosts.find((h) => h.ip === n || h.names.includes(n)) ?? null;
}

/**
 * An internal host (one with `via`) cannot be reached directly from this machine; `from` is the host a connection
 * comes through (an ssh forward's bastion or a proxy), which works when it is one of the listed gateways.
 */
export function unreachable(_ctx: CmdCtx, h: NetHost, from?: NetHost): boolean {
  if (!h.via?.length) return false;
  if (!from) return true;
  return !h.via.some((v) => v === from.ip || from.names.includes(v));
}

const TIMEOUT = (host: string, port: number) => `curl: (28) Failed to connect to ${host} port ${port} after 3002 ms: Timeout was reached`;

/* ── ip ────────────────────────────────────────────────────────────────── */

export const ip: Command = (args, ctx) => {
  const n = net(ctx);
  const obj = args.filter((a) => !a.startsWith('-'))[0] ?? '';
  const mac = '08:00:27:4e:66:a1';
  if (obj === 'a' || obj === 'addr' || obj === 'address') {
    // The link-local IPv6 address is derived from the MAC (EUI-64: flip bit 7 of the first byte, insert ff:fe).
    const linkLocal = 'fe80::a00:27ff:fe4e:66a1/64';
    const v6 = args.includes('-6');
    const v4 = args.includes('-4');
    return ok(
      [
        '1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN',
        ...(v6 ? [] : ['    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00']),
        ...(v6 ? [] : ['    inet 127.0.0.1/8 scope host lo']),
        ...(v4 ? [] : ['    inet6 ::1/128 scope host']),
        `2: ${n.iface}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 qdisc fq_codel state UP`,
        ...(v6 ? [] : [`    link/ether ${mac} brd ff:ff:ff:ff:ff:ff`]),
        ...(v6 ? [] : [`    inet ${n.ip}/${n.prefix} brd ${n.ip.split('.').slice(0, 3).join('.')}.255 scope global ${n.iface}`]),
        ...(v4 ? [] : [`    inet6 ${linkLocal} scope link`]),
      ].join('\n'),
    );
  }
  if (obj === 'r' || obj === 'route') {
    const netAddr = n.ip.split('.').slice(0, 3).join('.') + '.0';
    return ok(`default via ${n.gateway} dev ${n.iface} proto dhcp\n${netAddr}/${n.prefix} dev ${n.iface} proto kernel scope link src ${n.ip}`);
  }
  if (obj === 'l' || obj === 'link') {
    return ok(`1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 state UNKNOWN\n    link/loopback 00:00:00:00:00:00\n2: ${n.iface}: <BROADCAST,MULTICAST,UP,LOWER_UP> mtu 1500 state UP\n    link/ether ${mac}`);
  }
  if (obj === 'n' || obj === 'neigh') {
    return ok(net(ctx).hosts.filter((h) => h.ip.startsWith(n.ip.split('.').slice(0, 3).join('.'))).map((h, i) => `${h.ip} dev ${n.iface} lladdr 08:00:27:1${i}:2b:3c REACHABLE`).join('\n'));
  }
  return fail('Ishlatilishi: ip a (manzillar) | ip r (marshrutlar) | ip link | ip neigh');
};

/* ── ping, traceroute ─────────────────────────────────────────────────── */

export const ping: Command = (args, ctx) => {
  let count = 4;
  let target: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '-c') count = Math.min(10, Number(args[++i]) || 4);
    else if (!args[i]!.startsWith('-')) target = args[i];
  }
  if (!target) return fail('ping: usage error: Destination address required');
  const h = resolveHost(ctx, target);
  if (!h) {
    if (/^\d+\.\d+\.\d+\.\d+$/.test(target)) {
      return { out: `PING ${target} (${target}) 56(84) bytes of data.\n\n--- ${target} ping statistics ---\n${count} packets transmitted, 0 received, 100% packet loss, time ${count * 1000 - 1}ms`, code: 1 };
    }
    return fail(`ping: ${target}: Name or service not known`, 2);
  }
  const addr = h === 'self' ? '127.0.0.1' : h.ip;
  if (h !== 'self' && (h.ping === false || unreachable(ctx, h))) {
    return { out: `PING ${target} (${addr}) 56(84) bytes of data.\n\n--- ${target} ping statistics ---\n${count} packets transmitted, 0 received, 100% packet loss, time ${count * 1000 - 1}ms\n(Javob yo'q — bu host yo'q degani emas: ICMP firewall'da yopilgan bo'lishi mumkin.)`, code: 1 };
  }
  const external = h !== 'self' && !h.ip.startsWith('10.');
  const times = Array.from({ length: count }, (_, i) => (h === 'self' ? 0.04 : external ? 21.3 + ((i * 7) % 5) * 0.4 : 0.4 + ((i * 3) % 4) * 0.1).toFixed(h === 'self' ? 3 : 1));
  const lines = [`PING ${target} (${addr}) 56(84) bytes of data.`, ...times.map((t, i) => `64 bytes from ${addr}: icmp_seq=${i + 1} ttl=${external ? 54 : 64} time=${t} ms`)];
  const nums = times.map(Number);
  lines.push('', `--- ${target} ping statistics ---`, `${count} packets transmitted, ${count} received, 0% packet loss, time ${count * 1000 - 1}ms`);
  lines.push(`rtt min/avg/max/mdev = ${Math.min(...nums).toFixed(3)}/${(nums.reduce((a, b) => a + b, 0) / nums.length).toFixed(3)}/${Math.max(...nums).toFixed(3)}/0.120 ms`);
  return ok(lines.join('\n'));
};

export const traceroute: Command = (args, ctx) => {
  const target = args.filter((a) => !a.startsWith('-'))[0];
  if (!target) return fail('Ishlatilishi: traceroute HOST');
  const h = resolveHost(ctx, target);
  if (!h || h === 'self') return fail(`${target}: Name or service not known`);
  const hops = [`traceroute to ${target} (${h.ip}), 30 hops max, 60 byte packets`, ` 1  gateway (${net(ctx).gateway})  0.412 ms  0.388 ms  0.401 ms`];
  if (!h.ip.startsWith('10.')) {
    hops.push(' 2  198.51.100.1 (198.51.100.1)  4.120 ms  4.098 ms  4.233 ms', ' 3  * * *', ` 4  ${h.names[0]} (${h.ip})  21.511 ms  21.402 ms  21.630 ms`);
  } else if (h.ip !== net(ctx).gateway) hops.push(` 2  ${h.names[0]} (${h.ip})  0.611 ms  0.598 ms  0.640 ms`);
  return ok(hops.join('\n'));
};

/* ── DNS: dig, nslookup, host ─────────────────────────────────────────── */

interface DnsRecord {
  name: string;
  type: string;
  value: string;
}

const fqdn = (n: string) => (n.endsWith('.') ? n : `${n}.`);

/** Records for a name; a CNAME is followed, as a resolver does (the alias line comes first). */
function records(ctx: CmdCtx, name: string, type: string, depth = 0): DnsRecord[] {
  const h = resolveHost(ctx, name);
  if (!h) return [];
  const n = name.replace(/\.$/, '');
  if (h === 'self') return type === 'A' ? [{ name: n, type: 'A', value: '127.0.0.1' }] : [];
  // A host entry can carry several names; a CNAME belongs to its alias names only, not to the canonical one.
  if (h.cname && n.toLowerCase() !== h.cname.replace(/\.$/, '').toLowerCase()) {
    const alias = { name: n, type: 'CNAME', value: fqdn(h.cname) };
    if (type === 'CNAME' || depth > 4) return [alias];
    return [alias, ...records(ctx, h.cname, type, depth + 1)];
  }
  const list = (t: string, values: string[] | undefined) => (values ?? []).map((value) => ({ name: n, type: t, value }));
  switch (type) {
    case 'A':
      return [{ name: n, type: 'A', value: h.ip }];
    case 'AAAA':
      return list('AAAA', h.aaaa);
    case 'MX':
      return list('MX', h.mx);
    case 'TXT':
      return list('TXT', h.txt);
    case 'NS':
      return list('NS', h.ns);
    case 'SOA':
      return list('SOA', h.soa ? [h.soa] : []);
    case 'ANY':
      return ['A', 'AAAA', 'MX', 'NS', 'TXT', 'SOA'].flatMap((t) => records(ctx, name, t, depth));
    default:
      return [];
  }
}

const values = (ctx: CmdCtx, name: string, type: string) => records(ctx, name, type).filter((r) => r.type === type).map((r) => r.value);

function reverse(ctx: CmdCtx, addr: string): string | null {
  const h = net(ctx).hosts.find((x) => x.ip === addr);
  return h ? h.names[0]! : null;
}

const rr = (r: DnsRecord) => `${fqdn(r.name)}\t\t300\tIN\t${r.type}\t${r.value}`;

export const dig: Command = (args, ctx) => {
  const short = args.includes('+short');
  const at = args.find((a) => a.startsWith('@'))?.slice(1);
  let typeOpt = '';
  const words: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-t') typeOpt = args[++i] ?? '';
    else if (a === '-x') words.push('-x', args[++i] ?? '');
    else if (!a.startsWith('+') && !a.startsWith('@') && !a.startsWith('-')) words.push(a);
  }
  // The server asked: the lab's resolver (the gateway) unless @server names one.
  let serverHost: NetHost | null = null;
  let serverAddr = net(ctx).gateway;
  if (at) {
    const s = resolveHost(ctx, at);
    if (!s || s === 'self' || unreachable(ctx, s) || !s.ports?.[53]) return fail(`;; communications error to ${at}#53: timed out\n;; no servers could be reached`, 9);
    serverHost = s;
    serverAddr = s.ip;
  }
  const footer = `;; SERVER: ${serverAddr}#53(${at ?? serverAddr}) (UDP)`;
  const xi = words.indexOf('-x');
  if (xi >= 0) {
    const addr = words[xi + 1] ?? '';
    const name = reverse(ctx, addr);
    const arpa = addr.split('.').reverse().join('.') + '.in-addr.arpa.';
    if (short) return ok(name ? name + '.' : '');
    return ok(`;; ANSWER SECTION:\n${name ? `${arpa}\t300\tIN\tPTR\t${name}.` : ''}\n\n${footer}`);
  }
  // dig accepts the record type before or after the name.
  const TYPES = new Set(['A', 'AAAA', 'MX', 'TXT', 'NS', 'CNAME', 'SOA', 'PTR', 'ANY', 'AXFR']);
  const typeWord = words.find((w) => TYPES.has(w.toUpperCase()));
  const name = words.find((w) => w !== typeWord);
  if (!name) return fail('Ishlatilishi: dig [@SERVER] [+short] NOM [A|AAAA|CNAME|MX|TXT|NS|SOA|ANY]   ·   dig -x IP   ·   dig axfr @NS ZONA');
  const type = (typeOpt || typeWord || 'A').toUpperCase();
  const bare = name.replace(/\.$/, '').toLowerCase();

  if (type === 'AXFR') {
    const ns = serverHost ?? net(ctx).hosts.find((h) => h.zone?.name === bare) ?? null;
    const head = `; <<>> DiG 9.18.28 <<>> axfr ${at ? `@${at} ` : ''}${name}`;
    if (!ns?.zone || ns.zone.name !== bare || !ns.zone.axfr) return ok(`${head}\n;; global options: +cmd\n; Transfer failed.`);
    return ok([head, ';; global options: +cmd', ...ns.zone.records, ns.zone.records[0]!, ';; Query time: 4 msec', footer, `;; XFR size: ${ns.zone.records.length + 1} records (messages 1, bytes ${ns.zone.records.join('\n').length + 64})`].join('\n'));
  }

  if (args.includes('+trace')) {
    const parts = bare.split('.');
    const tld = parts[parts.length - 1]!;
    const zone = parts.slice(-2).join('.');
    const apex = resolveHost(ctx, zone);
    const nsList = apex && apex !== 'self' ? apex.ns ?? [] : [];
    const answer = records(ctx, bare, type === 'ANY' ? 'A' : type);
    return ok(
      [
        `; <<>> DiG 9.18.28 <<>> +trace ${name}`,
        ';; global options: +cmd',
        '.\t\t\t518400\tIN\tNS\ta.root-servers.net.',
        '.\t\t\t518400\tIN\tNS\tb.root-servers.net.',
        `;; Received 239 bytes from ${net(ctx).gateway}#53(${net(ctx).gateway}) in 1 ms`,
        '',
        `${tld}.\t\t\t172800\tIN\tNS\ta.${tld === 'com' || tld === 'net' ? 'gtld-servers.net' : `nic.${tld}`}.`,
        `;; Received 1172 bytes from 198.41.0.4#53(a.root-servers.net) in 21 ms`,
        '',
        ...(nsList.length ? nsList.map((n) => `${zone}.\t\t172800\tIN\tNS\t${n}`) : [`;; ${zone}: no NS records`]),
        `;; Received 312 bytes from 192.5.6.30#53(a.${tld === 'com' || tld === 'net' ? 'gtld-servers.net' : `nic.${tld}`}) in 24 ms`,
        '',
        ...(answer.length ? answer.map(rr) : [`;; ${bare}: NXDOMAIN`]),
        `;; Received 88 bytes from ${nsList[0] ?? 'ns'}#53 in 18 ms`,
        '',
        "(+trace: so'rov ildiz (.) serveridan boshlanadi → TLD serveri → domenning authoritative serveri. Haqiqiy dig har bosqichda haqiqiy serverlarga murojaat qiladi.)",
      ].join('\n'),
    );
  }

  // A server that is authoritative for one zone and does not recurse refuses other names.
  const outside = serverHost?.zone && !(bare === serverHost.zone.name || bare.endsWith(`.${serverHost.zone.name}`));
  if (outside && !serverHost!.recursion) {
    if (short) return ok('');
    return ok([`; <<>> DiG 9.18.28 <<>> @${at} ${name} ${type}`, ';; ->>HEADER<<- opcode: QUERY, status: REFUSED, id: 4211', ';; WARNING: recursion requested but not available', '', ';; QUESTION SECTION:', `;${fqdn(name)}\t\t\tIN\t${type}`, '', footer].join('\n'));
  }
  const answers = records(ctx, name, type);
  if (short) return ok(answers.map((r) => r.value).join('\n'));
  const status = resolveHost(ctx, name) ? 'NOERROR' : 'NXDOMAIN';
  const flags = serverHost?.zone && !outside ? 'qr aa rd' : 'qr rd ra';
  return ok(
    [
      `; <<>> DiG 9.18.28 <<>> ${at ? `@${at} ` : ''}${name} ${type}`,
      `;; ->>HEADER<<- opcode: QUERY, status: ${status}, id: 4211`,
      `;; flags: ${flags}; QUERY: 1, ANSWER: ${answers.length}, AUTHORITY: 0, ADDITIONAL: 1`,
      '',
      ';; QUESTION SECTION:',
      `;${fqdn(name)}\t\t\tIN\t${type}`,
      ...(answers.length ? ['', ';; ANSWER SECTION:', ...answers.map(rr)] : []),
      '',
      footer,
    ].join('\n'),
  );
};

export const nslookup: Command = (args, ctx) => {
  const words = args.filter((a) => !a.startsWith('-'));
  const typeArg = args.find((a) => /^-(type|query|q)=/i.test(a))?.split('=')[1]?.toUpperCase();
  const name = words[0];
  if (!name) return fail('Ishlatilishi: nslookup [-type=MX] NOM');
  const server = [`Server:\t\t${net(ctx).gateway}`, `Address:\t${net(ctx).gateway}#53`, ''];
  if (/^\d+\.\d+\.\d+\.\d+$/.test(name)) {
    const n = reverse(ctx, name);
    if (!n) return fail(`** server can't find ${name.split('.').reverse().join('.')}.in-addr.arpa: NXDOMAIN`, 1);
    return ok([...server, `${name.split('.').reverse().join('.')}.in-addr.arpa\tname = ${n}.`].join('\n'));
  }
  if (typeArg && typeArg !== 'A') {
    const rs = records(ctx, name, typeArg).filter((r) => r.type === typeArg);
    if (!rs.length) return { out: server.join('\n'), err: `*** Can't find ${name}: No answer`, code: 1 };
    const label: Record<string, string> = { MX: 'mail exchanger', NS: 'nameserver', TXT: 'text', AAAA: 'has AAAA address', CNAME: 'canonical name', SOA: 'origin' };
    return ok([...server, 'Non-authoritative answer:', ...rs.map((r) => `${r.name}\t${label[r.type] ?? r.type} = ${r.value}`)].join('\n'));
  }
  const all = records(ctx, name, 'A');
  const a = all.filter((r) => r.type === 'A').map((r) => r.value);
  if (!a.length) return { out: server.join('\n'), err: `** server can't find ${name}: NXDOMAIN`, code: 1 };
  const alias = all.filter((r) => r.type === 'CNAME').map((r) => `${r.name}\tcanonical name = ${r.value}`);
  const canonical = all.find((r) => r.type === 'A')!.name;
  return ok([...server, 'Non-authoritative answer:', ...alias, `Name:\t${canonical}`, `Address: ${a[0]}`].join('\n'));
};

export const host: Command = (args, ctx) => {
  const words = args.filter((a) => !a.startsWith('-'));
  const ti = args.indexOf('-t');
  const name = words.find((w) => !(ti >= 0 && args.indexOf(w) === ti + 1)) ?? words[0];
  if (!name) return fail('Ishlatilishi: host NOM   ·   host IP   ·   host -t MX NOM');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(name)) {
    const n = reverse(ctx, name);
    return n ? ok(`${name.split('.').reverse().join('.')}.in-addr.arpa domain name pointer ${n}.`) : fail(`Host ${name.split('.').reverse().join('.')}.in-addr.arpa. not found: 3(NXDOMAIN)`);
  }
  if (args.includes('-l')) {
    const ns = net(ctx).hosts.find((h) => h.zone?.name === name.toLowerCase());
    return ns?.zone?.axfr ? ok(ns.zone.records.join('\n')) : fail(`; Transfer failed.\nHost ${name} not found: 5(REFUSED)`, 1);
  }
  if (ti >= 0) {
    const t = (args[ti + 1] ?? 'A').toUpperCase();
    const rs = records(ctx, name, t).filter((r) => r.type === t);
    if (!rs.length) return ok(`${name} has no ${t} record`);
    const say: Record<string, string> = { MX: 'mail is handled by', NS: 'name server', TXT: 'descriptive text', AAAA: 'has IPv6 address', SOA: 'has SOA record', A: 'has address', CNAME: 'is an alias for' };
    return ok(rs.map((r) => `${r.name} ${say[t] ?? t} ${r.value}`).join('\n'));
  }
  const all = records(ctx, name, 'A');
  const a = all.filter((r) => r.type === 'A');
  if (!a.length) return fail(`Host ${name} not found: 3(NXDOMAIN)`, 1);
  const lines = [
    ...all.filter((r) => r.type === 'CNAME').map((r) => `${r.name} is an alias for ${r.value}`),
    `${a[0]!.name} has address ${a[0]!.value}`,
    ...values(ctx, a[0]!.name, 'AAAA').map((v) => `${a[0]!.name} has IPv6 address ${v}`),
    ...values(ctx, name, 'MX').map((m) => `${name} mail is handled by ${m.replace(/\.$/, '')}`),
  ];
  return ok(lines.join('\n'));
};

/* ── nc ────────────────────────────────────────────────────────────────── */

export const nc: Command = (args, ctx) => {
  const flags = args.filter((a) => a.startsWith('-')).join('');
  const words = args.filter((a) => !a.startsWith('-'));
  const [target, portSpec] = words;
  if (flags.includes('l')) return ncListen(args, ctx);
  if (!target || !portSpec) return fail('Ishlatilishi: nc -zv HOST PORT   (port oralig\'i: 20-25)');
  const h = resolveHost(ctx, target);
  if (!h) return fail(`nc: getaddrinfo for host "${target}" port ${portSpec}: Name or service not known`);
  if (h === 'self' && !flags.includes('z')) {
    const sent = ncSend(ctx, Number(portSpec), flags.includes('v'));
    if (sent) return sent;
  }
  const [from, to] = portSpec.split('-').map(Number) as [number, number | undefined];
  const ports = Array.from({ length: Math.min(1024, (to ?? from) - from + 1) }, (_, i) => from + i);
  const open = h === 'self' ? {} : h.ports ?? {};
  const addr = h === 'self' ? '127.0.0.1' : h.ip;
  if (h !== 'self' && unreachable(ctx, h)) return fail(`nc: connect to ${target} (${addr}) port ${from} (tcp) failed: Connection timed out`);
  // Lines piped in (printf 'EHLO x\r\nQUIT\r\n' | nc mail.lab 25) get the server's answers.
  if (h !== 'self' && open[from] && ctx.stdin !== null && !flags.includes('z')) {
    const answer = dialog(ctx, h, from, ctx.stdin);
    if (answer !== null) return ok(answer);
  }
  if (flags.includes('z')) {
    const lines = ports
      .filter((p) => open[p] || flags.includes('v'))
      .filter((p) => open[p] || ports.length <= 5)
      .map((p) => (open[p] ? `Connection to ${target} (${addr}) ${p} port [tcp/*] succeeded!` : `nc: connect to ${target} (${addr}) port ${p} (tcp) failed: Connection refused`));
    return { out: lines.join('\n'), code: ports.some((p) => open[p]) ? 0 : 1 };
  }
  const banner = open[from];
  if (!banner) return fail(`nc: connect to ${target} (${addr}) port ${from} (tcp) failed: Connection refused`);
  if (from === 22) return ok(`SSH-2.0-${banner.replace(/ /g, '_')}`);
  if (from === 25) return ok(`220 ${h === 'self' ? 'localhost' : h.names[0]} ESMTP ${banner}`);
  if (h !== 'self') {
    const greeting = dialog(ctx, h, from, '');
    if (greeting) return ok(`${greeting}\n(Simulyatorda interaktiv sessiya yo'q — buyruqlarni quvur bilan yuboring: printf 'BUYRUQ\\r\\nQUIT\\r\\n' | nc ${target} ${from})`);
  }
  return ok(`(${addr}:${from} ga ulandi — ${banner}. Simulyatorda interaktiv sessiya yo'q.)`);
};

/* ── curl, wget ────────────────────────────────────────────────────────── */

const REASONS: Record<number, string> = { 200: 'OK', 201: 'Created', 204: 'No Content', 301: 'Moved Permanently', 302: 'Found', 304: 'Not Modified', 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 415: 'Unsupported Media Type', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable' };

export interface HttpRequest {
  method: string;
  path: string;
  /** Raw query string without "?" */
  query: string;
  /** Header names in lower case. */
  headers: Record<string, string>;
  body: string;
  cookies: Record<string, string>;
  /** The address the server sees the request coming from (this machine, a proxy or a bastion). */
  client: string;
}

export interface FetchResult {
  status: number;
  headers: Record<string, string>;
  body: string;
  host: string;
  ip: string;
  port: number;
}

const NO_REQUEST: HttpRequest = { method: 'GET', path: '/', query: '', headers: {}, body: '', cookies: {}, client: '' };

/**
 * One HTTP request. `through` is the host the connection goes through — a proxy (curl -x, --socks5) or the bastion of an
 * ssh forward — so internal hosts become reachable and the server sees that host's address.
 */
export function fetchPage(ctx: CmdCtx, url: string, req: Partial<HttpRequest> = {}, through?: NetHost): { error: string } | FetchResult {
  const m = /^(?:(https?):\/\/)?([^/:?#]+)(?::(\d+))?(\/[^?#]*)?(?:\?([^#]*))?/.exec(url);
  if (!m) return { error: `curl: (3) URL rejected: Malformed input to a URL function` };
  const [, scheme = 'http', hostName = '', portStr, path = '/', query = ''] = m;
  const h = resolveHost(ctx, hostName);
  if (!h) return { error: `curl: (6) Could not resolve host: ${hostName}` };
  const port = Number(portStr ?? (scheme === 'https' ? 443 : 80));
  const method = req.method ?? 'GET';
  if (h === 'self' && !through) {
    // An ssh -L forward: localhost:PORT leads to a host behind the bastion.
    const fwd = forwardAt(ctx.state, port);
    if (fwd?.kind === 'L') {
      const bastion = resolveHost(ctx, fwd.via);
      if (bastion && bastion !== 'self') return fetchPage(ctx, `http://${fwd.host}:${fwd.port}${path}${query ? `?${query}` : ''}`, req, bastion);
    }
    // A server the learner started here (python3 -m http.server 8000 &).
    const local = serveLocal(ctx, port, path + (query ? `?${query}` : ''), method === 'HEAD' ? 'HEAD' : method);
    if (local) return { ...local, host: hostName, ip: '127.0.0.1', port };
    return { error: `curl: (7) Failed to connect to ${hostName} port ${port} after 0 ms: Couldn't connect to server` };
  }
  if (h === 'self') return { error: `curl: (7) Failed to connect to ${hostName} port ${port} after 0 ms: Couldn't connect to server` };
  if (unreachable(ctx, h, through)) return { error: TIMEOUT(hostName, port) };
  // Virtual hosts: one IP serves several sites, chosen by the Host header (curl -H 'Host: dev.x', ffuf vhost fuzzing).
  const wanted = req.headers?.host?.toLowerCase().replace(/:\d+$/, '');
  const site = (wanted && net(ctx).hosts.find((x) => x.ip === h.ip && x.names.includes(wanted))) || h;
  if (!site.ports?.[port]) return { error: `curl: (7) Failed to connect to ${hostName} port ${port} after 0 ms: Couldn't connect to server` };
  const server = site.ports[port]!.replace(' ', '/');
  const page = site.web?.[path] ?? site.web?.[path.replace(/\/$/, '') || '/'];
  if (page === undefined) return { status: 404, headers: { 'Content-Type': 'text/html', Server: server.split('/')[0]! }, body: '<html><body><h1>404 Not Found</h1></body></html>', host: hostName, ip: h.ip, port };
  const full: HttpRequest = { ...NO_REQUEST, ...req, method, path, query, client: through?.ip ?? net(ctx).ip };
  const p: WebPage = typeof page === 'string' ? { body: page } : typeof page === 'function' ? page(full) : page;
  return { status: p.status ?? 200, headers: { 'Content-Type': 'text/html', Server: server, ...p.headers }, body: p.body, host: hostName, ip: h.ip, port };
}

/** curl -x / --socks5: the proxy host, or an error. A local ssh -D forward counts as a SOCKS proxy on 127.0.0.1. */
function proxyHost(ctx: CmdCtx, spec: string, socks: boolean): { host: NetHost } | { error: string } {
  const m = /^(?:(\w+):\/\/)?([^:/]+)(?::(\d+))?/.exec(spec);
  if (!m) return { error: 'curl: (5) Unsupported proxy syntax' };
  const kind = socks || (m[1] ?? '').startsWith('socks') ? 'socks5' : 'http';
  const port = Number(m[3] ?? (kind === 'socks5' ? 1080 : 3128));
  const h = resolveHost(ctx, m[2]!);
  if (!h) return { error: `curl: (5) Could not resolve proxy: ${m[2]}` };
  if (h === 'self') {
    const fwd = forwardAt(ctx.state, port);
    const bastion = fwd?.kind === 'D' ? resolveHost(ctx, fwd.via) : null;
    if (bastion && bastion !== 'self') return { host: bastion };
    return { error: `curl: (7) Failed to connect to ${m[2]} port ${port} after 0 ms: Couldn't connect to server` };
  }
  if (unreachable(ctx, h)) return { error: TIMEOUT(m[2]!, port) };
  if (!h.proxy || h.proxy.port !== port) return { error: `curl: (7) Failed to connect to ${m[2]} port ${port} after 0 ms: Couldn't connect to server` };
  if (h.proxy.kind !== kind) return { error: kind === 'socks5' ? 'curl: (97) Can\'t complete SOCKS5 connection to 0.0.0.0:0. (1)' : 'curl: (56) Proxy CONNECT aborted' };
  return { host: h };
}

function writeOutput(ctx: CmdCtx, path: string, text: string): string | null {
  const abs = resolvePath(ctx.state.cwd, path, ctx.state.home);
  if (abs === '/dev/null') return null;
  const parent = getNode(ctx.state.root, abs.slice(0, abs.lastIndexOf('/')) || '/') as FsDir | null;
  if (!parent || parent.type !== 'dir') return `${path}: No such file or directory`;
  if (!canAccess(parent, ctx.user, 'w')) return `${path}: Permission denied`;
  parent.children[basename(abs)] = { type: 'file', content: text, mode: 0o644, owner: ctx.user, mtime: nowMs(ctx) };
  return null;
}

/** -b accepts "a=1; b=2" or a cookie-jar file written by -c. */
function readCookies(ctx: CmdCtx, spec: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (spec.includes('=')) {
    for (const part of spec.split(';')) {
      const [k, ...v] = part.trim().split('=');
      if (k) out[k] = v.join('=');
    }
    return out;
  }
  const node = getNode(ctx.state.root, resolvePath(ctx.state.cwd, spec, ctx.state.home));
  if (!node || node.type !== 'file') return out;
  for (const line of node.content.split('\n')) {
    const cols = line.replace(/^#HttpOnly_/, '').split('\t');
    if (line.startsWith('# ') || line === '#' || cols.length < 7) continue;
    out[cols[5]!] = cols[6]!;
  }
  return out;
}

/** -c FILE: the cookies the server set, in the Netscape format curl writes. */
function cookieJar(host: string, setCookie: string | undefined, previous: Record<string, string>): string {
  const lines = ['# Netscape HTTP Cookie File', '# https://curl.se/docs/http-cookies.html', '# This file was generated by libcurl! Edit at your own risk.', ''];
  const jar: Record<string, { value: string; httpOnly: boolean }> = {};
  for (const [k, v] of Object.entries(previous)) jar[k] = { value: v, httpOnly: false };
  if (setCookie) {
    const [pair, ...attrs] = setCookie.split(';');
    const [k, ...v] = pair!.trim().split('=');
    if (k) jar[k] = { value: v.join('='), httpOnly: attrs.some((a) => a.trim().toLowerCase() === 'httponly') };
  }
  for (const [k, c] of Object.entries(jar)) lines.push(`${c.httpOnly ? '#HttpOnly_' : ''}${host}\tFALSE\t/\tFALSE\t0\t${k}\t${c.value}`);
  return lines.join('\n') + '\n';
}

const utf8ToBase64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));

export const curl: Command = (args, ctx) => {
  let include = false;
  let headOnly = false;
  let follow = false;
  let verbose = false;
  let silent = false;
  let output: string | null = null;
  let url: string | undefined;
  let method: string | undefined;
  const data: string[] = [];
  const headers: Record<string, string> = {};
  let cookies: Record<string, string> = {};
  let jarFile: string | null = null;
  let user: string | null = null;
  let proxy: { spec: string; socks: boolean } | null = null;
  let writeOut: string | null = null;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-x' || a === '--proxy') proxy = { spec: args[++i] ?? '', socks: false };
    else if (a === '--socks5' || a === '--socks5-hostname') proxy = { spec: args[++i] ?? '', socks: true };
    else if (a === '-k' || a === '--insecure') continue;
    else if (a === '-w' || a === '--write-out') writeOut = args[++i] ?? '';
    else if (a === '-o' || a === '--output') output = args[++i] ?? null;
    else if (a === '-O' || a === '--remote-name') output = '';
    else if (a === '-X' || a === '--request') method = (args[++i] ?? 'GET').toUpperCase();
    else if (a === '-d' || a === '--data' || a === '--data-raw' || a === '--data-urlencode') data.push(args[++i] ?? '');
    else if (a === '-H' || a === '--header') {
      const [k, ...v] = (args[++i] ?? '').split(':');
      if (k) headers[k.trim().toLowerCase()] = v.join(':').trim();
    } else if (a === '-A' || a === '--user-agent') headers['user-agent'] = args[++i] ?? '';
    else if (a === '-b' || a === '--cookie') cookies = { ...cookies, ...readCookies(ctx, args[++i] ?? '') };
    else if (a === '-c' || a === '--cookie-jar') jarFile = args[++i] ?? null;
    else if (a === '-u' || a === '--user') user = args[++i] ?? '';
    else if (a === '--include') include = true;
    else if (a === '--head') headOnly = true;
    else if (a === '--location') follow = true;
    else if (a === '--verbose') verbose = true;
    else if (a === '--silent') silent = true;
    else if (/^-[a-zA-Z]+$/.test(a)) {
      if (a.includes('i')) include = true;
      if (a.includes('I')) headOnly = true;
      if (a.includes('L')) follow = true;
      if (a.includes('v')) verbose = true;
      if (a.includes('s')) silent = true;
    } else if (!a.startsWith('-')) url = a;
  }
  if (!url) return fail("curl: try 'curl --help' or 'curl --manual' for more info\n(Ishlatilishi: curl [-i] [-I] [-L] [-X METOD] [-d MA'LUMOT] [-H 'Sarlavha: qiymat'] [-b cookie] [-c fayl] [-o fayl] URL)", 2);
  const body = data.join('&');
  const verb = method ?? (headOnly ? 'HEAD' : body ? 'POST' : 'GET');
  if (body && !headers['content-type']) headers['content-type'] = 'application/x-www-form-urlencoded';
  if (url.startsWith('ftp://')) {
    const f = ftpFetch(ctx, url, user);
    if ('error' in f) return fail(f.error, 67);
    if (output !== null) {
      const name = output || basename(url) || 'index';
      const problem = writeOutput(ctx, name, f.body.endsWith('\n') ? f.body : f.body + '\n');
      if (problem) return fail(`curl: (23) Failure writing output to destination: ${problem}`);
      return ok(silent ? '' : `  % Total    % Received\n100  ${String(f.body.length).padStart(5)}  100  ${String(f.body.length).padStart(5)}    (${name} ga saqlandi)`);
    }
    return ok(f.body.replace(/\n$/, ''));
  }
  if (user !== null) headers.authorization = `Basic ${utf8ToBase64(user)}`;
  let through: NetHost | undefined;
  if (proxy) {
    const p = proxyHost(ctx, proxy.spec, proxy.socks);
    if ('error' in p) return fail(p.error, 7);
    through = p.host;
  }
  const req: Partial<HttpRequest> = { method: verb, headers, body, cookies };
  let res = fetchPage(ctx, url, req, through);
  let current = url;
  for (let hop = 0; follow && hop < 5 && !('error' in res) && res.status >= 300 && res.status < 400 && res.headers.Location; hop++) {
    current = res.headers.Location;
    // After a redirect a POST becomes a GET, as curl does for 301/302.
    res = fetchPage(ctx, current, { ...req, method: verb === 'POST' ? 'GET' : verb, body: '' }, through);
  }
  if ('error' in res) return fail(res.error, 6);
  const statusLine = `HTTP/1.1 ${res.status} ${REASONS[res.status] ?? ''}`.trim();
  const head = [statusLine, ...Object.entries(res.headers).map(([k, v]) => `${k}: ${v}`)].join('\n');
  if (jarFile) {
    const problem = writeOutput(ctx, jarFile, cookieJar(res.host, res.headers['Set-Cookie'], cookies));
    if (problem) return fail(`curl: (23) Failed to save cookies in ${jarFile}`);
  }
  // -v writes the conversation to stderr: > what curl sent, < what came back.
  let err: string | undefined;
  if (verbose) {
    const sent = [
      `*   Trying ${res.ip}:${res.port}...`,
      `* Connected to ${res.host} (${res.ip}) port ${res.port}`,
      `> ${verb} ${current.replace(/^https?:\/\/[^/]+/, '') || '/'} HTTP/1.1`,
      `> Host: ${res.host}`,
      `> User-Agent: ${headers['user-agent'] ?? 'curl/8.5.0'}`,
      '> Accept: */*',
      ...Object.entries(headers).filter(([k]) => k !== 'user-agent').map(([k, v]) => `> ${k.replace(/(^|-)([a-z])/g, (_m, d: string, c: string) => d + c.toUpperCase())}: ${v}`),
      ...(Object.keys(cookies).length ? [`> Cookie: ${Object.entries(cookies).map(([k, v]) => `${k}=${v}`).join('; ')}`] : []),
      ...(body ? [`> Content-Length: ${body.length}`] : []),
      '>',
      ...head.split('\n').map((l) => `< ${l}`),
      '<',
    ];
    err = sent.join('\n');
  }
  const withErr = (r: CmdResult): CmdResult => (err ? { ...r, err: r.err ? `${err}\n${r.err}` : err } : r);
  // -w '%{http_code}': what curl prints after the transfer (scripts check status codes this way).
  const written = writeOut === null ? '' : writeOut.replace(/%\{(\w+)\}/g, (_m, k: string) => ({ http_code: String(res.status), content_type: res.headers['Content-Type'] ?? '', url_effective: current, size_download: String(res.body.length) })[k] ?? '').replace(/\\n/g, '\n');
  if (headOnly) return withErr(ok(head + written));
  if (output !== null) {
    const name = output || basename(url.replace(/[?#].*$/, '')) || 'index.html';
    const problem = writeOutput(ctx, name, res.body + '\n');
    if (problem) return fail(`curl: (23) Failure writing output to destination: ${problem}`);
    if (writeOut !== null) return withErr(ok(written));
    return withErr(ok(silent ? '' : `  % Total    % Received\n100  ${String(res.body.length).padStart(5)}  100  ${String(res.body.length).padStart(5)}    (${name} ga saqlandi)`));
  }
  return withErr(ok((include ? `${head}\n\n${res.body}` : res.body) + written));
};

export const wget: Command = (args, ctx) => {
  let output: string | null = null;
  let quiet = false;
  let url: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-O') output = args[++i] ?? null;
    else if (a === '-q') quiet = true;
    else if (!a.startsWith('-')) url = a;
  }
  if (!url) return fail('wget: missing URL');
  const res = fetchPage(ctx, url);
  if ('error' in res) return fail(res.error.replace(/^curl: \(\d+\) /, 'wget: '), 4);
  if (res.status >= 400) return fail(`--2026-11-18--  ${url}\nHTTP request sent, awaiting response... ${res.status} ${REASONS[res.status] ?? ''}\nERROR ${res.status}: ${REASONS[res.status] ?? ''}.`, 8);
  if (output === '-') return ok(res.body);
  const name = output ?? (basename(url.replace(/[?#].*$/, '').replace(/\/$/, '')) || 'index.html').replace(/^[^.]*\.(lab|com)$/, 'index.html').replace(/^(localhost|127\.0\.0\.1)(:\d+)?$/, 'index.html');
  const problem = writeOutput(ctx, name, res.body + '\n');
  if (problem) return fail(`wget: ${problem}`);
  return ok(quiet ? '' : `--2026-11-18--  ${url}\nResolving ${res.host}... connected.\nHTTP request sent, awaiting response... 200 OK\nLength: ${res.body.length}\nSaving to: '${name}'\n\n'${name}' saved [${res.body.length}/${res.body.length}]`);
};
