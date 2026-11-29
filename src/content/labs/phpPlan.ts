import { dir } from '../../engine/terminal/fs';
import { runPhp } from '../../engine/runtime/php';
import type { Lab, LabCheckCtx } from '../types';
import { fileAt } from './helpers';
import { edit } from './run';
import { runs } from './linuxPlanA';

/*
 * The course plan's PHP lesson (m0-php) with real PHP 8.3 (php-wasm): syntax, conditions and loops, arrays and
 * functions, files and $argv, then the defensive side the plan ties PHP to — output escaping against XSS, prepared
 * statements against SQL injection and an allowlist for include. Hidden tests call the learner's functions with
 * values whose expected results are computed here from the lab's own data.
 */

const DIR = '/home/talaba/php';

interface User {
  ism: string;
  rol: string;
  faol: boolean;
}
const USERS: User[] = [
  { ism: 'Aziz', rol: 'admin', faol: true },
  { ism: 'Dilnoza', rol: 'user', faol: true },
  { ism: 'Bekzod', rol: 'user', faol: false },
  { ism: 'Malika', rol: 'admin', faol: true },
  { ism: 'Sardor', rol: 'user', faol: false },
  { ism: 'Nodira', rol: 'user', faol: true },
];
const ACTIVE = USERS.filter((u) => u.faol).length;
const LOG_A = ['10.0.0.5 GET / 200', '10.0.0.9 GET /admin 403', '10.0.0.5 GET /yoq 404', '10.0.0.7 GET /.env 404', '10.0.0.9 POST /login 200'];
const LOG_B = ['10.0.0.3 GET /wp-login.php 404', '10.0.0.3 GET /backup.zip 404', '10.0.0.3 GET /.git/config 404', '10.0.0.8 GET / 200'];
const count404 = (lines: string[]) => lines.filter((l) => l.endsWith(' 404')).length;
const DB_ROWS: [string, string][] = [
  ['aziz', 'Aziz Karimov'],
  ['dilnoza', 'Dilnoza Rahimova'],
];
const PAGES = ['bosh', 'haqida', 'aloqa'];

/** htmlspecialchars() with PHP 8.1+ defaults (ENT_QUOTES | ENT_SUBSTITUTE | ENT_HTML401). */
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');

const FUNKS = `<?php
// Har funksiyani to'ldiring. Yashirin testlar ularni turli qiymatlar bilan chaqiradi.
// Ishga tushirish: php funksiyalar.php

function kvadrat($x) {
  // kvadrat
  return null;
}

function portTuri($port) {
  // portTuri
  return null;
}

function yigindi($n) {
  // yigindi
  return null;
}

function juftlar($sonlar) {
  // juftlar
  return null;
}

function adminlar($royxat) {
  // adminlar
  return null;
}

function salomlash($ism) {
  // salomlash
  return null;
}

function foydalanuvchi(PDO $db, $login) {
  // foydalanuvchi
  return null;
}

function sahifa($nom) {
  // sahifa
  return null;
}

echo "funksiyalar.php yuklandi\\n";
`;

const fill = (name: string, body: string, src: string) => src.replace(`  // ${name}\n  return null;`, body);
const F1 = fill('kvadrat', '  return $x * $x;', FUNKS);
const F2 = fill('portTuri', "  if ($port < 1024) {\n    return 'imtiyozli';\n  }\n  return 'oddiy';", F1);
const F3 = fill('yigindi', '  $s = 0;\n  for ($i = 1; $i <= $n; $i++) {\n    $s += $i;\n  }\n  return $s;', F2);
const F4 = fill('juftlar', '  return array_values(array_filter($sonlar, fn($x) => $x % 2 === 0));', F3);
const F5 = fill('adminlar', "  $ismlar = [];\n  foreach ($royxat as $u) {\n    if ($u['rol'] === 'admin') {\n      $ismlar[] = $u['ism'];\n    }\n  }\n  return $ismlar;", F4);
const F6 = fill('salomlash', "  return 'Salom, ' . htmlspecialchars($ism) . '!';", F5);
const F7 = fill('foydalanuvchi', "  $st = $db->prepare('SELECT ism FROM users WHERE login = ?');\n  $st->execute([$login]);\n  $ism = $st->fetchColumn();\n  return $ism === false ? null : $ism;", F6);
const F8 = fill('sahifa', `  $ruxsat = ['${PAGES.join("', '")}'];\n  if (in_array($nom, $ruxsat, true)) {\n    return "sahifalar/$nom.php";\n  }\n  return 'sahifalar/bosh.php';`, F7);

/* ── hidden tests ─────────────────────────────────────────────────── */

const FILE = 'funksiyalar.php';
const ranPhp = (c: LabCheckCtx, file: string) => c.lines.some((l) => runs(l, 'php') && l.includes(file));

/** Runs PHP code in the lab (nothing it prints reaches the learner) and returns the text after the last marker. */
async function phpEval(c: LabCheckCtx, code: string): Promise<string | null> {
  const r = await runPhp(c.state, ['-r', code]);
  const i = r.out.lastIndexOf('@@KA@@');
  return i < 0 ? null : r.out.slice(i + 6);
}

function phpCases(fn: string, cases: [unknown[], unknown][], withDb = false) {
  const dbSetup = withDb
    ? `$db = new PDO('sqlite::memory:'); $db->exec('CREATE TABLE users (login TEXT, ism TEXT)'); $ins = $db->prepare('INSERT INTO users VALUES (?, ?)'); foreach (json_decode(${phpStr(JSON.stringify(DB_ROWS))}, true) as $r) { $ins->execute($r); }`
    : '';
  const code = `ob_start(); require ${phpStr(`${DIR}/${FILE}`)}; ob_end_clean(); ${dbSetup} $out = []; foreach (json_decode(${phpStr(JSON.stringify(cases.map(([a]) => a)))}, true) as $a) { try { $out[] = ['v' => function_exists('${fn}') ? ${fn}(${withDb ? '$db, ' : ''}...$a) : '__nofn']; } catch (Throwable $e) { $out[] = ['e' => get_class($e) . ': ' . $e->getMessage()]; } } echo '@@KA@@', json_encode($out);`;
  const results = async (c: LabCheckCtx) => {
    const raw = await phpEval(c, code);
    if (raw === null) return 'funksiyalar.php ishga tushmadi — avval `php -l funksiyalar.php` bilan sintaksisni tekshiring';
    const got = JSON.parse(raw) as ({ v: unknown } | { e: string })[];
    return cases.map(([args, exp], i) => {
      const r = got[i]!;
      const call = `${fn}(${args.map((a) => JSON.stringify(a)).join(', ')})`;
      if ('e' in r) return { ok: false, call, exp: JSON.stringify(exp), got: r.e };
      if (r.v === '__nofn') return { ok: false, call, exp: JSON.stringify(exp), got: `${fn} funksiyasi topilmadi` };
      return { ok: JSON.stringify(r.v) === JSON.stringify(exp), call, exp: JSON.stringify(exp), got: JSON.stringify(r.v) };
    });
  };
  return {
    check: async (c: LabCheckCtx) => {
      if (!ranPhp(c, FILE)) return false;
      const r = await results(c);
      return typeof r !== 'string' && r.every((x) => x.ok);
    },
    feedback: async (c: LabCheckCtx) => {
      if (!ranPhp(c, FILE)) return null;
      const r = await results(c);
      if (typeof r === 'string') return `✗ Yashirin test: ${r}`;
      const bad = r.find((x) => !x.ok);
      if (!bad) return null;
      return `✗ Yashirin testlar: ${r.filter((x) => x.ok).length}/${r.length} o'tdi. Birinchi xato: ${bad.call}\n  kutilgan: ${bad.exp}\n  sizniki:  ${bad.got}`;
    },
  };
}

/** A PHP single-quoted string literal. */
function phpStr(s: string): string {
  return `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

const SALOM = '<?php\n// "Salom, PHP!" deb chiqaring\n';
const TAHLIL = "<?php\n// foydalanuvchilar.json ni o'qing, faol foydalanuvchilar sonini faol.txt ga yozing va ekranga chiqaring\n";
const ARGV = "<?php\n// $argv[1] dagi log faylda ' 404' bilan tugaydigan qatorlar sonini chiqaring\n";

export const cdPhp: Lab = {
  id: 'php01-php',
  title: "PHP: asoslar, fayllar va xavfsiz kod",
  summary: "Haqiqiy PHP 8.3: echo va o'zgaruvchilar, if va sikllar, massivlar va funksiyalar, JSON va fayllar, $argv, sintaksis tekshiruvi; keyin rejadagi xavfsizlik bog'lanishi — htmlspecialchars (XSS), PDO prepared statement (SQL injection), include uchun allowlist (LFI).",
  minutes: 80,
  level: 1,
  runtimes: ['php'],
  panes: ['editor', 'terminal'],
  editor: { root: DIR, open: FILE },
  intro:
    "PHP — serverda ishlaydigan til: brauzer `login.php` ni so'raydi, server PHP kodni bajaradi va natijani (odatda HTML) qaytaradi. Kod brauzerga hech qachon bormaydi — faqat uning chiqishi.\n\n" +
    "```php\n<?php\n$ism = 'Aziz';                 // o'zgaruvchi $ bilan boshlanadi\n$portlar = [22, 80, 443];      // massiv\nforeach ($portlar as $p) {\n  echo \"Port: $p\\n\";          // \"...\" ichida o'zgaruvchi qo'yiladi\n}\n```\n\n" +
    "Bu labda **haqiqiy PHP 8.3** (WebAssembly) ishlaydi: kodni **Kod** oynasida yozasiz, **Terminal**da `php fayl.php` bilan ishga tushirasiz. `funksiyalar.php` dagi funksiyalarni **yashirin testlar** tekshiradi — xato bo'lsa, qaysi kirishda nima kutilgani sariq rangda chiqadi.\n\n" +
    "Veb-forma (`$_GET`, `$_POST`) va sessiyalar serverda ishlaydi; bu yerda xuddi shu mantiqni funksiyalar orqali mashq qilasiz — formadan kelgan qiymat funksiyaga argument bo'lib keladi.",
  shell: () => ({
    host: 'kali',
    cwd: DIR,
    fs: {
      home: {
        talaba: {
          php: {
            'salom.php': SALOM,
            [FILE]: FUNKS,
            'foydalanuvchilar.json': JSON.stringify(USERS, null, 2) + '\n',
            'tahlil.php': TAHLIL,
            'argv.php': ARGV,
            'access.log': LOG_A.join('\n') + '\n',
            'skaner.log': LOG_B.join('\n') + '\n',
          },
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'version',
      teach: ['php', 'php -v'],
      text: 'PHP qaysi versiyada? Terminalda tekshiring.',
      hint: '`php -v`',
      solution: ['php -v'],
      check: ({ line, output }) => runs(line, 'php', '-v') && /^PHP 8\.3/.test(output),
    },
    {
      id: 'one-liner',
      teach: ['php -r'],
      text: "Fayl yaratmasdan bir qatorli kod bilan `2 ** 10` ni hisoblang (`echo` bilan chiqaring).",
      hint: "`php -r 'echo 2 ** 10;'` — -r bilan `<?php` teg kerak emas.",
      solution: ["php -r 'echo 2 ** 10;'"],
      check: ({ line, output }) => runs(line, 'php', '-r') && output.trim() === String(2 ** 10),
    },
    {
      id: 'hello',
      text: "`salom.php` ni to'ldiring: u `Salom, PHP!` deb chiqarsin. Keyin `php salom.php` bilan ishga tushiring.",
      hint: "Fayl `<?php` bilan boshlanadi, keyin `echo \"Salom, PHP!\\n\";`. Har buyruq `;` bilan tugaydi.",
      solution: [edit(`${DIR}/salom.php`, '<?php\necho "Salom, PHP!\\n";\n'), 'php salom.php'],
      check: ({ line, output }) => runs(line, 'php') && line.includes('salom.php') && output.trim() === 'Salom, PHP!',
    },
    {
      id: 'square-port',
      text: "`funksiyalar.php` da `kvadrat($x)` (sonning kvadrati) va `portTuri($port)` ni yozing: 1024 dan kichik port — `'imtiyozli'`, qolgani — `'oddiy'`. `php funksiyalar.php` bilan ishga tushiring.",
      hint: "`return $x * $x;` va `if ($port < 1024) { return 'imtiyozli'; } return 'oddiy';`",
      solution: [edit(`${DIR}/${FILE}`, F2), 'php funksiyalar.php'],
      ...(() => {
        const a = phpCases('kvadrat', [[[3], 9], [[-4], 16], [[0], 0]]);
        const b = phpCases('portTuri', [22, 1023, 1024, 8080].map((p) => [[p], p < 1024 ? 'imtiyozli' : 'oddiy']));
        return {
          check: async (c: LabCheckCtx) => (await a.check(c)) && (await b.check(c)),
          feedback: async (c: LabCheckCtx) => (await a.feedback(c)) ?? (await b.feedback(c)),
        };
      })(),
    },
    {
      id: 'loop',
      text: "`yigindi($n)` — 1 dan `$n` gacha sonlar yig'indisini `for` sikli bilan hisoblasin (`$n = 0` bo'lsa 0).",
      hint: '`$s = 0; for ($i = 1; $i <= $n; $i++) { $s += $i; } return $s;`',
      solution: [edit(`${DIR}/${FILE}`, F3), 'php funksiyalar.php'],
      ...phpCases('yigindi', [10, 1, 0, 100].map((n) => [[n], (n * (n + 1)) / 2])),
    },
    {
      id: 'arrays',
      text: "`juftlar($sonlar)` — massivdagi juft sonlarni yangi massiv qilib qaytarsin (tartib saqlansin, indekslar 0 dan).",
      hint: "`array_filter` asl kalitlarni saqlaydi (`[1 => 2, 3 => 4]`), JSON'da bu obyekt bo'lib qoladi — natijani `array_values()` ga o'rang.",
      solution: [edit(`${DIR}/${FILE}`, F4), 'php funksiyalar.php'],
      ...phpCases('juftlar', [[1, 2, 3, 4, 6], [1, 3, 5], [10, 7, 8]].map((xs) => [[xs], xs.filter((x) => x % 2 === 0)])),
    },
    {
      id: 'assoc',
      text: "`adminlar($royxat)` — har element `['ism' => ..., 'rol' => ...]` ko'rinishidagi assotsiativ massiv. Roli `admin` bo'lganlarning ismlarini qaytaring.",
      hint: "`foreach ($royxat as $u) { if ($u['rol'] === 'admin') { $ismlar[] = $u['ism']; } }`",
      solution: [edit(`${DIR}/${FILE}`, F5), 'php funksiyalar.php'],
      ...phpCases('adminlar', [
        [[USERS], USERS.filter((u) => u.rol === 'admin').map((u) => u.ism)],
        [[USERS.slice(1, 3)], []],
      ]),
    },
    {
      id: 'files',
      text: "`tahlil.php`: `foydalanuvchilar.json` ni o'qing, faol (`faol: true`) foydalanuvchilar sonini `faol.txt` ga yozing va ekranga chiqaring.",
      hint: "`$u = json_decode(file_get_contents('foydalanuvchilar.json'), true);` → `count(array_filter($u, fn($x) => $x['faol']))` → `file_put_contents('faol.txt', $n);`",
      solution: [
        edit(`${DIR}/tahlil.php`, "<?php\n$u = json_decode(file_get_contents('foydalanuvchilar.json'), true);\n$n = count(array_filter($u, fn($x) => $x['faol']));\nfile_put_contents('faol.txt', $n);\necho \"$n\\n\";\n"),
        'php tahlil.php',
      ],
      check: ({ state, line, output }) => line.includes('tahlil.php') && output.trim() === String(ACTIVE) && (fileAt(state, `${DIR}/faol.txt`) ?? '').trim() === String(ACTIVE),
    },
    {
      id: 'argv',
      text: "`argv.php`: fayl nomini argument qilib oladi (`$argv[1]`) va unda ` 404` bilan tugaydigan qatorlar sonini chiqaradi. `php argv.php access.log` bilan ishga tushiring — skript boshqa fayl bilan ham tekshiriladi.",
      hint: "`file($argv[1], FILE_IGNORE_NEW_LINES)` qatorlar massivini beradi; `str_ends_with($q, ' 404')`.",
      solution: [
        edit(`${DIR}/argv.php`, "<?php\n$n = 0;\nforeach (file($argv[1], FILE_IGNORE_NEW_LINES) as $q) {\n  if (str_ends_with($q, ' 404')) {\n    $n++;\n  }\n}\necho \"$n\\n\";\n"),
        'php argv.php access.log',
      ],
      check: async ({ state, line, output }) => {
        if (!line.includes('argv.php') || output.trim() !== String(count404(LOG_A))) return false;
        const other = await runPhp(state, ['argv.php', 'skaner.log']);
        return other.out.trim() === String(count404(LOG_B));
      },
    },
    {
      id: 'xss',
      teach: ['php -l'],
      text: "Formadan kelgan ismni sahifaga chiqaradigan `salomlash($ism)` ni yozing: `Salom, ISM!` qaytarsin, lekin ism **HTML sifatida emas, matn sifatida** chiqsin — `<script>` kiritilsa, brauzer uni bajarmasligi kerak (XSS himoyasi). Saqlashdan oldin `php -l funksiyalar.php` bilan sintaksisni tekshirib ko'ring.",
      hint: "`htmlspecialchars($ism)` `<`, `>`, `&`, `\"` va `'` ni `&lt;` kabi xavfsiz ko'rinishga o'tkazadi: `return 'Salom, ' . htmlspecialchars($ism) . '!';` (`.` — satrlarni ulash).",
      solution: [edit(`${DIR}/${FILE}`, F6), 'php -l funksiyalar.php', 'php funksiyalar.php'],
      ...phpCases('salomlash', ['Aziz', '<script>alert(1)</script>', `Tom & "Jerry" 'x'`].map((s) => [[s], `Salom, ${esc(s)}!`])),
    },
    {
      id: 'sqli',
      text: "`foydalanuvchi(PDO $db, $login)` — `users (login, ism)` jadvalidan shu logindagi ismni qaytarsin, topilmasa `null`. So'rovni **prepared statement** bilan yozing: login satrga ulanmasin. Testlar orasida `' OR '1'='1` kabi kiritma ham bor — u hech kimni topmasligi kerak.",
      hint: "`$st = $db->prepare('SELECT ism FROM users WHERE login = ?'); $st->execute([$login]); $ism = $st->fetchColumn();` — topilmasa `fetchColumn()` `false` qaytaradi.",
      solution: [edit(`${DIR}/${FILE}`, F7), 'php funksiyalar.php'],
      ...phpCases(
        'foydalanuvchi',
        ['aziz', 'dilnoza', 'yoq', "' OR '1'='1"].map((l) => [[l], DB_ROWS.find(([login]) => login === l)?.[1] ?? null]),
        true,
      ),
    },
    {
      id: 'challenge-include',
      challenge: true,
      text: "Sayt `include sahifa($_GET['p']);` bilan sahifa ulaydi. `sahifa($nom)` faqat ruxsat etilgan sahifalarga (`bosh`, `haqida`, `aloqa`) `sahifalar/NOM.php` yo'lini qaytarsin; boshqa har qanday qiymatga — `sahifalar/bosh.php`. Shunda `../../etc/passwd` kabi kiritma (LFI) ishlamaydi.",
      hint: "Qora ro'yxat (`../` ni o'chirish) aylanib o'tiladi — oq ro'yxat ishlating.",
      solution: [edit(`${DIR}/${FILE}`, F8), 'php funksiyalar.php'],
      ...phpCases('sahifa', [...PAGES, '../../etc/passwd', 'admin', 'bosh.php', '....//config'].map((p) => [[p], `sahifalar/${PAGES.includes(p) ? p : 'bosh'}.php`])),
    },
  ],
};
