import { dir } from '../../engine/terminal/fs';
import type { HttpRequest, NetHost, WebPage } from '../../engine/terminal/net';
import type { Lab } from '../types';
import { fileAt } from './helpers';
import { edit } from './run';
import { jsCases } from './jsHelpers';
import { runs } from './linuxPlanA';

/*
 * The training centre's programming module (Kurs rejasi, m0): HTML/CSS and JavaScript. Code is written in the lab's
 * editor and run in the terminal (node); functions are checked with hidden tests computed from the lab's data.
 */

const lines = (text: string) => text.replace(/\n$/, '').split('\n').filter(Boolean);

/* ── 1. HTML and CSS ───────────────────────────────────────────────────── */

const SITE = '/home/talaba/sayt';
const HIDDEN_FIELD = 'rol';
const LAB_SITE: NetHost[] = [
  {
    ip: '10.10.10.60',
    names: ['qaydnoma.lab'],
    ports: { 80: 'nginx 1.24.0' },
    web: {
      '/': '<!doctype html>\n<html lang="uz">\n<head>\n  <meta charset="utf-8">\n  <title>Qaydnoma</title>\n  <link rel="stylesheet" href="/style.css">\n</head>\n<body>\n  <!-- TODO: /eski-admin sahifasini o\'chirish -->\n  <h1>Qaydnoma</h1>\n  <a href="/register">Ro\'yxatdan o\'tish</a>\n</body>\n</html>',
      '/register': `<!doctype html>\n<html><body>\n<form action="/register" method="post">\n  <input type="text" name="user">\n  <input type="password" name="parol">\n  <input type="hidden" name="${HIDDEN_FIELD}" value="user">\n  <button type="submit">Yuborish</button>\n</form>\n</body></html>`,
      '/qidiruv': (req: HttpRequest): WebPage => {
        const q = decodeURIComponent((req.method === 'POST' ? req.body : req.query).replace(/^q=/, ''));
        return { body: `Metod: ${req.method}; qidiruv: ${q}` };
      },
    },
  },
];

const SKELETON = '<!doctype html>\n<html lang="uz">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title></title>\n</head>\n<body>\n\n</body>\n</html>\n';
const page = (body: string, head = '') => `<!doctype html>\n<html lang="uz">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>Qaydnoma</title>\n${head}</head>\n<body>\n${body}</body>\n</html>\n`;
const B1 = '  <h1>Qaydnoma</h1>\n';
const B2 = `${B1}  <p>Qaydlaringizni xavfsiz saqlang.</p>\n  <a href="register.html">Ro'yxatdan o'tish</a>\n  <img src="logo.png" alt="Qaydnoma logotipi">\n`;
const B3 = `${B2}  <ul>\n    <li>Tez</li>\n    <li>Xavfsiz</li>\n    <li>Bepul</li>\n  </ul>\n  <table>\n    <tr><th>Tarif</th><th>Narx</th></tr>\n    <tr><td>Bepul</td><td>0</td></tr>\n  </table>\n`;
const B4 = `  <nav><a href="/">Bosh sahifa</a><a href="register.html">Kirish</a></nav>\n${B3}  <div class="karta">Yangi qayd</div>\n  <div class="galereya"><div>1</div><div>2</div><div>3</div></div>\n`;
const LINK = '  <link rel="stylesheet" href="style.css">\n';
const REGISTER = `<!doctype html>\n<html lang="uz">\n<head><meta charset="utf-8"><title>Ro'yxatdan o'tish</title></head>\n<body>\n  <form action="/register" method="post">\n    <input type="text" name="user" required>\n    <input type="email" name="email">\n    <input type="password" name="parol">\n    <select name="tarif"><option>Bepul</option><option>Pro</option></select>\n    <textarea name="izoh"></textarea>\n    <button type="submit">Yuborish</button>\n  </form>\n</body>\n</html>\n`;
const CSS1 = "body {\n  font-family: Arial, sans-serif;\n  color: #222;\n}\nh1 {\n  color: #0a7;\n}\n";
const CSS2 = `${CSS1}.karta {\n  padding: 16px;\n  margin: 8px;\n  border: 1px solid #ccc;\n}\n`;
const CSS3 = `${CSS2}nav {\n  display: flex;\n  gap: 12px;\n}\n.galereya {\n  display: grid;\n  grid-template-columns: repeat(3, 1fr);\n}\n`;
const CSS4 = `${CSS3}@media (max-width: 600px) {\n  .galereya {\n    grid-template-columns: 1fr;\n  }\n}\n`;

const html = (s: Parameters<Lab['tasks'][number]['check']>[0]['state'], f: string) => fileAt(s, `${SITE}/${f}`) ?? '';

export const cdHtml: Lab = {
  id: 'web01-html-css',
  title: 'HTML va CSS: sahifa, forma va dizayn',
  summary: "Client–server va sahifa manbasi, HTML skeleti va asosiy teglar (matn, havola, rasm, ro'yxat, jadval), forma (input, select, textarea, button, GET/POST), CSS (selektor, rang, shrift, box model, flexbox, grid, media query), sahifani serverda ko'rish va forma maydonlari — hujum kiradigan joylar.",
  minutes: 50,
  level: 1,
  panes: ['editor', 'terminal'],
  editor: { root: SITE, open: 'index.html' },
  intro:
    "Brauzer serverdan **HTML** (tuzilma), **CSS** (ko'rinish) va **JavaScript** (xatti-harakat) oladi va sahifani o'zi chizadi. Pentester uchun HTML — xarita: formalar, yashirin maydonlar, izohlar, skriptlar.\n\n" +
    "```html\n<!doctype html>\n<html>\n<head>  ← sozlamalar: title, CSS, kodirovka\n<body>  ← ko'rinadigan qism\n  <a href=\"...\">havola</a>   ← teg, atribut, matn\n```\n\n" +
    "Ish tartibi: **Kod** oynasida `sayt/` dagi fayllarni tahrirlaysiz (avtomatik saqlanadi), **Terminal**da tekshirasiz. Haqiqiy brauzerda F12 (DevTools) → Elements va Network — xuddi shu narsani ko'rsatadi.",
  shell: () => ({
    host: 'kali',
    net: { hosts: LAB_SITE },
    cwd: SITE,
    fs: { home: { talaba: { sayt: { 'index.html': SKELETON, 'style.css': '/* Uslublar */\n', 'register.html': SKELETON } } }, tmp: dir({}, 0o1777, 'root') },
  }),
  tasks: [
    {
      id: 'source',
      teach: ['curl'],
      text: "Brauzer ko'rsatadigan sahifa — serverdan kelgan matn. `qaydnoma.lab` bosh sahifasining HTML manbasini oling. Ichida foydalanuvchiga ko'rinmaydigan nima bor?",
      hint: "`curl -s http://qaydnoma.lab/` — `<!-- ... -->` izohi: brauzer ko'rsatmaydi, lekin manbada bor (va ichki yo'lni oshkor qilyapti).",
      solution: ['curl -s http://qaydnoma.lab/'],
      check: ({ line, output }) => runs(line, 'curl') && output.includes('<!--'),
    },
    {
      id: 'title',
      text: "`index.html` da sahifa sarlavhasini (`<title>`) `Qaydnoma` qiling va `<body>` ichiga `<h1>Qaydnoma</h1>` qo'shing.",
      hint: '`<title>Qaydnoma</title>` — brauzer yorlig\'ida; `<h1>` — sahifadagi eng katta sarlavha.',
      solution: [edit(`${SITE}/index.html`, page(B1))],
      check: ({ state }) => /<title>\s*Qaydnoma\s*<\/title>/i.test(html(state, 'index.html')) && /<h1>[^<]*Qaydnoma[^<]*<\/h1>/i.test(html(state, 'index.html')),
    },
    {
      id: 'tags',
      text: "Matn, havola va rasm: `<p>` paragraf, `register.html` ga `<a href>` havola va `alt` matni bor `<img>` qo'shing.",
      hint: '`<p>...</p>`, `<a href="register.html">...</a>`, `<img src="logo.png" alt="...">` — alt ko\'zi ojizlar va rasm yuklanmaganda kerak.',
      solution: [edit(`${SITE}/index.html`, page(B2))],
      check: ({ state }) => {
        const h = html(state, 'index.html');
        return /<p>[^<]+<\/p>/i.test(h) && /<a\s[^>]*href=["']register\.html["']/i.test(h) && /<img\s[^>]*alt=["'][^"']+["']/i.test(h);
      },
    },
    {
      id: 'list-table',
      text: "Uch bandli ro'yxat (`<ul>` + `<li>`) va sarlavha qatori bor jadval (`<table>`, `<th>`) qo'shing.",
      hint: '`<ul><li>..</li>×3</ul>`, `<table><tr><th>Tarif</th><th>Narx</th></tr><tr><td>..</td>...</tr></table>`.',
      solution: [edit(`${SITE}/index.html`, page(B3))],
      check: ({ state }) => {
        const h = html(state, 'index.html');
        return (h.match(/<li>/gi) ?? []).length >= 3 && /<table>[\s\S]*<th>/i.test(h);
      },
    },
    {
      id: 'form',
      text: "`register.html` da ro'yxatdan o'tish formasini yarating: `action=\"/register\"`, `method=\"post\"`; ichida `user` (text), `email` (email), `parol` (password), `select`, `textarea` va yuborish tugmasi.",
      hint: "`<form action=\"/register\" method=\"post\">`, `<input type=\"text\" name=\"user\">` ... `<button type=\"submit\">`. `name` — serverga boradigan kalit: `user=...&parol=...`.",
      solution: [edit(`${SITE}/register.html`, REGISTER)],
      check: ({ state }) => {
        const h = html(state, 'register.html');
        return /<form[^>]*action=["']\/register["'][^>]*method=["']post["']/i.test(h) && ['type="text"', 'type="email"', 'type="password"', '<select', '<textarea', 'type="submit"'].every((t) => h.includes(t)) && /name=["']user["']/.test(h);
      },
    },
    {
      id: 'css-link',
      text: "CSS: `index.html` ning `<head>` iga `style.css` ni ulang va `style.css` da `body` uchun shrift (`font-family`) hamda `h1` uchun rang (`color`) bering.",
      hint: '`<link rel="stylesheet" href="style.css">`; CSS: `selektor { xossa: qiymat; }`.',
      solution: [edit(`${SITE}/index.html`, page(B3, LINK)), edit(`${SITE}/style.css`, CSS1)],
      check: ({ state }) => /<link[^>]*rel=["']stylesheet["'][^>]*href=["']style\.css["']/i.test(html(state, 'index.html')) && /body\s*\{[^}]*font-family/i.test(html(state, 'style.css')) && /h1\s*\{[^}]*color/i.test(html(state, 'style.css')),
    },
    {
      id: 'box',
      text: "Box model: `.karta` klassi uchun `padding`, `margin` va `border` yozing (va sahifaga `class=\"karta\"` li element qo'shing).",
      hint: "Ichkaridan tashqariga: kontent → padding → border → margin. `.karta { padding: 16px; margin: 8px; border: 1px solid #ccc; }`",
      solution: [edit(`${SITE}/index.html`, page(B4, LINK)), edit(`${SITE}/style.css`, CSS2)],
      check: ({ state }) => /\.karta\s*\{[^}]*padding[^}]*\}/i.test(html(state, 'style.css')) && /\.karta\s*\{[^}]*margin/i.test(html(state, 'style.css')) && /\.karta\s*\{[^}]*border/i.test(html(state, 'style.css')) && /class=["']karta["']/.test(html(state, 'index.html')),
    },
    {
      id: 'flex-grid',
      text: "Joylashuv: `nav` ni flexbox (`display: flex`), `.galereya` ni grid (`display: grid` va `grid-template-columns`) qiling.",
      hint: "flex — bir qatorda (yoki ustunda) joylash; grid — ikki o'lchamli to'r. `grid-template-columns: repeat(3, 1fr)` — 3 ta teng ustun.",
      solution: [edit(`${SITE}/style.css`, CSS3)],
      check: ({ state }) => /nav\s*\{[^}]*display:\s*flex/i.test(html(state, 'style.css')) && /\.galereya\s*\{[^}]*display:\s*grid[^}]*grid-template-columns/i.test(html(state, 'style.css')),
    },
    {
      id: 'responsive',
      text: "Responsive: telefonda (`max-width: 600px`) galereya bitta ustun bo'lsin.",
      hint: '`@media (max-width: 600px) { .galereya { grid-template-columns: 1fr; } }` — `<head>` dagi viewport meta tegi ham shart.',
      solution: [edit(`${SITE}/style.css`, CSS4)],
      check: ({ state }) => /@media\s*\(\s*max-width:\s*600px\s*\)\s*\{[\s\S]*grid-template-columns:\s*1fr/i.test(html(state, 'style.css')),
    },
    {
      id: 'serve',
      teach: ['python3 -m http.server'],
      text: "Sahifangizni serverda ko'ring: `sayt/` ni 8000-portda tarqating va `register.html` ning HTML'ini `curl` bilan oling.",
      hint: '`python3 -m http.server 8000 &`, keyin `curl -s http://localhost:8000/register.html`.',
      solution: ['python3 -m http.server 8000 &', 'curl -s http://localhost:8000/register.html'],
      check: ({ line, output }) => line.includes('localhost:8000') && output.includes('name="parol"'),
    },
    {
      id: 'fields',
      text: "Pentester ko'zi bilan: formadagi har `input`, `select` va `textarea` — serverga ma'lumot kiradigan (va hujum kiradigan) joy. Ularning `name` atributlarini ro'yxat qiling.",
      hint: "`curl -s http://localhost:8000/register.html | grep -oE 'name=\"[^\"]+\"'` → user, email, parol, tarif, izoh. Har biri serverda tekshirilishi kerak — brauzerdagi `required` va `type=email` hujumchini to'xtatmaydi.",
      solution: ["curl -s http://localhost:8000/register.html | grep -oE 'name=\"[^\"]+\"'"],
      check: ({ output }) => ['user', 'email', 'parol', 'tarif', 'izoh'].every((n) => output.includes(`name="${n}"`)),
    },
    {
      id: 'get-post',
      teach: ["curl -d MA'LUMOT"],
      text: "GET va POST farqi: `qaydnoma.lab/qidiruv` ga `q=salom` ni avval URL'da (GET), keyin tanada (POST) yuboring.",
      hint: "`curl 'http://qaydnoma.lab/qidiruv?q=salom'` va `curl -d 'q=salom' http://qaydnoma.lab/qidiruv`. GET parametrlari URL'da — brauzer tarixi va server loglarida qoladi; parollar faqat POST bilan.",
      solution: ["curl 'http://qaydnoma.lab/qidiruv?q=salom'", "curl -d 'q=salom' http://qaydnoma.lab/qidiruv"],
      check: ({ output }) => output === 'Metod: POST; qidiruv: salom',
    },
    {
      id: 'challenge-hidden',
      challenge: true,
      text: "Yakuniy topshiriq: `qaydnoma.lab/register` formasida foydalanuvchiga **ko'rinmaydigan** maydon bor. Uning `name` ini `yashirin.txt` ga yozing — va o'ylang: foydalanuvchi bu qiymatni o'zgartirib yuborsa nima bo'ladi?",
      hint: `\`curl -s http://qaydnoma.lab/register | grep hidden\` → \`name="${HIDDEN_FIELD}" value="user"\`. Hidden maydon ham foydalanuvchi qo'lida: \`curl -d '...&${HIDDEN_FIELD}=admin'\` bilan o'zgartiriladi — server unga ishonmasligi kerak.`,
      solution: ['curl -s http://qaydnoma.lab/register | grep hidden', `echo ${HIDDEN_FIELD} > ~/yashirin.txt`],
      check: ({ state }) => (fileAt(state, '/home/talaba/yashirin.txt') ?? '').trim() === HIDDEN_FIELD,
    },
  ],
};

/* ── 2. JavaScript ─────────────────────────────────────────────────────── */

const JS = '/home/talaba/js';
const USERS = [
  { ism: 'aziz', rol: 'admin', faol: true },
  { ism: 'malika', rol: 'muharrir', faol: true },
  { ism: 'jasur', rol: 'admin', faol: false },
  { ism: 'dilnoza', rol: 'oquvchi', faol: true },
];
const ACTIVE = USERS.filter((u) => u.faol).length;
const LOG = ['10.0.0.5 GET / 200', '10.0.0.9 GET /admin 403', '10.0.0.5 GET /yoq 404', '10.0.0.7 GET /.env 404', '10.0.0.9 POST /login 200'];
const NOTES = [
  { id: 1, sarlavha: 'Xarid', egasi: 'aziz' },
  { id: 2, sarlavha: 'Uchrashuv', egasi: 'malika' },
];

const FUNKS = `// Har funksiyani to'ldiring. Pastdagi module.exports qatori testlar uchun kerak — o'chirmang.

// 1. x ning kvadratini qaytaring (arrow funksiya bilan).
const kvadrat = (x) => {
  // ...
};

// 2. port 1024 dan kichik bo'lsa 'imtiyozli', aks holda 'oddiy' qaytaring.
function portTuri(port) {
  // ...
}

// 3. 1 dan n gacha sonlar yig'indisini sikl bilan hisoblang.
function yigindi(n) {
  // ...
}

// 4. massivdagi juft sonlarni yangi massivda qaytaring.
function juftlar(sonlar) {
  // ...
}

// 5. foydalanuvchilar ro'yxatidan roli 'admin' bo'lganlarning ismlarini qaytaring.
function adminlar(royxat) {
  // ...
}

// 6. kod matnidan innerHTML, eval yoki document.write bor qator raqamlarini (1 dan) qaytaring.
function xavfliQatorlar(kod) {
  // ...
}

module.exports = { kvadrat, portTuri, yigindi, juftlar, adminlar, xavfliQatorlar };
`;
const fill = (name: string, body: string, src: string) => {
  const re = name === 'kvadrat' ? /const kvadrat = \(x\) => \{\n {2}\/\/ \.\.\.\n\};/ : new RegExp(`(function ${name}\\([^)]*\\) \\{\\n) {2}// \\.\\.\\.\\n\\}`);
  return name === 'kvadrat' ? src.replace(re, `const kvadrat = (x) => {\n${body}\n};`) : src.replace(re, (_m, head: string) => `${head}${body}\n}`);
};
const F1 = fill('kvadrat', '  return x * x;', FUNKS);
const F2 = fill('portTuri', "  if (port < 1024) {\n    return 'imtiyozli';\n  } else {\n    return 'oddiy';\n  }", F1);
const F3 = fill('yigindi', '  let s = 0;\n  for (let i = 1; i <= n; i++) {\n    s += i;\n  }\n  return s;', F2);
const F4 = fill('juftlar', '  return sonlar.filter((x) => x % 2 === 0);', F3);
const F5 = fill('adminlar', "  return royxat.filter((u) => u.rol === 'admin').map((u) => u.ism);", F4);
const F6 = fill('xavfliQatorlar', "  return kod.split('\\n').map((q, i) => (/innerHTML|eval\\(|document\\.write/.test(q) ? i + 1 : 0)).filter(Boolean);", F5);
const DANGER = (code: string) => code.split('\n').map((q, i) => (/innerHTML|eval\(|document\.write/.test(q) ? i + 1 : 0)).filter(Boolean);
const SAMPLE_A = "const ism = location.hash.slice(1);\ndocument.getElementById('salom').innerHTML = 'Salom, ' + ism;\nconsole.log('tayyor');";
const SAMPLE_B = "const x = 1;\neval(prompt('kod'));\ndocument.write('<p>hi</p>');\nel.textContent = x;";

const FRONT = `// Qaydnoma frontend (brauzerda ishlaydi)
const ism = decodeURIComponent(location.hash.slice(1));
document.getElementById('salom').innerHTML = 'Salom, ' + ism + '!';
`;

const API_HOST: NetHost[] = [
  {
    ip: '10.10.10.70',
    names: ['api.lab'],
    ports: { 80: 'nginx 1.24.0' },
    web: {
      '/api/qaydlar': { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(NOTES) },
      '/register': (req: HttpRequest): WebPage => ({ status: req.method === 'POST' ? 201 : 405, headers: { 'Content-Type': 'application/json' }, body: req.method === 'POST' ? `{"holat":"qabul qilindi","kelgan":${JSON.stringify(req.body)}}` : '{"xato":"POST kerak"}' }),
      '/login': (req: HttpRequest): WebPage => (req.method === 'POST' ? { headers: { 'Set-Cookie': 'sessiya=a1b2c3; Path=/', 'Content-Type': 'application/json' }, body: '{"ok":true}' } : { status: 405, body: '' }),
    },
  },
];

export const cdJs: Lab = {
  id: 'js01-javascript',
  title: 'JavaScript: asoslar, JSON, fetch va xavfsizlik',
  summary: "let/const va turlar, operatorlar, if/else, sikllar, funksiyalar va arrow, massiv va obyekt (filter/map), JSON va fayllar (fs), process.argv, fetch va await bilan API, DOM'da innerHTML → DOM-based XSS va uning tuzatilishi, client-side validatsiya va cookie — node bilan.",
  minutes: 80,
  level: 1,
  panes: ['editor', 'terminal'],
  editor: { root: JS, open: 'funksiyalar.js' },
  intro:
    "JavaScript brauzerda ishlaydi (DOM, hodisalar, fetch) va **Node.js** bilan serverda ham. Bu labda kodni **Kod** oynasida yozasiz, **Terminal**da `node fayl.js` bilan ishga tushirasiz.\n\n" +
    "`funksiyalar.js` dagi funksiyalarni to'ldirasiz — `node funksiyalar.js` ni ishga tushirganingizda **yashirin testlar** tekshiradi; xato bo'lsa, qaysi kirishda nima kutilgani sariq rangda chiqadi.\n\n" +
    "```js\nconst ism = 'Aziz';          // o'zgarmas\nlet soni = 0;                // o'zgaruvchi\nconst kv = (x) => x * x;     // arrow funksiya\n[1, 2, 3].map((x) => x * 2); // [2, 4, 6]\n```\n\n" +
    "Bu simulyatorda `window` va `document` yo'q (DOM — brauzerda); `require('fs')`, `process.argv` va lab serverlariga `fetch` bor.",
  shell: () => ({
    host: 'kali',
    net: { hosts: API_HOST },
    cwd: JS,
    fs: {
      home: {
        talaba: {
          js: {
            'salom.js': "console.log('Salom, JavaScript!');\n",
            'funksiyalar.js': FUNKS,
            'foydalanuvchilar.json': JSON.stringify(USERS, null, 2) + '\n',
            'tahlil.js': "const fs = require('fs');\n// foydalanuvchilar.json ni o'qing va faol foydalanuvchilar sonini chiqaring\n",
            'argv.js': "// process.argv[2] dagi log faylda ' 404' bilan tugaydigan qatorlar sonini chiqaring\n",
            'access.log': LOG.join('\n') + '\n',
            'api.js': "// http://api.lab/api/qaydlar dan qaydlarni oling va har birining sarlavhasini chiqaring\n",
            'front.js': FRONT,
          },
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'version',
      teach: ['node', 'node --version'],
      text: "Node.js qaysi versiyada? Terminalda tekshiring.",
      hint: '`node --version`',
      solution: ['node --version'],
      check: ({ output }) => /^v\d+\.\d+\.\d+$/.test(output.trim()),
    },
    {
      id: 'hello',
      text: "`salom.js` ni shunday o'zgartiringki, u `Salom, Qaydnoma!` deb chiqarsin, keyin ishga tushiring.",
      hint: "`console.log('Salom, Qaydnoma!');` → `node salom.js`.",
      solution: [edit(`${JS}/salom.js`, "console.log('Salom, Qaydnoma!');\n"), 'node salom.js'],
      check: ({ line, output }) => runs(line, 'node') && output.trim() === 'Salom, Qaydnoma!',
    },
    {
      id: 'types',
      teach: ['node -p'],
      text: "Ma'lumot turlari: `typeof` bilan 42, `'a'`, `true`, `undefined`, `null` va `{}` turlarini bitta qatorda chiqaring.",
      hint: "`node -p \"[typeof 42, typeof 'a', typeof true, typeof undefined, typeof null, typeof {}].join(' ')\"` → `number string boolean undefined object object` (typeof null === 'object' — JS'ning mashhur g'alatiligi).",
      solution: ["node -p \"[typeof 42, typeof 'a', typeof true, typeof undefined, typeof null, typeof {}].join(' ')\""],
      check: ({ output }) => output.trim() === 'number string boolean undefined object object',
    },
    {
      id: 'kvadrat',
      text: "`funksiyalar.js` dagi `kvadrat` arrow funksiyasini to'ldiring va `node funksiyalar.js` ni ishga tushiring.",
      hint: '`const kvadrat = (x) => { return x * x; };` (qisqasi: `(x) => x * x`).',
      solution: [edit(`${JS}/funksiyalar.js`, F1), 'node funksiyalar.js'],
      ...jsCases(`${JS}/funksiyalar.js`, 'kvadrat', [[[3], 9], [[0], 0], [[-4], 16], [[1.5], 2.25]]),
    },
    {
      id: 'portTuri',
      text: "`portTuri(port)`: 1024 dan kichik port — `'imtiyozli'`, aks holda `'oddiy'`.",
      hint: "`if (port < 1024) { return 'imtiyozli'; } else { return 'oddiy'; }` — taqqoslashda `===` (qat'iy) ishlating, `==` turlarni aralashtiradi.",
      solution: [edit(`${JS}/funksiyalar.js`, F2), 'node funksiyalar.js'],
      ...jsCases(`${JS}/funksiyalar.js`, 'portTuri', [[[22], 'imtiyozli'], [[1023], 'imtiyozli'], [[1024], 'oddiy'], [[8080], 'oddiy']]),
    },
    {
      id: 'yigindi',
      text: "`yigindi(n)`: 1 dan n gacha yig'indini `for` sikli bilan hisoblang.",
      hint: '`let s = 0; for (let i = 1; i <= n; i++) { s += i; } return s;`',
      solution: [edit(`${JS}/funksiyalar.js`, F3), 'node funksiyalar.js'],
      ...jsCases(`${JS}/funksiyalar.js`, 'yigindi', [[[1], 1], [[10], 55], [[100], 5050], [[0], 0]]),
    },
    {
      id: 'juftlar',
      text: "`juftlar(sonlar)`: massivdagi juft sonlarni qaytaring.",
      hint: '`return sonlar.filter((x) => x % 2 === 0);` — filter shartga mos elementlardan yangi massiv yasaydi.',
      solution: [edit(`${JS}/funksiyalar.js`, F4), 'node funksiyalar.js'],
      ...jsCases(`${JS}/funksiyalar.js`, 'juftlar', [[[[1, 2, 3, 4]], [2, 4]], [[[7, 9]], []], [[[0, -2, 5]], [0, -2]]]),
    },
    {
      id: 'adminlar',
      text: "`adminlar(royxat)`: obyektlar massividan roli `'admin'` bo'lganlarning ismlarini qaytaring.",
      hint: "`return royxat.filter((u) => u.rol === 'admin').map((u) => u.ism);` — obyekt maydoni: `u.rol` yoki `u['rol']`.",
      solution: [edit(`${JS}/funksiyalar.js`, F5), 'node funksiyalar.js'],
      ...jsCases(`${JS}/funksiyalar.js`, 'adminlar', [[[USERS], USERS.filter((u) => u.rol === 'admin').map((u) => u.ism)], [[[]], []]]),
    },
    {
      id: 'json',
      text: "JSON va fayllar: `tahlil.js` da `foydalanuvchilar.json` ni o'qing (`fs.readFileSync` + `JSON.parse`) va faol (`faol: true`) foydalanuvchilar sonini chiqaring.",
      hint: "`const data = JSON.parse(fs.readFileSync('foydalanuvchilar.json', 'utf8'));\\nconsole.log(data.filter((u) => u.faol).length);`",
      solution: [edit(`${JS}/tahlil.js`, "const fs = require('fs');\nconst data = JSON.parse(fs.readFileSync('foydalanuvchilar.json', 'utf8'));\nconsole.log(data.filter((u) => u.faol).length);\n"), 'node tahlil.js'],
      check: ({ line, output }) => line.includes('tahlil.js') && output.trim() === String(ACTIVE),
    },
    {
      id: 'argv',
      text: "`process.argv`: `argv.js` fayl nomini argument sifatida olsin va undagi 404 bilan tugaydigan qatorlar sonini chiqarsin. `node argv.js access.log` bilan sinang.",
      hint: "`const fs = require('fs');\\nconst qatorlar = fs.readFileSync(process.argv[2], 'utf8').trim().split('\\n');\\nconsole.log(qatorlar.filter((q) => q.endsWith(' 404')).length);` — argv[0] node, argv[1] fayl, argv[2] birinchi argument.",
      solution: [edit(`${JS}/argv.js`, "const fs = require('fs');\nconst qatorlar = fs.readFileSync(process.argv[2], 'utf8').trim().split('\\n');\nconsole.log(qatorlar.filter((q) => q.endsWith(' 404')).length);\n"), 'node argv.js access.log'],
      check: ({ line, output }) => line.includes('argv.js access.log') && output.trim() === String(LOG.filter((l) => l.endsWith(' 404')).length),
    },
    {
      id: 'fetch',
      text: "fetch va await: `api.js` da `http://api.lab/api/qaydlar` dan JSON oling va har qaydning `sarlavha` sini alohida qatorda chiqaring.",
      hint: "`const javob = await fetch('http://api.lab/api/qaydlar');\\nconst qaydlar = await javob.json();\\nfor (const q of qaydlar) console.log(q.sarlavha);` — brauzerdagi frontend ham API bilan shunday gaplashadi (Network yorlig'ida ko'rinadi).",
      solution: [edit(`${JS}/api.js`, "const javob = await fetch('http://api.lab/api/qaydlar');\nconst qaydlar = await javob.json();\nfor (const q of qaydlar) {\n  console.log(q.sarlavha);\n}\n"), 'node api.js'],
      check: ({ line, output }) => line.includes('api.js') && lines(output).join(',') === NOTES.map((n) => n.sarlavha).join(','),
    },
    {
      id: 'dom-xss',
      text: "Pentestga ulanish: `front.js` brauzer kodi. U URL'dagi `#` dan keyingi matnni sahifaga `innerHTML` bilan qo'yadi. Bu nega xavfli? Topib ko'ring.",
      hint: "`grep -n innerHTML front.js` — foydalanuvchi boshqaradigan qiymat (location.hash) HTML sifatida talqin qilinadi: **DOM-based XSS**. Batafsil — a2 bosqichidagi XSS darsi.",
      solution: ['grep -n innerHTML front.js'],
      check: ({ output }) => /^3:.*innerHTML/.test(output),
    },
    {
      id: 'dom-fix',
      text: "Tuzating: `innerHTML` o'rniga matnni HTML sifatida talqin qilmaydigan `textContent` ishlating.",
      hint: "Kod oynasida 3-qatorni `document.getElementById('salom').textContent = 'Salom, ' + ism + '!';` qiling (yoki `sed -i 's/innerHTML/textContent/' front.js`).",
      solution: ["sed -i 's/innerHTML/textContent/' front.js"],
      check: ({ state }) => {
        const c = fileAt(state, `${JS}/front.js`) ?? '';
        return c.includes('.textContent =') && !c.includes('innerHTML');
      },
    },
    {
      id: 'client-validation',
      text: "Client-side validatsiya — himoya emas: brauzerdagi forma `type=email` ni tekshiradi, lekin server-chi? `api.lab/register` ga noto'g'ri email bilan to'g'ridan-to'g'ri POST yuboring.",
      hint: "`curl -d 'email=bu-email-emas' http://api.lab/register` → \"qabul qilindi\": server o'zi tekshirmayapti. Har tekshiruv serverda ham bo'lishi shart.",
      solution: ["curl -d 'email=bu-email-emas' http://api.lab/register"],
      check: ({ output }) => output.includes('qabul qilindi') && output.includes('bu-email-emas'),
    },
    {
      id: 'cookie',
      text: "Cookie va JavaScript: login javobidagi `Set-Cookie` ni ko'ring. Unda `HttpOnly` bormi — va bu nega muhim?",
      hint: "`curl -i -X POST http://api.lab/login` → `Set-Cookie: sessiya=a1b2c3; Path=/` — `HttpOnly` yo'q: sahifadagi har qanday JS (XSS ham) `document.cookie` bilan sessiyani o'qiy oladi. localStorage'dagi tokenlar ham shunday.",
      solution: ['curl -i -X POST http://api.lab/login'],
      check: ({ output }) => output.includes('Set-Cookie: sessiya=a1b2c3; Path=/'),
    },
    {
      id: 'challenge-danger',
      challenge: true,
      text: "Yakuniy topshiriq: `xavfliQatorlar(kod)` — kod matnidan `innerHTML`, `eval(` yoki `document.write` uchragan qator raqamlarini (1 dan) massivda qaytaring. Bu kod review uchun oddiy skaner.",
      hint: "`return kod.split('\\n').map((q, i) => (/innerHTML|eval\\(|document\\.write/.test(q) ? i + 1 : 0)).filter(Boolean);`",
      solution: [edit(`${JS}/funksiyalar.js`, F6), 'node funksiyalar.js'],
      ...jsCases(`${JS}/funksiyalar.js`, 'xavfliQatorlar', [[[SAMPLE_A], DANGER(SAMPLE_A)], [[SAMPLE_B], DANGER(SAMPLE_B)], [['console.log(1);'], []]]),
    },
  ],
};
