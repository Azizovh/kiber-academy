import { dir, file } from '../../engine/terminal/fs';
import type { HttpRequest, NetHost, WebPage } from '../../engine/terminal/net';
import { fail, ok, type CustomCommand } from '../../engine/terminal/shell';
import { sha1Hex } from '../../engine/terminal/hashes';
import { withMeta } from '../../engine/terminal/recon';
import type { GitRepoSpec } from '../../engine/terminal/git';
import type { Lab } from '../types';
import { fileAt } from './helpers';
import { HOME, runs } from './linuxPlanA';

/*
 * The training centre's OSINT lessons (Kurs rejasi, m1-osint-*). The target is a fictional company, Qaydnoma MChJ, on
 * the reserved name qaydnoma.example and documentation addresses; search engines, Shodan, breach services and social
 * sites are lab stand-ins (commands of these labs only) that answer from the lab's own data. No real person or company
 * is looked up, and the course's rule holds: OSINT only on targets you are authorised to assess.
 */

const D = 'qaydnoma.example';
const ORG = 'Qaydnoma MChJ';
const lines = (text: string) => text.replace(/\n$/, '').split('\n').filter(Boolean);
const answer = (state: Parameters<Lab['tasks'][number]['check']>[0]['state'], name: string) => (fileAt(state, `${HOME}/${name}`) ?? '').trim();
const words = (line: string) => line.match(/"[^"]*"|\S+/g) ?? [];

/* ── 1. Domain and organisation ────────────────────────────────────────── */

const WHOIS_DOMAIN = [
  `   Domain Name: ${D.toUpperCase()}`,
  '   Registry Domain ID: 2468013579_DOMAIN_EXAMPLE-LAB',
  '   Registrar: Lab Registrar MChJ',
  '   Registrar Abuse Contact Email: abuse@registrar.example',
  '   Creation Date: 2019-03-14T08:21:05Z',
  '   Updated Date: 2026-02-10T11:02:44Z',
  '   Registry Expiry Date: 2027-03-14T08:21:05Z',
  `   Registrant Organization: ${ORG}`,
  '   Registrant Country: UZ',
  `   Registrant Email: domains@${D}`,
  `   Name Server: NS1.${D.toUpperCase()}`,
  `   Name Server: NS2.${D.toUpperCase()}`,
  '   DNSSEC: unsigned',
].join('\n');
const WHOIS_PRIVATE = [
  '   Domain Name: QAYDNOMA-CDN.EXAMPLE',
  '   Registrar: Lab Registrar MChJ',
  '   Creation Date: 2024-06-01T10:00:00Z',
  '   Registrant Organization: REDACTED FOR PRIVACY',
  '   Registrant Email: Please query the RDDS service of the Registrar of Record identified in this output for information on how to contact the Registrant.',
  '   Name Server: NS1.QAYDNOMA.EXAMPLE',
].join('\n');
const NET_CIDR = '203.0.113.16/28';
const ASN = 'AS64500';
const WHOIS_IP = [
  'NetRange:       203.0.113.16 - 203.0.113.31',
  `CIDR:           ${NET_CIDR}`,
  'NetName:        QAYDNOMA-NET',
  `OriginAS:       ${ASN}`,
  `OrgName:        ${ORG}`,
  'Country:        UZ',
  `OrgAbuseEmail:  abuse@${D}`,
  '% Hujjatlar uchun ajratilgan diapazon (RFC 5737) va AS raqami (RFC 5398) — o\'quv ma\'lumoti.',
].join('\n');
const REVERSE_WHOIS = [
  'domen,tashkilot,yaratilgan',
  `${D},${ORG},2019-03-14`,
  `qaydnoma-pay.example,${ORG},2021-08-02`,
  'boshqa-firma.example,Boshqa Firma MChJ,2020-01-11',
  `qaydnoma-old.example,${ORG},2016-05-20`,
  'kitob-dokon.example,Kitob Do\'kon,2022-04-09',
];
const ORG_DOMAINS = REVERSE_WHOIS.slice(1).map((l) => l.split(',')).filter((c) => c[1] === ORG).map((c) => c[0]!).sort();

// Certificate Transparency log entries, as crt.sh's JSON output has them (name_value may hold several names).
const CT = [
  { name_value: `${D}\nwww.${D}`, issuer_name: 'C=US, O=Lab CA, CN=Lab CA R3', not_before: '2026-09-01T00:00:00' },
  { name_value: `api.${D}`, issuer_name: 'C=US, O=Lab CA, CN=Lab CA R3', not_before: '2026-08-15T00:00:00' },
  { name_value: `*.${D}`, issuer_name: 'C=US, O=Lab CA, CN=Lab CA R3', not_before: '2026-07-01T00:00:00' },
  { name_value: `vpn.${D}`, issuer_name: 'C=US, O=Lab CA, CN=Lab CA R3', not_before: '2026-06-20T00:00:00' },
  { name_value: `jenkins.${D}`, issuer_name: 'C=US, O=Lab CA, CN=Lab CA R3', not_before: '2024-02-11T00:00:00' },
  { name_value: `staging.${D}\napi.${D}`, issuer_name: 'C=US, O=Lab CA, CN=Lab CA R3', not_before: '2026-05-05T00:00:00' },
];
const CT_NAMES = [...new Set(CT.flatMap((c) => c.name_value.split('\n')).filter((n) => !n.startsWith('*.')))].sort();
const SUBFINDER = [`www.${D}`, `api.${D}`, `mail.${D}`, `status.${D}`, `blog.${D}`, `vpn.${D}`];
const ALL_SUBS = [...new Set([...CT_NAMES, ...SUBFINDER])].sort();

const OSINT_HOSTS: NetHost[] = [
  { ip: '203.0.113.20', names: [D, `www.${D}`, `blog.${D}`], ports: { 80: 'nginx 1.24.0', 443: 'nginx 1.24.0' }, mx: [`10 mail.${D}.`], txt: ['"v=spf1 mx include:mailservice.example -all"', '"jira-verification=SOXTA-lab-0001"', '"mailservice-verify=SOXTA-lab-0002"'], ns: [`ns1.${D}.`, `ns2.${D}.`], soa: `ns1.${D}. hostmaster.${D}. 2026111801 3600 900 604800 300` },
  { ip: '203.0.113.21', names: [`api.${D}`], ports: { 443: 'nginx 1.24.0' } },
  { ip: '203.0.113.22', names: [`vpn.${D}`], ports: { 443: 'OpenVPN' } },
  { ip: '203.0.113.23', names: [`mail.${D}`], ports: { 25: 'Postfix smtpd' } },
  { ip: '203.0.113.24', names: [`staging.${D}`], ports: { 80: 'nginx 1.24.0' } },
  { ip: '198.51.100.40', names: [`status.${D}`], cname: 'qaydnoma.statuspage.example' },
  { ip: '198.51.100.40', names: ['qaydnoma.statuspage.example'], ports: { 443: 'nginx' } },
  { ip: '203.0.113.17', names: [`ns1.${D}`], ports: { 53: 'ISC BIND 9.18.28' } },
  { ip: '203.0.113.18', names: [`ns2.${D}`], ports: { 53: 'ISC BIND 9.18.28' } },
  {
    ip: '203.0.113.90',
    names: ['crt.example'],
    ports: { 443: 'nginx 1.24.0' },
    web: {
      '/': (req: HttpRequest): WebPage => {
        const q = decodeURIComponent(/(?:^|&)q=([^&]*)/.exec(req.query)?.[1] ?? '').replace(/^%\.?/, '').replace(/^\*\./, '');
        const hits = CT.filter((c) => c.name_value.split('\n').some((n) => n === q || n.endsWith(`.${q}`)));
        if (!/output=json/.test(req.query)) return { body: `<html><title>crt.example | ${q}</title><body>${hits.length} ta sertifikat. JSON uchun: &output=json</body></html>` };
        return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(hits.map((h, i) => ({ id: 9000 + i, ...h, common_name: h.name_value.split('\n')[0] }))) };
      },
    },
  },
];
const LIVE_SUBS = ALL_SUBS.filter((n) => OSINT_HOSTS.some((h) => h.names.includes(n)));
const SHARED_IP = OSINT_HOSTS.find((h) => h.names.includes(D))!;

const subfinder: CustomCommand = (args) => {
  const di = args.indexOf('-d');
  const domain = di >= 0 ? args[di + 1] : undefined;
  if (!domain) return fail('Usage: subfinder -d DOMEN [-silent]\n(O\'quv simulyatsiyasi: passiv manbalardan — CT loglari, arxivlar, DNS bazalari — yig\'adi.)');
  if (domain !== D) return ok('');
  const body = SUBFINDER.join('\n');
  return args.includes('-silent') ? ok(body) : ok(`[INF] Enumerating subdomains for ${domain}\n${body}\n[INF] Found ${SUBFINDER.length} subdomains for ${domain} in 2 seconds`);
};

export const osDomain: Lab = {
  id: 'os01-domen',
  title: 'OSINT: domen, WHOIS va subdomenlar',
  summary: "OSINT asoslari va razvedka daftari, passiv va aktiv farqi; WHOIS (domen, privacy, IP WHOIS, ASN, reverse WHOIS), DNS yozuvlaridan texnologiya izlari, sertifikat shaffofligi (crt.sh JSON + jq), subfinder, tirik subdomenlar va virtual hostlar.",
  minutes: 50,
  level: 2,
  intro:
    "**OSINT** (Open Source Intelligence) — faqat ochiq manbalardan ma'lumot yig'ish. Siz nishonga hech qanday paket yubormaysiz: WHOIS, DNS, sertifikat loglari, qidiruv tizimlari — hammasi **passiv razvedka**. Aktiv razvedka (nmap, fuzzing) — keyingi bosqich va faqat ruxsat bilan.\n\n" +
    `Buyurtmachi: **${ORG}** (\`${D}\`), yozma ruxsat va doira (scope) bor. Har topilmani **razvedka daftariga** yozib borasiz — hisobot shundan tug'iladi.\n\n` +
    "**Qonun va etika:** OSINT ham chegara biladi — shaxsiy hayotga tajovuz, parol bilan himoyalangan joyga kirish, ruxsatsiz nishon taqiqlanadi. **OPSEC:** o'z izingizni ham o'ylang (qaysi IP'dan, qaysi akkauntdan qidiryapsiz).\n\n" +
    "Bu labdagi `crt.example` (crt.sh o'rnida) va `subfinder` — o'quv simulyatsiyasi.",
  shell: () => ({
    host: 'kali',
    net: { hosts: OSINT_HOSTS },
    whois: { [D]: WHOIS_DOMAIN, 'qaydnoma-cdn.example': WHOIS_PRIVATE, '203.0.113.20': WHOIS_IP },
    fs: { home: { talaba: { 'reverse-whois.csv': REVERSE_WHOIS.join('\n') + '\n' } }, tmp: dir({}, 0o1777, 'root') },
  }),
  commands: { subfinder },
  tasks: [
    {
      id: 'notebook',
      text: `Razvedka daftarini boshlang: \`razvedka.md\` fayliga nishon va doirani yozing — kamida \`${D}\` nomi bo'lsin.`,
      hint: `\`echo '# Razvedka: ${D} (passiv, ruxsat bor)' > razvedka.md\` — sana, doira va manbalar ham shu yerda saqlanadi.`,
      solution: [`echo '# Razvedka: ${D} (passiv, ruxsat bor)' > razvedka.md`],
      check: ({ state }) => answer(state, 'razvedka.md').includes(D),
    },
    {
      id: 'whois',
      teach: ['whois'],
      text: "Domen kimga tegishli, qachon ro'yxatdan o'tgan, qachon tugaydi va nom serverlari qaysi?",
      hint: `\`whois ${D}\` — Registrant Organization, Creation/Expiry Date, Name Server. Muddati tugayotgan domen — risk (boshqa birov sotib olishi mumkin).`,
      solution: [`whois ${D}`],
      check: ({ line, output }) => runs(line, 'whois') && output.includes('Registry Expiry Date') && output.includes(ORG),
    },
    {
      id: 'privacy',
      text: "Kompaniyaning ikkinchi domeni `qaydnoma-cdn.example` WHOIS'i nima deydi?",
      hint: '`whois qaydnoma-cdn.example` → "REDACTED FOR PRIVACY": privacy protection (GDPR\'dan keyin ko\'p registrlar egasini yashiradi). Bu ham ma\'lumot: kim yashirganini boshqa manbadan izlaysiz.',
      solution: ['whois qaydnoma-cdn.example'],
      check: ({ output }) => output.includes('REDACTED FOR PRIVACY'),
    },
    {
      id: 'ip-whois',
      text: "Saytning IP manzilini toping va IP WHOIS bilan u qaysi tarmoq bloki (CIDR) ichida ekanini aniqlang. CIDR'ni `cidr.txt` ga yozing.",
      hint: `\`dig +short ${D}\` → 203.0.113.20, keyin \`whois 203.0.113.20\` → NetRange va CIDR: tashkilotning o'z IP bloki — keyingi bosqichdagi doira.`,
      solution: [`dig +short ${D}`, 'whois 203.0.113.20', `echo ${NET_CIDR} > cidr.txt`],
      check: ({ state }) => answer(state, 'cidr.txt') === NET_CIDR,
    },
    {
      id: 'asn',
      text: "Shu blokni e'lon qiladigan avtonom tizim (ASN) raqamini razvedka daftariga qo'shing.",
      hint: `IP WHOIS'dagi \`OriginAS\` — \`${ASN}\`. \`echo 'ASN: ${ASN}, blok: ${NET_CIDR}' >> razvedka.md\`. ASN bo'yicha tashkilotning boshqa bloklarini ham topish mumkin.`,
      solution: [`echo 'ASN: ${ASN}, blok: ${NET_CIDR}' >> razvedka.md`],
      check: ({ state }) => answer(state, 'razvedka.md').includes(ASN),
    },
    {
      id: 'reverse-whois',
      text: `Reverse WHOIS: shu tashkilot nomiga yana qaysi domenlar ro'yxatdan o'tgan? \`reverse-whois.csv\` (xizmatdan eksport) dan \`${ORG}\` ning domenlarini alifbo tartibida \`domenlar.txt\` ga ajrating.`,
      hint: `\`grep '${ORG}' reverse-whois.csv | cut -d, -f1 | sort > domenlar.txt\` — eski (qaydnoma-old) va to'lov (qaydnoma-pay) domenlari ham doiraga kiradimi — buyurtmachidan so'raladi.`,
      solution: [`grep '${ORG}' reverse-whois.csv | cut -d, -f1 | sort > domenlar.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/domenlar.txt`) ?? '').join(',') === ORG_DOMAINS.join(','),
    },
    {
      id: 'txt',
      teach: ['dig', 'dig MX / TXT / NS'],
      text: "DNS orqali texnologiya izlari: MX va TXT yozuvlaridan kompaniya qaysi tashqi xizmatlardan foydalanishini aniqlang.",
      hint: `\`dig MX ${D}\` va \`dig TXT ${D}\` → SPF'da \`include:mailservice.example\` (pochta provayderi), \`jira-verification\` (loyiha boshqaruvi) — social engineering uchun ham ma'lumot.`,
      solution: [`dig MX ${D}`, `dig TXT ${D}`],
      check: ({ line, output }) => /TXT/i.test(line) && output.includes('jira-verification'),
    },
    {
      id: 'cname',
      text: "`status` subdomeni kompaniya serveridami yoki tashqi xizmatda?",
      hint: `\`dig status.${D}\` → CNAME \`qaydnoma.statuspage.example\` — uchinchi tomon xizmati. Agar u xizmatda akkaunt o'chirilgan bo'lsa-yu CNAME qolsa — subdomain takeover xavfi.`,
      solution: [`dig status.${D}`],
      check: ({ output }) => output.includes('CNAME\tqaydnoma.statuspage.example.'),
    },
    {
      id: 'crt-json',
      teach: ['curl', 'jq'],
      text: "Sertifikat shaffofligi (Certificate Transparency): har chiqarilgan sertifikat ochiq logga yoziladi. `crt.example` dan domen sertifikatlarini JSON'da oling.",
      hint: `\`curl -s 'https://crt.example/?q=%25.${D}&output=json' | jq .\` — \`%25\` bu \`%\` (wildcard). name_value — sertifikatdagi nomlar.`,
      solution: [`curl -s 'https://crt.example/?q=%25.${D}&output=json' | jq .`],
      check: ({ line, output }) => line.includes('crt.example') && output.includes('name_value') && output.includes('jenkins'),
    },
    {
      id: 'crt-names',
      text: "Faqat nomlarni ajrating: wildcard (`*.`) larsiz, takrorlarsiz, alifbo tartibida `crt.txt` ga.",
      hint: `\`curl -s 'https://crt.example/?q=%25.${D}&output=json' | jq -r '.[].name_value' | grep -v '^\\*' | sort -u > crt.txt\``,
      solution: [`curl -s 'https://crt.example/?q=%25.${D}&output=json' | jq -r '.[].name_value' | grep -v '^\\*' | sort -u > crt.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/crt.txt`) ?? '').join(',') === CT_NAMES.join(','),
    },
    {
      id: 'subfinder',
      text: "Subfinder kabi vositalar o'nlab passiv manbani birlashtiradi. `subfinder` bilan topilganlarni `subfinder.txt` ga saqlang.",
      hint: `\`subfinder -d ${D} -silent > subfinder.txt\` (bu labdagi subfinder — o'quv simulyatsiyasi; real vositalar: Subfinder, Amass, Assetfinder).`,
      solution: [`subfinder -d ${D} -silent > subfinder.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/subfinder.txt`) ?? '').length === SUBFINDER.length,
    },
    {
      id: 'merge',
      text: "Ikkala ro'yxatni birlashtiring: takrorlarsiz, alifbo tartibida `subdomenlar.txt`.",
      hint: '`sort -u crt.txt subfinder.txt > subdomenlar.txt` — har manba boshqasida yo\'q nomlarni beradi (masalan, `jenkins` faqat CT logida).',
      solution: ['sort -u crt.txt subfinder.txt > subdomenlar.txt'],
      check: ({ state }) => lines(fileAt(state, `${HOME}/subdomenlar.txt`) ?? '').join(',') === ALL_SUBS.join(','),
    },
    {
      id: 'live',
      text: "Qaysi nomlar hozir ham DNS'da bor? (CT logida eski, o'chirilgan nomlar ham qoladi.) Tiriklarini `tirik.txt` ga yozing.",
      hint: '`for s in $(cat subdomenlar.txt); do host $s > /dev/null 2>&1 && echo $s; done > tirik.txt` — `jenkins` yo\'q: 2024-yildagi sertifikat, server o\'chirilgan (yoki ichkariga ko\'chgan).',
      solution: ['for s in $(cat subdomenlar.txt); do host $s > /dev/null 2>&1 && echo $s; done > tirik.txt'],
      check: ({ state }) => lines(fileAt(state, `${HOME}/tirik.txt`) ?? '').join(',') === LIVE_SUBS.join(','),
    },
    {
      id: 'vhosts',
      text: `Virtual hostlar: bir nechta nom bitta IP'da (${SHARED_IP.ip}) bo'lishi mumkin. \`tirik.txt\` dan shu IP'ga ishora qiladigan nomlarni toping.`,
      hint: `\`for s in $(cat tirik.txt); do echo "$s $(dig +short $s | tail -n 1)"; done | grep ${SHARED_IP.ip}\` — ${SHARED_IP.names.join(', ')}: bitta server, bir nechta sayt (Host header bo'yicha ajratiladi).`,
      solution: [`for s in $(cat tirik.txt); do echo "$s $(dig +short $s | tail -n 1)"; done | grep ${SHARED_IP.ip}`],
      check: ({ output }) => SHARED_IP.names.every((n) => output.includes(`${n} ${SHARED_IP.ip}`)),
    },
    {
      id: 'challenge-notebook',
      challenge: true,
      text: "Yakuniy topshiriq: razvedka daftariga `## Subdomenlar` bo'limini qo'shing va har tirik subdomen uchun `NOM IP` qatorini yozing.",
      hint: "`echo '## Subdomenlar' >> razvedka.md; for s in $(cat tirik.txt); do echo \"$s $(dig +short $s | tail -n 1)\"; done >> razvedka.md`",
      solution: ["echo '## Subdomenlar' >> razvedka.md", 'for s in $(cat tirik.txt); do echo "$s $(dig +short $s | tail -n 1)"; done >> razvedka.md'],
      check: ({ state }) => {
        const c = answer(state, 'razvedka.md');
        return c.includes('## Subdomenlar') && LIVE_SUBS.every((n) => new RegExp(`^${n.replace(/\./g, '\\.')} \\d+\\.\\d+\\.\\d+\\.\\d+$`, 'm').test(c));
      },
    },
  ],
};

/* ── 2. Search engines, people, code and breaches ──────────────────────── */

interface Indexed {
  url: string;
  title: string;
  text: string;
}

const INDEX: Indexed[] = [
  { url: `https://www.${D}/`, title: 'Qaydnoma — eslatmalar xizmati', text: 'Qaydlaringizni bulutda saqlang.' },
  { url: `https://www.${D}/biz-haqimizda`, title: 'Biz haqimizda — Qaydnoma', text: 'Jamoa: Aziz Karimov (CTO), Malika Rahimova (moliya), Jasur Toshmatov (DevOps).' },
  { url: `https://www.${D}/docs/qollanma.pdf`, title: 'Foydalanuvchi qo\'llanmasi', text: 'PDF qo\'llanma, 2026.' },
  { url: `https://www.${D}/files/ichki-yoriqnoma.pdf`, title: 'Ichki yo\'riqnoma (faqat xodimlar uchun)', text: 'VPN ulanish tartibi va ichki serverlar ro\'yxati.' },
  { url: `https://www.${D}/admin/login`, title: 'Admin panel — kirish', text: 'Administrator login sahifasi.' },
  { url: `https://www.${D}/backup/`, title: 'Index of /backup', text: 'Index of /backup  db-2026-10-01.sql.gz  site-old.zip' },
  { url: `https://staging.${D}/.env`, title: 'staging.qaydnoma.example/.env', text: 'APP_ENV=staging DB_PASSWORD=lab-soxta-staging MAIL_USER=noreply' },
  { url: `https://blog.${D}/2026/yangi-versiya`, title: 'Qaydnoma 3.0 chiqdi', text: 'Yangi versiya PostgreSQL 13 va Kubernetes asosida qurildi.' },
  { url: `https://jobs.example/qaydnoma/devops`, title: 'DevOps muhandisi — Qaydnoma MChJ', text: 'Talablar: Jenkins, Terraform, AWS, PostgreSQL 13, Kubernetes 1.27.' },
];

/** The lab's search engine: site:, filetype:/ext:, inurl:, intitle:, intext:, "phrases", OR and -exclusions. */
const qidir: CustomCommand = (args) => {
  const query = args.join(' ').trim();
  if (!query) return fail("Ishlatilishi: qidir 'site:qaydnoma.example filetype:pdf'\n(O'quv qidiruv tizimi: Google operatorlarini shu labning indeksida sinaysiz.)");
  const groups = query.split(/\s+OR\s+/).map((g) => words(g));
  const host = (u: string) => u.replace(/^https?:\/\//, '').split('/')[0]!;
  const test = (p: Indexed, w: string): boolean => {
    const neg = w.startsWith('-');
    const t = neg ? w.slice(1) : w;
    const [op, ...restParts] = t.includes(':') ? [t.slice(0, t.indexOf(':')), t.slice(t.indexOf(':') + 1)] : ['', t];
    const v = restParts.join(':').replace(/^"|"$/g, '').toLowerCase();
    let hit: boolean;
    if (op === 'site') hit = host(p.url) === v || host(p.url).endsWith(`.${v}`);
    else if (op === 'filetype' || op === 'ext') hit = p.url.toLowerCase().endsWith(`.${v}`);
    else if (op === 'inurl') hit = p.url.toLowerCase().includes(v);
    else if (op === 'intitle') hit = p.title.toLowerCase().includes(v);
    else if (op === 'intext') hit = p.text.toLowerCase().includes(v);
    else hit = `${p.title} ${p.text} ${p.url}`.toLowerCase().includes(t.replace(/^"|"$/g, '').toLowerCase());
    return neg ? !hit : hit;
  };
  const results = INDEX.filter((p) => groups.some((g) => g.every((w) => test(p, w))));
  if (!results.length) return ok(`"${query}" bo'yicha hech narsa topilmadi.`);
  return ok([`Taxminan ${results.length} ta natija`, '', ...results.flatMap((r, i) => [`${i + 1}. ${r.title}`, `   ${r.url}`, `   ${r.text}`])].join('\n'));
};

const EMPLOYEES = ['Aziz Karimov', 'Malika Rahimova', 'Jasur Toshmatov', 'Dilnoza Yusupova', 'Bekzod Aliyev'];
const KNOWN_EMAILS = [`aziz.karimov@${D}`, `jasur.toshmatov@${D}`, `info@${D}`];
const toEmail = (name: string) => `${name.toLowerCase().replace(' ', '.')}@${D}`;
const ALL_EMAILS = [...new Set([...KNOWN_EMAILS, ...EMPLOYEES.map(toEmail)])].sort();
const USERNAMES = [...new Set(ALL_EMAILS.map((e) => e.split('@')[0]!).filter((u) => u !== 'info'))].sort();

const theharvester: CustomCommand = (args) => {
  const di = args.indexOf('-d');
  if (di < 0 || !args[di + 1]) return fail('Usage: theHarvester -d DOMEN -b MANBA\n(O\'quv simulyatsiyasi: qidiruv tizimlari, PGP serverlari va CT loglaridan email va hostlar yig\'adi.)');
  if (args[di + 1] !== D) return ok('[*] No emails found.\n[*] No hosts found.');
  return ok(['*******************************************************************', '*  theHarvester (o\'quv simulyatsiyasi)                            *', '*******************************************************************', '', `[*] Target: ${D}`, '', '[*] Emails found: 3', '----------------------', ...KNOWN_EMAILS, '', '[*] Hosts found: 4', '---------------------', `www.${D}:203.0.113.20`, `api.${D}:203.0.113.21`, `mail.${D}:203.0.113.23`, `staging.${D}:203.0.113.24`].join('\n'));
};

const PROFILES: Record<string, string[]> = { 'jasur.devops': ['GitHub', 'Reddit', 'Docker Hub'], 'aziz_karimov': ['GitHub', 'Instagram'] };
const sherlock: CustomCommand = (args) => {
  const user = args.find((a) => !a.startsWith('-'));
  if (!user) return fail('usage: sherlock USERNAME\n(O\'quv simulyatsiyasi: shu username qaysi saytlarda band ekanini tekshiradi — faqat ochiq profillar.)');
  const sites = PROFILES[user] ?? [];
  return ok([`[*] Checking username ${user} on:`, '', ...sites.map((s) => `[+] ${s}: https://${s.toLowerCase().replace(' ', '')}.example/${user}`), '', `[*] Search completed with ${sites.length} results`].join('\n'));
};

const LEAKED_PASSWORD = 'Qaydnoma2024';
const PW_SHA1 = sha1Hex(LEAKED_PASSWORD).toUpperCase();
const PW_PREFIX = PW_SHA1.slice(0, 5);
const PW_SUFFIX = PW_SHA1.slice(5);
const PW_COUNT = 1873;
const BREACHES: Record<string, { Name: string; BreachDate: string; DataClasses: string[] }[]> = {
  [`aziz.karimov@${D}`]: [
    { Name: 'ForumLab', BreachDate: '2023-04-11', DataClasses: ['Email addresses', 'Passwords', 'Usernames'] },
    { Name: 'ShopExample', BreachDate: '2021-09-02', DataClasses: ['Email addresses', 'Phone numbers'] },
  ],
};

const MOBILE_REPO: GitRepoSpec = {
  path: `${HOME}/qaydnoma-mobile`,
  remotes: { origin: 'https://code.example/qaydnoma/qaydnoma-mobile.git' },
  user: { name: 'Talaba', email: `talaba@${D}` },
  commits: [
    { author: `Jasur Toshmatov <jasur.toshmatov@${D}>`, date: Date.UTC(2026, 8, 1, 6), message: 'Initial commit', changes: { 'README.md': '# Qaydnoma mobile\n', 'app/config.js': "export const API = 'https://api.qaydnoma.example';\n" } },
    { author: `Jasur Toshmatov <jasur.toshmatov@${D}>`, date: Date.UTC(2026, 8, 3, 9), message: 'Add map key', changes: { 'app/aws.env': `AWS_ACCESS_KEY_ID=${['AKIA', 'LABEXAMPLE7MOBIL'].join('')}\n` } },
    { author: `Jasur Toshmatov <jasur.toshmatov@${D}>`, date: Date.UTC(2026, 8, 4, 9), message: 'Move key to env', changes: { 'app/aws.env': null, '.gitignore': '*.env\n' } },
  ],
};

const SOCIAL_HOSTS: NetHost[] = [
  {
    ip: '203.0.113.91',
    names: ['breach.example'],
    ports: { 443: 'nginx 1.24.0' },
    web: Object.fromEntries(Object.entries(BREACHES).map(([email, list]) => [`/api/breachedaccount/${email}`, { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(list) }])),
  },
  {
    ip: '203.0.113.92',
    names: ['pwned.example'],
    ports: { 443: 'nginx 1.24.0' },
    // Like the Pwned Passwords range API: only the first five hex characters of the SHA-1 leave your machine.
    web: { [`/range/${PW_PREFIX}`]: { headers: { 'Content-Type': 'text/plain' }, body: [`0018A45C4D1DEF81644B54AB7F969B88D65:3`, `${PW_SUFFIX}:${PW_COUNT}`, '011053FD0102E94D6AE2F8B83D76FAF94F6:12'].sort().join('\n') } },
  },
];

const JOB_POST = 'DevOps muhandisi — Qaydnoma MChJ\nTalablar:\n- Jenkins (CI/CD)\n- Terraform va AWS\n- PostgreSQL 13\n- Kubernetes 1.27\n- Bash va Python\n';

export const osPeople: Lab = {
  id: 'os02-odamlar',
  title: 'OSINT: qidiruv operatorlari, xodimlar, kod va sizishlar',
  summary: "Google dorking (site:, filetype:, inurl:, intitle:, intext:, OR, istisno), email formati va foydalanuvchi ro'yxati (theHarvester, Sherlock), ish e'lonlaridan tech stack, ochiq repodagi sizib ketgan kalit (git, gitleaks), breach tekshiruvi va parolni k-anonimlik bilan tekshirish.",
  minutes: 55,
  level: 2,
  intro:
    `Nishon — **${ORG}** (ruxsat bor). Bu labda odamlar va ularning raqamli izlari bilan ishlaysiz — eng nozik qism.\n\n` +
    "| Operator | Ma'nosi |\n|---|---|\n| `site:` | faqat shu domen va subdomenlari |\n| `filetype:` / `ext:` | fayl turi (pdf, xls, env, log) |\n| `inurl:` / `intitle:` / `intext:` | URL / sarlavha / matnda so'z |\n| `\"...\"` | aniq ibora |\n| `-` | istisno |\n| `OR` | yoki |\n\n" +
    "Bunday tayyor so'rovlar to'plami — **Google Hacking Database (GHDB)**. Bu labda `qidir`, `theharvester`, `sherlock` va breach/parol xizmatlari — o'quv simulyatsiyasi.\n\n" +
    "**Etika:** xodimlar haqidagi ma'lumot faqat tashkilot xavfini baholash uchun yig'iladi (masalan, phishing'ga qarshi trening). Shaxsiy hayot, oila, uy manzili — doiradan tashqarida. Sizib chiqqan parollar **sinab ko'rilmaydi**.",
  shell: () => ({
    host: 'kali',
    net: { hosts: SOCIAL_HOSTS },
    git: [MOBILE_REPO],
    fs: { home: { talaba: { 'xodimlar.txt': EMPLOYEES.join('\n') + '\n', 'ish-elonlari.txt': JOB_POST } }, tmp: dir({}, 0o1777, 'root') },
  }),
  commands: { qidir, theharvester, sherlock },
  tasks: [
    {
      id: 'site',
      text: `Qidiruv tizimi ${D} dan nimalarni indekslagan? \`site:\` operatori bilan ko'ring.`,
      hint: `\`qidir 'site:${D}'\``,
      solution: [`qidir 'site:${D}'`],
      check: ({ line, output }) => line.includes('site:') && output.includes(`Taxminan ${INDEX.filter((p) => p.url.includes(`.${D}/`)).length} ta natija`),
    },
    {
      id: 'filetype',
      text: "Ochiq hujjatlar: shu domendagi PDF fayllarni toping. Qaysi biri ochiq bo'lmasligi kerak edi?",
      hint: `\`qidir 'site:${D} filetype:pdf'\` → "Ichki yo'riqnoma (faqat xodimlar uchun)" — indekslangan ichki hujjat.`,
      solution: [`qidir 'site:${D} filetype:pdf'`],
      check: ({ line, output }) => line.includes('filetype:pdf') && output.includes('ichki-yoriqnoma.pdf'),
    },
    {
      id: 'inurl',
      text: "Ochiq login va admin sahifalari: URL'ida `admin` bor sahifalarni toping.",
      hint: `\`qidir 'site:${D} inurl:admin'\``,
      solution: [`qidir 'site:${D} inurl:admin'`],
      check: ({ line, output }) => line.includes('inurl:admin') && output.includes('/admin/login'),
    },
    {
      id: 'intitle',
      text: "Ochiq katalog ro'yxati (\"Index of\") — klassik dork. Shu domenda bormi?",
      hint: `\`qidir 'site:${D} intitle:"index of"'\` → /backup/ — baza nusxasi ochiq.`,
      solution: [`qidir 'site:${D} intitle:"index of"'`],
      check: ({ output }) => output.includes('/backup/') && output.includes('db-2026-10-01.sql.gz'),
    },
    {
      id: 'exclude',
      text: "Asosiy saytni istisno qilib, faqat **boshqa** subdomenlardagi sahifalarni ko'ring.",
      hint: `\`qidir 'site:${D} -site:www.${D}'\` → blog va staging.`,
      solution: [`qidir 'site:${D} -site:www.${D}'`],
      check: ({ line, output }) => line.includes('-site:') && output.includes('staging') && !output.includes(`www.${D}/`),
    },
    {
      id: 'secrets',
      text: "Indekslangan maxfiy ma'lumot: konfiguratsiya (`.env`) yoki log fayllarida `password` so'zini qidiring (OR bilan).",
      hint: `\`qidir 'site:${D} ext:env intext:password OR site:${D} ext:log intext:password'\` → staging'dagi .env indeksga tushgan — darhol olib tashlanishi va parol almashtirilishi kerak.`,
      solution: [`qidir 'site:${D} ext:env intext:password OR site:${D} ext:log intext:password'`],
      check: ({ line, output }) => line.includes(' OR ') && output.includes('staging.qaydnoma.example/.env'),
    },
    {
      id: 'harvester',
      text: "Email manzillar: passiv manbalardan topilgan email'larni yig'ing va **format**ini aniqlang. Formatni `format.txt` ga yozing: `ism.familiya`, `ifamiliya` yoki `ism`.",
      hint: `\`theharvester -d ${D} -b all\` → aziz.karimov@, jasur.toshmatov@ → \`echo ism.familiya > format.txt\`.`,
      solution: [`theharvester -d ${D} -b all`, 'echo ism.familiya > format.txt'],
      check: ({ state }) => answer(state, 'format.txt') === 'ism.familiya',
    },
    {
      id: 'userlist',
      text: "Saytdagi \"Biz haqimizda\" va ochiq profillardan yig'ilgan ismlar `xodimlar.txt` da. Format bo'yicha ularning taxminiy email'larini yasang va theHarvester topganlar bilan birlashtirib, `emaillar.txt` ga (takrorlarsiz, alifbo tartibida) yozing.",
      hint: `\`(tr 'A-Z ' 'a-z.' < xodimlar.txt | sed 's/$/@${D}/'; printf '%s\\n' ${KNOWN_EMAILS.join(' ')}) | sort -u > emaillar.txt\` — bunday ro'yxat phishing simulyatsiyasi va xodimlar treningi doirasini belgilaydi.`,
      solution: [`(tr 'A-Z ' 'a-z.' < xodimlar.txt | sed 's/$/@${D}/'; printf '%s\\n' ${KNOWN_EMAILS.join(' ')}) | sort -u > emaillar.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/emaillar.txt`) ?? '').join(',') === ALL_EMAILS.join(','),
    },
    {
      id: 'sherlock',
      text: "DevOps muhandisi boshqa saytlarda `jasur.devops` nomi bilan ma'lum. Bu username qaysi platformalarda ochiq profil ekanini tekshiring.",
      hint: "`sherlock jasur.devops` → GitHub, Reddit, Docker Hub. Ish bilan bog'liq platformalar (GitHub, Docker Hub) — kod va konteyner sizishi uchun keyingi qidiruv joyi.",
      solution: ['sherlock jasur.devops'],
      check: ({ line, output }) => line.includes('jasur.devops') && output.includes('Docker Hub'),
    },
    {
      id: 'jobs',
      text: "Ish e'lonlari — tech stack manbai. `ish-elonlari.txt` dan texnologiyalar ro'yxatini (`-` bilan boshlangan qatorlar) chiqaring.",
      hint: "`grep '^- ' ish-elonlari.txt` → Jenkins, Terraform, AWS, PostgreSQL 13, Kubernetes 1.27 — versiyalar zaiflik qidirish uchun.",
      solution: ["grep '^- ' ish-elonlari.txt"],
      check: ({ output }) => output.includes('PostgreSQL 13') && output.includes('Jenkins'),
    },
    {
      id: 'git-leak',
      teach: ['git log -p', 'gitleaks', 'gitleaks git'],
      text: "Kompaniyaning ochiq mobil ilova repozitoriyasi klon qilingan (`qaydnoma-mobile`). Hozirgi kodda kalit yo'q — lekin tarixda-chi? gitleaks bilan tekshiring.",
      hint: '`cd qaydnoma-mobile && gitleaks git -v --redact` → aws-access-token "Add map key" commitida. Keyingi commit uni o\'chirgan, lekin tarixda qolgan: kalitni darhol bekor qilish (rotate) kerak.',
      solution: ['cd qaydnoma-mobile', 'gitleaks git -v --redact'],
      check: ({ output }) => output.includes('aws-access-token'),
    },
    {
      id: 'breach',
      text: "Breach tekshiruvi (Have I Been Pwned kabi): `aziz.karimov@qaydnoma.example` qaysi ma'lumot sizishlarida qatnashgan? Javob JSON.",
      hint: `\`curl -s https://breach.example/api/breachedaccount/aziz.karimov@${D} | jq -r '.[] | .Name + " " + .BreachDate'\` — ForumLab'da parollar ham sizgan: agar u yerda ish parolini ishlatgan bo'lsa (password reuse), credential stuffing xavfi.`,
      solution: [`cd ~`, `curl -s https://breach.example/api/breachedaccount/aziz.karimov@${D} | jq -r '.[] | .Name + " " + .BreachDate'`],
      check: ({ output }) => output.includes('ForumLab 2023-04-11'),
    },
    {
      id: 'k-anon',
      teach: ['sha1sum'],
      text: `Parol sizganmi — parolni hech kimga yubormasdan tekshirish (k-anonimlik): kompaniyada keng tarqalgan \`${LEAKED_PASSWORD}\` parolining SHA-1 xeshini hisoblang, faqat **birinchi 5 belgisini** xizmatga yuboring va javobdan qolgan qismini qidiring.`,
      hint: `\`echo -n ${LEAKED_PASSWORD} | sha1sum\` → ${PW_PREFIX}…; \`curl -s https://pwned.example/range/${PW_PREFIX} | grep -i ${PW_SUFFIX}\` → \`:${PW_COUNT}\` — bu parol sizishlarda ${PW_COUNT} marta uchragan. Bu himoya tekshiruvi: parolni man qilish ro'yxatiga qo'shing.`,
      solution: [`echo -n ${LEAKED_PASSWORD} | sha1sum`, `curl -s https://pwned.example/range/${PW_PREFIX} | grep -i ${PW_SUFFIX}`],
      check: ({ output }) => output.includes(`${PW_SUFFIX}:${PW_COUNT}`),
    },
    {
      id: 'challenge-usernames',
      challenge: true,
      text: "Yakuniy topshiriq: `emaillar.txt` dan foydalanuvchi nomlarini (`@` dan oldingi qism) ajrating — umumiy `info` qutisisiz, alifbo tartibida `usernames.txt` ga. Bu ro'yxat ichki parol siyosati auditi va phishing treningi uchun ishlatiladi.",
      hint: "`cut -d@ -f1 emaillar.txt | grep -v '^info$' | sort -u > usernames.txt`",
      solution: ["cut -d@ -f1 emaillar.txt | grep -v '^info$' | sort -u > usernames.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/usernames.txt`) ?? '').join(',') === USERNAMES.join(','),
    },
  ],
};

/* ── 3. Metadata ───────────────────────────────────────────────────────── */

const DOCS: Record<string, string> = {
  'narxlar-2026.pdf': '%PDF-1.7\n1 0 obj\n<< /Title (Narxlar 2026) /Author (m.rahimova) /Creator (Microsoft Word 2016) /Producer (Microsoft Word 2016) /CreationDate (D:20260112093000+05\'00\') >>\nendobj\n',
  'qollanma.pdf': '%PDF-1.7\n1 0 obj\n<< /Title (Foydalanuvchi qo\'llanmasi) /Author (j.toshmatov) /Creator (LibreOffice 7.3) /Producer (LibreOffice 7.3) /CreationDate (D:20260302140000+05\'00\') >>\nendobj\n',
  'hamkorlik-taklifi.pdf': '%PDF-1.7\n1 0 obj\n<< /Title (Hamkorlik taklifi) /Author (a.karimov) /Creator (Microsoft Word 2016) /Producer (Adobe PDF Library 15.0) /CreationDate (D:20260520110000+05\'00\') >>\nendobj\n',
};
const DOCX = withMeta('PK\u0003\u0004word/document.xml', { Creator: 'd.yusupova', 'Last Modified By': 'b.aliyev', Application: 'Microsoft Office Word', 'App Version': '16.0000', Template: '\\\\FS01\\Shablonlar\\hisobot.dotx', Company: ORG });
const XLSX = withMeta('PK\u0003\u0004xl/workbook.xml', { Creator: 'm.rahimova', 'Last Modified By': 'm.rahimova', Application: 'Microsoft Excel', 'App Version': '16.0300', Company: ORG });
const PHOTO = withMeta('ÿØÿàJFIF', { Make: 'Google', 'Camera Model Name': 'Pixel 7', 'Date/Time Original': '2026:10:14 18:42:07', Software: 'HDR+ 1.0.540104767', 'GPS Latitude': "41 deg 18' 41.04\" N", 'GPS Longitude': "69 deg 16' 46.80\" E", 'GPS Position': "41 deg 18' 41.04\" N, 69 deg 16' 46.80\" E" });
const GPS = "41 deg 18' 41.04\" N, 69 deg 16' 46.80\" E";
const PDF_AUTHORS = [...new Set(Object.values(DOCS).map((c) => /\/Author \(([^)]*)\)/.exec(c)![1]!))].sort();
const ALL_PEOPLE = [...new Set([...PDF_AUTHORS, 'd.yusupova', 'b.aliyev', 'm.rahimova'])].sort();

export const osMetadata: Lab = {
  id: 'os03-metadata',
  title: "OSINT: hujjat va rasm metama'lumoti",
  summary: "Metadata nima; PDF, Word va Excel'dan muallif, dastur versiyasi va ichki yo'llar (exiftool, -r, teglar), rasm EXIF'idan qurilma, sana va GPS, ichki tuzilmani taxmin qilish — va himoya: e'lon qilishdan oldin exiftool -all= bilan tozalash.",
  minutes: 40,
  level: 1,
  intro:
    "**Metama'lumot** — fayl ichidagi \"fayl haqidagi ma'lumot\": kim yaratgan, qaysi dasturda, qachon, qayerda. Saytdan yuklab olingan oddiy PDF ichki foydalanuvchi nomini, rasm esa suratga olingan joyning koordinatasini oshkor qilishi mumkin.\n\n" +
    `\`yuklangan/\` papkasida ${ORG} saytidan (ruxsat bilan) olingan ochiq hujjatlar va ijtimoiy tarmoqdagi rasm bor.\n\n` +
    "| Fayl | Nima chiqadi |\n|---|---|\n| PDF | Author, Creator/Producer (dastur va versiya), sanalar |\n| DOCX/XLSX | Creator, Last Modified By, Template (ichki server yo'li!), Company |\n| JPEG (EXIF) | kamera/telefon modeli, sana-vaqt, GPS koordinata |",
  shell: () => ({
    host: 'kali',
    fs: {
      home: {
        talaba: {
          yuklangan: { ...Object.fromEntries(Object.entries(DOCS).map(([n, c]) => [n, file(c)])), 'oylik-hisobot.docx': DOCX, 'byudjet-2027.xlsx': XLSX },
          rasmlar: { 'ofisdagi-kun.jpg': PHOTO },
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'one-pdf',
      teach: ['exiftool'],
      text: "Bitta PDF'ning barcha metama'lumotini ko'ring: `yuklangan/narxlar-2026.pdf`.",
      hint: '`exiftool yuklangan/narxlar-2026.pdf` → Author: m.rahimova — ichki foydalanuvchi nomi formati (i.familiya) oshkor bo\'ldi.',
      solution: ['exiftool yuklangan/narxlar-2026.pdf'],
      check: ({ line, output }) => runs(line, 'exiftool') && output.includes('m.rahimova') && output.includes('Microsoft Word 2016'),
    },
    {
      id: 'authors',
      teach: ['exiftool -Author'],
      text: "Barcha PDF'larning faqat muallifini chiqaring.",
      hint: '`exiftool -Author yuklangan/*.pdf` — har fayl `========` sarlavhasi bilan.',
      solution: ['exiftool -Author yuklangan/*.pdf'],
      check: ({ output }) => PDF_AUTHORS.every((a) => output.includes(a)),
    },
    {
      id: 'authors-file',
      text: "Mualliflarni takrorlarsiz, alifbo tartibida `mualliflar.txt` ga ajrating.",
      hint: "`exiftool -Author yuklangan/*.pdf | grep Author | awk '{print $3}' | sort -u > mualliflar.txt`",
      solution: ["exiftool -Author yuklangan/*.pdf | grep Author | awk '{print $3}' | sort -u > mualliflar.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/mualliflar.txt`) ?? '').join(',') === PDF_AUTHORS.join(','),
    },
    {
      id: 'software',
      text: "Hujjatlar qaysi dasturlarda yaratilgan? Eskirgan versiyalar — zaiflik va phishing (zararli makrosli hujjat) uchun ma'lumot.",
      hint: '`exiftool -Creator -Producer yuklangan/*.pdf` → Microsoft Word 2016, LibreOffice 7.3, Adobe PDF Library 15.0.',
      solution: ['exiftool -Creator -Producer yuklangan/*.pdf'],
      check: ({ output }) => output.includes('LibreOffice 7.3') && output.includes('Adobe PDF Library'),
    },
    {
      id: 'docx',
      text: "Word hujjati (`oylik-hisobot.docx`) metama'lumotida ichki tarmoq haqida nima bor?",
      hint: '`exiftool yuklangan/oylik-hisobot.docx` → Template: `\\\\FS01\\Shablonlar\\hisobot.dotx` — ichki fayl server nomi (FS01) va share nomi. Last Modified By: boshqa xodim.',
      solution: ['exiftool yuklangan/oylik-hisobot.docx'],
      check: ({ output }) => output.includes('FS01') && output.includes('b.aliyev'),
    },
    {
      id: 'xlsx',
      text: "Excel fayli kimniki va qaysi tashkilot nomi yozilgan?",
      hint: '`exiftool -Creator -Company yuklangan/byudjet-2027.xlsx`',
      solution: ['exiftool -Creator -Company yuklangan/byudjet-2027.xlsx'],
      check: ({ line, output }) => line.includes('xlsx') && output.includes(ORG) && output.includes('m.rahimova'),
    },
    {
      id: 'recursive',
      teach: ['exiftool -r'],
      text: "Butun papkani bir buyruqda tekshiring: hamma fayllardagi `Last Modified By` va `Creator`.",
      hint: '`exiftool -r -Creator -LastModifiedBy yuklangan/`',
      solution: ['exiftool -r -Creator -LastModifiedBy yuklangan/'],
      check: ({ line, output }) => line.includes('-r') && output.includes('d.yusupova') && output.includes('oylik-hisobot.docx'),
    },
    {
      id: 'photo',
      text: "Ijtimoiy tarmoqqa joylangan ofis rasmi: qaysi telefonda va qachon olingan?",
      hint: '`exiftool rasmlar/ofisdagi-kun.jpg` → Make: Google, Camera Model Name: Pixel 7, Date/Time Original.',
      solution: ['exiftool rasmlar/ofisdagi-kun.jpg'],
      check: ({ output }) => output.includes('Pixel 7') && output.includes('2026:10:14 18:42:07'),
    },
    {
      id: 'gps',
      teach: ['exiftool -all='],
      text: "Rasmning GPS koordinatasini `gps.txt` ga yozing. Bu qaysi shahar?",
      hint: "`exiftool -GPSPosition rasmlar/ofisdagi-kun.jpg | cut -d: -f2- | sed 's/^ //' > gps.txt` — 41°18' N, 69°16' E — Toshkent: ofis joylashuvi oshkor bo'ldi.",
      solution: ["exiftool -GPSPosition rasmlar/ofisdagi-kun.jpg | cut -d: -f2- | sed 's/^ //' > gps.txt"],
      check: ({ state }) => answer(state, 'gps.txt') === GPS,
    },
    {
      id: 'clean',
      text: "Himoya: rasmni e'lon qilishdan oldin undagi barcha metama'lumotni o'chiring va GPS yo'qolganini tekshiring.",
      hint: '`exiftool -all= rasmlar/ofisdagi-kun.jpg`, keyin `exiftool -GPSPosition rasmlar/ofisdagi-kun.jpg` — hech narsa chiqmaydi. Asl fayl `ofisdagi-kun.jpg_original` bo\'lib qoladi — uni e\'lon qilmang.',
      solution: ['exiftool -all= rasmlar/ofisdagi-kun.jpg', 'exiftool -GPSPosition rasmlar/ofisdagi-kun.jpg'],
      check: ({ state }) => !(fileAt(state, `${HOME}/rasmlar/ofisdagi-kun.jpg`) ?? 'GPS').includes('GPS'),
    },
    {
      id: 'challenge-people',
      challenge: true,
      text: "Yakuniy topshiriq: barcha hujjatlardan (PDF mualliflari, Word/Excel'ning Creator va Last Modified By maydonlari) ichki foydalanuvchi nomlarini yig'ing — takrorlarsiz, alifbo tartibida `ichki-userlar.txt` ga.",
      hint: "`exiftool -r -Author -Creator -LastModifiedBy yuklangan/ | grep -E '^(Author|Creator|Last Modified By)' | awk -F': ' '{print $2}' | grep -E '^[a-z]\\.[a-z]+$' | sort -u > ichki-userlar.txt` — dastur nomlarini (Microsoft Word...) chiqarib tashlash uchun `i.familiya` formatiga mos keladiganlarini qoldiramiz.",
      solution: ["exiftool -r -Author -Creator -LastModifiedBy yuklangan/ | grep -E '^(Author|Creator|Last Modified By)' | awk -F': ' '{print $2}' | grep -E '^[a-z]\\.[a-z]+$' | sort -u > ichki-userlar.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/ichki-userlar.txt`) ?? '').join(',') === ALL_PEOPLE.join(','),
    },
  ],
};

/* ── 4. Shodan and infrastructure ──────────────────────────────────────── */

interface Banner {
  ip: string;
  port: number;
  org: string;
  country: string;
  product: string;
  version: string;
  title?: string;
  hostnames?: string[];
}

const BANNERS: Banner[] = [
  { ip: '203.0.113.20', port: 443, org: ORG, country: 'UZ', product: 'nginx', version: '1.24.0', title: 'Qaydnoma', hostnames: [D] },
  { ip: '203.0.113.21', port: 22, org: ORG, country: 'UZ', product: 'OpenSSH', version: '9.6p1', hostnames: [`api.${D}`] },
  { ip: '203.0.113.25', port: 21, org: ORG, country: 'UZ', product: 'vsftpd', version: '2.3.4' },
  { ip: '203.0.113.26', port: 80, org: ORG, country: 'UZ', product: 'Apache httpd', version: '2.4.49', title: 'Eski portal' },
  { ip: '203.0.113.27', port: 3306, org: ORG, country: 'UZ', product: 'MySQL', version: '8.0.36' },
  { ip: '203.0.113.28', port: 80, org: ORG, country: 'UZ', product: 'Boa HTTPd', version: '0.94.14', title: 'IP Camera Login' },
  { ip: '198.51.100.10', port: 22, org: 'Boshqa Firma MChJ', country: 'UZ', product: 'OpenSSH', version: '9.8p1' },
  { ip: '198.51.100.11', port: 3306, org: 'Boshqa Firma MChJ', country: 'UZ', product: 'MySQL', version: '5.7.44' },
  { ip: '198.51.100.12', port: 23, org: 'Kitob Do\'kon', country: 'UZ', product: 'BusyBox telnetd', version: '' },
  { ip: '198.51.100.13', port: 23, org: 'Lab Hosting', country: 'KZ', product: 'BusyBox telnetd', version: '' },
];

const FIELDS = (b: Banner): Record<string, string> => ({ port: String(b.port), org: b.org, country: b.country, product: b.product, version: b.version, 'http.title': b.title ?? '', hostname: (b.hostnames ?? []).join(','), ip: b.ip, net: b.ip });

function shodanMatch(query: string): Banner[] {
  const terms = query.match(/[\w.]+:"[^"]*"|[\w.]+:\S+|"[^"]*"|\S+/g) ?? [];
  return BANNERS.filter((b) =>
    terms.every((t) => {
      const m = /^([\w.]+):"?([^"]*)"?$/.exec(t);
      const f = FIELDS(b);
      if (!m) return Object.values(f).join(' ').toLowerCase().includes(t.replace(/"/g, '').toLowerCase());
      const v = f[m[1]!];
      return v !== undefined && v.toLowerCase().includes(m[2]!.toLowerCase());
    }),
  );
}

const shodan: CustomCommand = (args) => {
  const [sub, ...rest] = args;
  const query = rest.join(' ');
  if (sub === 'search') {
    const hits = shodanMatch(query);
    return ok(hits.map((b) => `${b.ip}\t${b.port}\t${b.org}\t${b.product}${b.version ? ' ' + b.version : ''}${b.title ? `\t${b.title}` : ''}`).join('\n') || '(natija yo\'q)');
  }
  if (sub === 'count') return ok(String(shodanMatch(query).length));
  if (sub === 'host') {
    const list = BANNERS.filter((b) => b.ip === rest[0]);
    if (!list.length) return fail('Error: No information available for that IP.');
    const b = list[0]!;
    return ok([b.ip, `Hostnames:               ${(b.hostnames ?? []).join(', ')}`, `Country:                 ${b.country}`, `Organization:            ${b.org}`, `Number of open ports:    ${list.length}`, '', 'Ports:', ...list.map((x) => `     ${String(x.port).padStart(5)}/tcp ${x.product} (${x.version})`)].join('\n'));
  }
  return fail("Usage: shodan search SO'ROV | shodan count SO'ROV | shodan host IP\nFiltrlar: org:\"...\" port: country: product: http.title: hostname:\n(O'quv simulyatsiyasi: Shodan'ning banner bazasi o'rnida labning o'z ma'lumoti.)");
};

/** Real CVEs for the versions above, with their real affected ranges. */
const VULNS: { match: RegExp; title: string; cve: string }[] = [
  { match: /vsftpd\s*2\.3\.4/i, title: 'vsftpd 2.3.4 — orqa eshik qo\'yilgan tarqatma (backdoor)', cve: 'CVE-2011-2523' },
  { match: /apache.*2\.4\.49/i, title: 'Apache HTTP Server 2.4.49 — path traversal (va mod_cgi bilan RCE)', cve: 'CVE-2021-41773' },
  { match: /openssh/i, title: 'OpenSSH 8.5p1 – 9.7p1 (glibc) — signal handler race condition "regreSSHion"', cve: 'CVE-2024-6387' },
  { match: /proftpd\s*1\.3\.5/i, title: 'ProFTPD 1.3.5 — mod_copy SITE CPFR/CPTO', cve: 'CVE-2015-3306' },
];

export const searchsploit: CustomCommand = (args) => {
  const q = args.filter((a) => !a.startsWith('-')).join(' ');
  if (!q) return fail("Usage: searchsploit DASTUR [VERSIYA]\n(O'quv bazasi: real CVE'lar va ularning haqiqiy versiya oralig'i; exploit kodi ko'rsatilmaydi.)");
  const hits = VULNS.filter((v) => v.match.test(q) || q.split(/\s+/).every((w) => v.title.toLowerCase().includes(w.toLowerCase())));
  const line = '-'.repeat(78);
  if (!hits.length) return ok(`${line}\n Exploit Title                                                       |  CVE\n${line}\nExploits: No Results\n${line}`);
  return ok([line, ` ${'Exploit Title'.padEnd(66)}|  CVE`, line, ...hits.map((h) => ` ${h.title.padEnd(66)}|  ${h.cve}`), line].join('\n'));
};

const OUR = BANNERS.filter((b) => b.org === ORG);
const RISKY = [
  ['203.0.113.21', '22', 'OpenSSH 9.6p1', 'CVE-2024-6387'],
  ['203.0.113.25', '21', 'vsftpd 2.3.4', 'CVE-2011-2523'],
  ['203.0.113.26', '80', 'Apache httpd 2.4.49', 'CVE-2021-41773'],
].map((r) => r.join(' '));

export const osShodan: Lab = {
  id: 'os04-shodan',
  title: 'OSINT: Shodan va internetdagi infratuzilma',
  summary: "Shodan (Censys, FOFA, ZoomEye) qanday ishlaydi, filtrlar org:, port:, country:, product:, http.title:, shodan host/count, ochiq xizmatlar (baza, kamera, eski FTP), versiyadan zaiflik taxmini (searchsploit, CVE) va risk jadvali.",
  minutes: 40,
  level: 2,
  intro:
    "**Shodan** — internetdagi qurilmalar qidiruv tizimi: u butun internetni doimiy skanerlaydi va har ochiq portning **banner**ini (xizmat o'zi haqida aytgan qator) saqlaydi. Siz skanerlamaysiz — tayyor natijani qidirasiz, shuning uchun bu ham passiv razvedka. O'xshashlari: **Censys**, **FOFA**, **ZoomEye**.\n\n" +
    "```\nshodan search 'org:\"Qaydnoma MChJ\" port:22'\n                │                    └─ filtr: port\n                └─ filtr: tashkilot (IP blok egasi)\n```\n\n" +
    "Versiyadan zaiflikka: banner `vsftpd 2.3.4` desa, bu versiyaga ma'lum CVE bormi — `searchsploit` (Exploit-DB) va CVE bazalarida tekshiriladi. **Faqat taxmin** — tasdiqlash ruxsat bilan, aktiv tekshiruvda.\n\n" +
    "Bu labdagi `shodan` va `searchsploit` — o'quv simulyatsiyasi; CVE raqamlari va versiya oraliqlari haqiqiy.",
  shell: () => ({ host: 'kali', fs: { home: { talaba: {} }, tmp: dir({}, 0o1777, 'root') } }),
  commands: { shodan, searchsploit },
  tasks: [
    {
      id: 'org',
      text: `Shodan bazasida ${ORG} ga tegishli qanday xizmatlar ko'rinadi?`,
      hint: `\`shodan search 'org:"${ORG}"'\` — IP, port, tashkilot, dastur va versiya.`,
      solution: [`shodan search 'org:"${ORG}"'`],
      check: ({ line, output }) => line.includes('org:') && lines(output).length === OUR.length,
    },
    {
      id: 'port',
      text: "Faqat SSH (22-port) xizmatlarini ko'ring.",
      hint: `\`shodan search 'org:"${ORG}" port:22'\``,
      solution: [`shodan search 'org:"${ORG}" port:22'`],
      check: ({ line, output }) => line.includes('port:22') && output.includes('203.0.113.21') && lines(output).length === 1,
    },
    {
      id: 'db',
      text: "Ma'lumotlar bazasi internetga ochiqmi? MySQL'ni `product:` filtri bilan qidiring.",
      hint: `\`shodan search 'org:"${ORG}" product:MySQL'\` → 3306-port internetda — jiddiy topilma (baza faqat ichki tarmoqda bo'lishi kerak).`,
      solution: [`shodan search 'org:"${ORG}" product:MySQL'`],
      check: ({ line, output }) => line.includes('product:') && output.includes('203.0.113.27\t3306'),
    },
    {
      id: 'camera',
      text: "Kameralar va boshqaruv panellari: sahifa sarlavhasida `Login` bor xizmatlarni toping.",
      hint: `\`shodan search 'org:"${ORG}" http.title:"Login"'\` → IP kamera login sahifasi internetga ochiq.`,
      solution: [`shodan search 'org:"${ORG}" http.title:"Login"'`],
      check: ({ output }) => output.includes('IP Camera Login'),
    },
    {
      id: 'count',
      text: "Mamlakat bo'yicha statistika: O'zbekistonda (country:UZ) bazada nechta Telnet (23-port) xizmati bor? Faqat sonini oling.",
      hint: "`shodan count 'country:UZ port:23'` — `count` natijalarni ko'rsatmaydi, faqat sonini.",
      solution: ["shodan count 'country:UZ port:23'"],
      check: ({ line, output }) => line.includes('count') && output.trim() === String(BANNERS.filter((b) => b.country === 'UZ' && b.port === 23).length),
    },
    {
      id: 'host',
      text: "Bitta IP haqida batafsil: `203.0.113.25`.",
      hint: '`shodan host 203.0.113.25` → vsftpd 2.3.4 — 2011-yilgi versiya.',
      solution: ['shodan host 203.0.113.25'],
      check: ({ line, output }) => line.includes('host') && output.includes('vsftpd (2.3.4)'),
    },
    {
      id: 'searchsploit-ftp',
      text: "Versiyadan zaiflikka: vsftpd 2.3.4 uchun ma'lum zaiflik bormi?",
      hint: '`searchsploit vsftpd 2.3.4` → CVE-2011-2523: rasmiy saytdagi arxivga orqa eshik qo\'shilgan tarqatma. Yechim: darhol yangilash/o\'chirish.',
      solution: ['searchsploit vsftpd 2.3.4'],
      check: ({ output }) => output.includes('CVE-2011-2523'),
    },
    {
      id: 'searchsploit-apache',
      text: "Eski portal (Apache httpd 2.4.49) uchun-chi?",
      hint: '`searchsploit apache 2.4.49` → CVE-2021-41773 (path traversal). 2.4.50 dagi tuzatish to\'liq bo\'lmagan (CVE-2021-42013) — 2.4.51+ kerak.',
      solution: ['searchsploit apache 2.4.49'],
      check: ({ output }) => output.includes('CVE-2021-41773'),
    },
    {
      id: 'openssh-range',
      text: "OpenSSH 9.6p1: `searchsploit openssh` natijasidagi versiya oralig'iga tushadimi? Javobni `ssh-zaif.txt` ga `ha` yoki `yoq` deb yozing.",
      hint: "`searchsploit openssh` → 8.5p1 – 9.7p1 (CVE-2024-6387, \"regreSSHion\"). 9.6p1 shu oraliqda → `echo ha > ssh-zaif.txt`. Tuzatilgan: 9.8p1.",
      solution: ['searchsploit openssh', 'echo ha > ssh-zaif.txt'],
      check: ({ state }) => answer(state, 'ssh-zaif.txt') === 'ha',
    },
    {
      id: 'challenge-risks',
      challenge: true,
      text: "Yakuniy topshiriq: risk jadvali. Kompaniyaning ma'lum CVE'si bor xizmatlari uchun `IP PORT DASTUR VERSIYA CVE` qatorlarini IP bo'yicha tartiblab `riskler.txt` ga yozing (masalan `203.0.113.25 21 vsftpd 2.3.4 CVE-2011-2523`).",
      hint: "shodan natijasidan versiyalarni oling, har biri uchun searchsploit. Javob uch qator: OpenSSH 9.6p1, vsftpd 2.3.4, Apache httpd 2.4.49. `printf '%s\\n' '...' '...' '...' > riskler.txt`",
      solution: [`printf '%s\\n' ${RISKY.map((r) => `'${r}'`).join(' ')} > riskler.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/riskler.txt`) ?? '').map((l) => l.trim().replace(/\s+/g, ' ')).join('|') === RISKY.join('|'),
    },
  ],
};
