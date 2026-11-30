/*
 * The training centre's course plan (Notion "Cybersecurity plan", read in full on 2026-11-28: 123 pages) mirrored
 * module → section → lesson. Every lesson lists its terms as the plan names them and links what practises it:
 * KiberAkademiya lessons (topic ids), terminal labs, CTF challenges, and the plan's own platform tasks (★ = the plan's
 * "asosiy" tasks). A lesson whose in-app lab is still being written says so in `soon`.
 *
 * Content boundary (see CLAUDE.md): modules 2–5 list attack *concepts* and link legal platforms; no payloads here.
 */

export type Platform =
  | 'TryHackMe'
  | 'Hack The Box'
  | 'HTB Academy'
  | 'PortSwigger'
  | 'OverTheWire'
  | 'OWASP Juice Shop'
  | 'VulnHub'
  | 'Vulnyx'
  | 'HackNow'
  | 'Mustaqil';

export interface PlanTask {
  /** Stable id (lesson id + slug): manual ticks are saved under it. */
  id: string;
  platform: Platform;
  name: string;
  url: string;
  /** The plan marks it ★ — the core task; others are for the slower track or extra practice. */
  star?: boolean;
  note?: string;
}

export interface PlanLesson {
  id: string;
  title: string;
  /** What the lesson covers, term by term, as the plan lists it. */
  terms: string[];
  topics?: string[];
  labs?: string[];
  ctf?: string[];
  tasks?: PlanTask[];
  /** In-app practice still being written for this lesson. */
  soon?: string;
}

export interface PlanSection {
  id: string;
  title: string;
  goal?: string;
  lessons: PlanLesson[];
}

export interface PlanModule {
  id: string;
  title: string;
  goal: string;
  /** The plan's own duration and assessment notes. */
  weeks?: string;
  assessment?: string;
  sections: PlanSection[];
}

/* ── task shorthands ─────────────────────────────────────────────── */

type Draft = Omit<PlanTask, 'id'> & { key: string };

const thm = (slug: string, name: string, star = false, note?: string): Draft => ({
  key: `thm-${slug}`,
  platform: 'TryHackMe',
  name,
  url: `https://tryhackme.com/room/${slug}`,
  star,
  ...(note ? { note } : {}),
});
const bandit = (from: number, to: number, what: string, star = false): Draft => ({
  key: `bandit-${from}-${to}`,
  platform: 'OverTheWire',
  name: `Bandit ${from}–${to}-darajalar: ${what}`,
  url: `https://overthewire.org/wargames/bandit/bandit${from}.html`,
  star,
});
const academy = (name: string, star = false): Draft => ({
  key: `htba-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
  platform: 'HTB Academy',
  name,
  url: 'https://academy.hackthebox.com/catalogue',
  star,
  note: "Katalogda modul nomi bo'yicha qidiring. Ba'zi modullar bepul, ko'pi \"cube\" (kredit) talab qiladi.",
});
const ps = (slug: string, name: string, star = false): Draft => ({
  key: `ps-${slug}`,
  platform: 'PortSwigger',
  name,
  url: `https://portswigger.net/web-security/${slug}`,
  star,
});
const htb = (key: string, name: string, star = false, note?: string): Draft => ({
  key: `htb-${key}`,
  platform: 'Hack The Box',
  name,
  url: key.startsWith('sp-') ? 'https://app.hackthebox.com/starting-point' : 'https://app.hackthebox.com/machines',
  star,
  ...(note ? { note } : {}),
});
const self = (key: string, name: string, url: string, note?: string): Draft => ({ key: `self-${key}`, platform: 'Mustaqil', name, url, ...(note ? { note } : {}) });
const other = (key: string, platform: Platform, name: string, url: string, star = false, note?: string): Draft => ({
  key,
  platform,
  name,
  url,
  star,
  ...(note ? { note } : {}),
});

type LessonDraft = Omit<PlanLesson, 'tasks'> & { tasks?: Draft[] };

function lesson(l: LessonDraft): PlanLesson {
  return { ...l, tasks: l.tasks?.map(({ key, ...t }) => ({ id: `${l.id}:${key}`, ...t })) };
}

/* ── the plan ────────────────────────────────────────────────────── */

export const PLAN_INTRO = {
  about:
    "Kurs yangi model asosida tuzilgan: avval dasturlash poydevori (JavaScript, PHP, Python), so'ng to'liq kiberxavfsizlik yo'li — web pentesting, OSINT, exploitation, network security, Active Directory va lateral movement. Butun davomida HTB, TryHackMe, VulnHub, Vulnyx va PortSwigger'da amaliyot qilinadi; yakunda xalqaro sertifikat imtihoni va ishga suhbat.",
  format: [
    "Haftada 3 dars, har biri 2 soat (nazariya qisqa + amaliyot ko'p)",
    'Uy vazifasi: har hafta kamida 4–6 soat mustaqil lab (platformalarda)',
    'Kuchli o\'quvchi — 6 oy (dasturlash ~1 oy); o\'rtacha o\'quvchi — 6–8 oy (dasturlash 2–4 oy)',
    "Modullar ketma-ket: dasturlash → kiber asoslari → web I → web II → exploitation/network → AD → imtihon",
  ],
  outcomes: [
    "Kod o'qib, zaiflik manbasini tushunish (JS/PHP/Python)",
    'Web ilovani to\'liq metodik tekshirish: OSINT → recon → exploit → report',
    'OWASP Top 10 va ilg\'or web zaifliklarni topish',
    'Tarmoqda exploitation, privilege escalation, pivoting va port forwarding',
    'Active Directory muhitini razvedka qilish, lateral movement va domen egallash',
    'Professional pentest hisoboti yozish',
    'eJPT/PNPT/OSCP imtihoniga tayyorgarlik va ishga suhbatdan o\'tish',
  ],
  environment: 'Muhit: Kali Linux (VirtualBox), 8 GB+ RAM, barqaror internet. Dasturlash uchun VS Code.',
  platforms: [
    ['PortSwigger Web Security Academy', 'Web zaifliklar uchun eng yaxshi bepul lab', '2–3-modul'],
    ['TryHackMe', "Yo'naltirilgan yo'llar, boshlang'ich→o'rta", '1–5-modul'],
    ['Hack The Box + HTB Academy', 'Real mashinalar, AD laboratoriyalari', '3–5-modul'],
    ['VulnHub', 'Yuklab mashq qilinadigan zaif mashinalar', '4-modul'],
    ['Vulnyx', "Qo'shimcha real mashinalar (OSCP uslubi)", '4–5-modul'],
    ['OWASP Juice Shop', "To'liq zaif ilova amaliyoti", '2-modul'],
    ['OverTheWire — Bandit', "Bepul Linux terminal o'yini (SSH orqali)", '1-modul'],
  ] as [string, string, string][],
  tools: [
    ['Web pentest', 'Burp Suite, OWASP ZAP, sqlmap, ffuf/Gobuster, Nikto, Wappalyzer'],
    ['OSINT', 'theHarvester, Amass, Subfinder, Shodan, Google dorks, Maltego asoslari'],
    ['Exploitation / network', 'Nmap, Metasploit, searchsploit, Hydra/John/Hashcat, chisel/ligolo (pivoting), socat/ssh (port forwarding)'],
    ['Active Directory', 'BloodHound/SharpHound, Impacket, NetExec (CrackMapExec), Responder, Mimikatz, Rubeus asoslari'],
  ] as [string, string][],
  rule: "Har o'quvchi birinchi kundan HTB/THM profilini ochadi va yechgan har mashinasi uchun write-up yozib boradi — kurs oxirida tayyor portfolio.",
};

export const COURSE_PLAN: PlanModule[] = [
  {
    id: 'm0',
    title: '0-bosqich: Dasturlash poydevori (JS, PHP, Python)',
    goal: "Professional dasturchi emas — kod o'qiy oladigan va oddiy avtomatlashtirish yoza oladigan darajaga chiqish. Pentester zaiflik qayerdan kelib chiqishini kodning ichini ko'rgani uchun tushunadi.",
    weeks: "Kuchli o'quvchi ~1 oy, o'rtacha o'quvchi 2–4 oy",
    sections: [
      {
        id: 'm0-a',
        title: "A bo'lim: Web asoslari (HTML, CSS)",
        goal: 'Sayt nimadan tuzilishini tushunish — keyinchalik XSS, HTML injection va DOM zaifliklari uchun zarur.',
        lessons: [
          lesson({
            id: 'm0-html-css',
            title: 'HTML va CSS asoslari',
            terms: [
              'Internet va web qanday ishlaydi: client, server, brauzer',
              'HTML tuzilishi: teglar, atributlar, sahifa skeleti',
              "Asosiy teglar: matn, havola, rasm, ro'yxat, jadval",
              'Formalar: input, textarea, select, button, GET/POST',
              'CSS asoslari: selektor, rang, shrift, box model',
              'Joylashuv: flexbox va grid',
              'Responsive asoslari (mobil/kompyuter)',
              'Brauzer DevTools (F12) bilan HTML/CSS ko\'rish',
              "Mini-loyiha: ro'yxatdan o'tish formasi bo'lgan statik sahifa",
              'Pentestga ulanish: forma maydonlari — hujum kiradigan joylar',
            ],
            topics: ['web-asoslari', 'web-ilova-arxitekturasi'],
            labs: ['web01-html-css'],
            ctf: ['web-source'],
          }),
        ],
      },
      {
        id: 'm0-b',
        title: "B bo'lim: JavaScript",
        goal: 'Frontend mantig\'ini tushunish — XSS, DOM-based zaifliklar va client-side himoya shu yerda yashaydi.',
        lessons: [
          lesson({
            id: 'm0-js',
            title: 'JavaScript',
            terms: [
              "JS asoslari: o'zgaruvchi (let/const), ma'lumot turlari",
              'Operatorlar, shart (if/else), tsikllar (for/while)',
              'Funksiyalar, arrow funksiya, scope',
              'Massiv va obyekt (array, object)',
              'DOM: elementni tanlash, o\'zgartirish, yaratish',
              'Hodisalar (events): click, input, submit',
              'Forma bilan ishlash va client-side validatsiya',
              'JSON va fetch bilan API so\'rovi',
              'localStorage, cookie',
              'Node.js bilan qisqa tanishuv (JS serverda)',
              "Mini-loyiha: API'dan ma'lumot olib ekranga chiqaradigan sahifa",
              'Pentestga ulanish: DOM → DOM-based XSS; fetch/JSON → API hujumlari; cookie/localStorage → session',
            ],
            topics: ['web-asoslari', 'brauzer-xavfsizlik-modeli', 'http-chuqur'],
            labs: ['js01-javascript'],
          }),
        ],
      },
      {
        id: 'm0-c',
        title: "C bo'lim: PHP",
        goal: "Eng ko'p tarqalgan web backend tili — SQLi, LFI/RFI, file upload kabi server-side zaifliklar ko'pincha PHP kodida.",
        lessons: [
          lesson({
            id: 'm0-php',
            title: 'PHP',
            terms: [
              "PHP sintaksisi: o'zgaruvchi, turlar, operatorlar",
              'Shart va tsikllar, massivlar',
              'Funksiyalar va kod tuzilishi',
              'Forma bilan ishlash: $_GET, $_POST, $_REQUEST',
              'Sessiya va cookie: $_SESSION, setcookie',
              "Fayl bilan ishlash: o'qish, yozish, include/require",
              "Ma'lumotlar bazasi: MySQL'ga ulanish va so'rov",
              'Foydalanuvchi kiritgan ma\'lumotni ishlatish (input handling)',
              'Oddiy login/CRUD tizimi mantig\'i',
              'Mini-loyiha: bazaga ulangan login + ma\'lumot saqlaydigan backend',
              'Pentestga ulanish: $_GET → SQLi; include → LFI/RFI; upload → fayl zaifliklari; zaif va xavfsiz kod farqi',
            ],
            topics: ['backend-amaliyot', 'as-injection'],
            labs: ['php01-php', 'sql-asoslari'],
          }),
        ],
      },
      {
        id: 'm0-d',
        title: "D bo'lim: Python",
        goal: "Pentesterning asosiy quroli — avtomatlashtirish, skript yozish, exploit'ni o'qish va moslashtirish.",
        lessons: [
          lesson({
            id: 'm0-python',
            title: 'Python',
            terms: [
              "Python sintaksisi: o'zgaruvchi, turlar, kiritish/chiqarish",
              'Shart, tsikllar, list/dict/tuple',
              'Funksiyalar, modullar, kutubxona import qilish',
              'Matn (string), format, regex asoslari',
              "Fayl bilan ishlash: o'qish, yozish",
              'Xatolarni boshqarish (try/except)',
              "requests bilan HTTP so'rov",
              'socket bilan tarmoq asoslari (port tekshirish)',
              'Argument qabul qilish (argparse)',
              "Exploit kodini o'qish va moslashtirish (searchsploit'dan)",
              'Mini-loyihalar: port skaner, subdomen/katalog tekshiruvchi, login skripti (faqat o\'quv muhitida)',
            ],
            topics: ['dasturlashga-kirish', 'python-fayl-va-modullar', 'python-xavfsizlik-uchun'],
            labs: ['python-asoslari', 'python-log-tahlili', 'python-vositalar'],
            ctf: ['py-config-decode', 'py-ua-rotation'],
          }),
        ],
      },
      {
        id: 'm0-e',
        title: "E bo'lim: Kod va zaiflik bog'lanishi (pentestga ko'prik)",
        goal: "O'quvchini \"dasturchi\"dan \"xavfsizlik ko'zi bilan ko'radigan\" odamga aylantirish.",
        lessons: [
          lesson({
            id: 'm0-kod-zaiflik',
            title: "Kod va zaiflik bog'lanishi",
            terms: [
              'Zaiflik nima va qayerdan kelib chiqadi',
              "Ishonchsiz input: foydalanuvchi kiritgan ma'lumot xavfi",
              'Zaif va xavfsiz kod yonma-yon (PHP SQL misolida)',
              'XSS kodning JS/HTML darajasida qanday paydo bo\'lishi',
              'Autentifikatsiya va session mantig\'idagi xatolar',
              'Maxfiy ma\'lumotni kodda ochiq qoldirish (hardcoded secret)',
              "Oddiy kod tahlili (code review ko'zi bilan o'qish)",
              'Mini-topshiriq: zaif PHP/JS parchasida xatoni topib, tuzatishni yozish',
            ],
            topics: ['secure-code-review', 'as-secure-coding', 'secrets-management'],
            labs: ['python-sql-injection', 'kod-xavfsizligi', 'git-sirlar'],
            ctf: ['web-code-review', 'py-code-review'],
          }),
        ],
      },
    ],
  },

  {
    id: 'm1',
    title: '1-modul: Kiberxavfsizlik asoslari — Linux, tarmoq, OSINT, razvedka',
    goal: "Pentesterning ish muhitini va nishonni razvedka qilish san'atini egallash — butun hujum jarayonining birinchi va eng muhim bosqichi.",
    assessment:
      "Modul oxiri: bitta nishon (TryHackMe mashinasi yoki o'quv domeni) ustida to'liq OSINT + razvedka o'tkazib, hujum yuzasi (attack surface) hisobotini yozish.",
    sections: [
      {
        id: 'm1-kirish',
        title: 'Kiberxavfsizlikka kirish',
        goal: 'Hujum turlari, pentest bosqichlari, etika.',
        lessons: [
          lesson({
            id: 'm1-kirish',
            title: 'Kiberxavfsizlikka kirish',
            terms: ['Hujum turlari', 'Pentest bosqichlari', 'Etika va qonun', "Qo'shimcha: Python bilan oddiy razvedka skripti (subdomen yoki port tekshiruvchi)"],
            topics: ['kiberxavfsizlik-nima', 'hujum-turlari-va-malware', 'pentest-metodologiyasi', 'etika-va-qonun'],
            labs: ['terminal-birinchi-qadam', 'python-vositalar'],
          }),
        ],
      },
      {
        id: 'm1-linux',
        title: 'Linux (pentester uchun)',
        goal: 'Terminal, bash, ruxsatlar, skript — 17 dars.',
        lessons: [
          lesson({
            id: 'm1-linux-01',
            title: '1-dars. Terminal, fayl tizimi va navigatsiya',
            terms: [
              'Terminal nima', 'Fayl tizimi: Windows vs Linux', 'Ildiz kataloglari (/etc, /home, /var, /tmp, /usr, /bin, /root)',
              "Yo'l (path): absolute va relative", 'Maxsus belgilar: ~ . .. /', 'pwd', 'ls va bayroqlari (-l -a -h -R)',
              "ls -l chiqishini o'qish", 'Yashirin fayllar', 'cd: absolute, relative, cd ~, cd -, cd ..', 'tree va bayroqlari',
            ],
            topics: ['linux-bilan-tanishuv', 'fayl-tizimida-harakat'],
            labs: ['lx01-navigatsiya', 'terminal-birinchi-qadam'],
            ctf: ['lin-hidden'],
            tasks: [bandit(0, 5, "SSH kirish, ls, cd, cat, fayl topish", true), thm('linuxfundamentalspart1', 'Linux Fundamentals Part 1', true)],
          }),
          lesson({
            id: 'm1-linux-02',
            title: '2-dars. Papka va fayl bilan ishlash',
            terms: ['Ish papkasini tashkil qilish', 'mkdir (-p)', 'touch', 'cp (-r)', "mv — ko'chirish va nomini o'zgartirish", "rm (-r, -f) — eng xavfli buyruq", 'rmdir', 'ln: symbolic (soft) link (-s) va hard link'],
            topics: ['fayllar-bilan-ishlash'],
            labs: ['lx02-fayllar', 'fayllar-va-kataloglar'],
            tasks: [thm('linuxfundamentalspart2', 'Linux Fundamentals Part 2', true)],
          }),
          lesson({
            id: 'm1-linux-03',
            title: "3-dars. Fayl ko'rish va tahrirlash",
            terms: ['cat', 'head', 'tail (-f)', "less — sahifalab ko'rish", 'nano — asosiy matn muharriri', 'vim — kirish va chiqish', 'mousepad — grafik muharrir'],
            topics: ['fayllar-bilan-ishlash'],
            labs: ['lx03-korish-tahrirlash', 'terminal-birinchi-qadam'],
          }),
          lesson({
            id: 'm1-linux-04',
            title: '4-dars. Paket boshqaruvi va sudo asoslari',
            terms: ['sudo — vaqtincha administrator huquqi', 'apt update / upgrade / install / remove / search / show', 'apt-get', 'dpkg — mahalliy .deb o\'rnatish', 'Omborlar (repository)'],
            topics: ['paketlar-va-tarmoq-buyruqlari'],
            labs: ['lx04-paketlar-sudo', 'ruxsatlar'],
            tasks: [thm('linuxfundamentalspart3', 'Linux Fundamentals Part 3', true)],
          }),
          lesson({
            id: 'm1-linux-05',
            title: "5-dars. Yo'naltirish va pipe",
            terms: ['Uchta oqim: stdin, stdout, stderr', '> — faylga yozish', '>> — qo\'shib yozish', '2> — xatolikni yo\'naltirish', '/dev/null', 'Natija va xatolikni birga (2>&1)', '< — fayldan kirish', '| — pipe', 'tee'],
            topics: ['matn-va-pipe'],
            labs: ['lx05-yonaltirish', 'grep-va-pipe'],
          }),
          lesson({
            id: 'm1-linux-06',
            title: '6-dars. Matn qayta ishlash',
            terms: ['grep va bayroqlari (-i -v -n -r -c -E -o)', 'wc', 'sort', 'uniq (-c)', 'cut', 'tr', 'sed', 'awk', 'Birlashtirish — recon naqshlari'],
            topics: ['matn-va-pipe'],
            labs: ['lx06-matn', 'grep-va-pipe', 'veb-log-tergovi'],
            ctf: ['log-bruteforce', 'log-webscan'],
          }),
          lesson({
            id: 'm1-linux-07',
            title: '7-dars. Qidiruv va tahlil',
            terms: ['find: nomi, turi, o\'lchami, vaqti, ruxsati (-perm), egasi, -exec', 'locate', 'which va whereis', 'file — fayl turi', 'history', 'Privesc razvedka naqshlari'],
            topics: ['fayl-tizimida-harakat'],
            labs: ['lx07-qidiruv', 'server-auditi'],
            ctf: ['lin-hidden', 'for-magic'],
            tasks: [bandit(6, 10, 'find, grep, ruxsatlar, fayl xususiyatlari', true)],
          }),
          lesson({
            id: 'm1-linux-08',
            title: "8-dars. Foydalanuvchi va huquqlarni o'qish",
            terms: ['whoami va id', '/etc/passwd', '/etc/shadow — parol xeshlari', 'sudo -l', 'su', 'passwd', 'Foydalanuvchi boshqaruvi (useradd, usermod)'],
            topics: ['foydalanuvchilar-va-ruxsatlar'],
            labs: ['lx08-foydalanuvchilar', 'ruxsatlar'],
            ctf: ['log-useradd'],
          }),
          lesson({
            id: 'm1-linux-09',
            title: '9-dars. Ruxsatlar va privilege escalation',
            terms: ['rwx', 'Raqamli (oktal) tizim', 'chmod: raqamli va belgili usul', 'chown va chgrp', 'umask', 'SUID (4000), SGID (2000), sticky bit (1000)', 'SUID razvedkasi', 'getcap / setcap — capabilities', 'Privesc razvedka ro\'yxati'],
            topics: ['foydalanuvchilar-va-ruxsatlar', 'linux-privesc'],
            labs: ['lx09-ruxsatlar', 'ruxsatlar', 'server-auditi'],
            ctf: ['lin-suid'],
          }),
          lesson({
            id: 'm1-linux-10',
            title: '10-dars. Jarayonlar va xizmatlar',
            terms: ['Jarayon (process), PID', 'ps (aux)', 'top va htop', 'kill, killall, pkill', 'Fon ishlari: &, CTRL+Z, jobs, bg, fg, nohup', 'systemctl va service', 'watch'],
            topics: ['jarayonlar-va-xizmatlar'],
            labs: ['lx10-jarayonlar', 'jarayonlar-va-xizmatlar'],
            ctf: ['lin-fake-process'],
          }),
          lesson({
            id: 'm1-linux-11',
            title: "11-dars. Tizim ma'lumoti va disk",
            terms: ['uname (-a)', 'hostnamectl', 'env va printenv — muhit o\'zgaruvchilari', 'df -h — disk', 'free -h — xotira', 'lsblk, mount, du (tushuncha)'],
            topics: ['jarayonlar-va-xizmatlar', 'paketlar-va-tarmoq-buyruqlari'],
            labs: ['lx11-tizim', 'server-auditi'],
          }),
          lesson({
            id: 'm1-linux-12',
            title: '12-dars. Rejalashtirish (cron)',
            terms: ['cron nima', 'crontab vaqt formati', 'crontab -l / -e', 'Tizim cron fayllari (/etc/crontab, /etc/cron.d)', 'at — bir martalik rejalashtirish', 'Cron orqali privilege escalation (tushuncha)'],
            topics: ['jarayonlar-va-xizmatlar'],
            labs: ['lx12-cron'],
            ctf: ['lin-cron'],
            tasks: [bandit(17, 24, 'skript, cron, jarayonlar (ilg\'or)')],
          }),
          lesson({
            id: 'm1-linux-13',
            title: '13-dars. Tarmoq buyruqlari',
            terms: ['ip (a, r)', 'ping', 'ss va netstat (-tulpn)', 'DNS: dig, nslookup, host'],
            topics: ['paketlar-va-tarmoq-buyruqlari'],
            labs: ['lx13-tarmoq', 'tarmoq-razvedka'],
          }),
          lesson({
            id: 'm1-linux-14',
            title: '14-dars. Fayl uzatish, serverlar va curl',
            terms: [
              'curl: GET, -o, -I, -L, -H, -X, -d (POST), -b/-c (cookie)', 'wget', 'python3 -m http.server', 'nc (netcat): ulanish, fayl uzatish',
              'Reverse shell — tushuncha', 'scp', 'Arxivlar: tar, gzip, zip/unzip, 7z', 'Fayl uzatish stsenariysi (hujumchi ↔ nishon)',
            ],
            topics: ['paketlar-va-tarmoq-buyruqlari', 'shell-turlari'],
            labs: ['lx14-uzatish', 'http-tekshiruvi'],
            tasks: [bandit(11, 16, 'kodlash (base64, ROT), nc, SSH kalit', true)],
          }),
          lesson({
            id: 'm1-linux-15',
            title: '15-dars. Kodlash va hash',
            terms: ['Kodlash ≠ shifrlash ≠ hash', 'base64', 'URL encoding (foiz-kodlash)', 'JWT dekodlash', 'md5sum, sha256sum', "xxd — hex ko'rinish", 'openssl', 'Web pentest naqshlari'],
            topics: ['kriptografiya-asoslari', 'xesh-va-parollar'],
            labs: ['lx15-kodlash', 'kodlash-terminalda'],
            ctf: ['enc-base64', 'enc-hex', 'enc-binary', 'enc-layers', 'web-jwt', 'cry-hash-id'],
          }),
          lesson({
            id: 'm1-linux-16',
            title: '16-dars. Bash skript',
            terms: ['Shebang va ishga tushirish', "O'zgaruvchilar", 'read — kiritma olish', 'Argumentlar ($1, $@, $#)', 'Shart (if / else)', 'Tsikl: for, while', 'Fayldan qator-qator o\'qish', 'Funksiya', 'Recon avtomatlashtirish — namuna skript'],
            topics: ['bash-skript'],
            labs: ['lx16-bash', 'bash-skriptlar'],
            tasks: [thm('bashscripting', 'Bash Scripting')],
          }),
          lesson({
            id: 'm1-linux-17',
            title: '17-dars. 1-modul amaliyot (yakun)',
            terms: ['Modul xaritasi', 'Metodologiya: Initial Access → Enumeration → Privilege Escalation → Post-Exploitation', 'Birlashgan enumeration shpargalkasi', 'Mini-CTF / post-exploitation stsenariysi', 'Baholash mezonlari'],
            topics: ['pentest-metodologiyasi', 'linux-privesc'],
            labs: ['lx17-yakuniy', 'server-auditi'],
            ctf: ['lin-cron', 'lin-suid', 'lin-fake-process'],
            tasks: [academy('Linux Fundamentals', true)],
          }),
        ],
      },
      {
        id: 'm1-tarmoq',
        title: 'Tarmoq va protokollar',
        goal: 'TCP/IP, portlar, DNS, HTTP/S, protokollar.',
        lessons: [
          lesson({
            id: 'm1-net-asoslar',
            title: 'Tarmoq asoslari',
            terms: ['Tarmoq nima — LAN, WAN, internet', 'IP manzil — IPv4, IPv6, public/private', 'MAC manzil va IP\'dan farqi', 'Subnet, subnet mask, CIDR', 'Gateway va routing', 'NAT', 'DHCP', 'Loopback (127.0.0.1) va localhost'],
            topics: ['tarmoq-nima', 'ip-va-subnetting', 'mac-arp-switching', 'dhcp-nat-routing'],
            labs: ['tr01-asoslar'],
            ctf: ['net-subnet'],
            tasks: [thm('whatisnetworking', 'What is Networking?', true), thm('introtolan', 'Intro to LAN', true), thm('extendingyournetwork', 'Extending Your Network', true), academy('Introduction to Networking', true)],
          }),
          lesson({
            id: 'm1-net-osi',
            title: 'OSI va TCP/IP modeli',
            terms: ['OSI 7 qatlam', 'TCP/IP 4 qatlam va taqqoslash', 'Inkapsulyatsiya', 'Har qatlamdagi hujumlar', 'Qaysi vosita qaysi qatlamda (Nmap, Wireshark, Burp)'],
            topics: ['osi-tcpip'],
            labs: ['tr02-tcp-udp'],
            tasks: [thm('osimodelzi', 'OSI Model', true)],
          }),
          lesson({
            id: 'm1-net-tcp',
            title: 'TCP, UDP va portlar',
            terms: ['TCP — ishonchli ulanish', 'Three-way handshake va Nmap', 'TCP bayroqlari (flags)', 'UDP', 'TCP va UDP farqi, skanerlanishi', 'Portlar', 'Port diapazonlari', 'Port holatlari (open/closed/filtered)', 'Mashhur portlar'],
            topics: ['tcp-udp-portlar'],
            labs: ['tr02-tcp-udp', 'tarmoq-razvedka'],
            tasks: [thm('packetsframes', 'Packets & Frames', true)],
          }),
          lesson({
            id: 'm1-net-dns',
            title: 'DNS',
            terms: ['DNS nima', "So'rov jarayoni: resolver, root, TLD, authoritative", 'Yozuvlar: A, AAAA, CNAME, MX, TXT, NS, PTR, SOA', 'dig, nslookup, host', 'Reverse DNS (PTR)', 'Zone transfer (AXFR)', 'Subdomen enumeration', 'DNS hujumlari: spoofing, tunneling'],
            topics: ['dns'],
            labs: ['tr03-dns'],
            ctf: ['log-dns', 'pcap-dns-exfil'],
            tasks: [thm('dnsindetail', 'DNS in Detail', true)],
          }),
          lesson({
            id: 'm1-net-http',
            title: 'HTTP',
            terms: ["So'rov-javob tuzilishi", 'HTTP metodlari', 'Status kodlar', "Header'lar", 'Cookie va session', 'curl bilan kuzatish'],
            topics: ['http-https', 'http-chuqur'],
            labs: ['tr04-http', 'http-tekshiruvi'],
            ctf: ['web-headers'],
            tasks: [thm('httpindetail', 'HTTP in Detail', true)],
          }),
          lesson({
            id: 'm1-net-tls',
            title: 'HTTPS va TLS/SSL',
            terms: ['HTTP va HTTPS farqi', 'Simmetrik va asimmetrik shifrlash', 'TLS handshake', 'Sertifikatlar (CA, ishonch zanjiri)', 'Sertifikat razvedkada', "Burp HTTPS'ni qanday ochadi"],
            topics: ['tls-va-pki', 'http-https'],
            labs: ['tr05-tls'],
          }),
          lesson({
            id: 'm1-net-trafik',
            title: 'Trafik tahlili',
            terms: ['Paket tahlili nima', 'Wireshark interfeysi (capture)', 'Filtrlar (display filter)', 'TCP stream follow', "Shifrlanmagan parollarni ko'rish", 'DNS so\'rovlarini kuzatish', 'tcpdump', '.pcap fayl'],
            topics: ['wireshark'],
            labs: ['trafik-asoslari', 'trafik-ochiq-matn', 'trafik-insident'],
            ctf: ['pcap-basic', 'pcap-ftp', 'pcap-scan', 'pcap-beacon'],
            tasks: [thm('wiresharkthebasics', 'Wireshark: The Basics', true), thm('wiresharkpacketoperations', 'Wireshark: Packet Operations')],
          }),
          lesson({
            id: 'm1-net-vpn',
            title: 'VPN, proxy va tunnel',
            terms: ['Proxy (forward va reverse)', 'VPN (shifrlangan tunnel)', 'SOCKS va HTTP proxy farqi', 'SSH tunnel: local, remote, dynamic', "Trafikni proxy orqali yo'naltirish (Burp)", 'Pivoting poydevori'],
            topics: ['tarmoq-himoyasi-asoslari', 'pivoting'],
            labs: ['tr06-tunnel'],
          }),
        ],
      },
      {
        id: 'm1-protokol',
        title: 'Asosiy protokollar',
        goal: "Har protokol: nima va nega kerak, portlar, qanday ishlaydi, standart/xavfli sozlamalar, zaifliklar, Nmap bilan tekshirish.",
        lessons: (
          [
            ['ftp', 'FTP', ['Portlar 21, 20; active/passive', 'Anonymous FTP', 'Konfiguratsiya fayllari (/etc)', 'Ochiq matnli login', 'Nmap bilan tekshirish (ftp-anon)'], ['pr01-kirish', 'trafik-ochiq-matn'], ['pcap-ftp']],
            ['ssh', 'SSH', ['Port 22', 'Kalit va parol bilan kirish', 'authorized_keys, known_hosts', 'Konfiguratsiya (sshd_config)', 'Port forwarding (-L, -R, -D)'], ['pr01-kirish'], []],
            ['telnet', 'Telnet', ['Port 23', 'Ochiq matn — nega xavfli', 'SSH bilan almashtirish'], ['pr01-kirish', 'trafik-ochiq-matn'], []],
            ['smtp', 'SMTP', ['Portlar 25, 465, 587', "Xat qanday yuboriladi", 'VRFY/EXPN bilan foydalanuvchi sanash (tushuncha)', 'Ochiq relay'], ['pr02-pochta-dns'], ['for-phish']],
            ['dns', 'DNS (xizmat sifatida)', ['Port 53 (UDP/TCP)', 'Zone transfer (AXFR)', 'Rekursiv resolver'], ['pr02-pochta-dns'], ['log-dns']],
            ['http', 'HTTP (xizmat sifatida)', ['Port 80', 'Banner va Server header', 'Standart sahifalar va panellar'], ['tr04-http', 'http-tekshiruvi'], []],
            ['pop3-imap', 'POP3 / IMAP', ['Portlar 110/995 va 143/993', 'Ochiq matnli login', 'POP3 va IMAP farqi'], ['pr02-pochta-dns', 'trafik-ochiq-matn'], []],
            ['https', 'HTTPS (xizmat sifatida)', ['Port 443', 'Sertifikatdan nom va subdomen', 'Eskirgan TLS versiyalari'], ['tr05-tls'], []],
            ['smb', 'SMB', ['Portlar 445, 139', 'Share\'lar va null session', 'smb-enum-shares (NSE)', 'SMB imzolash'], ['pr03-windows'], []],
            ['snmp', 'SNMP', ['Port 161/162 (UDP)', 'Community string (public/private)', 'Undan chiqadigan ma\'lumot: foydalanuvchilar, jarayonlar, portlar, routing, OS'], ['pr03-windows'], []],
            ['ldap', 'LDAP', ['Portlar 389, 636', 'Katalog tuzilishi (DN, OU)', 'Anonim bog\'lanish (bind)', 'ldapsearch'], ['pr03-windows'], []],
            ['kerberos', 'Kerberos', ['Port 88', 'TGT, TGS, KDC', 'Active Directory bilan bog\'liqligi'], ['pr03-windows'], []],
            ['rdp', 'RDP', ['Port 3389', 'NLA', "Kirishlar Windows jurnalida (4624, 4625)"], ['pr03-windows', 'windows-hodisalari', 'windows-insident'], []],
            ['mysql-mssql', 'MySQL / MSSQL', ['Portlar 3306 va 1433', 'Tashqariga ochiq baza xavfi', 'Standart hisoblar'], ['pr03-windows', 'sql-soc'], []],
            ['winrm', 'WinRM', ['Portlar 5985, 5986', 'PowerShell remoting', 'evil-winrm (tushuncha)'], ['pr03-windows', 'powershell-asoslari'], []],
          ] as [string, string, string[], string[], string[]][]
        ).map(([key, title, terms, labs, ctf]) =>
          lesson({
            id: `m1-proto-${key}`,
            title,
            terms,
            topics: ['asosiy-protokollar', 'xizmatlar-enumeratsiyasi'],
            ...(labs.length ? { labs } : {}),
            ...(ctf.length ? { ctf } : {}),
          }),
        ),
      },
      {
        id: 'm1-osint',
        title: 'OSINT',
        goal: "Faqat ochiq manbalardan nishon haqida to'liq profil tuzish.",
        lessons: [
          lesson({
            id: 'm1-osint-1', title: '1. OSINT asoslari va qonuniy chegaralar',
            terms: ['OSINT (Open Source Intelligence)', 'Passiv va aktiv razvedka', 'OSINT pentestning qayerida', "Ma'lumot turlari: domen, infratuzilma, odamlar, hujjatlar", 'Razvedka daftari', 'Qonuniy chegaralar', 'Etika va maxfiylik', 'OPSEC asoslari'],
            topics: ['osint-passiv-razvedka', 'etika-va-qonun'],
            labs: ['os01-domen'],
            tasks: [thm('sakura', 'Sakura Room — to\'liq OSINT tergovi')],
          }),
          lesson({
            id: 'm1-osint-2', title: '2. Domen va tashkilot razvedkasi (WHOIS)',
            terms: ['WHOIS', "WHOIS'dan chiqadigan ma'lumot: egasi, registrar, sanalar, name server", 'whois buyrug\'i va onlayn xizmatlar', 'Privacy protection', 'IP WHOIS', 'ASN va IP diapazonlari', 'Reverse WHOIS'],
            topics: ['osint-passiv-razvedka'],
            labs: ['os01-domen'],
            tasks: [thm('webosint', 'WebOSINT', true), self('whois-dig', "whois, dig, Subfinder bilan ruxsat etilgan domenni tekshirish", 'https://www.whois.com/whois/')],
          }),
          lesson({
            id: 'm1-osint-3', title: '3. DNS razvedkasi va subdomen topish',
            terms: ['DNS yozuvlari OSINT uchun (A, MX, TXT, NS, CNAME)', "dig, nslookup, host bilan passiv so'rov", 'Nega subdomen muhim', 'Sertifikat shaffofligi (crt.sh)', 'Subfinder, Amass, Assetfinder', 'Virtual host', 'DNS orqali texnologiya izlari'],
            topics: ['osint-passiv-razvedka', 'dns'],
            labs: ['os01-domen', 'tarmoq-razvedka'],
            tasks: [self('crtsh', "crt.sh'dan subdomen yig'ish", 'https://crt.sh/')],
          }),
          lesson({
            id: 'm1-osint-4', title: '4. Google Dorking va qidiruv operatorlari',
            terms: ['Qidiruv tizimi razvedkasi', 'site:, filetype:, inurl:, intitle:, intext:', 'Operatorlarni birlashtirish (AND, OR, istisno)', 'Ochiq fayllar: PDF, XLS, konfiguratsiya, backup', 'Ochiq login/admin sahifalari', "Indekslangan maxfiy ma'lumot", 'Google Hacking Database (GHDB)', 'Bing, DuckDuckGo operatorlari'],
            topics: ['osint-passiv-razvedka'],
            labs: ['os02-odamlar'],
            tasks: [thm('googledorking', 'Google Dorking', true)],
          }),
          lesson({
            id: 'm1-osint-5', title: '5. Email va foydalanuvchi sanash',
            terms: ['Email formatini aniqlash', 'theHarvester, hunter.io', "Xodimlardan username'lar", 'Sherlock, WhatsMyName', "User list tayyorlash", 'Phishing/social engineering uchun xavf (tushuncha)'],
            topics: ['osint-passiv-razvedka', 'ijtimoiy-muhandislik'],
            labs: ['os02-odamlar'],
          }),
          lesson({
            id: 'm1-osint-6', title: '6. Ijtimoiy tarmoq va xodimlar razvedkasi',
            terms: ['LinkedIn razvedkasi', "Ish e'lonlaridan tech stack", 'GitHub/GitLab razvedkasi: sizib ketgan kalitlar', 'Ijtimoiy tarmoq profillari', 'Tashkilot tuzilmasini chizish', 'Social engineering xavfi'],
            topics: ['osint-passiv-razvedka', 'ijtimoiy-muhandislik'],
            labs: ['os02-odamlar', 'git-sirlar'],
          }),
          lesson({
            id: 'm1-osint-7', title: '7. Metadata tahlili',
            terms: ['Metadata nima', 'Hujjat metadata\'si (PDF, Word, Excel): muallif, dastur, ichki yo\'llar', 'Rasm metadata\'si (EXIF): qurilma, sana, geolokatsiya', 'exiftool', 'Hujjatlardan username va versiya', 'Ichki tuzilmani taxmin qilish'],
            topics: ['osint-passiv-razvedka'],
            labs: ['os03-metadata'],
            tasks: [thm('ohsint', 'OhSINT', true), thm('searchlightosint', 'Searchlight — IMINT'), self('exiftool', "exiftool bilan namuna hujjat metadata'sini o'qish", 'https://exiftool.org/')],
          }),
          lesson({
            id: 'm1-osint-8', title: "8. Breach va sizib chiqqan ma'lumotlar",
            terms: ['Data breach', 'Have I Been Pwned', 'Sizib chiqqan parollar razvedkada (tushuncha)', 'Credential stuffing va password reuse', 'Paste saytlari', 'Etika va qonun chegarasi'],
            topics: ['osint-passiv-razvedka', 'xesh-va-parollar'],
            labs: ['os02-odamlar'],
          }),
          lesson({
            id: 'm1-osint-9', title: '9. Shodan/Censys va infratuzilma razvedkasi',
            terms: ['Shodan', 'Filtrlar: port:, org:, country:, product:', 'Ochiq servislar, kameralar, bazalar, panellar', 'Censys', 'Versiyadan zaiflik taxmini', 'FOFA, ZoomEye'],
            topics: ['osint-passiv-razvedka'],
            labs: ['os04-shodan'],
            tasks: [thm('shodan', 'Shodan.io', true), academy('Footprinting', true), academy('OSINT: Corporate Recon')],
          }),
          lesson({
            id: 'm1-osint-vositalar', title: 'Asosiy OSINT vositalari',
            terms: ['whois', 'dig / nslookup / host', 'Subfinder / Amass / Assetfinder', 'crt.sh', 'theHarvester', 'hunter.io', 'Google dorks', 'Shodan / Censys', 'Maltego (asoslari)', 'exiftool', 'Have I Been Pwned', 'Sherlock / WhatsMyName', 'spiderfoot', "Python requests bilan OSINT skript (crt.sh'dan subdomen)"],
            topics: ['osint-passiv-razvedka', 'python-xavfsizlik-uchun'],
            labs: ['os01-domen', 'os02-odamlar', 'os03-metadata', 'os04-shodan', 'python-vositalar'],
          }),
        ],
      },
      {
        id: 'm1-recon',
        title: 'Razvedka (recon)',
        goal: 'Passiv va aktiv razvedka, subdomen, port skan.',
        lessons: [
          lesson({
            id: 'm1-recon-1', title: '1. Passiv va aktiv razvedka farqi',
            terms: ['Passiv razvedka', 'Aktiv razvedka', 'Afzallik va xavf (iz qoldirish, aniqlanish)', 'Razvedka metodologiyada', 'Scope (doira)', 'Natijalarni tartibli yig\'ish'],
            topics: ['osint-passiv-razvedka', 'qamrov-va-shartnoma'],
            labs: ['rk01-skan'],
            tasks: [thm('passiverecon', 'Passive Reconnaissance', true), thm('activerecon', 'Active Reconnaissance', true)],
          }),
          lesson({
            id: 'm1-recon-2', title: '2. Host discovery',
            terms: ['Host discovery', 'ICMP (ping)', 'Ping bloklanganda (-Pn)', 'ARP scan', 'nmap -sn diapazon', 'netdiscover, fping'],
            topics: ['nmap-skanerlash'],
            labs: ['rk01-skan', 'tarmoq-razvedka'],
            tasks: [thm('nmap01', 'Nmap Live Host Discovery', true)],
          }),
          lesson({
            id: 'm1-recon-3', title: '3. Port skanerlash — Nmap to\'liq',
            terms: ['TCP connect (-sT) va SYN (-sS)', 'UDP (-sU)', 'Port holatlari', 'Barcha portlar (-p-), tezlik (-T0–T5)', 'Aniq portlar (-p)', 'Natijani saqlash (-oN, -oG, -oA)', "IDS'dan ehtiyot bo'lish"],
            topics: ['nmap-skanerlash'],
            labs: ['rk01-skan', 'tarmoq-razvedka'],
            ctf: ['pcap-scan'],
            tasks: [thm('nmap02', 'Nmap Basic Port Scans', true), thm('nmap03', 'Nmap Advanced Port Scans', true), academy('Network Enumeration with Nmap', true)],
          }),
          lesson({
            id: 'm1-recon-4', title: '4. Servis va versiya aniqlash, zaiflikka bog\'lash',
            terms: ['-sV', '-O va -A', 'Banner grabbing (netcat)', 'searchsploit', 'CVE va versiya', 'Eskirgan servislar'],
            topics: ['xizmatlar-enumeratsiyasi', 'zaifliklar-cve-cvss', 'exploit-topish'],
            labs: ['rk01-skan', 'os04-shodan', 'tarmoq-razvedka'],
          }),
          lesson({
            id: 'm1-recon-5', title: '5. Nmap skriptlari (NSE)',
            terms: ['NSE', 'Kategoriyalar: default, safe, vuln, auth, discovery', '-sC va --script', '--script vuln', 'smb-enum-shares, ftp-anon, http-enum', 'Natijani o\'qish va tekshirish'],
            topics: ['nmap-skanerlash', 'zaiflik-skanerlari'],
            labs: ['rk01-skan'],
            tasks: [thm('nmap04', 'Nmap Post Port Scans', true)],
          }),
          lesson({
            id: 'm1-recon-6', title: '6. Web razvedkasi (texnologiya aniqlash)',
            terms: ['whatweb, Wappalyzer', 'Server, framework, CMS versiyasi', 'robots.txt, sitemap.xml, .git, .env', 'Server, X-Powered-By header\'lari', 'Xatolik sahifalari', 'nikto'],
            topics: ['web-razvedka'],
            labs: ['rk02-veb', 'http-tekshiruvi'],
            ctf: ['log-webscan'],
          }),
          lesson({
            id: 'm1-recon-7', title: '7. Katalog va fayl fuzzing',
            terms: ['Fuzzing', 'Wordlist (SecLists, common.txt, raft)', 'ffuf, gobuster, dirsearch, feroxbuster', 'Status kod bo\'yicha filtr (200, 301, 403)', 'Kengaytma fuzzing (.php, .bak, .txt, .zip)', 'Yashirin panel, backup, API', 'Rekursiv fuzzing'],
            topics: ['web-razvedka'],
            labs: ['rk02-veb', 'veb-log-tergovi'],
            tasks: [thm('contentdiscovery', 'Content Discovery', true)],
          }),
          lesson({
            id: 'm1-recon-8', title: '8. Subdomen va virtual host razvedkasi (aktiv)',
            terms: ['DNS brute-force', 'ffuf/gobuster DNS rejimi, dnsrecon', 'Vhost fuzzing', 'Host: header', 'Topilganlarni ro\'yxatlash', 'Passiv va aktivni birlashtirish'],
            topics: ['web-razvedka', 'dns'],
            labs: ['rk02-veb'],
            tasks: [thm('subdomainenumeration', 'Subdomain Enumeration', true)],
          }),
          lesson({
            id: 'm1-recon-9', title: '9. Topilmalarni hujjatlash (razvedka daftari)',
            terms: ['Nega hujjatlash muhim', 'Jadval: IP, port, servis, versiya, izoh', 'Kataloglar, subdomenlar, email\'lar', 'Screenshot va buyruq natijalari', 'Keyingi qadam rejasi', 'Shablon: nishon → topilmalar → hujum vektorlari'],
            topics: ['pentest-hisobot'],
            labs: ['rk03-daftar'],
          }),
        ],
      },
      {
        id: 'm1-yakun',
        title: "1-modul yakuniy amaliyot — to'liq razvedka mashinalari",
        goal: "Butun razvedkani bitta mashinada boshdan-oxir mashq qilish va razvedka hisoboti yozish (barchasi o'quv muhitida).",
        lessons: [
          lesson({
            id: 'm1-yakun-mashinalar',
            title: "To'liq razvedka mashinalari",
            terms: ['Ochiq portlar', 'Servis/versiya', 'Topilgan kataloglar', 'Hujum yuzasi', 'Keyingi qadam rejasi'],
            topics: ['pentest-metodologiyasi', 'nmap-skanerlash', 'web-razvedka'],
            labs: ['rk04-mashinalar', 'rk01-skan', 'rk02-veb', 'rk03-daftar'],
            tasks: [
              thm('vulnversity', 'Vulnversity — Nmap + katalog fuzzing', true),
              thm('basicpentestingjt', 'Basic Pentesting — enumeration\'dan boshlanadi', true),
              thm('rpnmap', 'RP: Nmap', false, "Xona yopiq bo'lishi mumkin (obuna yoki akkaunt)"),
              thm('blue', 'Blue — razvedka + ma\'lum zaiflik'),
              htb('sp-meow-fawn-dancing', 'Starting Point: Meow / Fawn / Dancing', true),
              htb('sp-ignition-pennyworth', 'Starting Point: Ignition / Pennyworth', true),
            ],
          }),
        ],
      },
    ],
  },

  {
    id: 'm2',
    title: '2-modul: Web pentesting I — OWASP Top 10',
    goal: "OWASP Top 10'ning asosiy zaifliklarini (SQLi, XSS, auth, IDOR, upload) Burp Suite yordamida topish va professional write-up yozish.",
    weeks: "Tez track ~3 hafta (9 dars), sekin track ~5 hafta (15 dars)",
    assessment: "Yakuniy loyiha: OWASP Juice Shop'da mustaqil ravishda kamida 15 ta zaiflik topib, har biri uchun toifa, qadamlar, dalil, CVSS va tuzatish tavsiyasi bilan hisobot.",
    sections: [
      {
        id: 'm2-darslar',
        title: "Bo'limlar (A–G)",
        lessons: [
          lesson({
            id: 'm2-burp', title: 'A. Burp Suite va web hujum muhiti',
            terms: ["O'rnatish, proxy va sertifikat", 'Proxy: intercept', 'Repeater', 'Intruder asoslari', 'Decoder va Comparer', 'Target va Site map', "So'rov-javobni chuqur o'qish", 'OWASP ZAP'],
            topics: ['burp-suite', 'dast'],
            tasks: [other('ps-burp', 'PortSwigger', 'Burp Suite bilan ishlash (Getting started)', 'https://portswigger.net/burp/documentation/desktop/getting-started', true)],
          }),
          lesson({
            id: 'm2-sqli', title: 'B. SQL Injection (SQLi)',
            terms: ['SQL va baza (takror)', 'SQLi qayerdan chiqadi (PHP misolida)', 'Login aylanib o\'tish (tushuncha)', 'UNION-based SQLi', 'Ustun soni va turi', 'Schema, jadval, ustunlarni sanash', 'Error-based SQLi', 'Blind SQLi: boolean va time-based', 'sqlmap', 'Himoya: prepared statements'],
            topics: ['pt-sql-injection', 'as-injection'],
            labs: ['dt01-veb-hujumlar', 'python-sql-injection', 'sql-asoslari'],
            ctf: ['sql-hidden-admin'],
            tasks: [ps('sql-injection', 'SQL injection — Apprentice + Practitioner', true), thm('sqlilab', 'SQL Injection Lab', true), academy('SQL Injection Fundamentals')],
          }),
          lesson({
            id: 'm2-xss', title: 'C. XSS (Cross-Site Scripting)',
            terms: ['XSS qayerdan chiqadi', 'Reflected XSS', 'Stored XSS', 'DOM-based XSS', 'Payload turlari (tushuncha)', 'Cookie/session o\'g\'irlash (tushuncha)', 'Filtr va kontekst', 'Himoya: output encoding, CSP, validatsiya'],
            topics: ['pt-xss', 'as-xss-csp'],
            labs: ['dt01-veb-hujumlar'],
            tasks: [ps('cross-site-scripting', 'Cross-site scripting', true), thm('axss', 'XSS', true), academy('Cross-Site Scripting (XSS)')],
          }),
          lesson({
            id: 'm2-auth', title: 'D. Autentifikatsiya va session zaifliklari',
            terms: ['Login, session, cookie', 'Zaif parollar va brute-force', 'Username enumeration', 'Parol tiklash mantig\'i', '2FA/MFA aylanib o\'tish (asoslari)', 'Session token zaifliklari', 'Session fixation va logout', '"Remember me" va cookie', 'Himoya: parol siyosati, xavfsiz session, rate limiting'],
            topics: ['pt-auth-hujumlari', 'auth-mexanizmlari', 'autentifikatsiya-va-kirish-nazorati'],
            labs: ['dt01-veb-hujumlar'],
            ctf: ['siem-spray', 'log-bruteforce'],
            tasks: [ps('authentication', 'Authentication', true)],
          }),
          lesson({
            id: 'm2-access', title: 'E. Access Control (IDOR, CSRF, broken access)',
            terms: ['Broken Access Control', 'Vertical va horizontal', 'IDOR', 'Yashirin admin funksiyalari', 'Parametr orqali rolni ko\'tarish', 'CSRF', 'CSRF token', 'Himoya: serverda tekshiruv, CSRF token, SameSite'],
            topics: ['pt-access-control', 'as-access-control', 'as-csrf'],
            labs: ['dt01-veb-hujumlar'],
            ctf: ['web-authz', 'sql-foreign-notes'],
            tasks: [ps('access-control', 'Access control', true), ps('csrf', 'CSRF', true)],
          }),
          lesson({
            id: 'm2-fayl', title: 'F. Fayl zaifliklari (upload, path traversal, LFI/RFI)',
            terms: ['Fayl yuklash qanday ishlaydi', 'Web shell (tushuncha)', 'Kengaytma, MIME, magic bytes filtrlari', 'Path traversal', 'LFI', 'RFI (tushuncha)', 'LFI → RCE (log poisoning tushunchasi)', 'Himoya: oq ro\'yxat, nomni tozalash, katalogdan tashqari saqlash'],
            topics: ['pt-fayl-zaifliklari'],
            labs: ['dt01-veb-hujumlar'],
            ctf: ['det-webshell', 'for-magic'],
            tasks: [ps('file-upload', 'File upload', true), ps('file-path-traversal', 'Path traversal', true), thm('uploadvulns', 'Upload Vulnerabilities', true), academy('File Upload Attacks')],
          }),
          lesson({
            id: 'm2-boshqa', title: 'G. Boshqa OWASP mavzular',
            terms: ['Security Misconfiguration', 'Sensitive Data Exposure', 'Command Injection', 'OS/kod injection turlari', 'Components with Known Vulnerabilities', 'Logging & Monitoring xatolari', 'SSRF\'ga kirish', "Xavfsizlik header'lari"],
            topics: ['pt-boshqa-owasp', 'as-misconfig', 'sca-supply-chain'],
            labs: ['http-tekshiruvi', 'kod-xavfsizligi'],
            ctf: ['web-headers', 'npm-prod'],
            tasks: [ps('os-command-injection', 'OS command injection', true), ps('information-disclosure', 'Information disclosure')],
          }),
          lesson({
            id: 'm2-owasp-xarita', title: "OWASP Top 10 — modulda qamralishi",
            terms: ['A01 Broken Access Control', 'A02 Cryptographic Failures', 'A03 Injection', 'A04 Insecure Design', 'A05 Security Misconfiguration', 'A06 Vulnerable & Outdated Components', 'A07 Identification & Authentication Failures', 'A08 Software & Data Integrity Failures', 'A09 Security Logging & Monitoring Failures', 'A10 SSRF', "Eslatma: reja 2021 raqamlarida; 2025-yilgi nashr bilan moslik — OWASP darsidagi jadvalda"],
            topics: ['owasp-top10-tanishuv'],
          }),
        ],
      },
      {
        id: 'm2-amaliyot',
        title: 'Amaliyot va yakuniy loyiha',
        lessons: [
          lesson({
            id: 'm2-juice', title: "Juice Shop va qo'shimcha xonalar",
            terms: ['Barcha toifalar bo\'yicha amaliyot', "To'liq zaif ilova (ko'p zaiflik birga)", 'Kamida 15 ta zaiflik', 'Har zaiflik uchun write-up (qadamlar, dalil)'],
            topics: ['pt-web-amaliyot', 'pentest-hisobot'],
            tasks: [
              thm('owasptop10', 'OWASP Top 10', true, "Xona yopiq bo'lishi mumkin (obuna yoki akkaunt)"),
              thm('owaspjuiceshop', 'OWASP Juice Shop'),
              other('juice-local', 'OWASP Juice Shop', "O'z kompyuteringizda Juice Shop: 15 ta zaiflik topish", 'https://owasp.org/www-project-juice-shop/', true),
              academy('Introduction to Web Applications'),
              other('hacknow-web', 'HackNow', 'HackNow — web xonalari', 'https://platform.hacknow.uz/'),
            ],
          }),
        ],
      },
    ],
  },

  {
    id: 'm3',
    title: "3-modul: Web pentesting II — ilg'or hujumlar",
    goal: "SSRF, XXE, SSTI, deserialization, API va JWT zaifliklarini mustaqil topish va bir nechtasini zanjirlab to'liq web ilovani tekshirish.",
    weeks: "Tez track ~3 hafta (9 dars), sekin track ~5 hafta (15 dars)",
    assessment: "Yakuniy loyiha: Hack The Box yoki Vulnyx'dan bitta o'rta darajadagi web mashinasini mustaqil yechib, to'liq write-up (razvedka, zaiflik, zanjir, foothold, dalil, tuzatish).",
    sections: [
      {
        id: 'm3-darslar',
        title: "Bo'limlar (A–G)",
        lessons: [
          lesson({
            id: 'm3-ssrf', title: 'A. SSRF (Server-Side Request Forgery)',
            terms: ['SSRF nima', 'Ichki servislar (localhost, ichki IP)', 'Cloud metadata endpoint (169.254.169.254 — tushuncha)', 'Blind SSRF (out-of-band)', 'Himoyani aylanib o\'tish usullari (tushuncha: IP formatlar, redirect, DNS rebinding)', 'Ichki tarmoq razvedkasi', 'Himoya: allow-list'],
            topics: ['pt-ssrf', 'as-ssrf-deser', 'bulut-misconfig'],
            labs: ['dt01-veb-hujumlar', 'cloudtrail-tergovi'],
            tasks: [ps('ssrf', 'Server-side request forgery (SSRF)', true), thm('ssrfqi', 'Intro to SSRF')],
          }),
          lesson({
            id: 'm3-xxe', title: 'B. XXE (XML External Entity)',
            terms: ['XML va DTD, entity', 'XXE qayerdan chiqadi', "Server fayllarini o'qish (tushuncha)", 'XXE orqali SSRF', 'Blind XXE', 'XInclude va fayl yuklash (SVG, DOCX)', "Himoya: tashqi entity'ni o'chirish"],
            topics: ['pt-xxe', 'as-ssrf-deser'],
            tasks: [ps('xxe', 'XML external entity (XXE) injection', true), thm('xxeinjection', 'XXE Injection')],
          }),
          lesson({
            id: 'm3-ssti', title: 'C. SSTI (Server-Side Template Injection)',
            terms: ['Template engine (Jinja2, Twig, Freemarker)', 'SSTI qayerdan chiqadi', 'Aniqlash testlari (tushuncha)', 'Engine\'ni aniqlash', 'SSTI → RCE (tushuncha)', 'Himoya: sandbox, inputni shablonga qo\'ymaslik'],
            topics: ['pt-ssti'],
            labs: ['dt01-veb-hujumlar'],
            tasks: [ps('server-side-template-injection', 'Server-side template injection', true), thm('learnssti', 'SSTI')],
          }),
          lesson({
            id: 'm3-deser', title: 'D. Insecure Deserialization',
            terms: ['Serializatsiya va deserializatsiya', 'PHP serialize, Java, Python pickle, .NET', 'Ishonchsiz ma\'lumot', 'Obyekt xususiyatini o\'zgartirish', 'PHP object injection asoslari', 'Gadget chain (tushuncha)', 'ysoserial (tushuncha)', 'Himoya: deserializatsiya qilmaslik, imzolash'],
            topics: ['pt-deserialization', 'as-ssrf-deser'],
            tasks: [ps('deserialization', 'Insecure deserialization', true)],
          }),
          lesson({
            id: 'm3-api', title: 'E. API xavfsizligi (OWASP API Top 10)',
            terms: ['REST, JSON, endpoint, metodlar', 'API razvedkasi (fuzzing, hujjat, JS fayllar)', 'BOLA / IDOR', 'Broken authentication', 'Excessive data exposure', 'Mass assignment', 'Rate limiting yo\'qligi', 'HTTP metodini o\'zgartirish', 'GraphQL asoslari', 'Postman/Burp'],
            topics: ['pt-api', 'as-api-xavfsizligi'],
            ctf: ['web-authz'],
            tasks: [ps('api-testing', 'API testing', true), ps('graphql', 'GraphQL API vulnerabilities')],
          }),
          lesson({
            id: 'm3-jwt', title: 'F. JWT zaifliklari',
            terms: ['JWT tuzilishi: header, payload, signature', "JWT'ni o'qish (jwt.io, Burp)", 'alg: none (tushuncha)', 'RS256 → HS256 confusion (tushuncha)', 'Zaif secret', 'kid, jku, x5u (tushuncha)', 'Muddat va qayta ishlatish', 'Himoya: kuchli kalit, algoritmni qat\'iy belgilash'],
            topics: ['pt-jwt', 'auth-mexanizmlari'],
            labs: ['kodlash-terminalda'],
            ctf: ['web-jwt'],
            tasks: [ps('jwt', 'JWT attacks', true), thm('jwtsecurity', 'JWT Security')],
          }),
          lesson({
            id: 'm3-chain', title: 'G. Zaifliklarni zanjirlash (chaining) va RCE',
            terms: ['Chaining nima', 'Tipik zanjirlar (LFI + log poisoning, upload + traversal, SSRF + ichki servis, XSS + CSRF, IDOR + sizish) — tushuncha', 'Foothold', 'Attack narrative'],
            topics: ['pt-chaining', 'pentest-hisobot'],
            tasks: [
              ps('llm-attacks', 'Web LLM attacks va ketma-ket lablar'),
              academy('Web Attacks'),
              academy('Server-side Attacks'),
              academy('Attacking Web Applications with Ffuf'),
              academy('Introduction to JavaScript Deobfuscation'),
              htb('web-medium', "O'rta darajadagi web mashinalar (SSRF/XXE/SSTI/chaining)", true),
              other('vulnyx-web', 'Vulnyx', "Vulnyx — web yo'nalishli mashinalar", 'https://vulnyx.com/'),
            ],
          }),
        ],
      },
    ],
  },

  {
    id: 'm4',
    title: '4-modul: Exploitation va Network security',
    goal: "Razvedkada topilgan zaif servislardan dastlabki kirish, Linux/Windows imtiyoz oshirish, pivoting va post-exploitation — to'liq mashina yechish.",
    assessment: "Har mashina uchun to'liq write-up — razvedka, foothold, priv esc, (bo'lsa) pivoting, qadamlar va dalil.",
    sections: [
      {
        id: 'm4-darslar',
        title: "Bo'limlar",
        lessons: [
          lesson({
            id: 'm4-metasploit', title: 'Servis exploitation va Metasploit',
            terms: ['Exploitation nima', 'Versiya → ma\'lum zaiflik', 'Metasploit: module, exploit, payload, set/run', 'Reverse va bind shell', 'msfvenom (tushuncha)', 'meterpreter asoslari', "Qo'lda exploitation (OSCP)", 'Listener (netcat, multi/handler)'],
            topics: ['metasploit', 'shell-turlari', 'exploit-topish'],
            labs: ['dt03-linux-iz'],
            tasks: [thm('metasploitintro', 'Metasploit: Introduction', true), thm('introtoshells', 'What the Shell?', true), academy('Shells & Payloads')],
          }),
          lesson({
            id: 'm4-exploit', title: "Exploit'lar bilan ishlash va Python moslashtirish",
            terms: ['searchsploit, Exploit-DB, GitHub', "Exploit kodini o'qish", 'IP, port, URL moslashtirish', 'Python 2→3, kutubxona xatolari', 'PoC\'ni xavfsiz sinash', 'Shubhali exploit\'ni tekshirish', "O'z skriptini yozish"],
            topics: ['exploit-topish', 'python-xavfsizlik-uchun'],
            labs: ['python-vositalar'],
          }),
          lesson({
            id: 'm4-parol', title: 'Parol hujumlari va hash buzish',
            terms: ['Brute-force, dictionary, spraying', 'Wordlist: rockyou, SecLists', 'Hydra (tushuncha)', 'Hash turlari: MD5, SHA, NTLM, bcrypt', 'Hash aniqlash (hash-identifier)', 'John the Ripper va Hashcat (tushuncha)', '/etc/shadow va SAM', 'Parolli fayllar (zip, ssh kalit)'],
            topics: ['parol-hujumlari', 'xesh-va-parollar'],
            labs: ['dt03-linux-iz'],
            ctf: ['cry-hash-id', 'siem-spray'],
            tasks: [thm('passwordattacks', 'Password Attacks', true), thm('crackthehash', 'Crack the hash', true), academy('Password Attacks')],
          }),
          lesson({
            id: 'm4-linpriv', title: 'Linux privilege escalation',
            terms: ['Priv esc nima (user → root)', "Qo'lda enumeration (id, sudo -l, uname, jarayonlar)", 'LinPEAS, linux-smart-enumeration', 'SUID/SGID va GTFOBins', 'sudo sozlamalari', 'Cron job\'lar', 'PATH hijacking, yoziladigan /etc/passwd', 'Kernel exploit (ehtiyotkorlik)', 'Capabilities (getcap)'],
            topics: ['linux-privesc'],
            labs: ['dt03-linux-iz', 'server-auditi', 'ruxsatlar'],
            ctf: ['lin-suid', 'lin-cron'],
            tasks: [thm('linprivesc', 'Linux Privilege Escalation', true), academy('Linux Privilege Escalation')],
          }),
          lesson({
            id: 'm4-winpriv', title: 'Windows privilege escalation',
            terms: ['User, admin, SYSTEM', 'whoami /priv, systeminfo, WinPEAS', 'Unquoted service path, weak permissions', 'Token impersonation (SeImpersonate — tushuncha)', 'Saqlangan parollar (registry, fayllar)', 'Scheduled task va startup', 'AlwaysInstallElevated', 'UAC (tushuncha)'],
            topics: ['windows-privesc', 'windows-asoslari'],
            labs: ['windows-server-auditi', 'powershell-asoslari'],
            ctf: ['win-runkey', 'win-new-admin'],
            tasks: [thm('windowsprivesc20', 'Windows Privilege Escalation', true), academy('Windows Privilege Escalation')],
          }),
          lesson({
            id: 'm4-pivot', title: 'Pivoting va port forwarding',
            terms: ['Pivoting nima', 'Ichki tarmoq razvedkasi', 'Local port forwarding', 'Remote port forwarding', 'Dynamic forwarding va SOCKS (proxychains)', 'SSH tunnel', 'Chisel, ligolo-ng', 'Pivot orqali skanerlash'],
            topics: ['pivoting', 'tarmoq-himoyasi-asoslari'],
            tasks: [thm('wreath', 'Wreath — pivoting va ko\'p segmentli tarmoq', true), academy('Pivoting, Tunneling, and Port Forwarding')],
          }),
          lesson({
            id: 'm4-post', title: 'Post-exploitation asoslari',
            terms: ['Shell upgrade (to\'liq TTY)', "Loot: parollar, kalitlar, konfiguratsiya", 'Credential harvesting', 'Persistence asoslari va etikasi', 'Ichki tarmoq razvedkasi', 'Izlar (loglar) — himoyachi nuqtai nazari', 'Pivot/lateral uchun ma\'lumot'],
            topics: ['post-exploitation', 'himoyadan-otish'],
            labs: ['dt03-linux-iz', 'windows-insident', 'server-auditi'],
          }),
        ],
      },
      {
        id: 'm4-mashinalar',
        title: 'Mustaqil mashinalar',
        lessons: [
          lesson({
            id: 'm4-mashinalar',
            title: 'Mashinalarni mustaqil yechish',
            terms: ['Foothold → Linux priv esc', 'Foothold → Windows priv esc', 'OSCP uslubidagi mashinalar', 'Pivoting talab qiladigan tarmoq'],
            topics: ['mustaqil-mashinalar'],
            tasks: [
              htb('linux-easy', "Oson/o'rta Linux mashinalar", true),
              htb('windows-easy', "Oson/o'rta Windows mashinalar", true),
              other('vulnhub', 'VulnHub', 'VulnHub — OSCP uslubidagi mashinalar', 'https://www.vulnhub.com/', true, "Yuklab, o'z virtual tarmog'ingizda ishga tushiriladi"),
              other('vulnyx', 'Vulnyx', 'Vulnyx — OSCP uslubidagi mashinalar', 'https://vulnyx.com/', true),
            ],
          }),
        ],
      },
    ],
  },

  {
    id: 'm5',
    title: '5-modul: Active Directory va lateral movement',
    goal: "AD muhitini razvedka qilish, dastlabki kirish, Kerberos, lateral movement va domen nazoratigacha bo'lgan yo'lni tushunish va hisobot qilish.",
    assessment: "Har AD muhiti uchun to'liq hisobot — dastlabki kirish, enumeration (BloodHound grafigi), lateral movement zanjiri va domain admin'gacha yo'l.",
    sections: [
      {
        id: 'm5-darslar',
        title: "Bo'limlar",
        lessons: [
          lesson({
            id: 'm5-asoslar', title: 'AD asoslari',
            terms: ['Active Directory nima', 'Domen, forest, tree, Domain Controller', 'Obyektlar: user, group, computer, OU', 'GPO', 'NTLM', 'Kerberos: TGT, TGS, KDC', 'SPN', 'Domain user, domain admin, enterprise admin', 'AD lab muhiti'],
            topics: ['ad-asoslari'],
            tasks: [thm('winadbasics', 'Active Directory Basics', true), academy('Introduction to Active Directory')],
          }),
          lesson({
            id: 'm5-enum', title: 'AD razvedka va enumeration',
            terms: ['AD enumeration', 'NetExec, enum4linux, ldapsearch', 'SMB va LDAP orqali', 'BloodHound va SharpHound', 'Attack path', '"Shortest path to Domain Admin"', 'High-value targets', 'SPN va pre-auth obyektlari'],
            topics: ['ad-enumeratsiya'],
            tasks: [thm('adenumeration', 'Enumerating Active Directory', true), academy('Active Directory Enumeration & Attacks')],
          }),
          lesson({
            id: 'm5-cred', title: 'Dastlabki kirish va credential hujumlari',
            terms: ['Dastlabki kirish yo\'llari (tushuncha)', 'Null/anonymous session', 'Password spraying', 'AS-REP roasting (tushuncha)', 'LLMNR/NBT-NS poisoning (Responder — tushuncha)', 'NTLM relay asoslari', "Olingan hash bilan ishlash (tushuncha)", 'OSINT username ro\'yxati'],
            topics: ['ad-credential'],
            labs: ['dt02-ad-hujumlar'],
            ctf: ['siem-spray'],
            tasks: [thm('breachingad', 'Breaching Active Directory', true)],
          }),
          lesson({
            id: 'm5-kerberos', title: 'Kerberos hujumlari',
            terms: ['TGT, TGS (takror)', 'Kerberoasting', 'AS-REP Roasting', 'Pass-the-Ticket', 'Overpass-the-Hash', 'Golden va Silver ticket', 'Impacket va Rubeus'],
            topics: ['ad-kerberos'],
            labs: ['dt02-ad-hujumlar'],
            tasks: [thm('exploitingad', 'Exploiting Active Directory', true), academy('Kerberos Attacks')],
          }),
          lesson({
            id: 'm5-lateral', title: 'Lateral movement',
            terms: ['Lateral movement nima', 'Pass-the-Hash', 'Pass-the-Ticket', 'PsExec, WMI, WinRM, SMBExec', 'NetExec', 'Credential dumping (Mimikatz — tushuncha)', 'Token impersonation va delegatsiya', 'Credential reuse'],
            topics: ['lateral-movement'],
            labs: ['dt02-ad-hujumlar', 'windows-insident'],
            tasks: [thm('lateralmovementandpivoting', 'Lateral Movement and Pivoting', true)],
          }),
          lesson({
            id: 'm5-domen', title: 'Privilege escalation va domen egallash',
            terms: ['BloodHound path\'lari', 'ACL/ACE (GenericAll, WriteDACL)', 'Kerberos delegation', 'DCSync', 'NTDS.dit va krbtgt', 'Golden Ticket', 'Silver Ticket', 'Domain Admin\'dan keyin'],
            topics: ['ad-domen-egallash'],
            labs: ['dt02-ad-hujumlar'],
          }),
          lesson({
            id: 'm5-persist', title: 'Persistence va post-exploitation (tushuncha)',
            terms: ['Domen darajasidagi persistence', 'Ruxsat va ehtiyotkorlik', "Domen ma'lumotini yig'ish", 'Ta\'sirni baholash', 'Blue team qanday aniqlaydi', 'Muhitni tozalash', 'Hisobotga tayyorlash'],
            topics: ['ad-persistence', 'himoyadan-otish'],
            labs: ['dt02-ad-hujumlar', 'siem-ws-bux-014', 'windows-insident'],
            tasks: [thm('postexploit', 'Post-Exploitation Basics')],
          }),
          lesson({
            id: 'm5-vositalar', title: 'Asosiy AD vositalari',
            terms: ['BloodHound / SharpHound', 'NetExec (CrackMapExec)', 'Impacket: GetUserSPNs, secretsdump, psexec, wmiexec', 'Responder', 'Mimikatz', 'Rubeus', 'enum4linux / ldapsearch', 'Hashcat / John', 'evil-winrm', 'Impacket Python\'da — 0-bosqich bilimi'],
            topics: ['ad-enumeratsiya', 'ad-kerberos', 'lateral-movement'],
          }),
        ],
      },
      {
        id: 'm5-muhitlar',
        title: "To'liq AD muhitlari",
        lessons: [
          lesson({
            id: 'm5-muhitlar',
            title: 'AD laboratoriyalari',
            terms: ["To'liq AD hujum zanjiri", 'Klassik AD mashinalar', "Ko'p mashinali korporativ muhit"],
            topics: ['ad-asoslari', 'mustaqil-mashinalar'],
            tasks: [
              thm('attacktivedirectory', 'Attacktive Directory', true),
              htb('ad-forest-active-sauna', 'AD mashinalari: Forest, Active, Sauna', true),
              htb('prolabs', 'HTB Pro Labs (Dante/Zephyr fragmenti)', true, 'Pullik'),
            ],
          }),
        ],
      },
    ],
  },

  {
    id: 'm6',
    title: '6-modul: Metodologiya, hisobot, imtihon va ishga suhbat',
    goal: 'Tartibli metodologiya, professional hisobot, sertifikat imtihoniga tayyorgarlik va ishga joylashish.',
    weeks: "Tez track ~2 hafta (6 dars), sekin track ~3 hafta (9 dars); ko'p qismi yakuniy loyiha",
    assessment:
      "Capstone: web + tarmoq + AD elementi bo'lgan muhitda scope va metodologiyani belgilash, to'liq pentest, mijoz darajasidagi hisobot va uni og'zaki himoya qilish (PNPT debrief uslubida).",
    sections: [
      {
        id: 'm6-darslar',
        title: "Bo'limlar",
        lessons: [
          lesson({
            id: 'm6-metod', title: 'A. Pentest metodologiyasi',
            terms: ['Nega metodologiya kerak', 'Scoping → recon → exploitation → post-exploitation → reporting', 'PTES', 'OWASP WSTG', 'Scope va rules of engagement', 'CVSS (ball va vektor)', 'Ustuvorlashtirish', 'Metodika bo\'yicha to\'liq tekshirish'],
            topics: ['pentest-metodologiyasi', 'qamrov-va-shartnoma', 'zaifliklar-cve-cvss'],
            labs: ['hs01-hisobot'],
          }),
          lesson({
            id: 'm6-hisobot', title: 'B. Professional hisobot yozish',
            terms: ['Hisobot nega muhim', 'Tuzilishi: muqova, executive summary, texnik qism, ilovalar', 'Executive summary', 'Har zaiflik: tavsif, qadamlar, dalil', 'CVSS va risk darajasi', 'Remediation', 'Attack narrative', 'Til va uslub', 'Hisobot shabloni'],
            topics: ['pentest-hisobot'],
            labs: ['hs01-hisobot'],
          }),
          lesson({
            id: 'm6-imtihon', title: 'C. Imtihon tayyorgarligi (eJPT, PNPT)',
            terms: ['eJPT formati', 'PNPT formati (pentest + hisobot + debrief)', 'Vaqt strategiyasi', 'Qayd yuritish (CherryTree, Obsidian)', '"Tiqilib qolganda" (methodical fallback)', 'Vaqtli simulyatsiya', 'Imtihon qoidalari (OSCP Metasploit cheklovi)', 'Umumiy xatolar'],
            topics: ['pentest-sertifikat', 'sertifikatlar-xaritasi'],
          }),
          lesson({
            id: 'm6-suhbat', title: 'D. Ishga suhbat va portfolio',
            terms: ['Portfolio: THM/HTB profili, write-up\'lar', 'GitHub', 'CV', 'LinkedIn', 'Texnik suhbat savollari', '"Bitta zaiflikni tushuntiring"', 'STAR usuli', 'Soft skills', "O'zbekiston va xalqaro (remote, bug bounty) imkoniyatlari"],
            topics: ['portfolio-va-github', 'rezyume', 'linkedin-va-hamjamiyat', 'intervyu-tayyorgarlik', 'bug-bounty'],
          }),
          lesson({
            id: 'm6-sertifikat', title: 'Sertifikat strategiyasi va tartibi',
            terms: ['eJPT — birinchi', 'PNPT — AD + hisobot himoyasi', 'OSCP — eng nufuzli', 'OSWE — chuqur web', 'Burp Suite Certified (BSCP)', 'Sertifikat — vosita, maqsad emas'],
            topics: ['pentest-sertifikat', 'sertifikatlar-xaritasi'],
          }),
          lesson({
            id: 'm6-capstone', title: 'Amaliyot va yakuniy loyiha (capstone)',
            terms: ['PTES/WSTG checklist bilan mashina', 'CVSS ball qo\'yish mashqi', 'Executive summary yozish', 'Vaqtli imtihon simulyatsiyasi', 'Mock interview', "Capstone: recon → exploit → lateral/priv esc → domen, hisobot va himoya"],
            topics: ['pentest-hisobot', 'mustaqil-mashinalar', 'pt-web-amaliyot'],
            labs: ['hs01-hisobot'],
          }),
        ],
      },
      {
        id: 'm6-bitiruv',
        title: 'Baholash, bitiruv va etika',
        lessons: [
          lesson({
            id: 'm6-baholash', title: 'Baholash va bitiruv',
            terms: ['Haftalik uy vazifalari (platforma lablari)', 'Har modul oxirida amaliy test + hisobot', 'Write-up portfoliosi', 'Yakuniy loyiha — asosiy baho', "Bitiruv: lablarning kamida 80%, loyiha himoyasi, to'liq hisobot, kamida eJPT darajasi"],
            topics: ['pentest-hisobot', 'portfolio-va-github'],
          }),
          lesson({
            id: 'm6-etika', title: 'Etika va qonun',
            terms: ['Faqat yozma ruxsat yoki o\'quv/CTF muhitida', "Ruxsatsiz kirish O'zbekiston qonunchiligida jinoiy javobgarlik", 'OSINT faqat qonuniy manbalardan', 'Responsible disclosure', 'Mijoz ma\'lumotini saqlamaslik', 'Kurs faqat himoya va qonuniy kasb maqsadida'],
            topics: ['etika-va-qonun', 'qamrov-va-shartnoma', 'bug-bounty'],
          }),
          lesson({
            id: 'm6-oyin', title: "O'yin platformalari (darslarni o'rgatish uchun)",
            terms: ["Notion'da bu sahifa hali bo'sh — ilovadagi CTF topshiriqlari va tashqi platformalar shu vazifani bajaradi"],
            topics: ['etika-va-qonun'],
            ctf: ['lin-hidden', 'enc-base64', 'web-source'],
            tasks: [other('picoctf', 'Mustaqil', "picoCTF — yil bo'yi ochiq boshlang'ich CTF", 'https://picoctf.org/'), other('hacknow', 'HackNow', 'HackNow — O\'zbekcha CTF platformasi', 'https://platform.hacknow.uz/')],
          }),
        ],
      },
    ],
  },
];

export const PLAN_LESSONS: PlanLesson[] = COURSE_PLAN.flatMap((m) => m.sections.flatMap((s) => s.lessons));
export const PLAN_TASKS: PlanTask[] = PLAN_LESSONS.flatMap((l) => l.tasks ?? []);
