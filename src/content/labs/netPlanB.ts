import { dir, file } from '../../engine/terminal/fs';
import { at, Capture, httpPost, httpResponse } from '../../engine/terminal/pcapBuild';
import type { HttpRequest, NetHost, WebPage } from '../../engine/terminal/net';
import type { Lab } from '../types';
import { fileAt } from './helpers';
import { HOME, runs } from './linuxPlanA';

/* The training centre's network section, part 2: HTTP, HTTPS/TLS, proxies and tunnels (see netPlanA.ts). */

const lines = (text: string) => text.replace(/\n$/, '').split('\n').filter(Boolean);
const answer = (state: Parameters<Lab['tasks'][number]['check']>[0]['state'], name: string) => (fileAt(state, `${HOME}/${name}`) ?? '').trim();

/* ── 4. HTTP ───────────────────────────────────────────────────────────── */

const AUDITOR = 'auditor:Lab-2026';
const b64 = (s: string) => btoa(s);
const SESSION = 'sid=7c1e9a44f0';
const NOTES = [
  { id: 1, matn: 'Birinchi qayd' },
  { id: 2, matn: 'Xarid ro\'yxati' },
];

const HTTP_PAGES: NetHost['web'] = {
  '/': {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Frame-Options': 'DENY', 'X-Powered-By': 'Flask/3.0.3' },
    body: '<!doctype html><html><head><title>Qaydnoma</title></head><body><a href="/login">Kirish</a></body></html>',
  },
  '/eski': { status: 301, headers: { Location: 'http://qaydnoma.lab/' }, body: '' },
  '/aksiya': { status: 302, headers: { Location: 'http://qaydnoma.lab/' }, body: '' },
  '/yashirin': { status: 403, body: '<h1>403 Forbidden</h1>' },
  '/xato': {
    status: 500,
    body: 'Internal Server Error\nTraceback (most recent call last):\n  File "/srv/qaydnoma/app.py", line 88, in report\n    rows = db.execute(q)\nsqlite3.OperationalError: no such table: reports',
  },
  '/admin': (req: HttpRequest): WebPage =>
    req.headers.authorization === `Basic ${b64(AUDITOR)}`
      ? { body: 'Admin panel: 2 foydalanuvchi, 14 qayd' }
      : { status: 401, headers: { 'WWW-Authenticate': 'Basic realm="Qaydnoma admin"' }, body: '401 Unauthorized' },
  '/api/qayd': (req: HttpRequest): WebPage => {
    if (req.method === 'OPTIONS') return { status: 204, headers: { Allow: 'GET, POST, OPTIONS' }, body: '' };
    if (req.method === 'GET' || req.method === 'HEAD') return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(NOTES) };
    if (req.method === 'POST') {
      if (!(req.headers['content-type'] ?? '').includes('application/json')) return { status: 415, headers: { 'Content-Type': 'application/json' }, body: '{"xato":"Content-Type application/json bo\'lishi kerak"}' };
      return { status: 201, headers: { 'Content-Type': 'application/json', Location: '/api/qayd/3' }, body: '{"id":3,"holat":"yaratildi"}' };
    }
    return { status: 405, headers: { Allow: 'GET, POST, OPTIONS', 'Content-Type': 'application/json' }, body: '{"xato":"Method Not Allowed"}' };
  },
  '/login': (req: HttpRequest): WebPage => {
    if (req.method !== 'POST') return { body: '<form method="post">user, parol</form>' };
    return req.body === 'user=talaba&parol=lab123'
      ? { status: 302, headers: { Location: 'http://qaydnoma.lab/profil', 'Set-Cookie': `${SESSION}; Path=/; HttpOnly; Secure; SameSite=Lax` }, body: '' }
      : { status: 401, body: "Login yoki parol noto'g'ri" };
  },
  '/profil': (req: HttpRequest): WebPage => (req.cookies.sid === SESSION.split('=')[1] ? { body: 'Profil: talaba (muharrir)' } : { status: 302, headers: { Location: 'http://qaydnoma.lab/login' }, body: '' }),
};

const STATUS_PATHS: [string, number][] = [
  ['/', 200],
  ['/eski', 301],
  ['/aksiya', 302],
  ['/admin', 401],
  ['/yashirin', 403],
  ['/yoq', 404],
  ['/xato', 500],
];


export const ntHttp: Lab = {
  id: 'tr04-http',
  title: "HTTP: so'rov, javob, metodlar, kodlar va cookie",
  summary: "So'rov-javob tuzilishi (curl -v va nc bilan xom HTTP), GET/HEAD/POST/OPTIONS/DELETE, status kodlari 200–500, header'lar (Server, Location, WWW-Authenticate, xavfsizlik header'lari), Basic auth, cookie atributlari va sessiya.",
  minutes: 45,
  level: 2,
  intro:
    "HTTP — matnli protokol: mijoz so'rov yuboradi, server javob qaytaradi. Har ikkisi uch qismdan iborat:\n\n" +
    "```\nGET /admin HTTP/1.1              ← so'rov qatori: metod, yo'l, versiya\nHost: qaydnoma.lab               ← header'lar\nAuthorization: Basic YXVk...\n                                 ← bo'sh qator\n(tana — POST'da ma'lumot)\n\nHTTP/1.1 401 Unauthorized        ← holat qatori: versiya, kod, sabab\nWWW-Authenticate: Basic realm=\"Qaydnoma admin\"\n\n401 Unauthorized                 ← tana\n```\n\n" +
    "| Kod | Ma'nosi |\n|---|---|\n| 2xx | muvaffaqiyat (200 OK, 201 Created, 204 No Content) |\n| 3xx | yo'naltirish (301 doimiy, 302 vaqtincha) |\n| 4xx | mijoz xatosi (401 kirish kerak, 403 taqiqlangan, 404 yo'q, 405 metod mumkin emas) |\n| 5xx | server xatosi (500) |\n\n" +
    `O'quv sayti **qaydnoma.lab**; auditor akkaunti: \`${AUDITOR}\`, foydalanuvchi: \`user=talaba&parol=lab123\`.`,
  shell: () => ({
    host: 'kali',
    net: { hosts: [{ ip: '10.10.10.60', names: ['qaydnoma.lab'], ports: { 80: 'nginx 1.24.0' }, web: HTTP_PAGES }] },
    fs: { home: { talaba: {} }, tmp: dir({}, 0o1777, 'root') },
  }),
  tasks: [
    {
      id: 'verbose',
      teach: ['curl', 'curl -v'],
      text: "Bosh sahifaga so'rov yuboring va **butun suhbatni** ko'ring: curl nima yubordi (`>`) va server nima qaytardi (`<`).",
      hint: '`curl -v http://qaydnoma.lab/` — `> GET / HTTP/1.1`, `> Host: qaydnoma.lab`, `> User-Agent: curl/...`, keyin `< HTTP/1.1 200 OK` va javob header\'lari.',
      solution: ['curl -v http://qaydnoma.lab/'],
      check: ({ line, output }) => runs(line, 'curl', '-v') && output.includes('> GET / HTTP/1.1') && output.includes('< HTTP/1.1 200 OK'),
    },
    {
      id: 'raw',
      teach: ['nc'],
      text: "HTTP — oddiy matn. curl'siz, `nc` bilan qo'lda so'rov yozib yuboring.",
      hint: "`printf 'GET / HTTP/1.0\\r\\nHost: qaydnoma.lab\\r\\n\\r\\n' | nc qaydnoma.lab 80` — `\\r\\n` — HTTP qator oxiri, bo'sh qator so'rovni tugatadi.",
      solution: ["printf 'GET / HTTP/1.0\\r\\nHost: qaydnoma.lab\\r\\n\\r\\n' | nc qaydnoma.lab 80"],
      check: ({ line, output }) => line.includes('nc') && output.startsWith('HTTP/1.1 200 OK'),
    },
    {
      id: 'head',
      teach: ['curl -I'],
      text: "Faqat header'larni oling (HEAD metodi). Server o'zi haqida nimalarni oshkor qilyapti?",
      hint: '`curl -I http://qaydnoma.lab/` → `Server: nginx/1.24.0` va `X-Powered-By: Flask/3.0.3` — versiyalar hujumchiga qidiruvni osonlashtiradi; yashirish tavsiya etiladi.',
      solution: ['curl -I http://qaydnoma.lab/'],
      check: ({ line, output }) => runs(line, 'curl', '-I') && output.includes('X-Powered-By: Flask'),
    },
    {
      id: 'sec-headers',
      text: "Xavfsizlik header'larini tekshiring: `Strict-Transport-Security`, `Content-Security-Policy`, `X-Frame-Options`. Qaysi biri bor?",
      hint: "`curl -sI http://qaydnoma.lab/ | grep -iE 'strict-transport|content-security|x-frame'` → faqat `X-Frame-Options: DENY`. HSTS va CSP yo'q — hisobotdagi topilma.",
      solution: ["curl -sI http://qaydnoma.lab/ | grep -iE 'strict-transport|content-security|x-frame'"],
      check: ({ line, output }) => line.includes('grep') && output.trim() === 'X-Frame-Options: DENY',
    },
    {
      id: 'redirect',
      teach: ['curl -i'],
      text: "`/eski` va `/aksiya` ikkalasi ham bosh sahifaga yo'naltiradi. Farqi nima? Ikkalasining holat qatori va `Location` header'ini ko'ring.",
      hint: '`curl -i http://qaydnoma.lab/eski` → 301 (doimiy: brauzer va qidiruv tizimi eslab qoladi), `curl -i http://qaydnoma.lab/aksiya` → 302 (vaqtincha).',
      solution: ['curl -i http://qaydnoma.lab/eski', 'curl -i http://qaydnoma.lab/aksiya'],
      check: ({ line, output }) => line.includes('/aksiya') && output.includes('302 Found') && output.includes('Location: http://qaydnoma.lab/'),
    },
    {
      id: 'auth-401',
      text: "`/admin` ni oching. Server qanday autentifikatsiya so'rayapti?",
      hint: '`curl -i http://qaydnoma.lab/admin` → 401 va `WWW-Authenticate: Basic realm="Qaydnoma admin"`.',
      solution: ['curl -i http://qaydnoma.lab/admin'],
      check: ({ line, output }) => line.includes('/admin') && output.includes('401 Unauthorized') && output.includes('WWW-Authenticate: Basic'),
    },
    {
      id: 'auth-ok',
      teach: ['curl -u LOGIN:PAROL'],
      text: "Auditor akkaunti bilan kiring va curl qanday header yuborganini `-v` bilan ko'ring.",
      hint: `\`curl -v -u ${AUDITOR} http://qaydnoma.lab/admin\` → \`> Authorization: Basic ...\` — bu shunchaki Base64 (15-darsdan eslang): HTTPS'siz uni har kim o'qiydi.`,
      solution: [`curl -v -u ${AUDITOR} http://qaydnoma.lab/admin`],
      check: ({ output }) => output.includes('> Authorization: Basic') && output.includes('Admin panel'),
    },
    {
      id: 'forbidden',
      text: "`/yashirin` sahifasi qanday javob beradi? 401 dan farqi nima?",
      hint: '`curl -i http://qaydnoma.lab/yashirin` → 403 Forbidden: "kimligingizni bilaman, lekin ruxsat yo\'q". 401 esa "avval kim ekaningizni isbotlang".',
      solution: ['curl -i http://qaydnoma.lab/yashirin'],
      check: ({ line, output }) => line.includes('/yashirin') && output.includes('403 Forbidden'),
    },
    {
      id: 'options',
      teach: ['curl -X METOD'],
      text: "API (`/api/qayd`) qaysi metodlarni qabul qiladi?",
      hint: '`curl -i -X OPTIONS http://qaydnoma.lab/api/qayd` → 204 va `Allow: GET, POST, OPTIONS`.',
      solution: ['curl -i -X OPTIONS http://qaydnoma.lab/api/qayd'],
      check: ({ line, output }) => runs(line, 'curl', '-X') && output.includes('Allow: GET, POST, OPTIONS'),
    },
    {
      id: 'post-json',
      teach: ['curl -H SARLAVHA', "curl -d MA'LUMOT"],
      text: "API'ga JSON bilan yangi qayd yarating. Server qanday kod va qaysi header bilan javob beradi?",
      hint: `\`curl -i -X POST -H 'Content-Type: application/json' -d '{"matn":"salom"}' http://qaydnoma.lab/api/qayd\` → 201 Created va \`Location: /api/qayd/3\`. Content-Type'siz — 415.`,
      solution: [`curl -i -X POST -H 'Content-Type: application/json' -d '{"matn":"salom"}' http://qaydnoma.lab/api/qayd`],
      check: ({ output }) => output.includes('201 Created') && output.includes('Location: /api/qayd/3'),
    },
    {
      id: 'delete',
      text: "Endi `DELETE` metodini sinab ko'ring.",
      hint: '`curl -i -X DELETE http://qaydnoma.lab/api/qayd` → 405 Method Not Allowed — server ruxsat etilgan metodlarni `Allow` da qaytaradi.',
      solution: ['curl -i -X DELETE http://qaydnoma.lab/api/qayd'],
      check: ({ output }) => output.includes('405 Method Not Allowed'),
    },
    {
      id: 'error-500',
      text: "`/xato` sahifasi server xatosini qaytaradi. Javob tanasida nima ko'rinyapti va bu nega xavfli?",
      hint: "`curl -i http://qaydnoma.lab/xato` → 500 va Python traceback: fayl yo'li, kod qatori, baza jadvali nomi. Foydalanuvchiga umumiy xabar ko'rsatilishi, tafsilot esa logga yozilishi kerak (OWASP 2025 A10).",
      solution: ['curl -i http://qaydnoma.lab/xato'],
      check: ({ output }) => output.includes('500 Internal Server Error') && output.includes('Traceback'),
    },
    {
      id: 'cookie',
      teach: ['curl -c FAYL'],
      text: "Foydalanuvchi sifatida kiring va server bergan cookie'ni saqlang. Cookie'da qanday atributlar bor?",
      hint: "`curl -i -c cookies.txt -d 'user=talaba&parol=lab123' http://qaydnoma.lab/login` → `Set-Cookie: sid=...; Path=/; HttpOnly; Secure; SameSite=Lax`. HttpOnly — JavaScript o'qiy olmaydi, Secure — faqat HTTPS orqali, SameSite — boshqa saytdan so'rovlarda yuborilmaydi.",
      solution: ["curl -i -c cookies.txt -d 'user=talaba&parol=lab123' http://qaydnoma.lab/login"],
      check: ({ state, output }) => output.includes('HttpOnly; Secure; SameSite=Lax') && (fileAt(state, `${HOME}/cookies.txt`) ?? '').includes('sid\t7c1e9a44f0'),
    },
    {
      id: 'session',
      teach: ['curl -b COOKIE'],
      text: "Sessiya: HTTP o'zi holatni eslamaydi — server sizni cookie orqali taniydi. Cookie bilan va cookie'siz `/profil` ni oching.",
      hint: '`curl -b cookies.txt http://qaydnoma.lab/profil` → profil; `curl -i http://qaydnoma.lab/profil` → 302 login sahifasiga.',
      solution: ['curl -b cookies.txt http://qaydnoma.lab/profil'],
      check: ({ line, output }) => runs(line, 'curl', '-b') && output.includes('Profil: talaba'),
    },
    {
      id: 'challenge-codes',
      challenge: true,
      text: "Yakuniy topshiriq: saytning yo'llari uchun holat kodlari jadvalini yasang. `/ /eski /aksiya /admin /yashirin /yoq /xato` uchun har qatorda `YO'L KOD` ko'rinishida `kodlar.txt` ga yozing.",
      hint: "`for p in / /eski /aksiya /admin /yashirin /yoq /xato; do echo \"$p $(curl -s -o /dev/null -w '%{http_code}' http://qaydnoma.lab$p)\"; done > kodlar.txt` — `-w '%{http_code}'` faqat kodni chiqaradi.",
      solution: ["for p in / /eski /aksiya /admin /yashirin /yoq /xato; do echo \"$p $(curl -s -o /dev/null -w '%{http_code}' http://qaydnoma.lab$p)\"; done > kodlar.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/kodlar.txt`) ?? '').map((l) => l.trim()).join('|') === STATUS_PATHS.map(([p, c]) => `${p} ${c}`).join('|'),
    },
  ],
};


/* ── 5. HTTPS and TLS ──────────────────────────────────────────────────── */

const SAN = ['qaydnoma.lab', 'www.qaydnoma.lab', 'api.qaydnoma.lab', 'vpn.qaydnoma.lab', 'staging-ichki.qaydnoma.lab'];
const INTERMEDIATE = 'C=UZ, O=KiberAkademiya Lab, CN=KiberAkademiya Lab Intermediate CA R2';
const ROOT_CA = 'C=UZ, O=KiberAkademiya Lab, CN=KiberAkademiya Lab Root CA';
const OLD_SUBJECT = 'C=UZ, O=Qaydnoma, CN=eski.qaydnoma.lab';
const PASSWORD_SEEN = 'Kuz2026!';

function tlsCapture(): string {
  const c = new Capture();
  const pc = '10.10.10.31';
  // The same login twice: over plain HTTP (readable) and over HTTPS (only the server name is visible).
  c.tcp(at(12, 0, 1), pc, 52201, '10.10.10.70', 80, [
    { c: httpPost('eski.qaydnoma.lab', '/login', `user=malika&parol=${encodeURIComponent(PASSWORD_SEEN)}`, 'Mozilla/5.0'), s: httpResponse(302, 'Found', '', 'text/html', ['Location: /panel']) },
  ]);
  c.tls(at(12, 0, 5), pc, 52202, '10.10.10.60', 'qaydnoma.lab', [640, 5120]);
  return c.build();
}
const TLS_PCAP = tlsCapture();

const TLS_HOSTS: NetHost[] = [
  {
    ip: '10.10.10.60',
    names: SAN,
    ports: { 80: 'nginx 1.24.0', 443: 'nginx 1.24.0' },
    tls: { subject: 'CN=qaydnoma.lab', issuer: INTERMEDIATE, notBefore: '2026-09-01T00:00:00Z', notAfter: '2026-12-30T23:59:59Z', san: SAN, chain: [{ subject: INTERMEDIATE, issuer: ROOT_CA }] },
    nse: { '443/ssl-cert': `Subject: commonName=qaydnoma.lab\nSubject Alternative Name: ${SAN.map((s) => `DNS:${s}`).join(', ')}\nIssuer: commonName=KiberAkademiya Lab Intermediate CA R2\nNot valid after:  2026-12-30T23:59:59` },
  },
  {
    ip: '10.10.10.70',
    names: ['eski.qaydnoma.lab'],
    ports: { 80: 'Apache httpd 2.4.41', 443: 'Apache httpd 2.4.41' },
    tls: { subject: OLD_SUBJECT, issuer: OLD_SUBJECT, notBefore: '2024-10-01T00:00:00Z', notAfter: '2026-10-01T00:00:00Z', versions: ['TLSv1', 'TLSv1.1', 'TLSv1.2'], san: ['eski.qaydnoma.lab'] },
    nse: { '443/ssl-enum-ciphers': 'TLSv1.0:\n  ciphers:\n    TLS_RSA_WITH_AES_128_CBC_SHA (rsa 2048) - C\n  warnings:\n    Deprecated protocol version\nTLSv1.2:\n  ciphers:\n    TLS_ECDHE_RSA_WITH_AES_256_GCM_SHA384 (secp256r1) - A\nleast strength: C' },
  },
];

export const ntTls: Lab = {
  id: 'tr05-tls',
  title: 'HTTPS va TLS: shifrlash, handshake va sertifikatlar',
  summary: "HTTP va HTTPS trafikda (ochiq parol vs faqat SNI), simmetrik (enc -aes-256-cbc) va asimmetrik (genpkey, pkeyutl) shifrlash, TLS handshake, sertifikat va ishonch zanjiri (s_client -showcerts), SAN'dan subdomenlar, eskirgan sertifikat va TLS versiyalari.",
  minutes: 50,
  level: 2,
  intro:
    "HTTPS = HTTP + **TLS**. TLS ikki xil shifrlashni birlashtiradi:\n\n" +
    "| | Simmetrik (AES) | Asimmetrik (RSA, ECDHE) |\n|---|---|---|\n| Kalit | bitta, ikkala tomonda bir xil | juft: ochiq (public) + maxfiy (private) |\n| Tezlik | juda tez | sekin |\n| TLS'da | ma'lumotni shifrlaydi | kalitni xavfsiz kelishib olish va server haqiqiyligini isbotlash |\n\n" +
    "```\nmijoz ── ClientHello (TLS versiyalari, shifrlar, SNI=qaydnoma.lab) ──▶ server\nmijoz ◀── ServerHello + sertifikat (ochiq kalit, CA imzosi) ─────────── server\n       kalit almashinuvi → ikkala tomonda bir xil simmetrik kalit\nmijoz ◀══════════ shifrlangan HTTP (AES-GCM) ══════════▶ server\n```\n\n" +
    "Sertifikatga **ishonch zanjiri** orqali ishoniladi: server sertifikati ← oraliq CA ← root CA (brauzer yoki OS ichida). Burp Suite HTTPS'ni o'z CA'si bilan yangi sertifikat yasab \"ochadi\" — shuning uchun Burp CA brauzerga qo'lda o'rnatiladi.\n\n" +
    "Bu labdagi `enc`, `genpkey` va `pkeyutl` fayllari **simulyatsiya** (haqiqiy AES/RSA emas), lekin qoidasi haqiqiy: noto'g'ri parol yoki boshqa kalit faylni ocha olmaydi.",
  shell: () => ({
    host: 'kali',
    net: { hosts: TLS_HOSTS },
    fs: { home: { talaba: { 'tls.pcap': TLS_PCAP, 'shartnoma.txt': "Qaydnoma — maxfiy shartnoma loyihasi\n", 'xat.txt': 'Uchrashuv payshanba 10:00 da\n' } }, tmp: dir({}, 0o1777, 'root') },
  }),
  tasks: [
    {
      id: 'http-plain',
      teach: ['tshark'],
      text: "`tls.pcap` da bitta login HTTP orqali, ikkinchisi HTTPS orqali yuborilgan. Avval HTTP so'rovining tanasini o'qing.",
      hint: "`tshark -r tls.pcap -Y http.request -T fields -e http.file_data` → `user=malika&parol=Kuz2026%21` — `%21` bu `!`. Tarmoqdagi har kim shuni ko'radi.",
      solution: ['tshark -r tls.pcap -Y http.request -T fields -e http.file_data'],
      check: ({ output }) => output.includes('parol=Kuz2026'),
    },
    {
      id: 'https-sni',
      text: "Endi HTTPS ulanishidan nimani o'qiy olasiz? TLS paketlarining server nomi (SNI) maydonini chiqaring.",
      hint: "`tshark -r tls.pcap -Y tls.handshake.type -T fields -e tls.handshake.type -e tls.handshake.extensions_server_name` — ClientHello'da sayt nomi ochiq ko'rinadi, ma'lumotning o'zi esa shifrlangan.",
      solution: ['tshark -r tls.pcap -Y tls.handshake.type -T fields -e tls.handshake.type -e tls.handshake.extensions_server_name'],
      check: ({ output }) => output.includes('qaydnoma.lab'),
    },
    {
      id: 'sym-enc',
      teach: ['openssl enc -aes-256-cbc'],
      text: "Simmetrik shifrlash: `shartnoma.txt` ni AES-256 bilan `Lab-Parol-1` paroli orqali `shartnoma.enc` ga shifrlang. Keyin shifrlangan faylni `cat` bilan ko'ring.",
      hint: '`openssl enc -aes-256-cbc -pbkdf2 -in shartnoma.txt -out shartnoma.enc -k Lab-Parol-1`, keyin `cat shartnoma.enc` — o\'qib bo\'lmaydi.',
      solution: ['openssl enc -aes-256-cbc -pbkdf2 -in shartnoma.txt -out shartnoma.enc -k Lab-Parol-1', 'cat shartnoma.enc'],
      check: ({ state }) => (fileAt(state, `${HOME}/shartnoma.enc`) ?? '').startsWith('Salted__'),
    },
    {
      id: 'sym-dec',
      text: "Ochishga urinib ko'ring: avval noto'g'ri parol bilan, keyin to'g'risi bilan (`-d`).",
      hint: '`openssl enc -d -aes-256-cbc -pbkdf2 -in shartnoma.enc -k xato` → bad decrypt; `-k Lab-Parol-1` bilan — asl matn. Muammo: parolni qabul qiluvchiga qanday xavfsiz yetkazasiz?',
      solution: ['openssl enc -d -aes-256-cbc -pbkdf2 -in shartnoma.enc -k xato', 'openssl enc -d -aes-256-cbc -pbkdf2 -in shartnoma.enc -k Lab-Parol-1'],
      check: ({ output }) => output.includes('maxfiy shartnoma'),
    },
    {
      id: 'keypair',
      teach: ['openssl genpkey', 'openssl pkey'],
      text: "Asimmetrik shifrlash shu muammoni yechadi. Bob uchun kalit juftligini yarating: maxfiy kalit `bob.key`, undan ochiq kalit `bob.pub`.",
      hint: '`openssl genpkey -algorithm RSA -out bob.key`, keyin `openssl pkey -in bob.key -pubout -out bob.pub`. Ochiq kalitni hammaga berish mumkin, maxfiysini — hech kimga.',
      solution: ['openssl genpkey -algorithm RSA -out bob.key', 'openssl pkey -in bob.key -pubout -out bob.pub'],
      check: ({ state }) => (fileAt(state, `${HOME}/bob.pub`) ?? '').includes('BEGIN PUBLIC KEY') && (fileAt(state, `${HOME}/bob.key`) ?? '').includes('BEGIN PRIVATE KEY'),
    },
    {
      id: 'pub-encrypt',
      teach: ['openssl pkeyutl'],
      text: "Alisa Bob'ning **ochiq** kaliti bilan `xat.txt` ni `xat.enc` ga shifrlaydi.",
      hint: '`openssl pkeyutl -encrypt -pubin -inkey bob.pub -in xat.txt -out xat.enc`',
      solution: ['openssl pkeyutl -encrypt -pubin -inkey bob.pub -in xat.txt -out xat.enc'],
      check: ({ state }) => (fileAt(state, `${HOME}/xat.enc`) ?? '').length > 0 && !(fileAt(state, `${HOME}/xat.enc`) ?? '').includes('Uchrashuv'),
    },
    {
      id: 'priv-decrypt',
      text: "Xatni ochishga urinib ko'ring: avval ochiq kalit bilan, keyin Bob'ning maxfiy kaliti bilan.",
      hint: '`openssl pkeyutl -decrypt -inkey bob.pub -in xat.enc` → xato; `openssl pkeyutl -decrypt -inkey bob.key -in xat.enc` → xat. Ochiq kalit faqat qulflaydi, ochish — faqat maxfiy kalit bilan.',
      solution: ['openssl pkeyutl -decrypt -inkey bob.pub -in xat.enc', 'openssl pkeyutl -decrypt -inkey bob.key -in xat.enc'],
      check: ({ line, output }) => line.includes('bob.key') && output.includes('Uchrashuv payshanba'),
    },
    {
      id: 's-client',
      teach: ['openssl s_client -connect'],
      text: "Endi haqiqiy TLS: `qaydnoma.lab:443` ga ulanib, sertifikat, protokol versiyasi va shifrni ko'ring.",
      hint: '`openssl s_client -connect qaydnoma.lab:443` → `New, TLSv1.3, Cipher is TLS_AES_256_GCM_SHA384`, `Verify return code: 0 (ok)`.',
      solution: ['openssl s_client -connect qaydnoma.lab:443'],
      check: ({ line, output }) => line.includes('s_client') && output.includes('TLSv1.3') && output.includes('Verify return code: 0 (ok)'),
    },
    {
      id: 'chain',
      teach: ['openssl s_client -showcerts'],
      text: "Ishonch zanjirini to'liq ko'ring: server sertifikatini kim imzolagan va uni kim?",
      hint: '`openssl s_client -connect qaydnoma.lab:443 -showcerts` → `0 s:CN=qaydnoma.lab i:...Intermediate CA R2`, `1 s:...Intermediate CA R2 i:...Root CA`.',
      solution: ['openssl s_client -connect qaydnoma.lab:443 -showcerts'],
      check: ({ line, output }) => line.includes('-showcerts') && output.includes(' 1 s:') && output.includes('Root CA'),
    },
    {
      id: 'san',
      teach: ['openssl x509 -text -noout'],
      text: "Sertifikat razvedkada: unga yozilgan barcha nomlarni (Subject Alternative Name) ko'ring. Qaysi biri ichki tizimga o'xshaydi?",
      hint: '`openssl s_client -connect qaydnoma.lab:443 | openssl x509 -noout -text | grep DNS:` → `staging-ichki.qaydnoma.lab` — sertifikat ochiq bo\'lgani uchun ichki nomlar ham oshkor bo\'ladi (Certificate Transparency loglarida ham).',
      solution: ['openssl s_client -connect qaydnoma.lab:443 | openssl x509 -noout -text | grep DNS:'],
      check: ({ output }) => output.includes('DNS:staging-ichki.qaydnoma.lab'),
    },
    {
      id: 'expired',
      text: "Eski server `eski.qaydnoma.lab:443` ning sertifikatini tekshiring: kim imzolagan va qachon tugagan?",
      hint: '`openssl s_client -connect eski.qaydnoma.lab:443 | openssl x509 -noout -subject -issuer -dates` → subject = issuer (self-signed) va `notAfter` 2026-yil oktabr — muddati o\'tgan.',
      solution: ['openssl s_client -connect eski.qaydnoma.lab:443 | openssl x509 -noout -subject -issuer -dates'],
      check: ({ output }) => output.includes('notAfter=Oct') && output.includes('issuer=C = UZ, O = Qaydnoma'),
    },
    {
      id: 'tls1',
      teach: ['openssl s_client -tls1_2'],
      text: "Eskirgan TLS versiyalari: ikkala serverga faqat TLS 1.0 bilan ulanib ko'ring (`-tls1`). Qaysi biri qabul qiladi?",
      hint: '`openssl s_client -connect qaydnoma.lab:443 -tls1` → alert protocol version (yaxshi); `openssl s_client -connect eski.qaydnoma.lab:443 -tls1` → ulandi — topilma: TLS 1.0/1.1 2021-yildan rasman eskirgan (RFC 8996).',
      solution: ['openssl s_client -connect qaydnoma.lab:443 -tls1', 'openssl s_client -connect eski.qaydnoma.lab:443 -tls1'],
      check: ({ line, output }) => line.includes('eski') && line.includes('-tls1') && output.includes('New, TLSv1,'),
    },
    {
      id: 'nmap-ssl',
      teach: ['nmap --script NOM'],
      text: "Xuddi shuni nmap skripti bilan ham tekshirish mumkin: `eski` serverdagi protokollar va shifrlar ro'yxati.",
      hint: '`nmap --script ssl-enum-ciphers -p 443 eski.qaydnoma.lab` → TLSv1.0 "Deprecated protocol version", eng past baho C.',
      solution: ['nmap --script ssl-enum-ciphers -p 443 eski.qaydnoma.lab'],
      check: ({ line, output }) => runs(line, 'nmap') && output.includes('ssl-enum-ciphers') && output.includes('Deprecated protocol version'),
    },
    {
      id: 'challenge-san',
      challenge: true,
      text: "Yakuniy topshiriq: `qaydnoma.lab` sertifikatidagi barcha DNS nomlarini (har biri alohida qatorda, alifbo tartibida, `DNS:` siz) `nomlar.txt` ga yozing — keyingi razvedka bosqichi uchun ro'yxat.",
      hint: "`openssl s_client -connect qaydnoma.lab:443 | openssl x509 -noout -text | grep DNS: | tr ',' '\\n' | sed 's/ *DNS://' | sort > nomlar.txt`",
      solution: ["openssl s_client -connect qaydnoma.lab:443 | openssl x509 -noout -text | grep DNS: | tr ',' '\\n' | sed 's/ *DNS://' | sort > nomlar.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/nomlar.txt`) ?? '').map((l) => l.trim()).join(',') === [...SAN].sort().join(','),
    },
  ],
};

/* ── 6. Proxies, VPN and SSH tunnels ───────────────────────────────────── */

const MY_IP = '10.10.10.2';
const GRAFANA_VERSION = '10.4.2';

const TUNNEL_HOSTS: NetHost[] = [
  { ip: '10.10.10.90', names: ['myip.lab'], ports: { 80: 'nginx 1.24.0' }, web: { '/': (req: HttpRequest): WebPage => ({ headers: { 'Content-Type': 'text/plain' }, body: `Siz: ${req.client}` }) } },
  { ip: '10.10.10.8', names: ['proxy.lab'], ports: { 3128: 'Squid http proxy 6.6' }, proxy: { port: 3128, kind: 'http' } },
  { ip: '10.10.10.5', names: ['bastion.lab'], ports: { 22: 'OpenSSH 9.6p1 Debian' } },
  { ip: '10.20.0.8', names: ['panel.ichki'], ports: { 80: 'nginx 1.24.0' }, via: ['bastion.lab'], web: { '/': (req: HttpRequest): WebPage => ({ body: `Ichki boshqaruv paneli (so'rov ${req.client} dan keldi)` }) } },
  {
    ip: '10.20.0.10',
    names: ['grafana.ichki'],
    ports: { 80: 'Grafana http' },
    via: ['bastion.lab'],
    web: { '/api/health': { headers: { 'Content-Type': 'application/json' }, body: `{"commit":"lab","database":"ok","version":"${GRAFANA_VERSION}"}` } },
  },
  {
    ip: '10.10.10.60',
    names: ['www.qaydnoma.lab'],
    ports: { 80: 'nginx 1.24.0' },
    web: { '/': { headers: { Via: '1.1 nginx (reverse proxy)', 'X-Backend': 'app01:8000' }, body: '<h1>Qaydnoma</h1>' } },
  },
];

const PROXYCHAINS = '# proxychains.conf\nstrict_chain\nproxy_dns\n\n[ProxyList]\n# standart: Tor\nsocks4 127.0.0.1 9050\n';
const WG_CONF = '[Interface]\nAddress = 10.99.0.12/32\nPrivateKey = SOXTA-lab-kalit=\nDNS = 10.20.0.1\n\n[Peer]\nPublicKey = SOXTA-server-kaliti=\nEndpoint = vpn.qaydnoma.lab:51820\n# Faqat ichki tarmoq VPN orqali (split tunnel); internet odatdagidek\nAllowedIPs = 10.20.0.0/16\n';

export const ntTunnel: Lab = {
  id: 'tr06-tunnel',
  title: 'Proxy, VPN va SSH tunnellar',
  summary: "Forward va reverse proxy, HTTP va SOCKS farqi (curl -x, --socks5), VPN (WireGuard sozlamasi, split tunnel), SSH tunnel: local (-L), remote (-R), dynamic (-D), proxychains va pivoting poydevori — ichki tarmoqqa bastion orqali kirish.",
  minutes: 45,
  level: 3,
  intro:
    "Kompaniyaning ichki tarmog'i (10.20.0.0/16) tashqaridan yopiq. Unga kirishning yagona yo'li — **bastion** server (SSH). Administrator sifatida ichki panelga tunnel orqali kirasiz (ruxsat bor).\n\n" +
    "```\nsiz (10.10.10.2) ──SSH──▶ bastion.lab ───▶ panel.ichki (10.20.0.8)\n     localhost:8080 ═══ tunnel ═══════════▶ grafana.ichki (10.20.0.10)\n```\n\n" +
    "| | Nima qiladi |\n|---|---|\n| **Forward proxy** | mijoz nomidan internetga chiqadi (server proxy manzilini ko'radi) |\n| **Reverse proxy** | server oldida turadi, so'rovlarni ichki ilovaga uzatadi (nginx) |\n| **SOCKS** | har qanday TCP trafikni uzatadi; **HTTP proxy** — faqat HTTP(S) |\n| **VPN** | butun tarmoq trafigini shifrlangan tunnelda olib o'tadi |\n\n" +
    "Pentestda xuddi shu texnika **pivoting** deyiladi: bitta egallangan mashina orqali keyingi tarmoqqa o'tish. Himoya: bastion'ga kirishni MFA bilan cheklash, `AllowTcpForwarding` ni kerak bo'lmasa o'chirish va tunnellarni loglash.",
  shell: () => ({
    host: 'kali',
    net: { ip: `${MY_IP}/24`, hosts: TUNNEL_HOSTS },
    fs: { home: { talaba: {} }, etc: { 'proxychains4.conf': file(PROXYCHAINS, 0o644, 'root'), wireguard: dir({ 'wg0.conf': file(WG_CONF, 0o600, 'root') }, 0o700, 'root') }, tmp: dir({}, 0o1777, 'root') },
  }),
  tasks: [
    {
      id: 'myip',
      text: "Tashqi server sizni qaysi manzildan ko'radi? `myip.lab` ga so'rov yuboring.",
      hint: '`curl http://myip.lab/` → `Siz: 10.10.10.2`.',
      solution: ['curl http://myip.lab/'],
      check: ({ output }) => output === `Siz: ${MY_IP}`,
    },
    {
      id: 'forward-proxy',
      teach: ['curl -x PROXY'],
      text: "Endi xuddi shu so'rovni kompaniyaning HTTP proxy'si (`proxy.lab:3128`) orqali yuboring. Server endi kimni ko'radi?",
      hint: '`curl -x http://proxy.lab:3128 http://myip.lab/` → `Siz: 10.10.10.8` — forward proxy so\'rovni o\'z nomidan yubordi.',
      solution: ['curl -x http://proxy.lab:3128 http://myip.lab/'],
      check: ({ line, output }) => runs(line, 'curl', '-x') && output === 'Siz: 10.10.10.8',
    },
    {
      id: 'socks-vs-http',
      teach: ['curl --socks5 HOST:PORT'],
      text: "HTTP proxy SOCKS emas. `proxy.lab:3128` ni SOCKS5 sifatida ishlatib ko'ring — nima bo'ladi?",
      hint: '`curl --socks5 proxy.lab:3128 http://myip.lab/` → SOCKS5 xatosi: protokollar boshqa-boshqa.',
      solution: ['curl --socks5 proxy.lab:3128 http://myip.lab/'],
      check: ({ line, output }) => line.includes('--socks5') && output.includes('SOCKS5'),
    },
    {
      id: 'reverse-proxy',
      text: "Reverse proxy: `www.qaydnoma.lab` ning javob header'larini ko'ring. Javobni aslida kim bergan?",
      hint: '`curl -I http://www.qaydnoma.lab/` → `Via: 1.1 nginx (reverse proxy)` va `X-Backend: app01:8000` — ichki ilova nomi oshkor bo\'lyapti (bu ham topilma: header\'ni olib tashlash kerak).',
      solution: ['curl -I http://www.qaydnoma.lab/'],
      check: ({ output }) => output.includes('X-Backend: app01:8000'),
    },
    {
      id: 'internal-closed',
      text: "Ichki panelga to'g'ridan-to'g'ri kirib ko'ring.",
      hint: '`curl http://panel.ichki/` → Timeout: ichki tarmoq tashqaridan yopiq. `ping panel.ichki` ham javob bermaydi.',
      solution: ['curl http://panel.ichki/'],
      check: ({ line, output }) => line.includes('panel.ichki') && output.includes('Timeout'),
    },
    {
      id: 'ssh-L',
      teach: ['ssh -L', 'ssh -f', 'ssh -N'],
      text: "Local forwarding: o'z kompyuteringizning 8080-portini bastion orqali `panel.ichki:80` ga ulang. Tunnel fonda ishlasin.",
      hint: '`ssh -f -N -L 8080:panel.ichki:80 admin@bastion.lab` — `-L LOKAL_PORT:NISHON:NISHON_PORT`, `-N` buyruqsiz, `-f` fonga.',
      solution: ['ssh -f -N -L 8080:panel.ichki:80 admin@bastion.lab'],
      check: ({ state }) => state.servers?.fwd?.[8080]?.kind === 'L',
    },
    {
      id: 'use-L',
      text: "Endi panelni o'z kompyuteringizdagi `localhost:8080` orqali oching. Panel so'rovni kimdan kelgan deb ko'radi?",
      hint: '`curl http://localhost:8080/` → so\'rov bastion\'dan (10.10.10.5) kelgan: ichki tarmoq uchun siz bastion\'siz.',
      solution: ['curl http://localhost:8080/'],
      check: ({ line, output }) => line.includes('localhost:8080') && output.includes('10.10.10.5'),
    },
    {
      id: 'see-tunnel',
      text: "Tunnel tizimda qanday ko'rinadi? Tinglanayotgan portlar va ssh jarayonini toping.",
      hint: "`ss -tln` → `127.0.0.1:8080`; `ps aux | grep ssh` → `ssh -f -N -L ...` jarayoni. Himoyachi bastion'da shunday tunnellarni loglaydi.",
      solution: ['ss -tln'],
      check: ({ line, output }) => runs(line, 'ss') && output.includes('127.0.0.1:8080'),
    },
    {
      id: 'ssh-D',
      teach: ['ssh -D'],
      text: "Har bir ichki xizmat uchun alohida -L ochish noqulay. Dynamic forwarding bilan 1080-portda SOCKS proxy oching.",
      hint: '`ssh -f -N -D 1080 admin@bastion.lab`',
      solution: ['ssh -f -N -D 1080 admin@bastion.lab'],
      check: ({ state }) => state.servers?.fwd?.[1080]?.kind === 'D',
    },
    {
      id: 'use-D',
      text: "SOCKS tunnel orqali boshqa ichki xizmatga — `grafana.ichki` ning `/api/health` sahifasiga murojaat qiling.",
      hint: '`curl --socks5 127.0.0.1:1080 http://grafana.ichki/api/health`',
      solution: ['curl --socks5 127.0.0.1:1080 http://grafana.ichki/api/health'],
      check: ({ line, output }) => line.includes('--socks5') && output.includes('"database":"ok"'),
    },
    {
      id: 'proxychains',
      text: "Ko'p vositalar SOCKS'ni o'zi bilmaydi — ularni `proxychains` o'raydi. Uning sozlamasidagi Tor qatorini (`socks4 127.0.0.1 9050`) sizning tunnelingizga — `socks5 127.0.0.1 1080` ga almashtiring.",
      hint: "`sudo sed -i 's/^socks4 127.0.0.1 9050$/socks5 127.0.0.1 1080/' /etc/proxychains4.conf`, keyin `tail -n 2 /etc/proxychains4.conf`. Ishlatish: `proxychains nmap ...`, `proxychains curl ...`.",
      solution: ["sudo sed -i 's/^socks4 127.0.0.1 9050$/socks5 127.0.0.1 1080/' /etc/proxychains4.conf"],
      check: ({ state }) => {
        const c = fileAt(state, '/etc/proxychains4.conf') ?? '';
        return /^socks5 127\.0\.0\.1 1080$/m.test(c) && !/^socks4 127\.0\.0\.1 9050$/m.test(c);
      },
    },
    {
      id: 'ssh-R',
      teach: ['ssh -R'],
      text: "Remote forwarding — teskari yo'nalish: bastion'dagi portni sizning kompyuteringizga ulaydi. `ssh -R 9000:127.0.0.1:22 admin@bastion.lab` ni bajarib, izohni o'qing.",
      hint: "Bastion'dagi 9000-port endi sizning 22-portingizga olib keladi. Hujumchilar shu usul bilan NAT ortidagi mashinadan tashqariga \"teskari\" yo'l ochadi — shuning uchun himoyada chiquvchi SSH ham kuzatiladi.",
      solution: ['ssh -R 9000:127.0.0.1:22 admin@bastion.lab'],
      check: ({ line, output }) => line.includes('-R') && output.includes('Remote forwarding'),
    },
    {
      id: 'vpn',
      text: "VPN: kompaniyaning WireGuard sozlamasini o'qing. Qaysi tarmoq VPN orqali boradi (AllowedIPs)? Uni `vpn.txt` ga yozing.",
      hint: "`sudo cat /etc/wireguard/wg0.conf` → `AllowedIPs = 10.20.0.0/16` — split tunnel: faqat ichki tarmoq VPN'da, internet odatdagidek. `0.0.0.0/0` bo'lsa — butun trafik VPN orqali (full tunnel).",
      solution: ['sudo cat /etc/wireguard/wg0.conf', 'echo 10.20.0.0/16 > vpn.txt'],
      check: ({ state }) => answer(state, 'vpn.txt') === '10.20.0.0/16',
    },
    {
      id: 'close-tunnel',
      teach: ['kill'],
      text: "Ish tugadi — 8080 tunnelini yoping va panel endi ochilmasligini tekshiring.",
      hint: "`ps aux | grep 'ssh -f'` → PID, `kill PID`; keyin `curl http://localhost:8080/` → ulanib bo'lmaydi. Ochiq qolgan tunnel — keraksiz eshik.",
      solution: ['pkill -f 8080:panel', 'curl http://localhost:8080/'],
      check: ({ line, output }) => line.includes('localhost:8080') && output.includes("Couldn't connect"),
    },
    {
      id: 'challenge-grafana',
      challenge: true,
      text: "Yakuniy topshiriq: SOCKS tunneli orqali `grafana.ichki` versiyasini aniqlang va `grafana.txt` ga faqat versiya raqamini yozing (masalan `10.4.2`) — eskirgan versiya bo'lsa, yangilash tavsiyasi hisobotga kiradi.",
      hint: "`curl -s --socks5 127.0.0.1:1080 http://grafana.ichki/api/health | jq -r .version > grafana.txt`",
      solution: ['curl -s --socks5 127.0.0.1:1080 http://grafana.ichki/api/health | jq -r .version > grafana.txt'],
      check: ({ state }) => answer(state, 'grafana.txt') === GRAFANA_VERSION,
    },
  ],
};

