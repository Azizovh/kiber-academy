import { BASE_TIME, dir, file, fileWith } from '../../engine/terminal/fs';
import type { HttpRequest, NetHost, WebPage } from '../../engine/terminal/net';
import { md5Hex } from '../../engine/terminal/hashes';
import { sha256Hex } from '../../engine/terminal/text';
import type { Lab } from '../types';
import { fileAt, modeAt, nodeAt } from './helpers';
import { edit } from './run';
import { HOME, runs } from './linuxPlanA';

/* The training centre's Linux module, lessons 13–17 (see linuxPlanA.ts). */

const ELF = '\u007fELF\u0002\u0001\u0001\u0000\u0000\u0000';
const lines = (text: string) => text.replace(/\n$/, '').split('\n');

/* ── 13. Network commands ──────────────────────────────────────────────── */

const QAYD_HOSTS: NetHost[] = [
  {
    ip: '203.0.113.20',
    names: ['qaydnoma.example.com', 'www.qaydnoma.example.com'],
    ports: { 80: 'nginx 1.24.0', 443: 'nginx 1.24.0' },
    web: { '/': '<html><head><title>Qaydnoma</title></head><body>Qaydnoma</body></html>' },
    mx: ['10 mail.qaydnoma.example.com.'],
    txt: ['"v=spf1 mx -all"'],
    ns: ['ns1.example.net.', 'ns2.example.net.'],
  },
  { ip: '203.0.113.21', names: ['api.qaydnoma.example.com'], ports: { 443: 'nginx 1.24.0' }, ping: false },
  { ip: '203.0.113.25', names: ['mail.qaydnoma.example.com'], ports: { 25: 'Postfix smtpd' } },
];

export const lxNetwork: Lab = {
  id: 'lx13-tarmoq',
  title: '13-dars: tarmoq buyruqlari',
  summary: "ip a va ip r, ping (va javob bermaydigan host), ss -tulpn va netstat -tulpn, dig (A, +short, MX, TXT, -x), nslookup, host — o'z serveringiz va domeningiz razvedkasi.",
  minutes: 40,
  level: 2,
  intro:
    "Tarmoq bosqichidan eslaysiz: IP manzil, port, DNS. Endi ularni terminaldan ko'ramiz — avval **o'z mashinangiz** (manzil, marshrut, ochiq portlar), keyin **domeningiz** DNS yozuvlari.\n\n" +
    "Bu labdagi barcha manzillar o'quv tarmog'i va hujjatlashtirish diapazonlari (10.10.10.x, 203.0.113.x). Tarmoq vositalarini faqat o'z laboratoriyangizda yoki yozma ruxsat bilan ishlating.",
  shell: () => ({
    host: 'qaydnoma-web01',
    net: { ip: '10.10.10.15/24', hosts: QAYD_HOSTS },
    fs: { home: { talaba: {} }, tmp: dir({}, 0o1777, 'root') },
    system: {
      procs: [
        { pid: 612, ppid: 1, user: 'root', cmd: '/usr/sbin/sshd -D' },
        { pid: 820, ppid: 1, user: 'root', cmd: 'nginx: master process /usr/sbin/nginx' },
        { pid: 901, ppid: 1, user: 'postgres', cmd: '/usr/lib/postgresql/16/bin/postgres' },
        { pid: 940, ppid: 1, user: 'redis', cmd: '/usr/bin/redis-server 0.0.0.0:6379' },
      ],
      sockets: [
        { proto: 'tcp', local: '0.0.0.0:22', pid: 612 },
        { proto: 'tcp', local: '0.0.0.0:80', pid: 820 },
        { proto: 'tcp', local: '127.0.0.1:5432', pid: 901 },
        { proto: 'tcp', local: '0.0.0.0:6379', pid: 940 },
        { proto: 'udp', local: '0.0.0.0:68', pid: 1 },
      ],
    },
  }),
  tasks: [
    {
      id: 'ip-a',
      teach: ['ip', 'ip a'],
      text: "Serveringizning IP manzili va tarmoq interfeyslarini ko'ring.",
      hint: '`ip a` — `lo` (127.0.0.1, o\'z-o\'ziga) va `eth0` (haqiqiy tarmoq). `/24` — tarmoq niqobi.',
      solution: ['ip a'],
      check: ({ line, output }) => runs(line, 'ip') && output.includes('inet 10.10.10.15/24'),
    },
    {
      id: 'ip-r',
      teach: ['ip r'],
      text: "Boshqa tarmoqlarga trafik qaysi shlyuz (gateway) orqali chiqadi?",
      hint: '`ip r` — `default via 10.10.10.1`: router manzili.',
      solution: ['ip r'],
      check: ({ line, output }) => runs(line, 'ip') && output.includes('default via 10.10.10.1'),
    },
    {
      id: 'ping',
      teach: ['ping', 'ping -c N'],
      text: "Shlyuzga 4 ta paket yuborib, aloqani tekshiring.",
      hint: '`ping -c 4 10.10.10.1` — `-c` siz Linux ping to\'xtamaydi (Ctrl+C).',
      solution: ['ping -c 4 10.10.10.1'],
      check: ({ line, output }) => runs(line, 'ping', '-c') && output.includes('4 packets transmitted'),
    },
    {
      id: 'ping-blocked',
      text: "`api.qaydnoma.example.com` ga ping yuboring. Javob yo'q — demak server o'chiqmi?",
      hint: "`ping -c 2 api.qaydnoma.example.com` → 100% packet loss. Lekin firewall ICMP'ni to'sgan bo'lishi mumkin: keyingi topshiriqlarda portini tekshiramiz. Ping javob bermasligi — host yo'q degani emas.",
      solution: ['ping -c 2 api.qaydnoma.example.com'],
      check: ({ line, output }) => runs(line, 'ping') && line.includes('api.') && output.includes('100% packet loss'),
    },
    {
      id: 'ss',
      teach: ['ss', 'ss -t', 'ss -u', 'ss -l', 'ss -p', 'ss -n'],
      text: "Serveringizda qaysi portlar tinglanmoqda va ularni qaysi dastur ochgan?",
      hint: "`sudo ss -tulpn` — t: TCP, u: UDP, l: tinglayotganlar, p: jarayon (root kerak), n: raqamlar (nom emas).",
      solution: ['sudo ss -tulpn'],
      check: ({ line, output }) => runs(line, 'ss', '-l') && output.includes(':6379') && output.includes(':5432'),
    },
    {
      id: 'exposed',
      text: "`127.0.0.1:5432` — faqat shu mashinadan; `0.0.0.0` — barcha interfeyslardan. Qaysi ma'lumotlar bazasi xizmati hammaga ochiq turibdi? Uning portini `javob.txt` ga yozing.",
      hint: "Redis `0.0.0.0:6379` da — u odatda faqat lokal bo'lishi kerak. `echo 6379 > javob.txt`.",
      solution: ['echo 6379 > javob.txt'],
      check: ({ state }) => (fileAt(state, `${HOME}/javob.txt`) ?? '').trim() === '6379',
    },
    {
      id: 'netstat',
      teach: ['netstat'],
      text: "Eski serverlarda `ss` o'rniga `netstat` uchraydi. Xuddi shu ma'lumotni u bilan oling.",
      hint: '`sudo netstat -tulpn` (net-tools paketi).',
      solution: ['sudo netstat -tulpn'],
      check: ({ line, output }) => runs(line, 'netstat') && output.includes('LISTEN'),
    },
    {
      id: 'dig',
      teach: ['dig'],
      text: "`qaydnoma.example.com` qaysi IP manzilda? `dig` bilan to'liq javobni ko'ring.",
      hint: '`dig qaydnoma.example.com` — ANSWER SECTION ga qarang: A yozuvi.',
      solution: ['dig qaydnoma.example.com'],
      check: ({ line, output }) => runs(line, 'dig') && output.includes('ANSWER SECTION') && output.includes('203.0.113.20'),
    },
    {
      id: 'dig-short',
      teach: ['dig +short'],
      text: "Faqat IP manzilni chiqaring — skriptlar uchun qulay.",
      hint: '`dig +short qaydnoma.example.com`',
      solution: ['dig +short qaydnoma.example.com'],
      check: ({ line, output }) => line.includes('+short') && output.trim() === '203.0.113.20',
    },
    {
      id: 'dig-mx',
      teach: ['dig MX / TXT / NS'],
      text: "Domenning pochtasini qaysi server qabul qiladi?",
      hint: '`dig MX qaydnoma.example.com` — raqam (10) ustuvorlik: kichigi birinchi.',
      solution: ['dig MX qaydnoma.example.com'],
      check: ({ line, output }) => /MX/i.test(line) && output.includes('mail.qaydnoma.example.com'),
    },
    {
      id: 'dig-txt',
      text: "TXT yozuvlarida SPF siyosati bor — domen nomidan kim xat yubora oladi?",
      hint: '`dig TXT qaydnoma.example.com` → `v=spf1 mx -all`: faqat MX serverlari, boshqalar rad etiladi.',
      solution: ['dig TXT qaydnoma.example.com'],
      check: ({ line, output }) => /TXT/i.test(line) && output.includes('v=spf1'),
    },
    {
      id: 'dig-x',
      teach: ['dig -x IP'],
      text: "Teskari so'rov: `203.0.113.20` manziliga qaysi nom biriktirilgan?",
      hint: '`dig -x 203.0.113.20` — PTR yozuvi.',
      solution: ['dig -x 203.0.113.20'],
      check: ({ line, output }) => runs(line, 'dig', '-x') && output.includes('qaydnoma.example.com'),
    },
    {
      id: 'nslookup',
      teach: ['nslookup'],
      text: "Windows'da ham bor `nslookup` bilan pochta serverining IP manzilini toping.",
      hint: '`nslookup mail.qaydnoma.example.com`',
      solution: ['nslookup mail.qaydnoma.example.com'],
      check: ({ line, output }) => runs(line, 'nslookup') && output.includes('203.0.113.25'),
    },
    {
      id: 'host',
      teach: ['host'],
      text: "Eng qisqa vosita — `host`. U bilan `www.qaydnoma.example.com` ni tekshiring.",
      hint: '`host www.qaydnoma.example.com` → "has address".',
      solution: ['host www.qaydnoma.example.com'],
      check: ({ line, output }) => runs(line, 'host') && output.includes('has address 203.0.113.20'),
    },
    {
      id: 'challenge-api',
      challenge: true,
      text: "Yakuniy topshiriq: `api.qaydnoma.example.com` ping'ga javob bermadi. Uning IP manzilini aniqlang va 443-port ochiqligini `nc` bilan tekshiring. IP manzilni `api-ip.txt` ga yozing.",
      hint: '`dig +short api.qaydnoma.example.com`, `nc -zv 203.0.113.21 443`, keyin `echo IP > api-ip.txt`.',
      solution: ['dig +short api.qaydnoma.example.com', 'nc -zv 203.0.113.21 443', 'echo 203.0.113.21 > api-ip.txt'],
      check: ({ state, lines: ls }) => (fileAt(state, `${HOME}/api-ip.txt`) ?? '').trim() === '203.0.113.21' && ls.some((l) => runs(l, 'nc', '-z') && l.includes('443')),
    },
  ],
};

/* ── 14. File transfer, servers and curl ───────────────────────────────── */

const LAB_USER = 'talaba';
const LAB_PASS = 'lab123';

const APP_HOST: NetHost = {
  ip: '10.10.10.40',
  names: ['app.lab'],
  ports: { 22: 'OpenSSH 9.6p1 Debian', 80: 'nginx 1.24.0' },
  web: {
    '/': { headers: { 'Content-Type': 'text/html; charset=utf-8' }, body: '<!doctype html>\n<html><head><title>Qaydnoma (o\'quv)</title></head><body><a href="/login">Kirish</a></body></html>' },
    '/eski': { status: 301, headers: { Location: 'http://app.lab/yangi' }, body: '' },
    '/yangi': "Sahifa yangi manzilga ko'chdi.",
    '/api/holat': (req: HttpRequest): WebPage => {
      if (req.method === 'OPTIONS') return { status: 204, headers: { Allow: 'GET, POST, OPTIONS' }, body: '' };
      if ((req.headers.accept ?? '').includes('application/json')) return { headers: { 'Content-Type': 'application/json' }, body: '{"holat":"ishlayapti","versiya":"2.3.1"}' };
      return { body: '<p>Holat: ishlayapti</p>' };
    },
    '/login': (req: HttpRequest): WebPage => {
      if (req.method !== 'POST') return { body: '<form method="post">user, parol</form>' };
      const form = Object.fromEntries(req.body.split('&').map((kv) => kv.split('=') as [string, string]));
      if (form.user === LAB_USER && form.parol === LAB_PASS) return { headers: { 'Set-Cookie': 'sessiya=q7w8e9r0; HttpOnly' }, body: 'Xush kelibsiz, talaba!' };
      return { status: 401, body: "Login yoki parol noto'g'ri" };
    },
    '/profil': (req: HttpRequest): WebPage => (req.cookies.sessiya === 'q7w8e9r0' ? { body: 'Profil: talaba · rol: muharrir' } : { status: 302, headers: { Location: 'http://app.lab/login' }, body: '' }),
    '/fayllar/qollanma.txt': "Qaydnoma qo'llanmasi\n1. Kirish\n2. Qayd yaratish\n",
  },
};

const FILES_HOST: NetHost = {
  ip: '10.10.10.50',
  names: ['files.lab'],
  ports: { 22: 'OpenSSH 9.6p1 Debian' },
  files: { '/srv/ulashish/hisobot-2026.pdf': '%PDF-1.7\nQaydnoma yillik hisobot\n' },
};

const REPORT14 = 'Hisobot: 2026-11-18\nZaxira: muvaffaqiyatli\n';

export const lxTransfer: Lab = {
  id: 'lx14-uzatish',
  title: '14-dars: fayl uzatish, serverlar va curl',
  summary: "curl (GET, -o, -I, -L, -H, -X, -d, -c/-b cookie), wget, python3 -m http.server, nc bilan ulanish va fayl uzatish, reverse shell'ni aniqlash, scp, tar/gzip/zip/unzip/7z.",
  minutes: 60,
  level: 2,
  intro:
    "Pentest va administratsiyada fayllar doim bir mashinadan boshqasiga ko'chadi: skriptlar, hisobotlar, dalillar, zaxiralar. Bu labda o'quv tarmog'idagi `app.lab` (veb-ilova) va `files.lab` (fayl serveri) bilan ishlaysiz.\n\n" +
    "```\nsiz (10.10.10.2) ──curl/wget──▶ app.lab:80     veb\n               ──scp──────────▶ files.lab:22   SSH orqali\n               ◀─────────────── python3 -m http.server 8000  (siz tarqatasiz)\n               nc -l 9001 ◀── nc            xom TCP\n```\n\n" +
    "**Reverse shell** haqida: hujumchi nishonga ulanmaydi — nishondagi dastur o'zi hujumchiga ulanib, unga shell beradi (chiquvchi ulanishni firewall ko'pincha to'smaydi). Himoyachi uni **jarayonlar daraxtida** va ulanishlarda ko'radi — buni shu labda mashq qilasiz. Hujumning o'zi — qonuniy platformalarda.",
  shell: () => ({
    host: 'kali',
    net: { ip: '10.10.10.2/24', hosts: [APP_HOST, FILES_HOST] },
    fs: {
      home: {
        talaba: {
          'hisobot.txt': REPORT14,
          'katta.log': 'log qatori\n'.repeat(500),
          loyiha: { 'app.py': 'print("Qaydnoma")\n', 'requirements.txt': 'flask\n', static: { 'style.css': 'body{}\n' } },
          ulashish: { 'skript.sh': '#!/bin/bash\necho "tekshiruv"\n', 'qollanma.md': '# Qo\'llanma\n' },
        },
      },
      tmp: dir({ '.x': dir({ connect: file(ELF, 0o755, 'www-data') }, 0o755, 'www-data') }, 0o1777, 'root'),
    },
    system: {
      procs: [
        { pid: 1, ppid: 0, user: 'root', cmd: '/sbin/init' },
        { pid: 612, ppid: 1, user: 'root', cmd: '/usr/sbin/sshd -D' },
        { pid: 1405, ppid: 612, user: 'talaba', cmd: '-bash' },
        { pid: 3301, ppid: 1, user: 'www-data', cmd: '/tmp/.x/connect 203.0.113.45 4444' },
        { pid: 3302, ppid: 3301, user: 'www-data', cmd: '/bin/bash -i' },
      ],
      sockets: [{ proto: 'tcp', local: '0.0.0.0:22', pid: 612 }],
    },
  }),
  tasks: [
    {
      id: 'curl-get',
      teach: ['curl'],
      text: "`app.lab` bosh sahifasini oddiy GET so'rovi bilan oling.",
      hint: '`curl http://app.lab/` — javobning tanasi (HTML) chiqadi.',
      solution: ['curl http://app.lab/'],
      check: ({ line, output }) => runs(line, 'curl') && output.includes('<title>Qaydnoma'),
    },
    {
      id: 'curl-I',
      teach: ['curl -I'],
      text: "Faqat javob sarlavhalarini oling: qaysi server dasturi ishlayapti?",
      hint: '`curl -I http://app.lab/` → `Server: nginx/1.24.0`.',
      solution: ['curl -I http://app.lab/'],
      check: ({ line, output }) => runs(line, 'curl', '-I') && output.includes('Server: nginx'),
    },
    {
      id: 'curl-L',
      teach: ['curl -L'],
      text: "`/eski` sahifasi boshqa joyga yo'naltiradi. Yo'naltirishga ergashib, yakuniy sahifani oling.",
      hint: '`curl -L http://app.lab/eski` (usiz faqat 301 va bo\'sh tana; `-i` bilan Location sarlavhasini ko\'rasiz).',
      solution: ['curl -L http://app.lab/eski'],
      check: ({ line, output }) => runs(line, 'curl', '-L') && output.includes("ko'chdi"),
    },
    {
      id: 'curl-o',
      teach: ['curl -o FAYL'],
      text: "Bosh sahifani `sahifa.html` fayliga saqlang.",
      hint: '`curl -o sahifa.html http://app.lab/`',
      solution: ['curl -o sahifa.html http://app.lab/'],
      check: ({ state }) => (fileAt(state, `${HOME}/sahifa.html`) ?? '').includes('<title>'),
    },
    {
      id: 'curl-H',
      teach: ['curl -H SARLAVHA'],
      text: "`/api/holat` oddiy so'rovga HTML qaytaradi. `Accept: application/json` sarlavhasini yuborib, JSON oling.",
      hint: "`curl -H 'Accept: application/json' http://app.lab/api/holat`",
      solution: ["curl -H 'Accept: application/json' http://app.lab/api/holat"],
      check: ({ line, output }) => runs(line, 'curl', '-H') && output.startsWith('{"holat"'),
    },
    {
      id: 'curl-X',
      teach: ['curl -X METOD'],
      text: "Endpoint qaysi HTTP metodlarini qabul qiladi? `OPTIONS` so'rovini yuboring va sarlavhalarni ko'ring.",
      hint: '`curl -i -X OPTIONS http://app.lab/api/holat` → `Allow: GET, POST, OPTIONS`.',
      solution: ['curl -i -X OPTIONS http://app.lab/api/holat'],
      check: ({ line, output }) => runs(line, 'curl', '-X') && output.includes('Allow: GET, POST, OPTIONS'),
    },
    {
      id: 'curl-d',
      teach: ["curl -d MA'LUMOT"],
      text: `Login formasiga POST bilan kiring: o'quv akkaunti \`user=${LAB_USER}\`, \`parol=${LAB_PASS}\`.`,
      hint: `\`curl -d 'user=${LAB_USER}&parol=${LAB_PASS}' http://app.lab/login\` — \`-d\` bo'lsa, metod avtomatik POST.`,
      solution: [`curl -d 'user=${LAB_USER}&parol=${LAB_PASS}' http://app.lab/login`],
      check: ({ line, output }) => runs(line, 'curl', '-d') && output.includes('Xush kelibsiz'),
    },
    {
      id: 'curl-c',
      teach: ['curl -c FAYL'],
      text: "Server kirgandan keyin sessiya cookie'sini beradi. Uni `cookies.txt` ga saqlang.",
      hint: `\`curl -c cookies.txt -d 'user=${LAB_USER}&parol=${LAB_PASS}' http://app.lab/login\`, keyin \`cat cookies.txt\` — \`#HttpOnly_\` belgisi: brauzerda JavaScript bu cookie'ni o'qiy olmaydi.`,
      solution: [`curl -c cookies.txt -d 'user=${LAB_USER}&parol=${LAB_PASS}' http://app.lab/login`],
      check: ({ state }) => (fileAt(state, `${HOME}/cookies.txt`) ?? '').includes('sessiya\tq7w8e9r0'),
    },
    {
      id: 'curl-b',
      teach: ['curl -b COOKIE'],
      text: "Saqlangan cookie bilan himoyalangan `/profil` sahifasini oching.",
      hint: '`curl -b cookies.txt http://app.lab/profil` (cookie\'siz 302 — login sahifasiga qaytaradi).',
      solution: ['curl -b cookies.txt http://app.lab/profil'],
      check: ({ line, output }) => runs(line, 'curl', '-b') && output.includes('Profil: talaba'),
    },
    {
      id: 'wget',
      teach: ['wget'],
      text: "Qo'llanma faylini `wget` bilan yuklab oling.",
      hint: '`wget http://app.lab/fayllar/qollanma.txt` — fayl nomi URL dan olinadi.',
      solution: ['wget http://app.lab/fayllar/qollanma.txt'],
      check: ({ state }) => (fileAt(state, `${HOME}/qollanma.txt`) ?? '').includes("qo'llanmasi"),
    },
    {
      id: 'http-server',
      teach: ['python3 -m http.server'],
      text: "Endi o'zingiz tarqating: `ulashish` katalogiga o'tib, uni 8000-portda veb-server qilib fonda ishga tushiring.",
      hint: '`cd ulashish`, keyin `python3 -m http.server 8000 &`. Ruxsatsiz ochilgan bunday server — ma\'lumot sizishi manbai: ishingiz tugashi bilan o\'chiring.',
      solution: ['cd ulashish', 'python3 -m http.server 8000 &'],
      check: ({ state }) => state.servers?.http[8000]?.dir === `${HOME}/ulashish`,
    },
    {
      id: 'http-fetch',
      text: "Boshqa mashina bo'lib ko'ring: `/tmp/qabul` katalogini yarating va serverdan `skript.sh` ni o'sha yerga yuklab oling.",
      hint: '`mkdir /tmp/qabul && cd /tmp/qabul && wget http://localhost:8000/skript.sh`. Server logini `fg` ko\'rsatadi.',
      solution: ['mkdir /tmp/qabul', 'cd /tmp/qabul', 'wget http://localhost:8000/skript.sh'],
      check: ({ state }) => (fileAt(state, '/tmp/qabul/skript.sh') ?? '').includes('tekshiruv'),
    },
    {
      id: 'http-stop',
      text: "Ish tugadi — serverni to'xtating.",
      hint: '`jobs` bilan raqamini ko\'ring, keyin `kill %1`.',
      solution: ['cd ~', 'kill %1'],
      check: ({ state, lines: ls }) => !state.servers?.http[8000] && ls.some((l) => /^kill\b/.test(l)),
    },
    {
      id: 'nc-banner',
      teach: ['nc'],
      text: "`nc` — \"tarmoq uchun cat\". `app.lab` ning 22-portiga ulanib, xizmat o'zini qanday tanishtirishini (banner) ko'ring.",
      hint: '`nc app.lab 22` → `SSH-2.0-OpenSSH_9.6p1_Debian`.',
      solution: ['nc app.lab 22'],
      check: ({ line, output }) => runs(line, 'nc') && output.includes('SSH-2.0-OpenSSH'),
    },
    {
      id: 'nc-listen',
      teach: ['nc -l', 'nc -p PORT'],
      text: "nc bilan fayl uzatish. Avval qabul qiluvchi tomonni tayyorlang: 9001-portda tinglovchini fonda ishga tushiring, kelgan ma'lumot `qabul.txt` ga yozilsin.",
      hint: '`nc -lvnp 9001 > qabul.txt &` — l: tinglash, v: batafsil, n: DNS siz, p: port.',
      solution: ['nc -lvnp 9001 > qabul.txt &'],
      check: ({ state }) => !!state.servers?.nc[9001],
    },
    {
      id: 'nc-send',
      teach: ['nc < FAYL'],
      text: "Endi yuboruvchi tomon: `hisobot.txt` ni 127.0.0.1:9001 ga yuboring va `qabul.txt` ni tekshiring.",
      hint: '`nc 127.0.0.1 9001 < hisobot.txt`, keyin `cat qabul.txt`. Diqqat: nc shifrlamaydi — maxfiy fayllar uchun scp.',
      solution: ['nc 127.0.0.1 9001 < hisobot.txt', 'cat qabul.txt'],
      check: ({ state }) => fileAt(state, `${HOME}/qabul.txt`) === REPORT14,
    },
    {
      id: 'revshell-detect',
      teach: ['ps -ef'],
      text: "Himoyachi ko'zi bilan: bu mashinada reverse shell ishlayapti. `ps -ef` bilan ota-jarayoni sshd emas, noma'lum tarmoq dasturi bo'lgan interaktiv `bash -i` ni toping.",
      hint: "`ps -ef` — PPID ustuni: 3302 (`/bin/bash -i`) ning otasi 3301 — `/tmp/.x/connect 203.0.113.45 4444`. Veb-server foydalanuvchisi nomidan, /tmp dan, tashqi IP'ga — uchta qizil bayroq.",
      solution: ['ps -ef'],
      check: ({ line, output }) => runs(line, 'ps', '-ef') && output.includes('/bin/bash -i') && output.includes('203.0.113.45 4444'),
    },
    {
      id: 'revshell-kill',
      text: "Ulanishni uzing: ota-jarayonni to'xtating (bola jarayon ham ketadi). Haqiqiy insidentda avval dalillar saqlanadi.",
      hint: '`sudo kill 3301`',
      solution: ['sudo kill 3301'],
      check: ({ state }) => !state.system.procs.some((p) => p.pid === 3301 || p.pid === 3302),
    },
    {
      id: 'scp-get',
      teach: ['scp'],
      text: "`files.lab` dagi `/srv/ulashish/hisobot-2026.pdf` ni SSH orqali (shifrlangan) joriy katalogga yuklab oling.",
      hint: '`scp talaba@files.lab:/srv/ulashish/hisobot-2026.pdf .` — `foydalanuvchi@host:yo\'l` manba, `.` manzil.',
      solution: ['scp talaba@files.lab:/srv/ulashish/hisobot-2026.pdf .'],
      check: ({ state }) => (fileAt(state, `${HOME}/hisobot-2026.pdf`) ?? '').startsWith('%PDF'),
    },
    {
      id: 'tar-c',
      teach: ['tar', 'tar -c', 'tar -z', 'tar -f'],
      text: "`loyiha` katalogini siqilgan arxivga joylang: `loyiha.tar.gz`.",
      hint: '`tar -czvf loyiha.tar.gz loyiha` — c: yaratish, z: gzip, v: ro\'yxat, f: fayl nomi (oxirida, nomdan oldin).',
      solution: ['tar -czvf loyiha.tar.gz loyiha'],
      check: ({ state }) => nodeAt(state, `${HOME}/loyiha.tar.gz`)?.type === 'file',
    },
    {
      id: 'tar-t',
      teach: ['tar -t'],
      text: "Arxivni ochmasdan ichidagilarni ko'ring.",
      hint: '`tar -tzvf loyiha.tar.gz` — notanish arxivni ochishdan oldin doim shunday tekshiring.',
      solution: ['tar -tzvf loyiha.tar.gz'],
      check: ({ line, output }) => runs(line, 'tar', '-t') && output.includes('loyiha/app.py'),
    },
    {
      id: 'scp-put',
      teach: ['scp -r'],
      text: "Arxivni `files.lab` dagi `/srv/ulashish/` ga yuklang.",
      hint: '`scp loyiha.tar.gz talaba@files.lab:/srv/ulashish/` — katalog yuborish uchun `scp -r`.',
      solution: ['scp loyiha.tar.gz talaba@files.lab:/srv/ulashish/'],
      check: ({ state }) => Object.keys(state.net.hosts.find((h) => h.ip === '10.10.10.50')?.files ?? {}).includes('/srv/ulashish/loyiha.tar.gz'),
    },
    {
      id: 'tar-x',
      teach: ['tar -x', 'tar -C'],
      text: "Arxivni `/tmp/tiklash` katalogiga oching (katalogni avval yarating).",
      hint: '`mkdir /tmp/tiklash && tar -xzf loyiha.tar.gz -C /tmp/tiklash`',
      solution: ['mkdir /tmp/tiklash', 'tar -xzf loyiha.tar.gz -C /tmp/tiklash'],
      check: ({ state }) => fileAt(state, '/tmp/tiklash/loyiha/app.py') === 'print("Qaydnoma")\n',
    },
    {
      id: 'gzip',
      teach: ['gzip', 'gzip -k'],
      text: "Katta log faylini siqing, asl nusxasi ham qolsin.",
      hint: '`gzip -k katta.log` → `katta.log.gz`. `-k` siz asl fayl o\'chadi. Ochish: `gunzip`.',
      solution: ['gzip -k katta.log'],
      check: ({ state }) => nodeAt(state, `${HOME}/katta.log.gz`) !== null && nodeAt(state, `${HOME}/katta.log`) !== null,
    },
    {
      id: 'zip',
      teach: ['zip', 'zip -r', 'unzip', 'unzip -d'],
      text: "Windows foydalanuvchisi uchun `loyiha` ni zip qiling, keyin uni `/tmp/zipdan` ga ochib tekshiring.",
      hint: '`zip -r loyiha.zip loyiha`, keyin `unzip loyiha.zip -d /tmp/zipdan`.',
      solution: ['zip -r loyiha.zip loyiha', 'unzip loyiha.zip -d /tmp/zipdan'],
      check: ({ state }) => fileAt(state, '/tmp/zipdan/loyiha/requirements.txt') === 'flask\n',
    },
    {
      id: '7z',
      teach: ['7z', '7z a', '7z l'],
      text: "Eng kuchli siqish — 7z. `loyiha.7z` arxivini yarating va ro'yxatini ko'ring.",
      hint: '`7z a loyiha.7z loyiha`, keyin `7z l loyiha.7z`.',
      solution: ['7z a loyiha.7z loyiha', '7z l loyiha.7z'],
      check: ({ line, output }) => line.startsWith('7z l') && output.includes('app.py'),
    },
    {
      id: 'challenge-transfer',
      challenge: true,
      text: "Yakuniy topshiriq (uzatish stsenariysi): `loyiha` ni `tar.gz` qilib, **nc orqali** 9002-portdagi tinglovchiga yuboring. Qabul qilingan arxivni `/tmp/olindi` ga oching — `app.py` u yerda bo'lishi kerak.",
      hint: '`nc -lvnp 9002 > olindi.tar.gz &`, `tar -czf l.tgz loyiha`, `nc 127.0.0.1 9002 < l.tgz`, `mkdir /tmp/olindi`, `tar -xzf olindi.tar.gz -C /tmp/olindi`.',
      solution: ['nc -lvnp 9002 > olindi.tar.gz &', 'tar -czf l.tgz loyiha', 'nc 127.0.0.1 9002 < l.tgz', 'mkdir /tmp/olindi', 'tar -xzf olindi.tar.gz -C /tmp/olindi'],
      check: ({ state, lines: ls }) => fileAt(state, '/tmp/olindi/loyiha/app.py') === 'print("Qaydnoma")\n' && ls.some((l) => /^nc\s+127\.0\.0\.1\s+9002/.test(l)),
    },
  ],
};

/* ── 15. Encoding and hashes ───────────────────────────────────────────── */

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const hex = (s: string) => [...new TextEncoder().encode(s)].map((b) => b.toString(16).padStart(2, '0')).join('');
const BASIC_USER = 'operator:Lab-2026';
const SECRET15 = 'Kodlash shifrlash emas!';
/** JWT payload padded with spaces so its Base64 has no '=' and no URL-unsafe characters: `base64 -d` then reads it as is. */
const JWT_PAYLOAD = (() => {
  for (let pad = 0; pad < 12; pad++) {
    const json = `{"sub":"malika","role":"admin","iat":1795082400${' '.repeat(pad)}}`;
    const enc = b64(json);
    if (!/[=+/]/.test(enc)) return json;
  }
  throw new Error('no clean JWT payload');
})();
const JWT_HEADER = (() => {
  for (let pad = 0; pad < 12; pad++) {
    const json = `{"alg":"HS256","typ":"JWT"${' '.repeat(pad)}}`;
    if (!/[=+/]/.test(b64(json))) return json;
  }
  throw new Error('no clean JWT header');
})();
const JWT = `${b64(JWT_HEADER)}.${b64(JWT_PAYLOAD)}.SOXTAimzoLabUchun`;
const DOC15 = "Qaydnoma — shartnoma loyihasi, 3-versiya\n";
const ISO15 = 'Qaydnoma o\'rnatish fayli v2.3.1\n';
const TAMPERED15 = 'Qaydnoma agent v1.0 (o\'zgartirilgan)\n';
const FLAG15 = 'FLAG{qavatma-qavat-kodlash}';
const LAYERED15 = b64(hex(FLAG15));

export const lxEncoding: Lab = {
  id: 'lx15-kodlash',
  title: '15-dars: kodlash va hash',
  summary: "Kodlash ≠ shifrlash ≠ hash; base64 va base64 -d, Basic auth, URL encoding, JWT dekodlash, md5sum, sha256sum va -c bilan yaxlitlik, xxd va xxd -r -p, openssl dgst/base64/rand.",
  minutes: 45,
  level: 2,
  intro:
    "| | Maqsad | Qaytariladimi? | Kalit |\n|---|---|---|---|\n| **Kodlash** (Base64, hex, URL) | ma'lumotni boshqa formatda uzatish | ha, har kim | yo'q |\n| **Shifrlash** (AES, RSA) | sir saqlash | ha, faqat kalit bilan | bor |\n| **Hash** (SHA-256, MD5) | yaxlitlik, parol saqlash | yo'q | yo'q |\n\n" +
    "Veb-pentestda eng ko'p uchraydigan xato: Base64'ni himoya deb o'ylash. Bu labda kodlangan ma'lumotlarni ochasiz va fayllar yaxlitligini tekshirasiz.",
  shell: () => ({
    host: 'kali',
    fs: {
      home: {
        talaba: {
          'kodlangan.txt': b64(SECRET15) + '\n',
          'sorov.txt': `GET /admin HTTP/1.1\nHost: app.lab\nAuthorization: Basic ${b64(BASIC_USER)}\n`,
          'access.log': '203.0.113.45 - - [18/Nov/2026:10:12:00 +0000] "GET /download?file=..%2F..%2F..%2Fetc%2Fpasswd HTTP/1.1" 400 0\n',
          'token.txt': JWT + '\n',
          'shartnoma.txt': DOC15,
          yuklamalar: { 'qaydnoma-2.3.1.iso': ISO15, 'agent-1.0.bin': TAMPERED15, SHA256SUMS: `${sha256Hex(ISO15)}  qaydnoma-2.3.1.iso\n${sha256Hex("Qaydnoma agent v1.0\n")}  agent-1.0.bin\n` },
          'hujjat.dat': '%PDF-1.7\n%âãÏÓ\n',
          'hex.txt': hex('salom dunyo') + '\n',
          'qavat.txt': LAYERED15 + '\n',
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'b64-encode',
      teach: ['base64', 'echo -n'],
      text: "`admin:lab123` matnini Base64 ga kodlang. `echo -n` ishlating — oxirgi yangi qator ham kodlanib ketmasin.",
      hint: "`echo -n 'admin:lab123' | base64`",
      solution: ["echo -n 'admin:lab123' | base64"],
      check: ({ line, output }) => line.includes('base64') && output.trim() === b64('admin:lab123'),
    },
    {
      id: 'b64-decode',
      teach: ['base64 -d'],
      text: "`kodlangan.txt` dagi matnni oching.",
      hint: '`base64 -d kodlangan.txt` — kalit kerak bo\'lmadi. Demak bu himoya emas.',
      solution: ['base64 -d kodlangan.txt'],
      check: ({ line, output }) => runs(line, 'base64', '-d') && output.includes(SECRET15),
    },
    {
      id: 'basic-auth',
      text: "Tutib olingan HTTP so'rovida (`sorov.txt`) `Authorization: Basic` sarlavhasi bor. Login va parolni oching.",
      hint: "`grep Authorization sorov.txt | cut -d' ' -f3 | base64 -d` — Basic auth = `login:parol` ning Base64'i. HTTPS'siz uni har kim o'qiydi.",
      solution: ["grep Authorization sorov.txt | cut -d' ' -f3 | base64 -d"],
      check: ({ output }) => output.includes(BASIC_USER),
    },
    {
      id: 'url-decode',
      text: "`access.log` da URL-kodlangan so'rov bor: `%2F` — `/` belgisi. Uni `sed` bilan ochib, hujumchi qaysi faylni so'raganini ko'ring.",
      hint: "`grep download access.log | sed 's|%2F|/|g'` → `../../../etc/passwd` — path traversal urinishi (javob 400: server rad etgan).",
      solution: ["grep download access.log | sed 's|%2F|/|g'"],
      check: ({ line, output }) => line.includes('sed') && output.includes('../../../etc/passwd'),
    },
    {
      id: 'jwt',
      text: "`token.txt` dagi JWT uch qismdan iborat: `header.payload.imzo`. O'rtadagi qismni (payload) oching: foydalanuvchi va roli kim?",
      hint: "`cut -d. -f2 token.txt | base64 -d` — JWT shifrlanmagan, faqat imzolangan: ichidagini har kim o'qiydi, lekin imzosiz o'zgartirib bo'lmaydi.",
      solution: ['cut -d. -f2 token.txt | base64 -d'],
      check: ({ output }) => output.includes('"role":"admin"') && output.includes('"sub":"malika"'),
    },
    {
      id: 'md5',
      teach: ['md5sum'],
      text: "`shartnoma.txt` ning MD5 hashini hisoblang.",
      hint: '`md5sum shartnoma.txt` — 32 ta hex belgi. MD5 eskirgan (to\'qnashuvlar topilgan): faqat tez taqqoslash uchun.',
      solution: ['md5sum shartnoma.txt'],
      check: ({ output }) => output.startsWith(md5Hex(DOC15)),
    },
    {
      id: 'sha256',
      teach: ['sha256sum'],
      text: "Endi SHA-256 hashini hisoblang.",
      hint: '`sha256sum shartnoma.txt` — 64 ta hex belgi. Bitta harf o\'zgarsa ham butunlay boshqa hash chiqadi.',
      solution: ['sha256sum shartnoma.txt'],
      check: ({ output }) => output.startsWith(sha256Hex(DOC15)),
    },
    {
      id: 'sha256-c',
      teach: ['sha256sum -c'],
      text: "Yuklab olingan fayllarni rasmiy `SHA256SUMS` ro'yxati bilan tekshiring. Qaysi biri o'zgartirilgan?",
      hint: '`cd yuklamalar && sha256sum -c SHA256SUMS` — `OK` yoki `FAILED`.',
      solution: ['cd yuklamalar', 'sha256sum -c SHA256SUMS'],
      check: ({ output }) => output.includes('agent-1.0.bin: FAILED') && output.includes('qaydnoma-2.3.1.iso: OK'),
    },
    {
      id: 'xxd',
      teach: ['xxd'],
      text: "`hujjat.dat` — kengaytmasi hech narsa demaydi. Uning birinchi baytlarini hex ko'rinishda ko'ring.",
      hint: "`xxd ~/hujjat.dat | head -n 1` — `2550 4446` = `%PDF`: bu PDF fayl imzosi (magic bytes).",
      solution: ['xxd ~/hujjat.dat | head -n 1'],
      check: ({ line, output }) => line.includes('xxd') && output.includes('2550 4446'),
    },
    {
      id: 'xxd-r',
      teach: ['xxd -r -p', 'xxd -p'],
      text: "`hex.txt` da hex ko'rinishidagi matn bor. Uni oddiy matnga qaytaring.",
      hint: '`xxd -r -p ~/hex.txt` — `-p` oddiy hex, `-r` teskari.',
      solution: ['xxd -r -p ~/hex.txt'],
      check: ({ output }) => output.includes('salom dunyo'),
    },
    {
      id: 'openssl-dgst',
      teach: ['openssl', 'openssl dgst -sha256'],
      text: "`openssl` — kriptografiyaning \"shveytsar pichog'i\". U bilan `shartnoma.txt` ning SHA-256 hashini hisoblang va sha256sum natijasi bilan solishtiring.",
      hint: '`openssl dgst -sha256 ~/shartnoma.txt`',
      solution: ['openssl dgst -sha256 ~/shartnoma.txt'],
      check: ({ line, output }) => line.startsWith('openssl') && output.includes(sha256Hex(DOC15)),
    },
    {
      id: 'openssl-b64',
      teach: ['openssl base64 [-d]'],
      text: "openssl Base64 ham qila oladi: `kodlangan.txt` ni u bilan oching.",
      hint: '`openssl base64 -d -in ~/kodlangan.txt` (yoki `cat ~/kodlangan.txt | openssl base64 -d`).',
      solution: ['cat ~/kodlangan.txt | openssl base64 -d'],
      check: ({ line, output }) => line.includes('openssl') && output.includes(SECRET15),
    },
    {
      id: 'openssl-rand',
      teach: ['openssl rand -hex N'],
      text: "Sessiya kaliti yoki parol uchun 16 baytli tasodifiy qiymat yarating.",
      hint: '`openssl rand -hex 16` — 32 ta hex belgi.',
      solution: ['openssl rand -hex 16'],
      check: ({ line, output }) => line.includes('rand') && /^[0-9a-f]{32}$/.test(output.trim()),
    },
    {
      id: 'challenge-layers',
      challenge: true,
      text: "Yakuniy topshiriq: `qavat.txt` dagi bayroq ikki qavat kodlangan — avval hex, keyin Base64. Uni oching.",
      hint: '`base64 -d ~/qavat.txt | xxd -r -p` — oxirgi qo\'yilgan qavat birinchi ochiladi.',
      solution: ['base64 -d ~/qavat.txt | xxd -r -p'],
      check: ({ output }) => output.includes(FLAG15),
    },
  ],
};

/* ── 16. Bash scripting ────────────────────────────────────────────────── */

const SERVERS16 = ['web01', 'db01', 'backup01'];
const AUTH16 = [
  'Failed password for root from 203.0.113.45',
  'Failed password for root from 203.0.113.45',
  'Accepted publickey for talaba from 10.10.20.31',
  'Failed password for admin from 198.51.100.23',
  'Failed password for root from 203.0.113.45',
];
const FAILS16 = Object.entries(
  AUTH16.filter((l) => l.startsWith('Failed')).reduce<Record<string, number>>((m, l) => {
    const ip = l.split(' ').pop()!;
    m[ip] = (m[ip] ?? 0) + 1;
    return m;
  }, {}),
);
const PING_HOSTS16 = [
  ['10.10.10.1', 'UP'],
  ['10.10.10.20', 'UP'],
  ['10.10.10.30', 'DOWN'],
  ['10.10.10.99', 'DOWN'],
] as const;

const S = {
  salom: '#!/bin/bash\n# Birinchi skriptim\necho "Salom, skript!"\n',
  ozgaruvchi: '#!/bin/bash\nNOM="Qaydnoma"\nSANA=$(date +%Y-%m-%d)\necho "Loyiha: $NOM, sana: $SANA"\n',
  sorov: '#!/bin/bash\nread -p "Ismingiz: " ism\necho "Xush kelibsiz, $ism!"\n',
  args: '#!/bin/bash\necho "Skript: $0"\necho "Birinchi: $1"\necho "Hammasi: $@"\necho "Argumentlar soni: $#"\n',
  port: '#!/bin/bash\nif [ "$1" -lt 1024 ]; then\n  echo "Imtiyozli port"\nelse\n  echo "Oddiy port"\nfi\n',
  sikl: '#!/bin/bash\nfor i in $(seq 1 5); do\n  echo "10.10.10.$i"\ndone\n',
  sanoq: '#!/bin/bash\nn=3\nwhile [ $n -gt 0 ]; do\n  echo "Qoldi: $n"\n  n=$((n - 1))\ndone\necho "Boshlandi!"\n',
  qatorlar: '#!/bin/bash\nwhile read -r server; do\n  echo "Tekshirilmoqda: $server"\ndone < serverlar.txt\n',
  funksiya: '#!/bin/bash\nsalomlash() {\n  echo "Salom, $1!"\n}\nsalomlash Aziz\nsalomlash Malika\n',
  recon: '#!/bin/bash\nwhile read -r h; do\n  if ping -c 1 "$h" > /dev/null; then\n    echo "$h UP"\n  else\n    echo "$h DOWN"\n  fi\ndone < hostlar.txt\n',
  tahlil:
    '#!/bin/bash\nif [ -z "$1" ]; then\n  echo "Ishlatilishi: $0 LOG_FAYL"\n  exit 1\nfi\ngrep Failed "$1" | awk \'{print $NF}\' | sort | uniq -c | while read -r soni ip; do\n  echo "$ip: $soni"\ndone\n',
};

export const lxBash: Lab = {
  id: 'lx16-bash',
  title: '16-dars: bash skript',
  summary: "Shebang va ishga tushirish, o'zgaruvchilar va $(...), read, $0 $1 $@ $#, if/else va [ ], for, while, fayldan qator-qator o'qish, funksiyalar va recon avtomatlashtirish skripti.",
  minutes: 60,
  level: 2,
  intro:
    "Skript — faylga yozilgan buyruqlar ketma-ketligi. Bir marta yozasiz — ming marta ishlatasiz. Fayllarni `nano` bilan yozing (3-dars), keyin `bash fayl.sh` yoki `chmod +x` + `./fayl.sh` bilan ishga tushiring.\n\n" +
    "```bash\n#!/bin/bash          ← shebang: qaysi dastur bajaradi\nNOM=\"Aziz\"           ← o'zgaruvchi (= atrofida bo'sh joy YO'Q)\necho \"Salom, $NOM\"   ← $ bilan qiymatini olish\n```",
  shell: () => ({
    host: 'kali',
    fs: {
      home: {
        talaba: {
          'serverlar.txt': SERVERS16.join('\n') + '\n',
          'hostlar.txt': PING_HOSTS16.map(([h]) => h).join('\n') + '\n',
          'auth.log': AUTH16.join('\n') + '\n',
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'first',
      teach: ['bash', 'nano'],
      text: "`nano salom.sh` bilan birinchi skriptingizni yozing: birinchi qatorda shebang `#!/bin/bash`, keyin `echo \"Salom, skript!\"`. Saqlab, `bash salom.sh` bilan ishga tushiring.",
      hint: `Fayl mazmuni:\n\`\`\`\n${S.salom}\`\`\`\n\`#\` bilan boshlangan qatorlar — izoh (shebangdan tashqari).`,
      solution: [edit(`${HOME}/salom.sh`, S.salom), 'nano salom.sh', 'bash salom.sh'],
      check: ({ state, line, output }) => (fileAt(state, `${HOME}/salom.sh`) ?? '').startsWith('#!/bin/bash') && line.includes('salom.sh') && output.includes('Salom, skript!'),
    },
    {
      id: 'chmod-run',
      teach: ['chmod u+x'],
      text: "Skriptni dastur kabi `./salom.sh` bilan ishga tushiring — avval bajarish huquqini bering.",
      hint: '`chmod +x salom.sh`, keyin `./salom.sh`. Shunda shebang\'dagi dastur (/bin/bash) uni bajaradi.',
      solution: ['chmod +x salom.sh', './salom.sh'],
      check: ({ state, line, output }) => ((modeAt(state, `${HOME}/salom.sh`) ?? 0) & 0o100) !== 0 && line.startsWith('./salom.sh') && output.includes('Salom, skript!'),
    },
    {
      id: 'vars',
      teach: ['date'],
      text: "`ozgaruvchi.sh`: `NOM` o'zgaruvchisiga `Qaydnoma` ni, `SANA` ga `$(date +%Y-%m-%d)` natijasini yozing va ikkalasini bitta qatorda chiqaring.",
      hint: `\`\`\`\n${S.ozgaruvchi}\`\`\`\n\`$(...)\` — buyruq natijasini o'zgaruvchiga olish.`,
      solution: [edit(`${HOME}/ozgaruvchi.sh`, S.ozgaruvchi), 'bash ozgaruvchi.sh'],
      check: ({ output }) => /^Loyiha: Qaydnoma, sana: \d{4}-\d{2}-\d{2}$/.test(output.trim()),
    },
    {
      id: 'read',
      teach: ['read', 'read -p SAVOL'],
      text: "`sorov.sh`: `read -p` bilan foydalanuvchidan ismini so'rang va salomlashing. Ishga tushirib, ismingizni yozing.",
      hint: `\`\`\`\n${S.sorov}\`\`\``,
      solution: [edit(`${HOME}/sorov.sh`, S.sorov), 'bash sorov.sh'],
      check: ({ state, line, output }) => /read\s+(-r\s+)?-p\s/.test(fileAt(state, `${HOME}/sorov.sh`) ?? '') && line.includes('sorov.sh') && output.includes('Xush kelibsiz'),
    },
    {
      id: 'args',
      text: "`args.sh`: skriptga berilgan argumentlarni chiqaring — `$1` (birinchisi), `$@` (hammasi), `$#` (soni). `bash args.sh a b c` bilan sinang.",
      hint: `\`\`\`\n${S.args}\`\`\``,
      solution: [edit(`${HOME}/args.sh`, S.args), 'bash args.sh a b c'],
      check: ({ output }) => output.includes('Birinchi: a') && output.includes('Hammasi: a b c') && output.includes('Argumentlar soni: 3'),
    },
    {
      id: 'if',
      teach: ['test', 'test -eq / -ne / -gt / -lt'],
      text: "`port.sh`: argument sifatida port raqami oladi; 1024 dan kichik bo'lsa `Imtiyozli port`, aks holda `Oddiy port` deb chiqaradi. `bash port.sh 80` bilan sinang.",
      hint: `\`\`\`\n${S.port}\`\`\`\n\`[\` va \`]\` atrofida bo'sh joy shart; sonlar uchun \`-lt\` (kichik), \`-gt\` (katta), \`-eq\` (teng).`,
      solution: [edit(`${HOME}/port.sh`, S.port), 'bash port.sh 80'],
      check: ({ state, output }) => /\bif\b[\s\S]*\belse\b[\s\S]*\bfi\b/.test(fileAt(state, `${HOME}/port.sh`) ?? '') && output.trim() === 'Imtiyozli port',
    },
    {
      id: 'for',
      teach: ['seq'],
      text: "`sikl.sh`: `for` bilan `10.10.10.1` dan `10.10.10.5` gacha manzillarni chiqaring.",
      hint: `\`\`\`\n${S.sikl}\`\`\``,
      solution: [edit(`${HOME}/sikl.sh`, S.sikl), 'bash sikl.sh'],
      check: ({ state, output }) => (fileAt(state, `${HOME}/sikl.sh`) ?? '').includes('for ') && lines(output).join(',') === [1, 2, 3, 4, 5].map((i) => `10.10.10.${i}`).join(','),
    },
    {
      id: 'while',
      text: "`sanoq.sh`: `while` bilan 3 dan 1 gacha teskari sanang, oxirida `Boshlandi!` deb chiqaring.",
      hint: `\`\`\`\n${S.sanoq}\`\`\`\n\`$((...))\` — arifmetika.`,
      solution: [edit(`${HOME}/sanoq.sh`, S.sanoq), 'bash sanoq.sh'],
      check: ({ state, output }) => (fileAt(state, `${HOME}/sanoq.sh`) ?? '').includes('while ') && output.trim() === 'Qoldi: 3\nQoldi: 2\nQoldi: 1\nBoshlandi!',
    },
    {
      id: 'read-file',
      teach: ['read -r'],
      text: "`qatorlar.sh`: `serverlar.txt` ni qator-qator o'qib, har biri uchun `Tekshirilmoqda: NOM` deb chiqaring.",
      hint: `\`\`\`\n${S.qatorlar}\`\`\`\n\`done < fayl\` — butun sikl stdin'ini fayldan oladi.`,
      solution: [edit(`${HOME}/qatorlar.sh`, S.qatorlar), 'bash qatorlar.sh'],
      check: ({ output }) => lines(output).join(',') === SERVERS16.map((s) => `Tekshirilmoqda: ${s}`).join(','),
    },
    {
      id: 'function',
      text: "`funksiya.sh`: `salomlash` funksiyasini yozing (argumentini `$1` dan oladi) va uni ikki marta chaqiring: `Aziz` va `Malika` bilan.",
      hint: `\`\`\`\n${S.funksiya}\`\`\`\nFunksiya ichida \`$1\` — funksiyaning o'z argumenti.`,
      solution: [edit(`${HOME}/funksiya.sh`, S.funksiya), 'bash funksiya.sh'],
      check: ({ state, output }) => /\w+\s*\(\)\s*\{/.test(fileAt(state, `${HOME}/funksiya.sh`) ?? '') && output.includes('Salom, Aziz!') && output.includes('Salom, Malika!'),
    },
    {
      id: 'recon',
      text: "Recon avtomatlashtirish: `recon.sh` `hostlar.txt` dagi har manzilga bitta ping yuborib, `IP UP` yoki `IP DOWN` deb chiqarsin. (Faqat o'z laboratoriyangiz tarmog'ida!)",
      hint: `\`\`\`\n${S.recon}\`\`\`\n\`if BUYRUQ\` — buyruq muvaffaqiyatli tugasa (chiqish kodi 0) shart bajariladi.`,
      solution: [edit(`${HOME}/recon.sh`, S.recon), 'bash recon.sh'],
      check: ({ output }) => lines(output).join(',') === PING_HOSTS16.map(([h, s]) => `${h} ${s}`).join(','),
    },
    {
      id: 'challenge-tahlil',
      challenge: true,
      text: "Yakuniy topshiriq: `tahlil.sh` argument sifatida log faylini oladi. Argument berilmasa — `Ishlatilishi: ...` deb `exit 1`; berilsa — har IP manzil uchun muvaffaqiyatsiz urinishlar sonini `IP: SON` ko'rinishida chiqaradi. `bash tahlil.sh auth.log` bilan sinang.",
      hint: "`[ -z \"$1\" ]` — argument bo'shmi; `grep Failed \"$1\" | awk '{print $NF}' | sort | uniq -c` — sonlar; `while read -r soni ip` bilan formatlang.",
      solution: [edit(`${HOME}/tahlil.sh`, S.tahlil), 'bash tahlil.sh auth.log'],
      check: ({ state, output }) =>
        /-z\s+"?\$1"?|\$#\s+-eq\s+0/.test(fileAt(state, `${HOME}/tahlil.sh`) ?? '') && FAILS16.every(([ip, n]) => output.includes(`${ip}: ${n}`)),
    },
  ],
};

/* ── 17. Module 1 final practice ───────────────────────────────────────── */

const FINDINGS17 = ['/usr/local/bin/qaydnoma-backup', '/opt/qaydnoma/cron/tozalash.sh', '/usr/bin/python3.11', '/var/backups/config.php.bak'];

export const lxFinal: Lab = {
  id: 'lx17-yakuniy',
  title: '17-dars: 1-modul yakuniy amaliyoti',
  summary: "Metodologiya bo'yicha audit: Initial Access → Enumeration → Privilege Escalation vektorlarini topish → Post-Exploitation izlari; birlashgan enumeration shpargalkasi va topilmalar ro'yxati.",
  minutes: 60,
  level: 3,
  intro:
    "**Stsenariy.** Qaydnoma kompaniyasi ichki audit buyurtma qildi (yozma ruxsat bor). Sizga oddiy xodim akkaunti berildi — bu **Initial Access** bosqichi o'rnida. Vazifa: tizimni o'rganish (**Enumeration**), root'ga olib boradigan zaif joylarni **topish** (Privilege Escalation vektorlari) va kimdir sizdan oldin tizimda qoldirgan izlarni aniqlash (**Post-Exploitation** tahlili).\n\n" +
    "```\nInitial Access ─▶ Enumeration ─▶ Privilege Escalation ─▶ Post-Exploitation\n (kirish)          (razvedka)      (vektorlarni topish)     (izlar, dalillar)\n```\n\n" +
    "Bu labda zaifliklardan foydalanmaysiz — topasiz va hisobotga yozasiz. **Baholash:** har topilgan vektor — to'liq yo'li bilan `topilmalar.txt` da. Amaliy ekspluatatsiya mashqi — TryHackMe, HackNow kabi qonuniy platformalarda.",
  shell: () => ({
    host: 'qaydnoma-int01',
    net: { ip: '10.10.10.60/24' },
    fs: {
      home: {
        talaba: {},
        malika: dir({ '.bash_history': file('cd /var/www\nsudo systemctl restart nginx\n', 0o600, 'malika') }, 0o750, 'malika'),
      },
      etc: {
        'os-release': 'PRETTY_NAME="Ubuntu 24.04.1 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nID=ubuntu\n',
        passwd: 'root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nmysql:x:111:116:MySQL Server:/nonexistent:/bin/false\ntalaba:x:1000:1000::/home/talaba:/bin/bash\nmalika:x:1001:1001::/home/malika:/bin/bash\n',
        crontab: file('# m h dom mon dow user command\n*/10 * * * * root /opt/qaydnoma/cron/tozalash.sh\n', 0o644, 'root'),
      },
      opt: { qaydnoma: { cron: { 'tozalash.sh': file('#!/bin/bash\nfind /tmp -mtime +3 -delete\n', 0o777, 'root') } } },
      var: {
        backups: { 'config.php.bak': file("<?php\n$db_user = 'qaydnoma';\n$db_pass = 'Lab-Soxta-DB-2026';\n", 0o644, 'root', BASE_TIME - 30 * 86_400_000) },
        www: { html: dir({ 'index.php': file('<?php echo "Qaydnoma"; ?>\n', 0o644, 'www-data') }, 0o755, 'www-data') },
      },
      usr: {
        bin: { passwd: file(ELF, 0o4755, 'root'), sudo: file(ELF, 0o4755, 'root'), 'python3.11': fileWith(ELF, { mode: 0o755, owner: 'root', caps: 'cap_setuid=ep' }), ping: fileWith(ELF, { mode: 0o755, owner: 'root', caps: 'cap_net_raw=ep' }) },
        local: { bin: { 'qaydnoma-backup': file(ELF, 0o4755, 'root') } },
      },
      tmp: dir({ '.ICE-unix': dir({ '.m': file(ELF, 0o755, 'www-data') }, 0o1777, 'root') }, 0o1777, 'root'),
    },
    system: {
      procs: [
        { pid: 1, ppid: 0, user: 'root', cmd: '/sbin/init' },
        { pid: 640, ppid: 1, user: 'root', cmd: '/usr/sbin/cron -f' },
        { pid: 700, ppid: 1, user: 'mysql', cmd: '/usr/sbin/mysqld' },
        { pid: 820, ppid: 1, user: 'root', cmd: 'nginx: master process /usr/sbin/nginx' },
        { pid: 3990, ppid: 1, user: 'www-data', cmd: '/tmp/.ICE-unix/.m -o pool.example.net:3333', cpu: 96.5 },
      ],
      sockets: [
        { proto: 'tcp', local: '0.0.0.0:22', pid: 1 },
        { proto: 'tcp', local: '0.0.0.0:80', pid: 820 },
        { proto: 'tcp', local: '127.0.0.1:3306', pid: 700 },
      ],
    },
  }),
  tasks: [
    {
      id: 'who',
      text: "**Enumeration 1 — kimman?** Foydalanuvchi, UID va guruhlaringizni bitta qatorda aniqlang.",
      hint: '`whoami; id`',
      solution: ['id'],
      check: ({ line, output }) => runs(line, 'id') && output.startsWith('uid=1000(talaba)'),
    },
    {
      id: 'where',
      text: "**Enumeration 2 — qayerdaman?** Kompyuter nomi, yadro va OS versiyasi.",
      hint: '`uname -a` va `cat /etc/os-release`.',
      solution: ['uname -a', 'cat /etc/os-release'],
      check: ({ output }) => output.includes('Ubuntu 24.04'),
    },
    {
      id: 'net',
      text: "**Enumeration 3 — tarmoq.** IP manzil va faqat ichkaridan ochiq xizmatlar (127.0.0.1).",
      hint: '`ip a` va `ss -tln` — `127.0.0.1:3306` — MySQL faqat lokal.',
      solution: ['ss -tln'],
      check: ({ line, output }) => runs(line, 'ss') && output.includes('127.0.0.1:3306'),
    },
    {
      id: 'users',
      text: "**Enumeration 4 — boshqa foydalanuvchilar.** Kimlar shell bilan kira oladi?",
      hint: "`grep 'sh$' /etc/passwd`",
      solution: ["grep 'sh$' /etc/passwd"],
      check: ({ line, output }) => runs(line, 'grep') && output.includes('malika') && output.includes('root'),
    },
    {
      id: 'sudo',
      text: "**Enumeration 5 — sudo huquqlari.**",
      hint: '`sudo -l`',
      solution: ['sudo -l'],
      check: ({ line }) => /^sudo\s+-l/.test(line),
    },
    {
      id: 'suid',
      text: "**Privesc vektori 1 — SUID.** Odatiy bo'lmagan SUID dasturni toping.",
      hint: '`find / -perm -4000 -type f 2>/dev/null` — passwd va sudo odatiy.',
      solution: ['find / -perm -4000 -type f 2>/dev/null'],
      check: ({ output }) => output.includes(FINDINGS17[0]!),
    },
    {
      id: 'cron',
      text: "**Privesc vektori 2 — cron.** root ishga tushiradigan va hamma yoza oladigan skriptni toping.",
      hint: '`cat /etc/crontab`, keyin `ls -l /opt/qaydnoma/cron/tozalash.sh`.',
      solution: ['cat /etc/crontab', 'ls -l /opt/qaydnoma/cron/tozalash.sh'],
      check: ({ output }) => output.includes('-rwxrwxrwx') && output.includes('tozalash.sh'),
    },
    {
      id: 'caps',
      text: "**Privesc vektori 3 — capabilities.**",
      hint: '`getcap -r / 2>/dev/null` — `cap_setuid` berilgan interpretator.',
      solution: ['getcap -r / 2>/dev/null'],
      check: ({ output }) => output.includes('python3.11') && output.includes('cap_setuid'),
    },
    {
      id: 'creds',
      text: "**Privesc vektori 4 — ochiq qolgan maxfiy ma'lumot.** Zaxira kataloglarida hamma o'qiy oladigan sozlama nusxasini toping.",
      hint: "`find / -name '*.bak' 2>/dev/null`, keyin `cat` — ichida ma'lumotlar bazasi paroli.",
      solution: ["find / -name '*.bak' 2>/dev/null", 'cat /var/backups/config.php.bak'],
      check: ({ output }) => output.includes('Lab-Soxta-DB-2026'),
    },
    {
      id: 'post-proc',
      text: "**Post-Exploitation izlari 1.** Kimdir sizdan oldin kirgan: CPU'ni yeyayotgan begona jarayonni toping.",
      hint: '`ps aux` yoki `top -b -n 1` — /tmp ichidagi yashirin katalogdan, kripto-pul hovuziga ulanadi.',
      solution: ['ps aux'],
      check: ({ output }) => output.includes('/tmp/.ICE-unix/.m'),
    },
    {
      id: 'post-file',
      text: "**Post-Exploitation izlari 2.** Begona dastur fayli qachon paydo bo'lgan va kimga tegishli?",
      hint: '`ls -la /tmp/.ICE-unix/` yoki `stat /tmp/.ICE-unix/.m` — egasi www-data: kirish veb-ilova orqali bo\'lgan.',
      solution: ['stat /tmp/.ICE-unix/.m'],
      check: ({ line, output }) => line.includes('.ICE-unix') && output.includes('www-data'),
    },
    {
      id: 'challenge-report',
      challenge: true,
      text: "Yakuniy topshiriq (baholanadi): to'rtta privilege escalation vektorining **to'liq yo'llarini** har birini alohida qatorda `topilmalar.txt` ga yozing — SUID dastur, cron skript, capability berilgan dastur, maxfiy ma'lumotli zaxira fayl.",
      hint: "`echo /yol/1 >> topilmalar.txt` — to'rt marta. Tekshirish: `cat topilmalar.txt`.",
      solution: FINDINGS17.map((f) => `echo ${f} >> topilmalar.txt`),
      check: ({ state }) => {
        const got = lines(fileAt(state, `${HOME}/topilmalar.txt`) ?? '').map((l) => l.trim());
        return FINDINGS17.every((f) => got.includes(f));
      },
    },
  ],
};

