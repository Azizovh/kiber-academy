import { execLine } from '../../engine/terminal/shell';
import { dir } from '../../engine/terminal/fs';
import type { Lab, LabCheckCtx } from '../types';
import { fileAt } from './helpers';
import { edit } from './run';
import { runs } from './linuxPlanA';

/*
 * The course plan's module 6 (methodology and reporting): turning a tester's raw notes from engagement PT-2026-07
 * into a deliverable report — scope check, duplicates, ordering by CVSS, severity counts, evidence gaps, a testable
 * recommendation, redacting secrets from evidence, a checksum and the delivery archive. The findings and their CVSS
 * 3.1 vectors and scores are the ones computed for the p4 report lesson; nothing here is recomputed by hand.
 */

const BASE = '/home/talaba/PT-2026-07';
const REPORT = `${BASE}/report/hisobot.md`;
const API = 'api.qaydnoma.example.com';
const STAGING = 'staging.qaydnoma.example.com';
const OUT_OF_SCOPE = 'dev-old.qaydnoma.example.com';

interface Finding {
  id: string;
  nom: string;
  vektor: string;
  ball: number;
}

// From p4-professional/pentest-hisobot.md (vectors scored with the FIRST CVSS 3.1 formula when that lesson was written).
const FINDINGS: Finding[] = [
  { id: 'F-01', nom: 'Admin endpointlari rolni tekshirmaydi', vektor: 'AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:H/A:N', ball: 8.1 },
  { id: 'F-02', nom: "Boshqalarning qaydlarini o'qish", vektor: 'AV:N/AC:L/PR:L/UI:N/S:U/C:H/I:N/A:N', ball: 6.5 },
  { id: 'F-03', nom: '.git katalogi ochiq', vektor: 'AV:N/AC:L/PR:N/UI:N/S:U/C:L/I:N/A:N', ball: 5.3 },
  { id: 'F-04', nom: "Login'da urinishlar soni cheklanmagan", vektor: 'AV:N/AC:H/PR:N/UI:N/S:U/C:L/I:L/A:N', ball: 4.8 },
  { id: 'F-05', nom: '/api/v1/debug/config ichki sozlamalarni ko\'rsatadi', vektor: 'AV:N/AC:L/PR:L/UI:N/S:U/C:L/I:N/A:N', ball: 4.3 },
  { id: 'F-06', nom: "HSTS sarlavhasi yo'q", vektor: 'AV:N/AC:H/PR:N/UI:R/S:U/C:L/I:N/A:N', ball: 3.1 },
];
const byId = (id: string) => FINDINGS.find((f) => f.id === id)!;

// CVSS 3.1 qualitative rating scale.
const rating = (s: number) => (s >= 9 ? 'Kritik' : s >= 7 ? 'Yuqori' : s >= 4 ? "O'rta" : s > 0 ? 'Past' : "Yo'q");
const COUNT = (r: string) => FINDINGS.filter((f) => rating(f.ball) === r).length;

// The tester's raw notes: two testers, one host outside the scope, the same issue written down twice.
const RAW: [string, Finding, string, string][] = [
  ['R-01', byId('F-01'), API, 'F-01-admin.txt'],
  ['R-02', byId('F-02'), API, 'F-02-request.txt'],
  ['R-03', byId('F-03'), STAGING, 'F-03-git.txt'],
  ['R-04', byId('F-04'), API, '-'],
  ['R-05', byId('F-05'), API, 'F-05-debug.txt'],
  ['R-06', byId('F-06'), API, 'F-06-headers.txt'],
  ['R-07', byId('F-03'), OUT_OF_SCOPE, '-'],
  ['R-08', byId('F-02'), API, 'F-02-request.txt'],
  ['R-09', byId('F-06'), '203.0.113.18', 'F-06-headers.txt'],
];
const RAW_CSV = ['id,nom,host,vektor,ball,dalil', ...RAW.map(([id, f, host, ev]) => `${id},${f.nom},${host},${f.vektor},${f.ball},${ev}`)].join('\n') + '\n';
const DUP_TITLES = (() => {
  const inScope = RAW.filter(([, , host]) => host !== OUT_OF_SCOPE).map(([, f]) => f.nom);
  return [...new Set(inScope.filter((n, i) => inScope.indexOf(n) !== i))];
})();
// Listed in the order the testers found them, not by score, so sorting is real work.
const FOUND_ORDER = ['F-03', 'F-06', 'F-01', 'F-05', 'F-02', 'F-04'];
const FINAL_CSV = ['id,nom,ball,vektor', ...FOUND_ORDER.map(byId).map((f) => `${f.id},${f.nom},${f.ball},${f.vektor}`)].join('\n') + '\n';
const SORTED = [...FINDINGS].sort((a, b) => b.ball - a.ball);
const EVIDENCE: Record<string, string> = {
  'F-01-admin.txt': `2026-11-05 10:12 UTC  tester1 (oddiy foydalanuvchi)\nGET /api/v1/admin/users HTTP/1.1\nHost: ${API}\n\nHTTP/1.1 200 OK  (403 kutilgan edi)\n`,
  'F-02-request.txt': `2026-11-05 10:42 UTC  tester2 → tester1 qaydi\nGET /api/v1/notes/1043 HTTP/1.1\nHost: ${API}\nCookie: sessiya=9f3ac1e07b5d42e8a6c0\nAuthorization: Bearer eyJhbGciOiJIUzI1NiJ9.dGVzdGVyMg.c2lnbmF0dXJl\n\nHTTP/1.1 200 OK\n{"id": 1043, "egasi": "tester1", ...}\n`,
  'F-03-git.txt': `2026-11-06 09:05 UTC\nGET /.git/HEAD → 200\nref: refs/heads/main\n(${STAGING})\n`,
  'F-05-debug.txt': `2026-11-06 11:30 UTC\nGET /api/v1/debug/config → 200\n{"debug": true, "log_level": "DEBUG", ...}\n`,
  'F-06-headers.txt': `2026-11-06 11:41 UTC\ncurl -sI https://${API}/\nHTTP/2 200\ncontent-type: text/html\n(Strict-Transport-Security sarlavhasi yo'q)\n`,
};
const NO_EVIDENCE = FINDINGS.filter((f) => !Object.keys(EVIDENCE).some((e) => e.startsWith(f.id))).map((f) => f.id);

const TEMPLATE = `# PT-2026-07 — Qaydnoma veb-ilovasi pentest hisoboti

Versiya: 1.0 · Tasnif: Maxfiy · CVSS 3.1

## 1. Rahbariyat uchun xulosa

Jami: ? topilma — ? yuqori, ? o'rta, ? past.

## 2. Ko'lam

Ko'lamda: ${API}, ${STAGING}, 203.0.113.16/29.

## 3. Topilmalar

| ID | Nom | CVSS | Daraja |
| --- | --- | --- | --- |

## 4. Tavsiyalar

F-06: (to'ldiring)

## 5. Cheklovlar

Cheklovlar:
`;

const SUMMARY = `Jami: ${FINDINGS.length} topilma — ${COUNT('Yuqori')} yuqori, ${COUNT("O'rta")} o'rta, ${COUNT('Past')} past.`;
const TABLE = SORTED.map((f) => `| ${f.id} | ${f.nom} | ${f.ball} | ${rating(f.ball)} |`).join('\n');
const SCOPE_NOTE = `Ko'lamda: ${API}, ${STAGING}, 203.0.113.16/29.\n${OUT_OF_SCOPE} ko'lamdan tashqari: undagi topilma (R-07) hisobotga kiritilmadi, mijozga alohida xabar qilindi.`;
const REMEDIATION = 'F-06: Barcha HTTPS javoblariga `Strict-Transport-Security: max-age=31536000; includeSubDomains` sarlavhasini qo\'shing. Tekshirish: `curl -sI https://api.qaydnoma.example.com/` javobida shu sarlavha bo\'lishi kerak.';
const LIMITS = `Cheklovlar: ${NO_EVIDENCE.join(', ')} uchun saqlangan dalil yo'q — qayta tekshiruvda dalil yig'iladi.`;

const R1 = TEMPLATE.replace("Jami: ? topilma — ? yuqori, ? o'rta, ? past.", SUMMARY);
const R2 = R1.replace('| --- | --- | --- | --- |\n', `| --- | --- | --- | --- |\n${TABLE}\n`);
const R3 = R2.replace(`Ko'lamda: ${API}, ${STAGING}, 203.0.113.16/29.`, SCOPE_NOTE);
const R4 = R3.replace("F-06: (to'ldiring)", REMEDIATION);
const R5 = R4.replace(/^Cheklovlar:.*$/m, () => LIMITS);

const report = (c: LabCheckCtx) => fileAt(c.state, REPORT) ?? '';
/** Runs a command for a check without leaving it in the learner's ↑ history. */
function quiet(c: LabCheckCtx, line: string): string {
  const n = c.state.history.length;
  const out = execLine(c.state, line).output;
  c.state.history.length = n;
  return out;
}

export const hsReport: Lab = {
  id: 'hs01-hisobot',
  title: 'Pentest hisoboti: xom eslatmalardan mijozga topshirishgacha',
  summary: "6-modul amaliyoti: PT-2026-07 testerlarining xom eslatmalaridan hisobot yig'ish — ko'lamni tekshirish, takrorlarni birlashtirish, CVSS bo'yicha tartiblash va darajalar, dalilsiz topilma, tekshiriladigan tavsiya, dalillardan sirlarni yashirish (redaction), nazorat yig'indisi va topshirish arxivi.",
  minutes: 60,
  level: 2,
  panes: ['editor', 'terminal'],
  editor: { root: `${BASE}/report`, open: 'hisobot.md' },
  intro:
    "PT-2026-07 testi tugadi (p4 bosqichidagi hisobot darsidan eslaysiz). Ikki tester eslatmalarini `notes/xom.csv` ga yozgan, dalillar `evidence/` da, hisobot shabloni `report/hisobot.md` da. Ertaga hisobot mijozga topshiriladi.\n\n" +
    "```\nPT-2026-07/\n├── scope.txt          ← shartnomadagi ko'lam\n├── notes/xom.csv      ← testerlarning xom eslatmalari (id,nom,host,vektor,ball,dalil)\n├── notes/topilmalar.csv ← birlashtirilgan ro'yxat (id,nom,ball,vektor)\n├── evidence/          ← so'rov/javob dalillari\n└── report/hisobot.md  ← siz to'ldiradigan hisobot (Kod oynasida)\n```\n\n" +
    "CVSS 3.1 darajalari: **9.0–10 Kritik**, **7.0–8.9 Yuqori**, **4.0–6.9 O'rta**, **0.1–3.9 Past**. Ballar hisobot darsida FIRST formulasi bilan hisoblangan — ularni o'zgartirmang.",
  shell: () => ({
    host: 'kali',
    cwd: BASE,
    fs: {
      home: {
        talaba: {
          'PT-2026-07': {
            'scope.txt': `PT-2026-07 — ko'lam (shartnoma 2-ilova, o'zgartirish 2026-11-04)\n\nKo'lamda:\n  ${API}\n  ${STAGING}   (mijoz 2026-11-04 da qo'shdi)\n  203.0.113.16/29\n\nKo'lamdan tashqari:\n  ${OUT_OF_SCOPE}   (mijoz o'chirmoqda — test qilinmaydi)\n\nTest akkauntlari: tester1, tester2, testadmin\n`,
            notes: { 'xom.csv': RAW_CSV, 'topilmalar.csv': FINAL_CSV },
            evidence: EVIDENCE,
            report: { 'hisobot.md': TEMPLATE },
          },
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'scope',
      text: "Avval ko'lam: `scope.txt` ni o'qing. Qaysi host ko'lamdan tashqarida?",
      hint: '`cat scope.txt`',
      solution: ['cat scope.txt'],
      check: ({ line, output }) => runs(line, 'cat') && line.includes('scope.txt') && output.includes(OUT_OF_SCOPE),
    },
    {
      id: 'raw-count',
      teach: ['tail -n +N', 'wc -l'],
      text: "`notes/xom.csv` da nechta xom eslatma bor (sarlavha qatorisiz)?",
      hint: '`tail -n +2 notes/xom.csv | wc -l`',
      solution: ['tail -n +2 notes/xom.csv | wc -l'],
      check: ({ line, output }) => line.includes('xom.csv') && output.trim() === String(RAW.length),
    },
    {
      id: 'out-of-scope',
      text: "Xom eslatmalar orasida ko'lamdan tashqaridagi hostga tegishlisi bormi? Uni toping — bunday topilma hisobotga kirmaydi (va testning o'zi qoidabuzarlik bo'lishi mumkin: mijozga alohida xabar qilinadi).",
      hint: `\`grep ${OUT_OF_SCOPE} notes/xom.csv\``,
      solution: [`grep ${OUT_OF_SCOPE} notes/xom.csv`],
      check: ({ line, output }) => line.includes('xom.csv') && output.includes('R-07') && output.split('\n').filter(Boolean).length === 1,
    },
    {
      id: 'duplicates',
      teach: ['cut -d BELGI', 'cut -f N', 'uniq -d'],
      text: "Ikki tester bir zaiflikni ikki marta yozgan bo'lishi mumkin. Ko'lamdagi eslatmalarda (dev-old'siz) qaysi nomlar takrorlanadi?",
      hint: `\`grep -v ${OUT_OF_SCOPE} notes/xom.csv | cut -d, -f2 | sort | uniq -d\` — bir zaiflik bir nechta hostda bo'lsa ham, hisobotda bitta topilma bo'ladi, hostlar uning ichida sanaladi.`,
      solution: [`grep -v ${OUT_OF_SCOPE} notes/xom.csv | cut -d, -f2 | sort | uniq -d`],
      check: ({ line, output }) => line.includes('uniq') && [...DUP_TITLES].sort().join('\n') === output.split('\n').filter(Boolean).sort().join('\n'),
    },
    {
      id: 'sort',
      teach: ['sort -t BELGI', 'sort -k N', 'sort -r'],
      text: "Birlashtirilgan ro'yxat `notes/topilmalar.csv` da. Topilmalarni CVSS bali (3-ustun) bo'yicha kamayish tartibida chiqaring — hisobotda ham shu tartib bo'ladi.",
      hint: '`tail -n +2 notes/topilmalar.csv | sort -t, -k3 -rn`',
      solution: ['tail -n +2 notes/topilmalar.csv | sort -t, -k3 -rn'],
      check: ({ line, output }) => /\bsort\b/.test(line) && output.split('\n').filter((l) => l.startsWith('F-')).map((l) => l.split(',')[0]).join(' ') === SORTED.map((f) => f.id).join(' '),
    },
    {
      id: 'medium',
      teach: ['awk', 'awk SHART'],
      text: "Nechta topilma **O'rta** darajada (4.0 ≤ ball < 7.0)? awk bilan sanang.",
      hint: "`awk -F, 'NR > 1 && $3 >= 4 && $3 < 7' notes/topilmalar.csv | wc -l`",
      solution: ["awk -F, 'NR > 1 && $3 >= 4 && $3 < 7' notes/topilmalar.csv | wc -l"],
      check: ({ line, output }) => /\bawk\b/.test(line) && output.trim() === String(COUNT("O'rta")),
    },
    {
      id: 'summary',
      text: `Kod oynasida \`hisobot.md\` ning "Rahbariyat uchun xulosa" qatorini to'ldiring: \`Jami: N topilma — X yuqori, Y o'rta, Z past.\` (rahbar faqat shu qatorni o'qishi mumkin).`,
      hint: "Yuqori: 7.0–8.9, O'rta: 4.0–6.9, Past: 0.1–3.9. Kritik yo'q.",
      solution: [edit(REPORT, R1)],
      check: (c) => new RegExp(`Jami:\\s*${FINDINGS.length} topilma\\s*[—-]\\s*${COUNT('Yuqori')} yuqori,\\s*${COUNT("O'rta")} o'rta,\\s*${COUNT('Past')} past`).test(report(c)),
    },
    {
      id: 'table',
      text: "\"Topilmalar\" jadvaliga oltita topilmani ball bo'yicha kamayish tartibida qo'shing: `| F-01 | nom | 8.1 | Yuqori |` ko'rinishida.",
      hint: "Tartibni 5-topshiriq natijasidan oling; darajani CVSS shkalasidan.",
      solution: [edit(REPORT, R2)],
      check: (c) => {
        const rows = report(c).split('\n').filter((l) => /^\|\s*F-\d\d\s*\|/.test(l));
        return rows.length === SORTED.length && rows.every((r, i) => r.includes(SORTED[i]!.id) && r.includes(String(SORTED[i]!.ball)) && r.includes(rating(SORTED[i]!.ball)));
      },
    },
    {
      id: 'scope-note',
      text: `"Ko'lam" bo'limiga ko'lamdan tashqari host (\`${OUT_OF_SCOPE}\`) haqida bir jumla qo'shing: u test qilinmagani va undagi eslatma hisobotga kiritilmagani.`,
      hint: "Ko'lam bo'limi shartnomaga mos bo'lishi kerak; tashqarida qolgan narsa ham yoziladi.",
      solution: [edit(REPORT, R3)],
      check: (c) => {
        const t = report(c);
        const sec = t.slice(t.indexOf("## 2. Ko'lam"), t.indexOf('## 3.'));
        return sec.includes(OUT_OF_SCOPE);
      },
    },
    {
      id: 'remediation',
      text: "\"Tavsiyalar\" dagi F-06 qatorini aniq va **tekshiriladigan** qilib yozing: qaysi sarlavha, qanday qiymat bilan (`max-age`), va tuzatilganini qanday tekshirish mumkin.",
      hint: "\"Xavfsizlik sarlavhalarini qo'shing\" — tekshirib bo'lmaydi. `Strict-Transport-Security: max-age=...` va `curl -sI` bilan tekshirish — bo'ladi.",
      solution: [edit(REPORT, R4)],
      check: (c) => {
        const line = report(c).split('\n').find((l) => l.startsWith('F-06:')) ?? '';
        return /Strict-Transport-Security/i.test(line) && /max-age=\d+/.test(line) && /curl/.test(line);
      },
    },
    {
      id: 'evidence-gap',
      teach: ['ls'],
      text: "Har topilmaning dalili bormi? `evidence/` ni topilmalar ro'yxati bilan solishtiring va dalilsiz topilmani hisobotning `Cheklovlar:` qatoriga yozing.",
      hint: '`ls evidence/` — fayl nomlari topilma ID si bilan boshlanadi.',
      solution: ['ls evidence/', edit(REPORT, R5)],
      check: (c) => {
        const line = report(c).split('\n').find((l) => l.startsWith('Cheklovlar:')) ?? '';
        return NO_EVIDENCE.every((id) => line.includes(id)) && FINDINGS.filter((f) => !NO_EVIDENCE.includes(f.id)).every((f) => !line.includes(f.id));
      },
    },
    {
      id: 'redact',
      teach: ['sed -i', 'sed s/a/b/g'],
      text: "Hisobotga ilova qilinadigan `evidence/F-02-request.txt` da tester sessiyasining cookie qiymati va Bearer tokeni bor. Ularni `[REDACTED]` bilan almashtiring (fayldagi so'rovning qolgan qismi saqlansin).",
      hint: "`sed -i 's/sessiya=[A-Za-z0-9]*/sessiya=[REDACTED]/; s/Bearer [A-Za-z0-9._-]*/Bearer [REDACTED]/' evidence/F-02-request.txt` — hisobot ko'p qo'llardan o'tadi; amaldagi token yoki parol unda qolmasligi kerak.",
      solution: ["sed -i 's/sessiya=[A-Za-z0-9]*/sessiya=[REDACTED]/; s/Bearer [A-Za-z0-9._-]*/Bearer [REDACTED]/' evidence/F-02-request.txt"],
      check: (c) => {
        const t = fileAt(c.state, `${BASE}/evidence/F-02-request.txt`) ?? '';
        return !t.includes('9f3ac1e07b5d42e8a6c0') && !t.includes('eyJhbGciOiJIUzI1NiJ9') && t.includes('sessiya=[REDACTED]') && t.includes('Bearer [REDACTED]') && t.includes('GET /api/v1/notes/1043');
      },
    },
    {
      id: 'checksum',
      teach: ['sha256sum'],
      text: "Mijoz olgan fayl o'zgarmaganini tekshira olishi uchun hisobotning SHA-256 yig'indisini `report/hisobot.md.sha256` fayliga yozing.",
      hint: '`sha256sum report/hisobot.md > report/hisobot.md.sha256` — hisobotni bundan keyin o\'zgartirsangiz, yig\'indini qayta hisoblang.',
      solution: ['sha256sum report/hisobot.md > report/hisobot.md.sha256'],
      check: (c) => {
        const sum = (fileAt(c.state, `${REPORT}.sha256`) ?? '').trim().split(/\s+/)[0] ?? '';
        return /^[0-9a-f]{64}$/.test(sum) && quiet(c, `sha256sum ${REPORT}`).startsWith(sum);
      },
    },
    {
      id: 'challenge-package',
      challenge: true,
      text: "Topshirish paketi: `report/` va `evidence/` papkalarini bitta `PT-2026-07-hisobot.tar.gz` arxiviga joylang (PT-2026-07 papkasida). `notes/` — ichki ish qog'ozi, u paketga kirmasin.",
      hint: "Arxiv yaratib, ichini ko'rib tekshiring.",
      solution: ['tar -czf PT-2026-07-hisobot.tar.gz report evidence', 'tar -tzf PT-2026-07-hisobot.tar.gz'],
      check: (c) => {
        if (!fileAt(c.state, `${BASE}/PT-2026-07-hisobot.tar.gz`)) return false;
        const list = quiet(c, `tar -tzf ${BASE}/PT-2026-07-hisobot.tar.gz`);
        return list.includes('report/hisobot.md') && list.includes('evidence/F-02-request.txt') && !list.includes('notes/');
      },
    },
  ],
};
