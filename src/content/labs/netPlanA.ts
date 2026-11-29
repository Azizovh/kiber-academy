import { dir, file } from '../../engine/terminal/fs';
import { decodeCapture, dissect, type Frame } from '../../engine/terminal/pcap';
import { at, Capture, httpGet, httpResponse } from '../../engine/terminal/pcapBuild';
import type { NetHost } from '../../engine/terminal/net';
import type { Lab } from '../types';
import { fileAt } from './helpers';
import { HOME, runs } from './linuxPlanA';

/*
 * The training centre's network section (Kurs rejasi, m1-net-*): basics, TCP/UDP and ports, DNS. Network tools in
 * these labs target only the simulated lab network.
 */

const lines = (text: string) => text.replace(/\n$/, '').split('\n').filter(Boolean);
const answer = (state: Parameters<Lab['tasks'][number]['check']>[0]['state'], name: string) => (fileAt(state, `${HOME}/${name}`) ?? '').trim();

/* ── 1. Network basics ─────────────────────────────────────────────────── */

const ipToInt = (ip: string) => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0) >>> 0;
const intToIp = (n: number) => [24, 16, 8, 0].map((s) => (n >>> s) & 255).join('.');
const networkOf = (ip: string, prefix: number) => intToIp((ipToInt(ip) & ((0xffffffff << (32 - prefix)) >>> 0)) >>> 0);
const isPrivate = (ip: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

const ADDRESSES = ['10.20.30.40', '172.16.5.9', '172.32.0.1', '192.168.1.37', '203.0.113.20', '198.51.100.7', '172.31.255.254', '192.169.0.1'];
const PRIVATE = ADDRESSES.filter(isPrivate);
const PUBLIC_IP = '203.0.113.37';
const DHCP_DNS = '192.168.1.1';
const PLAN_IP = '192.168.50.70';
const PLAN_NET = networkOf(PLAN_IP, 26);
const PRINTER_NET = networkOf('192.168.1.200', 25);

const HOME_NET: NetHost[] = [
  { ip: '192.168.1.1', names: ['router.uy'], ports: { 53: 'dnsmasq 2.89', 80: 'lighttpd 1.4.69' } },
  { ip: '192.168.1.20', names: ['nas.uy'], ports: { 445: 'Samba smbd 4.19.5' } },
  { ip: '192.168.1.50', names: ['printer.uy'], ports: { 631: 'CUPS 2.4' } },
  {
    ip: '203.0.113.90',
    names: ['myip.example.com'],
    ports: { 80: 'nginx 1.24.0' },
    // The service sees the router's public address: NAT replaced the private one on the way out.
    web: { '/': () => ({ headers: { 'Content-Type': 'text/plain' }, body: `Sizning ommaviy IP manzilingiz: ${PUBLIC_IP}` }) },
  },
];

export const ntBasics: Lab = {
  id: 'tr01-asoslar',
  title: 'Tarmoq asoslari: IP, MAC, subnet, NAT, DHCP',
  summary: "IPv4 va IPv6, public va private manzil, MAC va ARP, subnet mask va CIDR (ipcalc), gateway va routing, NAT, DHCP, loopback — o'z kompyuteringiz tarmog'ini o'qish.",
  minutes: 40,
  level: 1,
  intro:
    "Kurs rejasining \"Tarmoq asoslari\" darsi amalda. Siz uydagi kompyuterdasiz: router, NAS va printer bilan bitta lokal tarmoq (**LAN**), router orqali esa internet (**WAN**).\n\n" +
    "```\n  internet (WAN)         203.0.113.37 — routerning ommaviy manzili\n        │\n   ┌────┴─────┐  NAT: ichkaridagi manzillarni bitta ommaviy manzilga almashtiradi\n   │  router  │  192.168.1.1 — gateway, DHCP va DNS\n   └────┬─────┘\n        │ LAN 192.168.1.0/24\n  ┌─────┼──────────┬────────────┐\n siz .37   NAS .20   printer .50\n```\n\n" +
    "**IP** — tarmoqdagi manzil (o'zgarishi mumkin), **MAC** — tarmoq kartasining zavod manzili (faqat lokal tarmoq ichida ishlatiladi).",
  shell: () => ({
    host: 'uy-pc',
    net: { ip: '192.168.1.37/24', gateway: '192.168.1.1', hosts: HOME_NET },
    fs: {
      home: { talaba: { 'manzillar.txt': ADDRESSES.join('\n') + '\n' } },
      etc: { 'resolv.conf': `# DHCP orqali olingan\nnameserver ${DHCP_DNS}\nsearch uy\n`, hosts: '127.0.0.1\tlocalhost\n127.0.1.1\tuy-pc\n::1\t\tlocalhost ip6-localhost\n' },
      var: {
        lib: {
          dhcp: {
            'dhclient.leases': file(
              `lease {\n  interface "eth0";\n  fixed-address 192.168.1.37;\n  option subnet-mask 255.255.255.0;\n  option routers 192.168.1.1;\n  option domain-name-servers ${DHCP_DNS};\n  option dhcp-lease-time 86400;\n  option dhcp-server-identifier 192.168.1.1;\n  renew 3 2026/11/18 21:04:11;\n  expire 4 2026/11/19 09:04:11;\n}\n`,
              0o644,
              'root',
            ),
          },
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'ip-a',
      teach: ['ip a'],
      text: "Kompyuteringizning IPv4 manzili va tarmoq niqobini (prefiks) toping.",
      hint: "`ip a` → `eth0` ostidagi `inet 192.168.1.37/24`. `/24` — CIDR yozuvi: birinchi 24 bit tarmoq, qolgan 8 bit host.",
      solution: ['ip a'],
      check: ({ line, output }) => runs(line, 'ip') && output.includes('inet 192.168.1.37/24'),
    },
    {
      id: 'mac',
      teach: ['ip link'],
      text: "Tarmoq kartangizning MAC manzilini toping va `mac.txt` ga yozing.",
      hint: '`ip link` → `link/ether 08:00:27:4e:66:a1`. Birinchi 3 bayt (08:00:27) — ishlab chiqaruvchi kodi.',
      solution: ['ip link', 'echo 08:00:27:4e:66:a1 > mac.txt'],
      check: ({ state }) => answer(state, 'mac.txt').toLowerCase() === '08:00:27:4e:66:a1',
    },
    {
      id: 'ipv6',
      text: "IPv6 manzillaringizni alohida ko'ring. `fe80::` bilan boshlanadigani nima?",
      hint: "`ip -6 a` — `fe80::...` link-local manzil: faqat shu lokal tarmoq ichida ishlaydi, MAC'dan yasalgan. `::1` — IPv6 dagi loopback.",
      solution: ['ip -6 a'],
      check: ({ line, output }) => line.includes('-6') && output.includes('inet6 fe80::'),
    },
    {
      id: 'loopback',
      teach: ['ping -c N'],
      text: "Loopback — kompyuterning o'zi bilan gaplashishi. `127.0.0.1` ga 2 ta paket yuboring.",
      hint: "`ping -c 2 127.0.0.1` — paket tarmoq kartasiga chiqmaydi. `localhost` nomi ham shu manzil (`/etc/hosts`).",
      solution: ['ping -c 2 127.0.0.1'],
      check: ({ line, output }) => runs(line, 'ping') && line.includes('127.0.0.1') && output.includes('0% packet loss'),
    },
    {
      id: 'ipcalc-own',
      teach: ['ipcalc'],
      text: "O'z tarmog'ingizni hisoblang: tarmoq manzili, broadcast va nechta host sig'adi?",
      hint: '`ipcalc 192.168.1.37/24` → Network 192.168.1.0, Broadcast 192.168.1.255, Hosts/Net 254 (256 dan tarmoq va broadcast manzillari ayriladi).',
      solution: ['ipcalc 192.168.1.37/24'],
      check: ({ line, output }) => runs(line, 'ipcalc') && output.includes('Hosts/Net: 254'),
    },
    {
      id: 'subnet',
      text: `Ofis tarmog'i /26 bo'laklarga bo'lingan. \`${PLAN_IP}/26\` qaysi bo'lakda? Uning tarmoq manzilini \`tarmoq.txt\` ga yozing.`,
      hint: `\`ipcalc ${PLAN_IP}/26\` → Network qatori. /26 — 64 talik bo'laklar: .0, .64, .128, .192.`,
      solution: [`ipcalc ${PLAN_IP}/26`, `echo ${PLAN_NET} > tarmoq.txt`],
      check: ({ state }) => answer(state, 'tarmoq.txt').replace(/\/26$/, '') === PLAN_NET,
    },
    {
      id: 'private',
      text: "`manzillar.txt` dagi **private** (ichki tarmoq) manzillarni `private.txt` ga ajrating: 10.0.0.0/8, 172.16.0.0/12 va 192.168.0.0/16 (RFC 1918).",
      hint: "`grep -E '^(10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.)' manzillar.txt > private.txt` — 172.32.x va 192.169.x **public**: tuzoqqa tushmang.",
      solution: ["grep -E '^(10\\.|192\\.168\\.|172\\.(1[6-9]|2[0-9]|3[01])\\.)' manzillar.txt > private.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/private.txt`) ?? '').sort().join(',') === [...PRIVATE].sort().join(','),
    },
    {
      id: 'gateway',
      teach: ['ip r'],
      text: "Boshqa tarmoqlarga (internetga) paketlar qaysi manzil orqali chiqadi?",
      hint: '`ip r` → `default via 192.168.1.1` — default gateway. Ikkinchi qator: 192.168.1.0/24 to\'g\'ridan-to\'g\'ri eth0 da.',
      solution: ['ip r'],
      check: ({ line, output }) => runs(line, 'ip') && output.includes('default via 192.168.1.1'),
    },
    {
      id: 'arp',
      teach: ['ip neigh'],
      text: "Lokal tarmoqdagi qurilmalarning IP ↔ MAC jadvalini (ARP keshi) ko'ring.",
      hint: "`ip neigh` — kompyuter LAN ichida paketni MAC manzilga yuboradi; IP dan MAC ni ARP so'rovi topadi.",
      solution: ['ip neigh'],
      check: ({ line, output }) => runs(line, 'ip') && output.includes('lladdr') && output.includes('192.168.1.20'),
    },
    {
      id: 'nat',
      text: "Internetdagi server sizni qaysi manzildan ko'radi? `myip.example.com` ga murojaat qiling va javobdagi manzilni `public.txt` ga yozing.",
      hint: "`curl http://myip.example.com/` → 203.0.113.37: routerning ommaviy manzili. Sizning 192.168.1.37 internetga chiqmaydi — NAT uni almashtiradi.",
      solution: ['curl http://myip.example.com/', `echo ${PUBLIC_IP} > public.txt`],
      check: ({ state }) => answer(state, 'public.txt') === PUBLIC_IP,
    },
    {
      id: 'dhcp',
      text: "Manzilni sizga kim va qancha muddatga berdi? DHCP ijara (lease) faylini o'qing va berilgan DNS serverni `dns.txt` ga yozing.",
      hint: "`cat /var/lib/dhcp/dhclient.leases` → `option domain-name-servers`, `dhcp-lease-time 86400` (1 kun). DHCP: Discover → Offer → Request → Ack.",
      solution: ['cat /var/lib/dhcp/dhclient.leases', `echo ${DHCP_DNS} > dns.txt`],
      check: ({ state }) => answer(state, 'dns.txt') === DHCP_DNS,
    },
    {
      id: 'resolv',
      text: "Tizim DNS so'rovlarini qaysi serverga yuboradi? Bu DHCP bergan manzil bilan bir xilmi?",
      hint: '`cat /etc/resolv.conf` → `nameserver 192.168.1.1`.',
      solution: ['cat /etc/resolv.conf'],
      check: ({ output }) => output.includes(`nameserver ${DHCP_DNS}`),
    },
    {
      id: 'traceroute',
      teach: ['traceroute'],
      text: "Internetdagi `example.com` ga paket qaysi yo'l bilan boradi? Birinchi sakrash (hop) kim?",
      hint: '`traceroute example.com` — 1-qator: sizning gateway\'ingiz. Har router — bitta hop.',
      solution: ['traceroute example.com'],
      check: ({ line, output }) => runs(line, 'traceroute') && output.includes('192.168.1.1'),
    },
    {
      id: 'challenge-printer',
      challenge: true,
      text: "Yakuniy topshiriq: yangi printerga qo'lda `192.168.1.200/25` yozib qo'yishgan va u ba'zi kompyuterlarni \"ko'rmayapti\". Printer o'zini qaysi tarmoqda deb hisoblaydi? O'sha tarmoq manzilini `printer.txt` ga yozing. (Sizning .37 manzilingiz u tarmoqqa kiradimi?)",
      hint: '`ipcalc 192.168.1.200/25` → Network 192.168.1.128/25: printer faqat .129–.254 ni o\'z tarmog\'i deb biladi, .37 esa unga "begona". To\'g\'ri niqob — /24.',
      solution: ['ipcalc 192.168.1.200/25', `echo ${PRINTER_NET} > printer.txt`],
      check: ({ state }) => answer(state, 'printer.txt').replace(/\/25$/, '') === PRINTER_NET,
    },
  ],
};

/* ── 2. OSI, TCP, UDP and ports ────────────────────────────────────────── */

const CLIENT = '10.10.10.2';
const WEB = '10.10.10.20';
const SCANNER = '10.10.10.66';
const GW = '10.10.10.1';
const SCAN_PORTS: [number, boolean][] = [
  [21, false],
  [22, true],
  [23, false],
  [80, true],
  [443, false],
  [3306, false],
];

function tcpCapture(): string {
  const c = new Capture();
  const ua = 'curl/8.5.0';
  c.arp(at(10, 0, 0.1), GW, CLIENT, '52:54:00:12:35:00');
  c.dns(at(10, 0, 0.2), CLIENT, GW, 'srv.lab', [WEB]);
  c.tcp(at(10, 0, 0.3), CLIENT, 51514, WEB, 80, [{ c: httpGet('srv.lab', '/', ua), s: httpResponse(200, 'OK', '<h1>srv.lab</h1>') }]);
  c.ping(at(10, 0, 2), CLIENT, GW, 2);
  let t = at(10, 1, 0);
  for (const [port, open] of SCAN_PORTS) {
    c.probe(t, SCANNER, 40000 + port, WEB, port, open);
    t += 0.01;
  }
  c.dns(at(10, 1, 5), CLIENT, GW, 'yoq.lab', 'NXDOMAIN');
  return c.build();
}

const TCP_PCAP = tcpCapture();
const TCP_FRAMES: Frame[] = dissect(decodeCapture(TCP_PCAP)!);
const flag = (f: Frame, k: string) => (f.fields.get(k) ?? [])[0] === 1;
const SYN_ONLY = TCP_FRAMES.filter((f) => flag(f, 'tcp.flags.syn') && !flag(f, 'tcp.flags.ack')).length;
const RESETS = TCP_FRAMES.filter((f) => flag(f, 'tcp.flags.reset')).length;
const UDP_COUNT = TCP_FRAMES.filter((f) => f.fields.has('udp')).length;
const OPEN_SCANNED = SCAN_PORTS.filter(([, o]) => o).map(([p]) => p);

const SERVICES = [
  'ftp\t\t21/tcp',
  'ssh\t\t22/tcp\t\t\t\t# SSH Remote Login Protocol',
  'telnet\t\t23/tcp',
  'smtp\t\t25/tcp\t\tmail',
  'domain\t\t53/tcp\t\t\t\t# Domain Name Server',
  'domain\t\t53/udp',
  'http\t\t80/tcp\t\twww\t\t# WorldWideWeb HTTP',
  'kerberos\t88/tcp\t\tkerberos5 krb5 kerberos-sec',
  'pop3\t\t110/tcp\t\tpop-3',
  'imap2\t\t143/tcp\t\timap',
  'snmp\t\t161/udp',
  'ldap\t\t389/tcp',
  'https\t\t443/tcp',
  'microsoft-ds\t445/tcp',
  'ms-sql-s\t1433/tcp',
  'mysql\t\t3306/tcp',
  'ms-wbt-server\t3389/tcp',
  'postgresql\t5432/tcp\tpostgres',
];

export const ntTcp: Lab = {
  id: 'tr02-tcp-udp',
  title: 'OSI, TCP, UDP va portlar',
  summary: "Inkapsulyatsiya va qatlamlar (frame.protocols), three-way handshake, TCP bayroqlari (SYN, ACK, FIN, RST), UDP, port diapazonlari, open/closed/filtered holatlar, mashhur portlar va /etc/services.",
  minutes: 45,
  level: 2,
  intro:
    "```\nOSI                TCP/IP          misol                vosita\n7 Application  ┐\n6 Presentation ├─  Application     HTTP, DNS, SSH        Burp, curl\n5 Session      ┘\n4 Transport    ──  Transport       TCP, UDP, portlar     nmap\n3 Network      ──  Internet        IP, ICMP              ping, traceroute\n2 Data link    ┐\n1 Physical     ┘─  Link            Ethernet, MAC, ARP    Wireshark (hammasini)\n```\n\n" +
    "`trafik.pcap` — o'quv tarmog'idan yozib olingan trafik: oddiy veb so'rov, DNS, ping va kimdir (10.10.10.66) qilgan port skaneri. TCP ulanish uch qadamda ochiladi:\n\n" +
    "```\nmijoz ── SYN ──────▶ server     \"ulanaylikmi?\"\nmijoz ◀── SYN,ACK ── server     \"ha, tayyorman\"\nmijoz ── ACK ──────▶ server     \"boshladik\"\n```",
  shell: () => ({
    host: 'kali',
    net: {
      hosts: [
        {
          ip: WEB,
          names: ['srv.lab', 'www.lab'],
          ports: { 22: 'OpenSSH 9.6p1 Debian', 80: 'nginx 1.24.0' },
          filtered: [3389],
          udp: { 53: 'dnsmasq 2.89' },
          web: { '/': '<h1>srv.lab</h1>' },
        },
      ],
    },
    fs: { home: { talaba: { 'trafik.pcap': TCP_PCAP } }, etc: { services: SERVICES.join('\n') + '\n' }, tmp: dir({}, 0o1777, 'root') },
  }),
  tasks: [
    {
      id: 'capinfos',
      teach: ['capinfos'],
      text: "Yozuvda nechta paket bor va u qancha vaqtni qamraydi?",
      hint: '`capinfos trafik.pcap`',
      solution: ['capinfos trafik.pcap'],
      check: ({ line, output }) => runs(line, 'capinfos') && output.includes(`Number of packets:   ${TCP_FRAMES.length}`),
    },
    {
      id: 'layers',
      text: "Inkapsulyatsiya: HTTP so'rovi qaysi qatlamlarga \"o'ralgan\"? Birinchi HTTP so'rov paketining protokollar zanjirini chiqaring.",
      hint: "`tshark -r trafik.pcap -Y http.request -T fields -e frame.protocols` → `eth:ethertype:ip:tcp:http`: Ethernet ichida IP, uning ichida TCP, uning ichida HTTP.",
      solution: ['tshark -r trafik.pcap -Y http.request -T fields -e frame.protocols'],
      check: ({ line, output }) => runs(line, 'tshark') && /eth:.*ip:tcp:http/.test(output),
    },
    {
      id: 'addresses',
      text: "Har qatlamning o'z manzili bor: shu paketning MAC (2-qatlam), IP (3-qatlam) va port (4-qatlam) manzillarini chiqaring.",
      hint: '`tshark -r trafik.pcap -Y http.request -T fields -e eth.src -e ip.src -e tcp.srcport -e tcp.dstport`',
      solution: ['tshark -r trafik.pcap -Y http.request -T fields -e eth.src -e ip.src -e tcp.srcport -e tcp.dstport'],
      check: ({ line, output }) => line.includes('eth.src') && output.includes(CLIENT) && output.includes('51514'),
    },
    {
      id: 'handshake',
      teach: ['tcpdump'],
      text: "Veb so'rovning TCP ulanishini `tcpdump` bilan ko'ring: three-way handshake'ning uch paketini toping.",
      hint: "`tcpdump -nn -r trafik.pcap 'port 80 and host 10.10.10.2'` — `Flags [S]` (SYN), `[S.]` (SYN-ACK; nuqta — ACK), `[.]` (ACK).",
      solution: ["tcpdump -nn -r trafik.pcap 'port 80 and host 10.10.10.2'"],
      check: ({ line, output }) => runs(line, 'tcpdump') && output.includes('Flags [S]') && output.includes('Flags [S.]'),
    },
    {
      id: 'syn-count',
      text: "Nechta paket ulanish **boshlashga urinish** (SYN, ACK'siz)? Faqat sonini chiqaring.",
      hint: "`tshark -r trafik.pcap -Y 'tcp.flags.syn == 1 && tcp.flags.ack == 0' | wc -l` — bitta oddiy ulanish va skanerning har bir porti.",
      solution: ["tshark -r trafik.pcap -Y 'tcp.flags.syn == 1 && tcp.flags.ack == 0' | wc -l"],
      check: ({ line, output }) => line.includes('tcp.flags.syn') && output.trim() === String(SYN_ONLY),
    },
    {
      id: 'rst',
      text: "RST (reset) — \"bu yerda hech kim yo'q\" yoki ulanishni keskin uzish. Yozuvda nechta RST paketi bor?",
      hint: "`tshark -r trafik.pcap -Y 'tcp.flags.reset == 1' | wc -l` — yopiq portlar SYN'ga RST,ACK bilan javob beradi; skaner ochiq portda o'zi RST yuboradi.",
      solution: ["tshark -r trafik.pcap -Y 'tcp.flags.reset == 1' | wc -l"],
      check: ({ line, output }) => line.includes('reset') && output.trim() === String(RESETS),
    },
    {
      id: 'fin',
      text: "Normal yopilish FIN bilan bo'ladi. Veb so'rovdan keyin ulanishni kim birinchi yopdi?",
      hint: "`tshark -r trafik.pcap -Y 'tcp.flags.fin == 1' -T fields -e ip.src -e ip.dst` — birinchi qator: mijoz (10.10.10.2).",
      solution: ["tshark -r trafik.pcap -Y 'tcp.flags.fin == 1' -T fields -e ip.src -e ip.dst"],
      check: ({ line, output }) => line.includes('tcp.flags.fin') && (output.split('\n')[0] ?? '').startsWith(CLIENT),
    },
    {
      id: 'udp',
      text: "UDP — handshake'siz, \"yubordim-u unutdim\". Yozuvdagi UDP paketlar sonini toping. Ular qaysi protokolga tegishli?",
      hint: "`tshark -r trafik.pcap -Y udp` — hammasi DNS (53-port). `| wc -l` bilan sanang.",
      solution: ['tshark -r trafik.pcap -Y udp | wc -l'],
      check: ({ line, output }) => line.includes('udp') && output.trim() === String(UDP_COUNT),
    },
    {
      id: 'scan-open',
      text: "Skaner (10.10.10.66) qaysi portlarni ochiq deb bildi? Server SYN-ACK bilan javob bergan portlarni takrorlarsiz chiqaring.",
      hint: "`tshark -r trafik.pcap -Y 'ip.dst == 10.10.10.66 && tcp.flags.syn == 1 && tcp.flags.ack == 1' -T fields -e tcp.srcport | sort -un`",
      solution: ["tshark -r trafik.pcap -Y 'ip.dst == 10.10.10.66 && tcp.flags.syn == 1 && tcp.flags.ack == 1' -T fields -e tcp.srcport | sort -un"],
      check: ({ output }) => lines(output).join(',') === OPEN_SCANNED.join(','),
    },
    {
      id: 'ephemeral',
      text: "Mijozning manba porti (51514) qaysi diapazonda? Port diapazonlari: 0–1023 well-known, 1024–49151 registered, 49152–65535 dynamic (ephemeral). Javobni `diapazon.txt` ga bitta so'z bilan yozing: `wellknown`, `registered` yoki `dynamic`.",
      hint: '51514 ≥ 49152 → `echo dynamic > diapazon.txt`. Mijoz har ulanish uchun vaqtinchalik port oladi; server porti (80) — doimiy.',
      solution: ['echo dynamic > diapazon.txt'],
      check: ({ state }) => answer(state, 'diapazon.txt') === 'dynamic',
    },
    {
      id: 'nmap-states',
      teach: ['nmap', 'nmap -p PORTLAR'],
      text: "Endi o'zingiz tekshiring (o'quv serveri, ruxsat bor): `srv.lab` ning 22, 23, 80 va 3389 portlari qanday holatda?",
      hint: '`nmap -p 22,23,80,3389 srv.lab` — open (xizmat bor), closed (host javob beradi, xizmat yo\'q), filtered (firewall jim tashlab yuboradi).',
      solution: ['nmap -p 22,23,80,3389 srv.lab'],
      check: ({ line, output }) => runs(line, 'nmap') && output.includes('3389/tcp  filtered') && output.includes('23/tcp    closed'),
    },
    {
      id: 'nmap-udp',
      teach: ['nmap -sU'],
      text: "UDP portlarni alohida skanerlash kerak. `srv.lab` ning 53 va 161 UDP portlarini tekshiring.",
      hint: '`sudo nmap -sU -p 53,161 srv.lab` — UDP skaneri sekin va ishonchsizroq: javob kelmasa, port "open|filtered" bo\'lishi mumkin.',
      solution: ['sudo nmap -sU -p 53,161 srv.lab'],
      check: ({ line, output }) => runs(line, 'nmap', '-sU') && output.includes('53/udp    open'),
    },
    {
      id: 'services',
      text: "Mashhur portlar ro'yxati tizimda bor. 3389-port qaysi xizmatniki?",
      hint: '`grep -w 3389 /etc/services` → `ms-wbt-server` — RDP (Windows masofaviy ish stoli).',
      solution: ['grep -w 3389 /etc/services'],
      check: ({ line, output }) => line.includes('/etc/services') && output.includes('ms-wbt-server'),
    },
    {
      id: 'challenge-ports',
      challenge: true,
      text: "Yakuniy topshiriq: quyidagi xizmatlarning standart portlarini `/etc/services` dan topib, `portlar.txt` ga `xizmat port` ko'rinishida (har biri alohida qatorda) yozing: `ssh`, `mysql`, `ldap`, `microsoft-ds`.",
      hint: "`grep -wE '^(ssh|mysql|ldap|microsoft-ds)' /etc/services | awk '{print $1, $2}' | cut -d/ -f1 > portlar.txt`",
      solution: ["grep -wE '^(ssh|mysql|ldap|microsoft-ds)' /etc/services | awk '{print $1, $2}' | cut -d/ -f1 > portlar.txt"],
      check: ({ state }) => {
        const got = lines(fileAt(state, `${HOME}/portlar.txt`) ?? '').map((l) => l.trim().replace(/\s+/g, ' '));
        return ['ssh 22', 'mysql 3306', 'ldap 389', 'microsoft-ds 445'].every((x) => got.includes(x));
      },
    },
  ],
};

/* ── 3. DNS ────────────────────────────────────────────────────────────── */

const ZONE = 'qaydnoma.lab';
const SOA = `ns1.${ZONE}. hostmaster.${ZONE}. 2026111801 3600 900 604800 300`;
const ZONE_RECORDS = [
  `${ZONE}.\t3600\tIN\tSOA\t${SOA}`,
  `${ZONE}.\t3600\tIN\tNS\tns1.${ZONE}.`,
  `${ZONE}.\t3600\tIN\tNS\tns2.${ZONE}.`,
  `${ZONE}.\t3600\tIN\tA\t10.10.10.60`,
  `${ZONE}.\t3600\tIN\tMX\t10 mail.${ZONE}.`,
  `${ZONE}.\t3600\tIN\tTXT\t"v=spf1 mx -all"`,
  `api.${ZONE}.\t3600\tIN\tA\t10.10.10.61`,
  `blog.${ZONE}.\t3600\tIN\tCNAME\t${ZONE}.`,
  `dev.${ZONE}.\t3600\tIN\tA\t10.10.10.77`,
  `jenkins-old.${ZONE}.\t3600\tIN\tA\t10.10.10.78`,
  `mail.${ZONE}.\t3600\tIN\tA\t10.10.10.65`,
  `ns1.${ZONE}.\t3600\tIN\tA\t10.10.10.53`,
  `ns2.${ZONE}.\t3600\tIN\tA\t10.10.10.54`,
  `vpn.${ZONE}.\t3600\tIN\tA\t10.10.10.79`,
];
const ZONE_NAMES = [...new Set(ZONE_RECORDS.map((r) => r.split('\t')[0]!.replace(/\.$/, '')).filter((n) => n !== ZONE))].sort();
const WORDLIST = ['www', 'api', 'mail', 'dev', 'test', 'vpn', 'admin', 'blog', 'staging', 'ftp'];
const FOUND_BY_LIST = WORDLIST.filter((w) => ZONE_NAMES.includes(`${w}.${ZONE}`)).map((w) => `${w}.${ZONE}`);

const DNS_HOSTS: NetHost[] = [
  { ip: '10.10.10.60', names: [ZONE], ports: { 80: 'nginx 1.24.0', 443: 'nginx 1.24.0' }, aaaa: ['2001:db8:10::60'], mx: [`10 mail.${ZONE}.`], txt: ['"v=spf1 mx -all"', '"google-site-verification=SOXTA-lab-token"'], ns: [`ns1.${ZONE}.`, `ns2.${ZONE}.`], soa: SOA },
  { ip: '10.10.10.60', names: [`blog.${ZONE}`], cname: ZONE },
  { ip: '10.10.10.61', names: [`api.${ZONE}`], ports: { 443: 'nginx 1.24.0' } },
  { ip: '10.10.10.65', names: [`mail.${ZONE}`], ports: { 25: 'Postfix smtpd' } },
  { ip: '10.10.10.77', names: [`dev.${ZONE}`], ports: { 8080: 'Jetty 9.4' } },
  { ip: '10.10.10.78', names: [`jenkins-old.${ZONE}`], ports: { 8080: 'Jetty 9.4' } },
  { ip: '10.10.10.79', names: [`vpn.${ZONE}`], ports: { 443: 'OpenVPN' } },
  { ip: '10.10.10.53', names: [`ns1.${ZONE}`], ports: { 53: 'ISC BIND 9.18.28' }, zone: { name: ZONE, axfr: true, records: ZONE_RECORDS }, recursion: false },
  { ip: '10.10.10.54', names: [`ns2.${ZONE}`], ports: { 53: 'ISC BIND 9.18.28' }, zone: { name: ZONE, axfr: false, records: ZONE_RECORDS }, recursion: false },
];

function dnsCapture(): string {
  const c = new Capture();
  const pc = '10.10.10.31';
  c.dns(at(11, 0, 0.1), pc, GW, `www.${ZONE}`, 'NXDOMAIN');
  c.dns(at(11, 0, 1), pc, GW, ZONE, ['10.10.10.60']);
  // DNS tunnelling: data hidden in long, random-looking subdomains of one domain, many queries in a row.
  const chunks = ['dXNlcm5hbWU9ZC5rYXJpbW92YQ', 'cGFzc3dvcmQ9U09YVEEtTGFi', 'aG9zdD1XUy1CVVgtMDE0', 'ZW5kLW9mLWRhdGE'];
  chunks.forEach((ch, i) => c.dns(at(11, 0, 10 + i * 2), pc, GW, `${ch}.t.example-cdn.net`, 'NXDOMAIN', 'TXT'));
  return c.build();
}
const DNS_PCAP = dnsCapture();
const DNS_FRAMES = dissect(decodeCapture(DNS_PCAP)!);
const TUNNEL_QUERIES = DNS_FRAMES.filter((f) => f.fields.get('dns.flags.response')?.[0] === 0 && String(f.fields.get('dns.qry.name')?.[0] ?? '').endsWith('.t.example-cdn.net')).length;

export const ntDns: Lab = {
  id: 'tr03-dns',
  title: 'DNS: yozuvlar, so\'rov yo\'li, AXFR va subdomenlar',
  summary: "DNS so'rov yo'li (+trace: root → TLD → authoritative), A, AAAA, CNAME, MX, TXT, NS, PTR, SOA yozuvlari, dig/nslookup/host, @server, zone transfer (AXFR) xatosi, ro'yxat bilan subdomen qidirish va trafikdagi DNS tunneling belgilari.",
  minutes: 50,
  level: 2,
  intro:
    "DNS — internetning telefon kitobi: nomni IP manzilga aylantiradi. Bu labda o'quv kompaniyasi **qaydnoma.lab** ning DNS'ini auditor ko'zi bilan tekshirasiz (ruxsat bor; nom serverlari ns1 va ns2).\n\n" +
    "```\nsiz ─▶ resolver (10.10.10.1) ─▶ root (.) ─▶ TLD (.lab) ─▶ ns1.qaydnoma.lab ─▶ javob\n        kesh bilan                \"lab kim?\"   \"qaydnoma kim?\"  authoritative\n```\n\n" +
    "| Yozuv | Ma'nosi |\n|---|---|\n| A / AAAA | IPv4 / IPv6 manzil |\n| CNAME | taxallus: boshqa nomga yo'naltiradi |\n| MX | pochta serveri |\n| TXT | matn: SPF, domen tasdiqlash tokenlari |\n| NS | zonaning nom serverlari |\n| SOA | zona boshlig'i: asosiy NS, admin, seriya raqami |\n| PTR | teskari: IP → nom |",
  shell: () => ({
    host: 'kali',
    net: { hosts: DNS_HOSTS },
    fs: { home: { talaba: { 'sozlar.txt': WORDLIST.join('\n') + '\n', 'dns.pcap': DNS_PCAP } }, tmp: dir({}, 0o1777, 'root') },
  }),
  tasks: [
    {
      id: 'trace',
      teach: ['dig', 'dig +trace'],
      text: "So'rov qanday yo'l bosishini ko'ring: `qaydnoma.lab` uchun DNS zanjirini kuzating.",
      hint: "`dig +trace qaydnoma.lab` — avval ildiz (.) serverlari, keyin .lab TLD serveri, keyin domenning o'z NS'lari (ns1, ns2) va nihoyat javob.",
      solution: ['dig +trace qaydnoma.lab'],
      check: ({ line, output }) => line.includes('+trace') && output.includes('root-servers.net') && output.includes(`ns1.${ZONE}.`),
    },
    {
      id: 'a',
      text: "Domenning IPv4 manzilini (A yozuvi) to'liq javob bilan oling. Javob bo'limi qaysi?",
      hint: '`dig qaydnoma.lab` → `;; ANSWER SECTION:` — `qaydnoma.lab. 300 IN A 10.10.10.60` (300 — TTL, soniyalarda keshda turadi).',
      solution: [`dig ${ZONE}`],
      check: ({ line, output }) => runs(line, 'dig') && output.includes('ANSWER SECTION') && output.includes('10.10.10.60'),
    },
    {
      id: 'aaaa',
      teach: ['dig A / AAAA / CNAME / SOA'],
      text: "IPv6 manzil (AAAA) ham bormi? Faqat qiymatni chiqaring.",
      hint: '`dig +short AAAA qaydnoma.lab`',
      solution: [`dig +short AAAA ${ZONE}`],
      check: ({ output }) => output.trim() === '2001:db8:10::60',
    },
    {
      id: 'cname',
      text: "`blog.qaydnoma.lab` o'z serverimi yoki taxallusmi?",
      hint: '`dig blog.qaydnoma.lab` → avval CNAME qatori (`blog → qaydnoma.lab.`), keyin asosiy nomning A yozuvi.',
      solution: [`dig blog.${ZONE}`],
      check: ({ line, output }) => line.includes('blog') && output.includes(`CNAME\t${ZONE}.`),
    },
    {
      id: 'mx-txt',
      teach: ['dig MX / TXT / NS'],
      text: "Pochta qaysi serverga keladi va TXT yozuvlarida nima bor? Ikkalasini ko'ring.",
      hint: '`dig MX qaydnoma.lab` va `dig TXT qaydnoma.lab` — SPF (`v=spf1 mx -all`) va tasdiqlash tokeni: TXT ko\'pincha qaysi tashqi xizmatlar ishlatilishini ham ochib beradi.',
      solution: [`dig MX ${ZONE}`, `dig TXT ${ZONE}`],
      check: ({ line, output }) => /TXT/i.test(line) && output.includes('v=spf1'),
    },
    {
      id: 'ns-soa',
      text: "Zonaning nom serverlari kim va asosiy NS hamda admin pochtasi qaysi (SOA)?",
      hint: '`dig NS qaydnoma.lab` va `dig SOA qaydnoma.lab` — SOA: asosiy NS, `hostmaster.qaydnoma.lab.` (admin pochtasi, birinchi nuqta — @), seriya raqami.',
      solution: [`dig NS ${ZONE}`, `dig SOA ${ZONE}`],
      check: ({ line, output }) => /SOA/i.test(line) && output.includes(`hostmaster.${ZONE}.`),
    },
    {
      id: 'ptr',
      teach: ['dig -x IP'],
      text: "Teskari so'rov: `10.10.10.65` manzili qaysi nomga tegishli?",
      hint: '`dig -x 10.10.10.65` (yoki `host 10.10.10.65`) — PTR yozuvi.',
      solution: ['dig -x 10.10.10.65'],
      check: ({ output }) => output.includes(`mail.${ZONE}`),
    },
    {
      id: 'tools',
      teach: ['nslookup', 'host'],
      text: "Xuddi shu ma'lumotni boshqa vositalar bilan oling: `nslookup` bilan MX, `host` bilan `api` subdomeni.",
      hint: '`nslookup -type=MX qaydnoma.lab`, keyin `host api.qaydnoma.lab`.',
      solution: [`nslookup -type=MX ${ZONE}`, `host api.${ZONE}`],
      check: ({ line, output }) => runs(line, 'host') && output.includes('has address 10.10.10.61'),
    },
    {
      id: 'at-server',
      teach: ['dig @SERVER'],
      text: "So'rovni to'g'ridan-to'g'ri domenning nom serveriga yuboring. Keyin xuddi shu serverdan begona domenni (`example.com`) so'rang — nima bo'ladi?",
      hint: '`dig @ns1.qaydnoma.lab qaydnoma.lab` → `flags: qr aa` (aa — authoritative javob). `dig @ns1.qaydnoma.lab example.com` → REFUSED: server boshqalar uchun rekursiv resolver emas — bu to\'g\'ri sozlama.',
      solution: [`dig @ns1.${ZONE} ${ZONE}`, `dig @ns1.${ZONE} example.com`],
      check: ({ line, output }) => line.includes('@') && output.includes('status: REFUSED'),
    },
    {
      id: 'axfr-ns2',
      teach: ['dig axfr'],
      text: "Zone transfer (AXFR) — zonani butunlay so'rash. U faqat ikkilamchi serverlarga ruxsat etilishi kerak. Avval `ns2` dan so'rang.",
      hint: '`dig axfr @ns2.qaydnoma.lab qaydnoma.lab` → `Transfer failed.` — to\'g\'ri sozlangan.',
      solution: [`dig axfr @ns2.${ZONE} ${ZONE}`],
      check: ({ line, output }) => line.includes('ns2') && output.includes('Transfer failed'),
    },
    {
      id: 'axfr-ns1',
      text: "Endi `ns1` dan so'rang. Natija nimani anglatadi?",
      hint: "`dig axfr @ns1.qaydnoma.lab qaydnoma.lab` — butun zona chiqdi, ichki nomlar ham (dev, jenkins-old, vpn). Bu — topilma: ns1 da `allow-transfer` faqat ns2 bilan cheklanishi kerak.",
      solution: [`dig axfr @ns1.${ZONE} ${ZONE}`],
      check: ({ line, output }) => line.includes('ns1') && output.includes(`jenkins-old.${ZONE}.`) && output.includes('XFR size'),
    },
    {
      id: 'zone-names',
      text: "Transfer natijasidan barcha subdomen nomlarini (takrorlarsiz, alifbo tartibida) `zona.txt` ga ajrating.",
      hint: `\`dig axfr @ns1.${ZONE} ${ZONE} | grep -v '^;' | awk '{print $1}' | sed 's/\\.$//' | grep -v '^${ZONE}$' | sort -u > zona.txt\``,
      solution: [`dig axfr @ns1.${ZONE} ${ZONE} | grep -v '^;' | awk '{print $1}' | sed 's/\\.$//' | grep -v '^${ZONE}$' | sort -u > zona.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/zona.txt`) ?? '').join(',') === ZONE_NAMES.join(','),
    },
    {
      id: 'brute',
      text: "AXFR yopiq bo'lsa, subdomenlar ro'yxat (wordlist) bilan qidiriladi. `sozlar.txt` dagi har so'z uchun `SO'Z.qaydnoma.lab` ni tekshirib, mavjudlarini chiqaradigan sikl yozing.",
      hint: `\`for s in $(cat sozlar.txt); do host $s.${ZONE} > /dev/null 2>&1 && echo $s.${ZONE}; done\` — \`host\` nom topilmasa xato kodi qaytaradi. Faqat ruxsat berilgan domen uchun!`,
      solution: [`for s in $(cat sozlar.txt); do host $s.${ZONE} > /dev/null 2>&1 && echo $s.${ZONE}; done`],
      check: ({ line, output }) => line.includes('for ') && lines(output).filter((l) => !l.startsWith('Host ')).join(',') === FOUND_BY_LIST.join(','),
    },
    {
      id: 'tunnel',
      teach: ['tshark'],
      text: "Himoya tomoni: `dns.pcap` da bitta kompyuter g'alati so'rovlar yuborgan. Barcha so'ralgan nomlarni chiqaring — nimasi shubhali?",
      hint: "`tshark -r dns.pcap -Y 'dns.flags.response == 0' -T fields -e dns.qry.name` — bitta domenning uzun, tasodifiy ko'rinadigan subdomenlari ketma-ket: bu **DNS tunneling** belgisi (ma'lumot nom ichida chiqib ketadi).",
      solution: ["tshark -r dns.pcap -Y 'dns.flags.response == 0' -T fields -e dns.qry.name"],
      check: ({ line, output }) => line.includes('dns.qry.name') && output.includes('.t.example-cdn.net'),
    },
    {
      id: 'challenge-tunnel',
      challenge: true,
      text: "Yakuniy topshiriq: tunnel domeni (`t.example-cdn.net`) ga nechta so'rov yuborilgan? Sonini `tunnel.txt` ga yozing, keyin birinchi so'rovdagi subdomen qismini Base64 sifatida ochib ko'ring (ichida nima chiqib ketgan?).",
      hint: "`tshark -r dns.pcap -Y 'dns.flags.response == 0' -T fields -e dns.qry.name | grep -c 't.example-cdn.net' > tunnel.txt`; ochish: `echo dXNlcm5hbWU9ZC5rYXJpbW92YQ== | base64 -d` (oxiriga = qo'shib to'ldiring).",
      solution: ["tshark -r dns.pcap -Y 'dns.flags.response == 0' -T fields -e dns.qry.name | grep -c 't.example-cdn.net' > tunnel.txt"],
      check: ({ state }) => answer(state, 'tunnel.txt') === String(TUNNEL_QUERIES),
    },
  ],
};
