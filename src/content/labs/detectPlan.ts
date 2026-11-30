import type { Lab } from '../types';
import type { SiemEvent } from '../../engine/siem/types';
import { cell, column } from '../../engine/siem';
import { strftime } from '../../engine/siem/values';
import { colIs, prng, rowWhere, utc } from './siem';
import { spl } from './run';

/*
 * Detection labs for the course plan's attack modules (2–5). The plan teaches these attacks on legal platforms; the
 * app practises the other side: finding their traces in logs and telling an authorised tester from an attacker.
 * No attack is carried out here — the logs only hold the well-known test strings a WAF or a SIEM rule looks for.
 */

/* ── 1. Web attacks in the SIEM (modules 2–3) ────────────────────────── */

const WEB_HOST = 'qaydnoma-web-01';
const TESTER = '198.51.100.50';
const ATTACKER = '203.0.113.99';
const SPRAYER = '203.0.113.140';
const VICTIM = 'malika';
const ATTACKER_USER = 'olimjon2';
const DAY = '2026-11-25';

const USERS = ['aziz', 'dilnoza', 'nodira', 'jasur', 'malika', 'bekzod', 'sardor', 'kamola', 'umid', 'zarina'];
const USER_IP: Record<string, string> = Object.fromEntries(USERS.map((u, i) => [u, `192.0.2.${21 + i * 4}`]));
const SPRAY_LIST = ['admin', 'test', 'info', 'aziz', 'support', 'malika', 'manager', 'kassa', 'hr', 'buxgalter', 'demo', 'office', 'dilnoza', 'guest', 'sales', 'root'];
const BROWSER = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36';
const TESTER_UA = 'Mozilla/5.0 (X11; Linux x86_64) PT-2026-07';
const ATTACKER_UA = 'Mozilla/5.0 (X11; Linux x86_64; rv:128.0) Gecko/20100101 Firefox/128.0';
const SPRAY_UA = 'python-requests/2.32.3';

const clf = (t: number) => strftime(t, '%d/%b/%Y:%H:%M:%S +0000');

interface Probe {
  category: 'sqli' | 'xss' | 'lfi' | 'ssrf' | 'ssti';
  method: string;
  path: string;
  /** Response when the request reaches the application. */
  status: number;
  bytes: number;
  msg: string;
}

// /api/* sits behind a WAF policy left in detection-only mode — the finding the lab leads to.
const blocks = (path: string) => !path.startsWith('/api/');

const TESTER_PROBES: Probe[] = [
  { category: 'sqli', method: 'GET', path: "/qidiruv?q=' OR '1'='1", status: 200, bytes: 1210, msg: 'SQL Injection Attack Detected' },
  { category: 'sqli', method: 'GET', path: "/api/qidiruv?q=salom'", status: 500, bytes: 188, msg: 'SQL Injection Attack Detected' },
  { category: 'xss', method: 'GET', path: '/qidiruv?q=<script>alert(1)</script>', status: 200, bytes: 1210, msg: 'XSS Attack Detected' },
  { category: 'xss', method: 'GET', path: '/profil?ism=<img src=x onerror=alert(1)>', status: 200, bytes: 2300, msg: 'XSS Attack Detected' },
  { category: 'lfi', method: 'GET', path: '/sahifa?p=../../../../etc/passwd', status: 400, bytes: 150, msg: 'Path Traversal Attack (/../)' },
  { category: 'ssrf', method: 'GET', path: '/api/preview?url=http://127.0.0.1:8080/', status: 400, bytes: 92, msg: 'Possible SSRF: local address in parameter' },
  { category: 'ssti', method: 'GET', path: '/api/salom?ism={{7*7}}', status: 200, bytes: 64, msg: 'Template Injection Attempt' },
];

const SQLI_OK_PATH = "/api/qidiruv?q=x' UNION SELECT login,parol_hash FROM users--";
const SQLI_OK_BYTES = 48213;
const LFI_OK_PATH = '/api/export?file=../../config.py';
const SSRF_TARGETS = ['http://169.254.169.254/latest/meta-data/', 'http://127.0.0.1:6379/', 'http://10.10.0.5/admin'];

const ATTACKER_PROBES: Probe[] = [
  { category: 'sqli', method: 'GET', path: "/api/qidiruv?q=kitob'", status: 500, bytes: 188, msg: 'SQL Injection Attack Detected' },
  { category: 'sqli', method: 'GET', path: "/api/qidiruv?q=kitob' AND 1=1--", status: 200, bytes: 1460, msg: 'SQL Injection Attack Detected' },
  { category: 'sqli', method: 'GET', path: "/api/qidiruv?q=kitob' AND 1=2--", status: 200, bytes: 96, msg: 'SQL Injection Attack Detected' },
  { category: 'sqli', method: 'GET', path: "/api/qidiruv?q=x' ORDER BY 3--", status: 500, bytes: 188, msg: 'SQL Injection Attack Detected' },
  { category: 'sqli', method: 'GET', path: SQLI_OK_PATH, status: 200, bytes: SQLI_OK_BYTES, msg: 'SQL Injection Attack Detected' },
  { category: 'lfi', method: 'GET', path: '/sahifa?p=../../../../etc/passwd', status: 200, bytes: 2900, msg: 'Path Traversal Attack (/../)' },
  { category: 'lfi', method: 'GET', path: '/api/export?file=../../../../etc/passwd', status: 404, bytes: 70, msg: 'Path Traversal Attack (/../)' },
  { category: 'lfi', method: 'GET', path: LFI_OK_PATH, status: 200, bytes: 1834, msg: 'Path Traversal Attack (/../)' },
  ...SSRF_TARGETS.map((u, i): Probe => ({ category: 'ssrf', method: 'GET', path: `/api/preview?url=${u}`, status: [200, 502, 504][i]!, bytes: [912, 120, 120][i]!, msg: 'Possible SSRF: internal address in parameter' })),
  { category: 'ssti', method: 'GET', path: '/api/salom?ism={{7*7}}', status: 200, bytes: 64, msg: 'Template Injection Attempt' },
  { category: 'xss', method: 'POST', path: '/api/notes', status: 201, bytes: 310, msg: 'XSS Attack Detected' },
];

const XSS_TITLE = 'Chegirma! <script src=//cdn.example/x.js></script>';

interface WebData {
  web: SiemEvent[];
  waf: SiemEvent[];
  app: SiemEvent[];
}

function buildWeb(): WebData {
  const rnd = prng(20261125);
  const web: SiemEvent[] = [];
  const waf: SiemEvent[] = [];
  const app: SiemEvent[] = [];
  let nextNote = 1400;

  const addWeb = (t: number, ip: string, method: string, path: string, status: number, bytes: number, ua: string) => {
    const [uri_path, query] = path.split('?');
    web.push({
      _time: t,
      _raw: `${ip} - - [${clf(t)}] "${method} ${path} HTTP/1.1" ${status} ${bytes} "-" "${ua}"`,
      index: 'web',
      sourcetype: 'access_combined',
      host: WEB_HOST,
      source: '/var/log/nginx/access.log',
      clientip: ip,
      method,
      uri: path,
      uri_path: uri_path!,
      ...(query ? { uri_query: query } : {}),
      status,
      bytes,
      useragent: ua,
    });
  };
  const addApp = (t: number, fields: Record<string, string | number>) => {
    app.push({ _time: t, _raw: JSON.stringify({ ts: strftime(t, '%Y-%m-%dT%H:%M:%SZ'), ...fields }), index: 'app', sourcetype: 'qaydnoma:audit', host: WEB_HOST, source: '/var/log/qaydnoma/audit.json', ...fields });
  };
  const probe = (t: number, ip: string, ua: string, p: Probe) => {
    const blocked = blocks(p.path.split('?')[0]!);
    waf.push({
      _time: t,
      _raw: `${strftime(t, '%Y-%m-%dT%H:%M:%SZ')} waf client=${ip} action=${blocked ? 'blocked' : 'detected'} category=${p.category} uri="${p.path}" msg="${p.msg}"`,
      index: 'waf',
      sourcetype: 'waf:audit',
      host: WEB_HOST,
      source: '/var/log/waf/audit.log',
      clientip: ip,
      method: p.method,
      uri: p.path,
      uri_path: p.path.split('?')[0]!,
      category: p.category,
      action: blocked ? 'blocked' : 'detected',
      msg: p.msg,
    });
    if (blocked) addWeb(t, ip, p.method, p.path, 403, 162, ua);
    else addWeb(t, ip, p.method, p.path, p.status, p.bytes, ua);
  };

  // An ordinary working day: logins, notes, searches, the API used by the mobile app.
  const day0 = utc(`${DAY}T00:00:00Z`);
  for (const user of USERS) {
    const sessions = 2 + Math.floor(rnd() * 3);
    for (let s = 0; s < sessions; s++) {
      const ip = USER_IP[user]!;
      let t = day0 + Math.floor((4 + rnd() * 12) * 3600);
      addWeb(t, ip, 'GET', '/', 200, 5120, BROWSER);
      t += 4;
      addWeb(t, ip, 'POST', '/login', 302, 0, BROWSER);
      addApp(t, { event: 'login', user, src_ip: ip, result: 'success' });
      const actions = 3 + Math.floor(rnd() * 5);
      for (let a = 0; a < actions; a++) {
        t += 30 + Math.floor(rnd() * 400);
        const r = rnd();
        if (r < 0.4) {
          const id = 1000 + Math.floor(rnd() * 380);
          addWeb(t, ip, 'GET', `/api/notes/${id}`, 200, 900 + Math.floor(rnd() * 2500), BROWSER);
          addApp(t, { event: 'note_view', user, src_ip: ip, note_id: id, owner: user });
        } else if (r < 0.6) {
          const id = nextNote++;
          addWeb(t, ip, 'POST', '/api/notes', 201, 310, BROWSER);
          addApp(t, { event: 'note_create', user, src_ip: ip, note_id: id, title: `Qayd ${id}` });
        } else if (r < 0.85) {
          const q = ['hisobot', 'reja', 'kitob', 'uchrashuv', 'parol'][Math.floor(rnd() * 5)]!;
          addWeb(t, ip, 'GET', `/api/qidiruv?q=${q}`, 200, 900 + Math.floor(rnd() * 1100), BROWSER);
        } else addWeb(t, ip, 'GET', '/profil', 200, 2300, BROWSER);
      }
    }
  }

  // The authorised test (PT-2026-07), 09:00–12:00 UTC: every category once or twice, nothing more.
  let t = utc(`${DAY}T09:05:00Z`);
  for (let round = 0; round < 3; round++) {
    for (const p of TESTER_PROBES) {
      t += 40 + Math.floor(rnd() * 200);
      probe(t, TESTER, TESTER_UA, p);
    }
  }

  // The real attacker, 14:10–14:50: some noise, then the API that the WAF only watches.
  t = utc(`${DAY}T14:10:00Z`);
  for (const path of ['/admin', '/.env', '/backup.zip', '/.git/config', '/phpmyadmin/', '/wp-login.php', '/server-status', '/api/debug']) {
    t += 2;
    addWeb(t, ATTACKER, 'GET', path, 404, 153, ATTACKER_UA);
  }
  t += 60;
  addWeb(t, ATTACKER, 'POST', '/register', 302, 0, ATTACKER_UA);
  addApp(t, { event: 'register', user: ATTACKER_USER, src_ip: ATTACKER, result: 'success' });
  for (const p of ATTACKER_PROBES) {
    t += 70 + Math.floor(rnd() * 120);
    probe(t, ATTACKER, ATTACKER_UA, p);
    if (p.category === 'xss') addApp(t, { event: 'note_create', user: ATTACKER_USER, src_ip: ATTACKER, note_id: XSS_NOTE_ID, title: XSS_TITLE });
  }

  // Password spraying, 16:00: one try per account, then the one that worked is used to read other people's notes.
  t = utc(`${DAY}T16:00:00Z`);
  for (const user of SPRAY_LIST) {
    t += 3 + Math.floor(rnd() * 4);
    const ok = user === VICTIM;
    addWeb(t, SPRAYER, 'POST', '/login', ok ? 302 : 401, ok ? 0 : 64, SPRAY_UA);
    addApp(t, { event: 'login', user, src_ip: SPRAYER, result: ok ? 'success' : 'fail' });
  }
  t += 120;
  for (let id = IDOR_FIRST; id < IDOR_FIRST + IDOR_COUNT; id++) {
    t += 2;
    const owner = USERS[id % USERS.length]!;
    addWeb(t, SPRAYER, 'GET', `/api/notes/${id}`, 200, 900 + (id % 7) * 300, SPRAY_UA);
    addApp(t, { event: 'note_view', user: VICTIM, src_ip: SPRAYER, note_id: id, owner });
  }
  return { web, waf, app };
}

const XSS_NOTE_ID = 1477;
const IDOR_FIRST = 1001;
const IDOR_COUNT = 40;
const WEB = buildWeb();

const WAF_TOTAL = WEB.waf.length;
const countBy = (xs: SiemEvent[], f: string) => {
  const m = new Map<string, number>();
  for (const e of xs) m.set(String(e[f]), (m.get(String(e[f])) ?? 0) + 1);
  return m;
};
const WAF_BY_CAT = countBy(WEB.waf, 'category');
const WAF_BY_IP = [...countBy(WEB.waf, 'clientip').entries()].sort((a, b) => b[1] - a[1]);
const WAF_OTHER_IPS = [...new Set(WEB.waf.filter((e) => e.clientip !== TESTER).map((e) => String(e.clientip)))];
const DETECTED_PATHS = [...new Set(WEB.waf.filter((e) => e.action === 'detected').map((e) => String(e.uri_path)))];
const IDOR_SEEN = new Set(WEB.app.filter((e) => e.event === 'note_view' && e.user !== e.owner).map((e) => e.note_id)).size;

const isSpl = (s: { lang: string } | undefined) => s?.lang === 'spl';

export const dtWeb: Lab = {
  id: 'dt01-veb-hujumlar',
  title: "Veb hujumlar izi: SIEM'da SQLi, XSS, LFI, SSRF va IDOR",
  summary: "2–3-modullardagi veb hujumlarni himoyachi ko'zi bilan: WAF va nginx loglarida SQLi, XSS, path traversal, SSRF va SSTI izlari, ruxsat etilgan pentesterni hujumchidan ajratish, WAF o'tkazib yuborgan muvaffaqiyatli hujumlar, password spraying va IDOR — Splunk SPL bilan.",
  minutes: 70,
  level: 2,
  panes: ['siem'],
  intro:
    "Qaydnoma'da 25-noyabr kuni ikki narsa bo'ldi. Ertalab **ruxsat etilgan pentest** (PT-2026-07) o'tdi: tester IP'si `198.51.100.50`, vaqti 09:00–12:00 UTC, User-Agent'ida `PT-2026-07` yozilgan. Kechqurun esa SOC'ga \"ba'zi qaydlarni begona odam o'qigan\" degan shikoyat keldi.\n\n" +
    "Uch indeks bor (vaqtlar UTC):\n\n" +
    "- `index=waf` — veb-ilovaning xavfsizlik devori (WAF): `clientip`, `uri`, `uri_path`, `category` (sqli, xss, lfi, ssrf, ssti), `action` (blocked — to'xtatdi, detected — faqat yozib qo'ydi), `msg`\n" +
    "- `index=web` — nginx access log: `clientip`, `method`, `uri`, `uri_path`, `status`, `bytes`, `useragent`\n" +
    "- `index=app` — ilova audit jurnali: `event` (login, register, note_view, note_create), `user`, `src_ip`, `result`, `note_id`, `owner`, `title`\n\n" +
    "Vazifangiz — hujumlarni bajarish emas, ularning **izini topish**: qaysi urinish shunchaki shovqin, qaysi biri muvaffaqiyatli bo'ldi va nima tuzatilishi kerak. Hujumlarning o'zini qonuniy platformalarda (PortSwigger Academy, TryHackMe, HackNow) mashq qilasiz.",
  shell: () => ({
    fs: { home: { talaba: {} } },
    siem: { now: '2026-11-26T06:00:00Z', indexes: { web: WEB.web, waf: WEB.waf, app: WEB.app } },
  }),
  tasks: [
    {
      id: 'waf-all',
      teach: ['spl:search', 'spl:search index='],
      text: "WAF jurnalidagi barcha hodisalarni chiqaring. Kun davomida WAF nechta hujum urinishini qayd etgan?",
      hint: '`index=waf` — hodisalar soni natija tepasida.',
      solution: [spl('index=waf')],
      check: ({ siem }) => isSpl(siem) && siem!.result.mode === 'events' && siem!.result.rows.length === WAF_TOTAL,
    },
    {
      id: 'by-category',
      teach: ['spl:stats', 'spl:stats by'],
      text: "Urinishlar qaysi turlarga (`category`) bo'linadi? Har tur uchun nechta?",
      hint: '`index=waf | stats count by category`',
      solution: [spl('index=waf | stats count by category')],
      check: ({ siem }) => {
        const r = siem?.result;
        const row = rowWhere(r, 'category', 'sqli');
        return isSpl(siem) && !!row && cell(r!, row, 'count') === String(WAF_BY_CAT.get('sqli')) && r!.rows.length === WAF_BY_CAT.size;
      },
    },
    {
      id: 'by-ip',
      teach: ['spl:sort', 'spl:sort -'],
      text: "Qaysi IP'lar WAF'ga tushgan? Ko'pidan kamiga qarab tartiblang. Birinchi o'rindagi IP kimniki — kirish qismini qayta o'qing.",
      hint: "`index=waf | stats count by clientip | sort - count`. Rejalashtirilgan pentest ham WAF'da xuddi hujumdek ko'rinadi — shuning uchun SOC test vaqti va IP'sini oldindan bilishi kerak.",
      solution: [spl('index=waf | stats count by clientip | sort - count')],
      check: ({ siem }) => isSpl(siem) && column(siem!.result, 'clientip')[0] === WAF_BY_IP[0]![0] && siem!.result.rows.length === WAF_BY_IP.length,
    },
    {
      id: 'not-tester',
      teach: ['spl:search !='],
      text: "Ruxsat etilgan testerni (`198.51.100.50`) chiqarib tashlang. Qolgan hujum urinishlari qaysi IP'lardan?",
      hint: '`index=waf clientip!=198.51.100.50 | stats count by clientip`',
      solution: [spl('index=waf clientip!=198.51.100.50 | stats count by clientip')],
      check: ({ siem }) => isSpl(siem) && colIs(siem!.result, 'clientip', WAF_OTHER_IPS),
    },
    {
      id: 'detected-only',
      text: "WAF hamma narsani to'xtatganmi? `action=detected` (yozib qo'ygan, lekin o'tkazib yuborgan) hodisalar qaysi yo'llarga (`uri_path`) tegishli?",
      hint: "`index=waf action=detected | stats count by uri_path` — hammasi bitta prefiks bilan boshlanadimi? Bu WAF sozlamasidagi xato: shu bo'lim faqat kuzatish rejimida qolgan.",
      solution: [spl('index=waf action=detected | stats count by uri_path')],
      check: ({ siem }) => isSpl(siem) && colIs(siem!.result, 'uri_path', DETECTED_PATHS),
    },
    {
      id: 'sqli-success',
      teach: ['spl:table'],
      text: `Hujumchi (\`${ATTACKER}\`) \`/api/qidiruv\` ga yuborgan so'rovlarni \`uri\`, \`status\` va \`bytes\` bilan jadval qilib, javob hajmi bo'yicha kamayish tartibida chiqaring. Qaysi so'rovga g'ayrioddiy katta javob qaytgan?`,
      hint: `\`index=web clientip=${ATTACKER} uri_path=/api/qidiruv | table _time uri status bytes | sort - bytes\` — oddiy qidiruv 1–2 KB qaytaradi. 48 KB — bazadan ma'lumot chiqib ketganining belgisi.`,
      solution: [spl(`index=web clientip=${ATTACKER} uri_path=/api/qidiruv | table _time uri status bytes | sort - bytes`)],
      check: ({ siem }) => {
        const r = siem?.result;
        // A table (| table uri bytes) or the raw events sorted by size (| sort - bytes | head 1) both answer it.
        const top = r?.rows[0];
        return isSpl(siem) && !!top && !r!.error && String(top.uri) === SQLI_OK_PATH && String(top.bytes) === String(SQLI_OK_BYTES);
      },
    },
    {
      id: 'lfi-success',
      teach: ['spl:search *'],
      text: "Endi path traversal (`../`) urinishlari: hujumchining `uri` sida `..` bor so'rovlardan qaysilari 200 (muvaffaqiyatli) javob olgan? Ularning `uri` sini jadvalda chiqaring.",
      hint: `\`index=web clientip=${ATTACKER} uri=*..* status=200 | table uri status\` — \`/sahifa\` dagi urinishni WAF to'xtatgan (403), \`/api/export\` dagisini esa faqat yozib qo'ygan — shuning uchun u ilovaga yetib borgan.`,
      solution: [spl(`index=web clientip=${ATTACKER} uri=*..* status=200 | table uri status`)],
      check: ({ siem }) => isSpl(siem) && colIs(siem!.result, 'uri', WEB.web.filter((e) => e.clientip === ATTACKER && String(e.uri).includes('..') && e.status === 200).map((e) => String(e.uri))),
    },
    {
      id: 'ssrf-targets',
      teach: ['spl:rex', 'spl:rex field='],
      text: "SSRF: `/api/preview` serverni boshqa manzilga so'rov yuborishga majbur qiladi. `url=` parametridan manzilni `target` maydoniga ajratib oling va qaysi ichki manzillar so'ralganini chiqaring.",
      hint: '`index=web uri_path=/api/preview | rex field=uri "url=(?<target>[^&]+)" | stats count by target` — 169.254.169.254 — bulut serverining metadata xizmati (c3 bosqichidan eslaysiz: u yerda IAM kalitlari bo\'ladi).',
      solution: [spl('index=web uri_path=/api/preview | rex field=uri "url=(?<target>[^&]+)" | stats count by target')],
      check: ({ siem }) => isSpl(siem) && colIs(siem!.result, 'target', [...new Set([...SSRF_TARGETS, 'http://127.0.0.1:8080/'])]),
    },
    {
      id: 'spray',
      teach: ['spl:stats dc', 'spl:where'],
      text: "Kechqurungi shikoyatga o'tamiz. `index=app` da muvaffaqiyatsiz kirishlarni IP bo'yicha sanang va 5 tadan ko'p **turli** hisobni sinagan IP'ni qoldiring.",
      hint: '`index=app event=login result=fail | stats count, dc(user) as hisoblar by src_ip | where hisoblar > 5` — bitta IP, ko\'p hisob, har biriga bitta urinish: password spraying.',
      solution: [spl('index=app event=login result=fail | stats count, dc(user) as hisoblar by src_ip | where hisoblar > 5')],
      check: ({ siem }) => isSpl(siem) && colIs(siem!.result, 'src_ip', [SPRAYER]),
    },
    {
      id: 'spray-success',
      text: "O'sha IP'dan muvaffaqiyatli kirish bo'lganmi? Qaysi hisob?",
      hint: `\`index=app event=login result=success src_ip=${SPRAYER}\``,
      solution: [spl(`index=app event=login result=success src_ip=${SPRAYER}`)],
      check: ({ siem }) => isSpl(siem) && siem!.result.rows.length === 1 && siem!.result.rows[0]!.user === VICTIM,
    },
    {
      id: 'idor',
      text: "Endi IDOR: foydalanuvchi o'ziniki bo'lmagan qaydni (`user` ≠ `owner`) ochgan hodisalarni toping va har foydalanuvchi nechta **turli** begona qaydni ko'rganini `begona` ustunida chiqaring.",
      hint: "`index=app event=note_view | where user!=owner | stats dc(note_id) as begona by user` — ketma-ket id'lar (1001, 1002, ...) — skript ishlagan. Ilova egalikni tekshirmagan: a2 bosqichidagi `load_note(id, Action)` aynan shu uchun.",
      solution: [spl('index=app event=note_view | where user!=owner | stats dc(note_id) as begona by user')],
      check: ({ siem }) => {
        const row = rowWhere(siem?.result, 'user', VICTIM);
        return isSpl(siem) && !!row && cell(siem!.result, row, 'begona') === String(IDOR_SEEN);
      },
    },
    {
      id: 'challenge-xss',
      challenge: true,
      teach: ['spl:where like'],
      text: "Oxirgi iz: hujumchi `/api/notes` orqali sarlavhasida skript bo'lgan qayd saqlagan (stored XSS) — uni ochgan har kimning brauzerida begona kod ishlaydi. Qaysi qayd? Faqat `note_id` va `user` ustunlari bo'lgan jadval chiqaring.",
      hint: "Ilova jurnalida qayd yaratish hodisalari bor; sarlavhada `<script` qidiring.",
      solution: [spl('index=app event=note_create | where like(title, "%<script%") | table note_id user')],
      check: ({ siem }) => isSpl(siem) && colIs(siem!.result, 'note_id', [String(XSS_NOTE_ID)]) && siem!.result.columns.includes('user'),
    },
  ],
};
