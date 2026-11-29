import { dir } from '../../engine/terminal/fs';
import type { NetHost } from '../../engine/terminal/net';
import type { Lab } from '../types';
import { fileAt } from './helpers';
import { HOME, runs } from './linuxPlanA';
import { searchsploit } from './osintPlan';

/*
 * The training centre's recon lessons (Kurs rejasi, m1-recon-*): active reconnaissance of the lab company's internal
 * network 10.10.40.0/24, under a written scope. Scans, fuzzing and NSE results come from the lab's own hosts; no
 * vulnerability is exploited — findings go into the recon notebook.
 */

const lines = (text: string) => text.replace(/\n$/, '').split('\n').filter(Boolean);
const answer = (state: Parameters<Lab['tasks'][number]['check']>[0]['state'], name: string) => (fileAt(state, `${HOME}/${name}`) ?? '').trim();
const D = 'qaydnoma.example';

/* ── 1. Host discovery, port scanning, versions and NSE ────────────────── */

const SCOPE = `# Razvedka doirasi (PT-2026-11, yozma ruxsat)\nIchida:  10.10.40.0/24\nTashqarida: 10.10.40.99 (buxgalteriya serveri — buyurtmachi chiqarib tashlagan)\nVaqt: 2026-11-18 09:00-18:00\nTaqiqlangan: DoS, parol tanlash, ekspluatatsiya\n`;

const SCAN_HOSTS: NetHost[] = [
  {
    ip: '10.10.40.20',
    names: [`web01.${D}`],
    ports: { 22: 'OpenSSH 9.6p1 Debian 3', 80: 'nginx 1.24.0', 443: 'nginx 1.24.0', 8443: 'Jetty 9.4.53' },
    os: 'Linux 5.15 - 6.8',
    web: { '/': '<html><head><title>Qaydnoma</title></head></html>', '/admin/': '<h1>Admin</h1>', '/backup/': 'Index of /backup' },
    nse: {
      '22/ssh-hostkey': '256 3f:6b:2c:1e:8d:4a:4f:0e:9c:3b:1a:2b:3c:4d:5e:6f (ECDSA)\n256 9a:8b:7c:6d:5e:4f:4a:3b:8c:2d:1e:0f:9a:8b:7c:6d (ED25519)',
      '80/http-title': 'Qaydnoma',
      '80/http-enum': '/admin/: Possible admin folder\n/backup/: Backup folder w/ directory listing',
      '8443/http-title': 'Jenkins [Jenkins]',
    },
  },
  {
    ip: '10.10.40.21',
    names: [`ftp01.${D}`],
    ports: { 21: 'vsftpd 2.3.4', 22: 'OpenSSH 7.4' },
    os: 'Linux 3.10 - 4.11',
    ftp: { anonymous: true, files: { '/pub/readme.txt': 'Arxiv\n' } },
    nse: {
      '21/ftp-anon': 'Anonymous FTP login allowed (FTP code 230)\ndrwxr-xr-x    2 0        0            4096 Nov 16 09:00 pub',
      '21/ftp-vsftpd-backdoor': 'VULNERABLE:\n  vsFTPd version 2.3.4 backdoor\n    State: VULNERABLE\n    IDs:  CVE:CVE-2011-2523\n    References:\n      https://nvd.nist.gov/vuln/detail/CVE-2011-2523\n(Laboratoriya izohi: haqiqiy skript tasdiqlash uchun buyruq bajaradi — bu yerda faqat aniqlash natijasi.)',
    },
  },
  { ip: '10.10.40.30', names: [`db01.${D}`], ports: { 5432: 'PostgreSQL DB 13.4' }, ping: false, os: 'Linux 5.4' },
  { ip: '10.10.40.40', names: [`print01.${D}`], ports: { 80: 'HP HTTP Server' }, udp: { 161: 'SNMPv1 server (public)' }, nse: { '80/http-title': 'HP LaserJet M507' } },
  { ip: '10.10.40.99', names: [`buxgalter.${D}`], ports: { 445: 'Microsoft Windows Server 2019 microsoft-ds' } },
];
const IN_SCOPE_LIVE = ['10.10.40.5', '10.10.40.20', '10.10.40.21', '10.10.40.40', '10.10.40.99'];

export const rkScan: Lab = {
  id: 'rk01-skan',
  title: 'Razvedka: host discovery, port skan, versiya va NSE',
  summary: "Passiv va aktiv razvedka, scope (doira), host discovery (fping, nmap -sn, -Pn), SYN va connect skan (-sS, -sT), barcha portlar va tezlik (-p-, -T4), natijani saqlash (-oN/-oG/-oA), -sV/-O, banner grabbing, searchsploit va NSE kategoriyalari (default, auth, discovery, vuln).",
  minutes: 55,
  level: 2,
  intro:
    "Endi **aktiv razvedka**: nishonga paketlar yuborasiz. Bu iz qoldiradi (firewall va IDS loglari), shuning uchun faqat **yozma ruxsat** va aniq **doira** (scope) bilan. Doiradan tashqaridagi manzilga bitta paket ham — qonunbuzarlik.\n\n" +
    "```\n1. doirani o'qish     → scope.txt\n2. host discovery     → kim tirik?          fping, nmap -sn, -Pn\n3. port skan          → qaysi portlar ochiq? nmap -sS / -sT, -p-\n4. xizmat va versiya  → nima ishlayapti?     nmap -sV, -O, nc\n5. NSE                → batafsil tekshiruv   nmap -sC, --script\n6. hisobot            → razvedka daftari\n```\n\n" +
    "Ichki tarmoq: `10.10.40.0/24`, siz — 10.10.40.5. Bu labdagi `searchsploit` — o'quv bazasi (haqiqiy CVE'lar).",
  shell: () => ({ host: 'kali', net: { ip: '10.10.40.5/24', gateway: '10.10.40.1', hosts: SCAN_HOSTS }, fs: { home: { talaba: { 'scope.txt': SCOPE } }, tmp: dir({}, 0o1777, 'root') } }),
  commands: { searchsploit },
  tasks: [
    {
      id: 'scope',
      text: "Har qanday skandan oldin — doira. `scope.txt` ni o'qing: qaysi manzil tekshirilmaydi?",
      hint: '`cat scope.txt` → 10.10.40.99 doiradan tashqarida: uni hech qachon skanerlamaysiz, natijada chiqsa ham.',
      solution: ['cat scope.txt'],
      check: ({ output }) => output.includes('10.10.40.99'),
    },
    {
      id: 'fping',
      teach: ['fping', 'fping -a', 'fping -g'],
      text: "Host discovery: tarmoqda kim tirik? `fping` bilan ICMP so'rovlarini yuboring.",
      hint: '`fping -a -g 10.10.40.0/24` — faqat javob berganlar.',
      solution: ['fping -a -g 10.10.40.0/24'],
      check: ({ line, output }) => runs(line, 'fping') && lines(output).join(',') === IN_SCOPE_LIVE.join(','),
    },
    {
      id: 'nmap-sn',
      teach: ['nmap', 'nmap -sn'],
      text: "Xuddi shu ishni nmap bilan qiling va natijani doira bilan solishtiring.",
      hint: '`nmap -sn 10.10.40.0/24` — ro\'yxatda .99 ham bor, lekin u doiradan tashqarida. db01 (.30) esa yo\'q — ping\'ga javob bermaydi.',
      solution: ['nmap -sn 10.10.40.0/24'],
      check: ({ line, output }) => runs(line, 'nmap', '-sn') && output.includes('hosts up'),
    },
    {
      id: 'pn',
      teach: ['nmap -Pn'],
      text: "DNS'da `db01` bor, lekin ping'ga javob bermadi. U o'chiqmi? Ping'siz skanerlang.",
      hint: `\`nmap db01.${D}\` → "Host seems down"; \`nmap -Pn db01.${D}\` → 5432/tcp open: firewall ICMP'ni to'sadi, xizmat esa ishlayapti.`,
      solution: [`nmap -Pn db01.${D}`],
      check: ({ line, output }) => runs(line, 'nmap', '-Pn') && output.includes('5432/tcp'),
    },
    {
      id: 'syn',
      teach: ['nmap -sS', 'nmap -sT'],
      text: "SYN skan (`-sS`) — \"yarim ochiq\": handshake oxirigacha bormaydi. Uni oddiy foydalanuvchi sifatida, keyin sudo bilan ishga tushiring.",
      hint: `\`nmap -sS web01.${D}\` → "requires root privileges"; \`sudo nmap -sS web01.${D}\`. Root'siz \`-sT\` (to'liq connect) ishlaydi — u ilova loglarida ko'proq iz qoldiradi.`,
      solution: [`nmap -sS web01.${D}`, `sudo nmap -sS web01.${D}`],
      check: ({ line, output }) => /^sudo\s+nmap\s+-sS/.test(line) && output.includes('80/tcp'),
    },
    {
      id: 'all-ports',
      teach: ['nmap -p PORTLAR', 'nmap -T0–T5'],
      text: "Standart skan faqat 1000 ta mashhur portni tekshiradi. web01 ning **barcha** 65535 portini tez rejimda skanerlang — nimani o'tkazib yuborgan ekansiz?",
      hint: `\`nmap -p- -T4 web01.${D}\` → 8443 ham bor. -T4 tez; IDS'dan ehtiyot bo'lish kerak bo'lsa -T2 yoki undan past.`,
      solution: [`nmap -p- -T4 web01.${D}`],
      check: ({ line, output }) => line.includes('-p-') && output.includes('8443/tcp'),
    },
    {
      id: 'versions',
      teach: ['nmap -sV', 'nmap -oA ASOS'],
      text: "Ochiq portlarda nima ishlayapti? web01'ni versiya aniqlash bilan skanerlab, natijani uch formatda `web01` nomi bilan saqlang.",
      hint: `\`nmap -sV -p 22,80,443,8443 -oA web01 web01.${D}\` → web01.nmap, web01.gnmap, web01.xml.`,
      solution: [`nmap -sV -p 22,80,443,8443 -oA web01 web01.${D}`],
      check: ({ state }) => (fileAt(state, `${HOME}/web01.gnmap`) ?? '').includes('8443/open/tcp') && fileAt(state, `${HOME}/web01.xml`) !== null,
    },
    {
      id: 'gnmap',
      teach: ['nmap -oG FAYL'],
      text: "Grepable format skriptlar uchun qulay: `web01.gnmap` dan ochiq portlarni bitta qatorda chiqaring.",
      hint: "`grep Ports web01.gnmap` — har port `PORT/holat/proto//xizmat//versiya/`.",
      solution: ['grep Ports web01.gnmap'],
      check: ({ line, output }) => line.includes('gnmap') && output.includes('22/open/tcp//ssh//OpenSSH 9.6p1 Debian 3/'),
    },
    {
      id: 'os',
      teach: ['nmap -O'],
      text: "web01 qaysi operatsion tizimda?",
      hint: `\`sudo nmap -O web01.${D}\` → OS details — taxmin (TCP/IP stek xususiyatlaridan).`,
      solution: [`sudo nmap -O web01.${D}`],
      check: ({ line, output }) => line.includes('-O') && output.includes('OS details: Linux'),
    },
    {
      id: 'ftp-version',
      text: "ftp01 dagi FTP xizmatini versiya bilan aniqlang va banner'ni `nc` bilan ham tasdiqlang.",
      hint: `\`nmap -sV -p 21 ftp01.${D}\` → vsftpd 2.3.4; \`nc ftp01.${D} 21\` → \`220 (vsftpd 2.3.4)\` — banner grabbing.`,
      solution: [`nmap -sV -p 21 ftp01.${D}`, `nc ftp01.${D} 21`],
      check: ({ line, output }) => runs(line, 'nc') && output.includes('vsftpd 2.3.4'),
    },
    {
      id: 'searchsploit',
      text: "Versiyani zaifliklar bazasida tekshiring.",
      hint: '`searchsploit vsftpd 2.3.4` → CVE-2011-2523. Eskirgan xizmat — hisobotdagi muhim topilma.',
      solution: ['searchsploit vsftpd 2.3.4'],
      check: ({ output }) => output.includes('CVE-2011-2523'),
    },
    {
      id: 'sc',
      teach: ['nmap -sC'],
      text: "NSE standart (default) skriptlari: web01 dan qo'shimcha ma'lumot oling.",
      hint: `\`nmap -sC -p 22,80,8443 web01.${D}\` → ssh-hostkey, http-title — 8443 da Jenkins!`,
      solution: [`nmap -sC -p 22,80,8443 web01.${D}`],
      check: ({ line, output }) => line.includes('-sC') && output.includes('Jenkins'),
    },
    {
      id: 'auth-discovery',
      teach: ['nmap --script NOM'],
      text: "Kategoriyalar: `auth` (autentifikatsiya muammolari) va `discovery` (qo'shimcha ma'lumot). ftp01 ga `auth`, web01 ga `discovery` skriptlarini ishga tushiring.",
      hint: `\`nmap --script auth -p 21 ftp01.${D}\` → ftp-anon; \`nmap --script discovery -p 80 web01.${D}\` → http-enum: /admin/, /backup/.`,
      solution: [`nmap --script auth -p 21 ftp01.${D}`, `nmap --script discovery -p 80 web01.${D}`],
      check: ({ line, output }) => line.includes('discovery') && output.includes('http-enum') && output.includes('/backup/'),
    },
    {
      id: 'vuln',
      teach: ['nmap --script vuln'],
      text: "`vuln` kategoriyasi ma'lum zaifliklarni tekshiradi (shovqinli — IDS albatta ko'radi). ftp01 ning 21-portiga ishga tushiring.",
      hint: `\`nmap --script vuln -p 21 ftp01.${D}\` → ftp-vsftpd-backdoor: VULNERABLE, CVE-2011-2523. Natijani **tekshirmasdan** hisobotga yozmang — skriptlar ham xato qiladi.`,
      solution: [`nmap --script vuln -p 21 ftp01.${D}`],
      check: ({ line, output }) => line.includes('vuln') && output.includes('State: VULNERABLE'),
    },
    {
      id: 'challenge-inscope',
      challenge: true,
      text: "Yakuniy topshiriq: doiradagi barcha tirik hostlarning (o'zingiz va .99 dan tashqari, ping'siz db01 bilan) IP manzillarini `nishonlar.txt` ga yozing — keyingi bosqich ro'yxati.",
      hint: "`fping -a -g 10.10.40.0/24 | grep -vE '^10\\.10\\.40\\.(5|99)$' > nishonlar.txt; echo 10.10.40.30 >> nishonlar.txt; sort -t. -k4 -n nishonlar.txt`",
      solution: ["fping -a -g 10.10.40.0/24 | grep -vE '^10\\.10\\.40\\.(5|99)$' > nishonlar.txt", 'echo 10.10.40.30 >> nishonlar.txt'],
      check: ({ state }) => lines(fileAt(state, `${HOME}/nishonlar.txt`) ?? '').sort().join(',') === ['10.10.40.20', '10.10.40.21', '10.10.40.30', '10.10.40.40'].sort().join(','),
    },
  ],
};

/* ── 2. Web reconnaissance, fuzzing and virtual hosts ──────────────────── */

const WEB_IP = '10.10.40.20';
const COMMON = ['admin', 'api', 'backup', 'config', 'css', 'images', 'login', 'robots.txt', 'sitemap.xml', 'uploads', '.git', '.env', 'test', 'old', 'panel', 'v1'];
const SUBS = ['www', 'dev', 'staging', 'mail', 'vpn', 'test', 'admin', 'internal'];
const HOME_HTML = '<!doctype html><html><head><title>Qaydnoma</title><meta name="generator" content="WordPress 6.4.2"></head><body><h1>Qaydnoma</h1><p>Eslatmalar xizmati</p></body></html>';
const STAGING_VERSION = '3.0.0-rc1';

const WEB_HOSTS: NetHost[] = [
  {
    ip: WEB_IP,
    names: [D, `www.${D}`],
    ports: { 80: 'nginx 1.24.0' },
    web: {
      '/': { headers: { 'X-Powered-By': 'PHP/8.1.2', 'Set-Cookie': 'wp_lang=uz; path=/' }, body: HOME_HTML },
      '/robots.txt': 'User-agent: *\nDisallow: /old/\nDisallow: /panel/\nSitemap: http://qaydnoma.example/sitemap.xml\n',
      '/sitemap.xml': '<?xml version="1.0"?>\n<urlset>\n  <url><loc>http://qaydnoma.example/</loc></url>\n  <url><loc>http://qaydnoma.example/narxlar</loc></url>\n  <url><loc>http://qaydnoma.example/api/v1/holat</loc></url>\n</urlset>',
      '/admin': { status: 301, headers: { Location: `http://${D}/admin/` }, body: '' },
      '/admin/': { status: 403, body: '<h1>403 Forbidden</h1>' },
      '/api': { status: 301, headers: { Location: `http://${D}/api/` }, body: '' },
      '/api/': '{"versiya":"v1","hujjat":"/api/v1/docs"}',
      '/api/v1': { status: 301, headers: { Location: `http://${D}/api/v1/` }, body: '' },
      '/api/v1/': '{"endpointlar":["/holat","/foydalanuvchilar"]}',
      '/login': '<form method="post">login</form>',
      '/uploads': { status: 301, headers: { Location: `http://${D}/uploads/` }, body: '' },
      '/uploads/': { status: 403, body: '<h1>403 Forbidden</h1>' },
      '/.git': { status: 301, headers: { Location: `http://${D}/.git/` }, body: '' },
      '/.git/': { status: 403, body: '<h1>403 Forbidden</h1>' },
      '/.git/HEAD': 'ref: refs/heads/main\n',
      '/.git/config': '[core]\n\trepositoryformatversion = 0\n[remote "origin"]\n\turl = https://code.example/qaydnoma/site.git\n',
      '/old': { status: 301, headers: { Location: `http://${D}/old/` }, body: '' },
      '/old/': 'Index of /old  site-2023.zip  config.php.bak',
      '/config.php.bak': "<?php\n$db_host = '10.10.40.30';\n$db_user = 'qaydnoma';\n$db_pass = 'lab-soxta-db';\n",
      '/backup.zip': 'PK',
      '/api/xato': { status: 500, body: 'Fatal error: Uncaught PDOException: SQLSTATE[08006] connection to server at "10.10.40.30", port 5432 failed in /var/www/qaydnoma/lib/db.php:42' },
    },
  },
  { ip: WEB_IP, names: [`dev.${D}`], ports: { 80: 'nginx 1.24.0' }, web: { '/': '<h1>DEV — ichki sinov sayti</h1><p>debug=true</p>' } },
  { ip: WEB_IP, names: [`internal.${D}`], ports: { 80: 'nginx 1.24.0' }, web: { '/': `<h1>STAGING — versiya ${STAGING_VERSION}</h1>` } },
  { ip: '10.10.40.23', names: [`mail.${D}`], ports: { 25: 'Postfix smtpd' } },
  { ip: '10.10.40.24', names: [`vpn.${D}`], ports: { 443: 'OpenVPN' } },
];
// dev is in DNS (an A record pointing at the web server's address); internal exists only as a virtual host.
WEB_HOSTS.push({ ip: WEB_IP, names: [`dev-dns.${D}`] });

const DNS_FOUND = SUBS.filter((s) => WEB_HOSTS.some((h) => h.names.includes(`${s}.${D}`))).map((s) => `${s}.${D}`);
const VHOSTS = SUBS.filter((s) => ['dev', 'internal'].includes(s));

export const rkWeb: Lab = {
  id: 'rk02-veb',
  title: 'Razvedka: veb texnologiyalar, fuzzing va virtual hostlar',
  summary: "whatweb va header'lar, robots.txt, sitemap.xml, ochiq .git va backup fayllar, xatolik sahifalari, nikto; ffuf va gobuster bilan katalog/fayl fuzzing (status filtrlari, kengaytmalar, rekursiya), gobuster dns va vhost fuzzing (Host header, -fs).",
  minutes: 55,
  level: 2,
  intro:
    `Nishon — ${D} veb-serveri (${WEB_IP}, ichki tarmoq, ruxsat bor). Veb razvedka savollari: **qanday texnologiya**, **qanday sahifalar va fayllar** (ko'rinmaydiganlari ham), **qaysi saytlar** shu serverda yashaydi.\n\n` +
    "**Fuzzing** — so'zlar ro'yxatidagi (wordlist: SecLists, common.txt, raft) har so'zni URL'ga qo'yib so'rov yuborish:\n\n" +
    "```\nffuf -u http://qaydnoma.example/FUZZ -w common.txt\n   admin       → 301 (katalog)\n   login       → 200\n   .git        → 301   ← kod repozitoriyasi ochiqmi?\n   yoq-narsa   → 404 (ko'rsatilmaydi)\n```\n\n" +
    "Har so'z — bitta so'rov: fuzzing **shovqinli** va server loglarida aniq ko'rinadi. Faqat ruxsat bilan; real loyihada tezlikni cheklang.",
  shell: () => ({
    host: 'kali',
    net: { ip: '10.10.40.5/24', gateway: '10.10.40.1', hosts: WEB_HOSTS },
    fs: { home: { talaba: { 'common.txt': COMMON.join('\n') + '\n', 'subs.txt': SUBS.join('\n') + '\n' } }, tmp: dir({}, 0o1777, 'root') },
  }),
  tasks: [
    {
      id: 'whatweb',
      teach: ['whatweb'],
      text: "Sayt qaysi texnologiyalarda ishlayapti?",
      hint: `\`whatweb http://${D}\` → nginx, PHP/8.1.2, WordPress 6.4.2 (meta generator).`,
      solution: [`whatweb http://${D}`],
      check: ({ line, output }) => runs(line, 'whatweb') && output.includes('MetaGenerator[WordPress 6.4.2]'),
    },
    {
      id: 'robots',
      text: "`robots.txt` qidiruv tizimlariga \"bu yerga kirmang\" deydi — lekin hujumchi uchun bu xarita. Qaysi yo'llar yashirilgan?",
      hint: `\`curl -s http://${D}/robots.txt\` → /old/, /panel/ va sitemap manzili.`,
      solution: [`curl -s http://${D}/robots.txt`],
      check: ({ output }) => output.includes('Disallow: /old/'),
    },
    {
      id: 'sitemap',
      text: "Sitemap'dagi sahifalar ro'yxatini oling.",
      hint: `\`curl -s http://${D}/sitemap.xml | grep -o '<loc>[^<]*' | sed 's/<loc>//'\` → API endpoint ham bor.`,
      solution: [`curl -s http://${D}/sitemap.xml | grep -o '<loc>[^<]*' | sed 's/<loc>//'`],
      check: ({ output }) => output.includes('/api/v1/holat') && !output.includes('<loc>'),
    },
    {
      id: 'git',
      text: "Ochiq `.git` katalogi — eng xavfli topilmalardan: butun kod tarixi yuklab olinishi mumkin. `/.git/HEAD` va `/.git/config` ochilyaptimi?",
      hint: `\`curl -s http://${D}/.git/HEAD\` → \`ref: refs/heads/main\`; \`curl -s http://${D}/.git/config\` → repo manzili. Tuzatish: veb-server'da \`.git\` ga kirishni taqiqlash va uni deploy'ga qo'shmaslik.`,
      solution: [`curl -s http://${D}/.git/HEAD`, `curl -s http://${D}/.git/config`],
      check: ({ output }) => output.includes('code.example/qaydnoma/site.git'),
    },
    {
      id: 'error',
      text: "Xatolik sahifalari: `/api/xato` nima qaytaradi?",
      hint: `\`curl -i http://${D}/api/xato\` → 500 va PDOException: ichki baza manzili (10.10.40.30:5432) va fayl yo'li oshkor bo'ldi.`,
      solution: [`curl -i http://${D}/api/xato`],
      check: ({ output }) => output.includes('10.10.40.30') && output.includes('500'),
    },
    {
      id: 'nikto',
      teach: ['nikto'],
      text: "Avtomatik veb skaner: nikto bilan umumiy tekshiruv qiling.",
      hint: `\`nikto -h http://${D}\` → X-Powered-By, X-Frame-Options yo'q, robots.txt yozuvlari, /.git/HEAD, /backup.zip.`,
      solution: [`nikto -h http://${D}`],
      check: ({ line, output }) => runs(line, 'nikto') && output.includes('/.git/HEAD') && output.includes('/backup.zip'),
    },
    {
      id: 'ffuf',
      teach: ['ffuf', 'ffuf -u', 'ffuf -w'],
      text: "Katalog va fayl fuzzing: `common.txt` ro'yxati bilan saytdagi yashirin yo'llarni toping.",
      hint: `\`ffuf -u http://${D}/FUZZ -w common.txt\` → admin, api, uploads, .git, old (301), login, robots.txt, sitemap.xml (200).`,
      solution: [`ffuf -u http://${D}/FUZZ -w common.txt`],
      check: ({ line, output }) => runs(line, 'ffuf') && output.includes('old                     [Status: 301') && output.includes('.git'),
    },
    {
      id: 'ffuf-mc',
      teach: ['ffuf -mc'],
      text: "Faqat 200 (mavjud sahifa) natijalarini qoldiring.",
      hint: `\`ffuf -u http://${D}/FUZZ -w common.txt -mc 200 -s\` — \`-mc\` match code, \`-fc\` esa filter code (chiqarib tashlash).`,
      solution: [`ffuf -u http://${D}/FUZZ -w common.txt -mc 200 -s`],
      check: ({ line, output }) => line.includes('-mc 200') && lines(output).sort().join(',') === ['login', 'robots.txt', 'sitemap.xml'].join(','),
    },
    {
      id: 'ffuf-ext',
      teach: ['ffuf -e'],
      text: "Kengaytma fuzzing: har so'zga `.bak`, `.zip` va `.php.bak` qo'shib backup va unutilgan fayllarni qidiring.",
      hint: `\`ffuf -u http://${D}/FUZZ -w common.txt -e .bak,.zip,.php.bak -mc 200 -s\` → config.php.bak (baza paroli!) va backup.zip. Muharrirlar va administratorlar ko'pincha \`fayl.php\` dan \`fayl.php.bak\` nusxa qoldiradi.`,
      solution: [`ffuf -u http://${D}/FUZZ -w common.txt -e .bak,.zip,.php.bak -mc 200 -s`],
      check: ({ output }) => output.includes('config.php.bak') && output.includes('backup.zip'),
    },
    {
      id: 'ffuf-rec',
      teach: ['ffuf -recursion'],
      text: "Rekursiv fuzzing: topilgan kataloglar ichini ham avtomatik tekshiring. API ichida nima bor?",
      hint: `\`ffuf -u http://${D}/FUZZ -w common.txt -recursion -mc 200,301 -s\` — natijada \`api/\` ichidagilar ham chiqadi. Real hayotda chuqurlikni cheklang (-recursion-depth).`,
      solution: [`ffuf -u http://${D}/FUZZ -w common.txt -recursion -mc 200,301 -s`],
      check: ({ line, output }) => line.includes('-recursion') && output.includes('api/v1'),
    },
    {
      id: 'gobuster-dir',
      teach: ['gobuster', 'gobuster dir'],
      text: "Xuddi shuni gobuster bilan qiling: 403 javoblarni ham ko'rib, ularni boshqalardan ajrating.",
      hint: `\`gobuster dir -u http://${D} -w common.txt\` → (Status: 301) [--> ...] — 403 (admin/, uploads/) \"bor, lekin taqiqlangan\" degani.`,
      solution: [`gobuster dir -u http://${D} -w common.txt`],
      check: ({ line, output }) => runs(line, 'gobuster') && output.includes('/admin') && output.includes('Status: 301'),
    },
    {
      id: 'gobuster-dns',
      teach: ['gobuster dns'],
      text: "Aktiv subdomen qidirish (DNS brute-force): `subs.txt` dagi so'zlarni DNS'da tekshiring.",
      hint: `\`gobuster dns -d ${D} -w subs.txt\` → www, dev, mail, vpn.`,
      solution: [`gobuster dns -d ${D} -w subs.txt`],
      check: ({ line, output }) => line.includes('dns') && DNS_FOUND.every((n) => output.includes(`Found: ${n}`)),
    },
    {
      id: 'host-header',
      text: `Virtual hostlar: bitta IP (${WEB_IP}) da bir nechta sayt bo'lishi mumkin — server qaysi birini ko'rsatishni \`Host\` header'idan biladi. IP'ga \`Host: dev.${D}\` bilan so'rov yuboring.`,
      hint: `\`curl -s -H 'Host: dev.${D}' http://${WEB_IP}/\` → DEV sinov sayti (debug=true).`,
      solution: [`curl -s -H 'Host: dev.${D}' http://${WEB_IP}/`],
      check: ({ line, output }) => line.includes('Host:') && output.includes('DEV'),
    },
    {
      id: 'vhost-fuzz',
      teach: ['ffuf -H', 'ffuf -fs'],
      text: "Vhost fuzzing: DNS'da yo'q saytlar ham bo'lishi mumkin. Avval standart sahifa hajmini bilib oling, keyin `subs.txt` bilan Host header'ni fuzz qilib, shu hajmdagilarni filtrlang.",
      hint: `\`curl -s http://${WEB_IP}/ | wc -c\` → hajm (oxirgi yangi qatorsiz: ${HOME_HTML.length}); \`ffuf -u http://${WEB_IP}/ -H 'Host: FUZZ.${D}' -w subs.txt -fs ${HOME_HTML.length}\` → dev va **internal** — internal DNS'da yo'q!`,
      solution: [`ffuf -u http://${WEB_IP}/ -H 'Host: FUZZ.${D}' -w subs.txt -fs ${HOME_HTML.length}`],
      check: ({ line, output }) => line.includes('Host: FUZZ') && VHOSTS.every((v) => new RegExp(`^${v}\\s+\\[Status`, 'm').test(output)) && !/^www\s+\[Status/m.test(output),
    },
    {
      id: 'challenge-vhost',
      challenge: true,
      text: "Yakuniy topshiriq: DNS'da yo'q, faqat virtual host sifatida mavjud saytni oching va unda ko'rsatilgan versiya raqamini `versiya.txt` ga yozing.",
      hint: `\`gobuster vhost -u http://${D} -w subs.txt --append-domain\` yoki oldingi ffuf natijasi → internal; \`curl -s -H 'Host: internal.${D}' http://${WEB_IP}/\` → \`echo ${STAGING_VERSION} > versiya.txt\`.`,
      solution: [`curl -s -H 'Host: internal.${D}' http://${WEB_IP}/`, `echo ${STAGING_VERSION} > versiya.txt`],
      check: ({ state }) => answer(state, 'versiya.txt') === STAGING_VERSION,
    },
  ],
};

/* ── 3. The recon notebook ─────────────────────────────────────────────── */

const GNMAP = [
  '# Nmap 7.95 scan initiated Wed Nov 18 10:20:00 2026 as: nmap -sV -oG skan.gnmap 10.10.40.20-40',
  'Host: 10.10.40.20 (web01.qaydnoma.example)\tStatus: Up',
  'Host: 10.10.40.20 (web01.qaydnoma.example)\tPorts: 22/open/tcp//ssh//OpenSSH 9.6p1/, 80/open/tcp//http//nginx 1.24.0/, 8443/open/tcp//https-alt//Jetty 9.4.53/',
  'Host: 10.10.40.21 (ftp01.qaydnoma.example)\tStatus: Up',
  'Host: 10.10.40.21 (ftp01.qaydnoma.example)\tPorts: 21/open/tcp//ftp//vsftpd 2.3.4/, 22/open/tcp//ssh//OpenSSH 7.4/',
  'Host: 10.10.40.30 (db01.qaydnoma.example)\tStatus: Up',
  'Host: 10.10.40.30 (db01.qaydnoma.example)\tPorts: 5432/open/tcp//postgresql//PostgreSQL DB 13.4/',
  '# Nmap done at Wed Nov 18 10:21:02 2026 -- 21 IP addresses (3 hosts up) scanned in 62.10 seconds',
];
const PORT_ROWS = GNMAP.filter((l) => l.includes('\tPorts: ')).flatMap((l) => {
  const ip = /^Host: (\S+)/.exec(l)![1]!;
  return l.split('\tPorts: ')[1]!.split(', ').map((p) => {
    const [port, , , , svc, , ver] = p.split('/');
    return `| ${ip} | ${port} | ${svc} | ${ver} |`;
  });
});
const FFUF_JSON = JSON.stringify(
  {
    commandline: `ffuf -u http://${D}/FUZZ -w common.txt -o ffuf.json`,
    results: [
      { input: { FUZZ: 'admin' }, status: 301, length: 0, url: `http://${D}/admin` },
      { input: { FUZZ: '.git' }, status: 301, length: 0, url: `http://${D}/.git` },
      { input: { FUZZ: 'config.php.bak' }, status: 200, length: 84, url: `http://${D}/config.php.bak` },
      { input: { FUZZ: 'login' }, status: 200, length: 32, url: `http://${D}/login` },
      { input: { FUZZ: 'uploads' }, status: 301, length: 0, url: `http://${D}/uploads` },
    ],
  },
  null,
  2,
);
const FOUND_200 = JSON.parse(FFUF_JSON).results.filter((r: { status: number }) => r.status === 200).map((r: { url: string }) => r.url);

export const rkNotebook: Lab = {
  id: 'rk03-daftar',
  title: 'Razvedka daftari: topilmalarni hujjatlash',
  summary: "Nega hujjatlash muhim; nmap -oG va ffuf JSON natijalaridan jadval (IP, port, servis, versiya) yasash, subdomen va email ro'yxatlari, buyruq natijalarini dalil sifatida saqlash (tee, sana), keyingi qadamlar rejasi va shablon: nishon → topilmalar → hujum vektorlari.",
  minutes: 35,
  level: 2,
  intro:
    "Razvedka natijasi — **daftar**. Yaxshi daftar: (1) hisobotning poydevori, (2) jamoadoshga ish topshirish, (3) \"buni qachon, qaysi buyruq bilan topdingiz?\" degan savolga javob.\n\n" +
    "```\n# Razvedka: qaydnoma.example\n## Doira\n## Hostlar va xizmatlar   ← | IP | port | servis | versiya |\n## Veb                     ← kataloglar, fayllar, vhostlar\n## Odamlar                 ← email'lar, foydalanuvchi nomlari\n## Hujum vektorlari        ← topilma → nega xavfli → keyingi qadam\n## Dalillar                ← buyruq natijalari, vaqt bilan\n```\n\n" +
    "`natijalar/` papkasida oldingi bosqichlarning xom natijalari bor: `skan.gnmap`, `ffuf.json`, `subdomenlar.txt`, `emaillar.txt`. Ularni qo'lda ko'chirmasdan — skript bilan jadvalga aylantirasiz.",
  shell: () => ({
    host: 'kali',
    fs: {
      home: {
        talaba: {
          natijalar: {
            'skan.gnmap': GNMAP.join('\n') + '\n',
            'ffuf.json': FFUF_JSON + '\n',
            'subdomenlar.txt': [`api.${D}`, `dev.${D}`, `mail.${D}`, `vpn.${D}`, `www.${D}`].join('\n') + '\n',
            'emaillar.txt': [`aziz.karimov@${D}`, `jasur.toshmatov@${D}`, `malika.rahimova@${D}`].join('\n') + '\n',
          },
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'skeleton',
      text: "Daftar skeletini yarating: `daftar.md` da sarlavha va `## Doira` bo'limi (doira: `10.10.40.0/24, qaydnoma.example`).",
      hint: "`printf '# Razvedka: qaydnoma.example\\n\\n## Doira\\n10.10.40.0/24, qaydnoma.example\\n' > daftar.md`",
      solution: ["printf '# Razvedka: qaydnoma.example\\n\\n## Doira\\n10.10.40.0/24, qaydnoma.example\\n' > daftar.md"],
      check: ({ state }) => /^# Razvedka/m.test(answer(state, 'daftar.md')) && /^## Doira$/m.test(answer(state, 'daftar.md')),
    },
    {
      id: 'hosts-up',
      text: "Skan natijasida nechta host tirik? `skan.gnmap` dan `Status: Up` qatorlarini sanang.",
      hint: "`grep -c 'Status: Up' natijalar/skan.gnmap` → 3.",
      solution: ["grep -c 'Status: Up' natijalar/skan.gnmap"],
      check: ({ output }) => output.trim() === '3',
    },
    {
      id: 'ports-raw',
      text: "Har ochiq portni alohida qatorga ajrating: `IP port/holat/proto//xizmat//versiya/` ko'rinishida.",
      hint: "`grep Ports natijalar/skan.gnmap | awk -F'\\t' '{print $1, $2}'` — bitta qatordagi bir nechta portni keyingi qadamda ajratamiz.",
      solution: ["grep Ports natijalar/skan.gnmap | awk -F'\\t' '{print $1, $2}'"],
      check: ({ line, output }) => line.includes('awk') && output.includes('Ports: 22/open/tcp'),
    },
    {
      id: 'table-header',
      text: "Daftarga `## Hostlar va xizmatlar` bo'limini va jadval sarlavhasini qo'shing: `| IP | Port | Servis | Versiya |` va ajratuvchi qator `|---|---|---|---|`.",
      hint: "`printf '\\n## Hostlar va xizmatlar\\n| IP | Port | Servis | Versiya |\\n|---|---|---|---|\\n' >> daftar.md`",
      solution: ["printf '\\n## Hostlar va xizmatlar\\n| IP | Port | Servis | Versiya |\\n|---|---|---|---|\\n' >> daftar.md"],
      check: ({ state }) => answer(state, 'daftar.md').includes('| IP | Port | Servis | Versiya |') && answer(state, 'daftar.md').includes('|---|---|---|---|'),
    },
    {
      id: 'table-rows',
      text: "Endi jadval qatorlarini skript bilan yasang: har port uchun `| IP | port | servis | versiya |` va daftarga qo'shing.",
      hint: "`grep Ports natijalar/skan.gnmap | while read -r _ ip _ _ ports; do echo \"$ports\" | tr ',' '\\n' | while read -r p; do echo \"| $ip | $(echo \"$p\" | cut -d/ -f1) | $(echo \"$p\" | cut -d/ -f5) | $(echo \"$p\" | cut -d/ -f7) |\"; done; done >> daftar.md` — tashqi sikl hostlar bo'yicha, ichkisi portlar bo'yicha; `cut -d/` bilan `PORT/holat/proto//xizmat//versiya/` maydonlari.",
      solution: ["grep Ports natijalar/skan.gnmap | while read -r _ ip _ _ ports; do echo \"$ports\" | tr ',' '\\n' | while read -r p; do echo \"| $ip | $(echo \"$p\" | cut -d/ -f1) | $(echo \"$p\" | cut -d/ -f5) | $(echo \"$p\" | cut -d/ -f7) |\"; done; done >> daftar.md"],
      check: ({ state }) => PORT_ROWS.every((r) => answer(state, 'daftar.md').includes(r)),
    },
    {
      id: 'ffuf-200',
      teach: ['jq'],
      text: "Veb bo'limi: `ffuf.json` dan faqat 200 javob bergan URL'larni ajrating.",
      hint: "`jq -r '.results[] | select(.status == 200) | .url' natijalar/ffuf.json`",
      solution: ["jq -r '.results[] | select(.status == 200) | .url' natijalar/ffuf.json"],
      check: ({ line, output }) => line.includes('jq') && lines(output).join(',') === FOUND_200.join(','),
    },
    {
      id: 'web-section',
      text: "Daftarga `## Veb` bo'limini qo'shing: ffuf topgan barcha yo'llar `URL (status)` ko'rinishida.",
      hint: "`echo '' >> daftar.md; echo '## Veb' >> daftar.md; jq -r '.results[] | \"\\(.url) (\\(.status))\"' natijalar/ffuf.json >> daftar.md`",
      solution: ["echo '## Veb' >> daftar.md", "jq -r '.results[] | .url + \" (\" + (.status|tostring) + \")\"' natijalar/ffuf.json >> daftar.md"],
      check: ({ state }) => answer(state, 'daftar.md').includes('## Veb') && answer(state, 'daftar.md').includes(`http://${D}/config.php.bak (200)`),
    },
    {
      id: 'people-section',
      text: "`## Subdomenlar va odamlar` bo'limi: subdomenlar soni va email'lar ro'yxatini qo'shing.",
      hint: "`echo '## Subdomenlar va odamlar' >> daftar.md; echo \"Subdomenlar: $(wc -l < natijalar/subdomenlar.txt)\" >> daftar.md; cat natijalar/emaillar.txt >> daftar.md`",
      solution: ["echo '## Subdomenlar va odamlar' >> daftar.md", 'echo "Subdomenlar: $(wc -l < natijalar/subdomenlar.txt)" >> daftar.md', 'cat natijalar/emaillar.txt >> daftar.md'],
      check: ({ state }) => answer(state, 'daftar.md').includes('Subdomenlar: 5') && answer(state, 'daftar.md').includes(`malika.rahimova@${D}`),
    },
    {
      id: 'evidence',
      teach: ['tee', 'date'],
      text: "Dalillar: buyruq natijasini ham ekranda ko'rib, ham sana qo'shilgan nom bilan `dalillar/` papkasiga saqlang — masalan web01 portlari (`grep 10.10.40.20 natijalar/skan.gnmap`).",
      hint: "`mkdir -p dalillar && grep 10.10.40.20 natijalar/skan.gnmap | tee dalillar/web01-portlar-$(date +%F).txt` — fayl nomidagi sana keyinroq \"qachon topilgan?\" savoliga javob. Grafik dasturlar uchun skrinshotlar ham shu papkaga.",
      solution: ['mkdir -p dalillar', 'grep 10.10.40.20 natijalar/skan.gnmap | tee dalillar/web01-portlar-$(date +%F).txt'],
      check: ({ state, line }) => line.includes('tee') && Object.keys((state.root.children.home as { children: Record<string, { children: Record<string, { children?: Record<string, unknown> }> }> }).children.talaba!.children.dalillar?.children ?? {}).some((n) => /^web01-portlar-\d{4}-\d{2}-\d{2}\.txt$/.test(n)),
    },
    {
      id: 'challenge-vectors',
      challenge: true,
      text: "Yakuniy topshiriq: `## Hujum vektorlari` bo'limini qo'shing va unda shablon bo'yicha kamida uchta qator yozing: `- TOPILMA → NEGA XAVFLI → KEYINGI QADAM`. Qatorlarda albatta `vsftpd 2.3.4`, `config.php.bak` va `8443` (Jenkins) tilga olinsin.",
      hint: "`echo '## Hujum vektorlari' >> daftar.md; echo '- ftp01 vsftpd 2.3.4 → CVE-2011-2523 → ruxsat bilan tasdiqlash, yangilash tavsiyasi' >> daftar.md` va hokazo.",
      solution: [
        "echo '## Hujum vektorlari' >> daftar.md",
        "echo '- ftp01 vsftpd 2.3.4 → CVE-2011-2523 (backdoor) → ruxsat bilan tasdiqlash, darhol yangilash' >> daftar.md",
        "echo \"- config.php.bak ochiq → baza paroli oshkor → parolni almashtirish, faylni o'chirish\" >> daftar.md",
        "echo '- web01 8443 Jenkins → boshqaruv paneli ichki tarmoqda → kirish nazoratini tekshirish' >> daftar.md",
      ],
      check: ({ state }) => {
        const c = answer(state, 'daftar.md');
        const section = c.split('## Hujum vektorlari')[1] ?? '';
        const rows = section.split('\n').filter((l) => /^- .+→.+→.+/.test(l));
        return rows.length >= 3 && ['vsftpd 2.3.4', 'config.php.bak', '8443'].every((k) => rows.some((r) => r.includes(k)));
      },
    },
  ],
};

