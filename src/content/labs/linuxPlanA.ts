import { BASE_TIME, dir, file } from '../../engine/terminal/fs';
import type { Lab } from '../types';
import { fileAt, isDir, nodeAt } from './helpers';
import { edit } from './run';

/*
 * The training centre's Linux module, one lab per lesson (Kurs rejasi, m1-linux-01 … 06). Every term the plan lists for
 * a lesson is practised here; the existing Linux labs stay as extra practice.
 */

export const HOME = '/home/talaba';
const DAY = 86_400_000;

/** The line runs `cmd` (also after sudo) with every given word or short flag (-l matches -la). */
export function runs(line: string, cmd: string, ...tokens: string[]): boolean {
  const words = line.trim().split(/\s+/);
  const i = words[0] === 'sudo' ? 1 : 0;
  if (words[i] !== cmd) return false;
  return tokens.every((t) => {
    if (words.includes(t)) return true;
    if (/^-[a-zA-Z]$/.test(t)) return words.some((w) => /^-[a-zA-Z]+$/.test(w) && w.includes(t[1]!));
    return false;
  });
}

const lines = (text: string) => text.replace(/\n$/, '').split('\n');

/* ── 1. Terminal, file system, navigation ──────────────────────────────── */

const SYSLOG1 = Array.from({ length: 48 }, (_, i) => {
  const m = String(i).padStart(2, '0');
  const events = ['systemd[1]: Started Session of User talaba.', 'CRON[811]: (root) CMD (run-parts /etc/cron.hourly)', 'kernel: [ 4521.2] eth0: link up, 1000 Mbps', 'sshd[1402]: Accepted publickey for talaba from 10.10.20.31'];
  return `Nov 18 09:${m}:01 srv-lab ${events[i % events.length]}`;
}).join('\n') + '\n';

export const lxNavigation: Lab = {
  id: 'lx01-navigatsiya',
  title: '1-dars: terminal va fayl tizimi',
  summary: "Ildiz kataloglari, absolute va relative yo'l, ~ . .. /, pwd, ls -l -a -h -R, ls -l ni o'qish, yashirin fayllar, cd ning barcha shakllari, tree -a -d -L.",
  minutes: 40,
  level: 1,
  intro:
    "Kurs rejasining 1-darsi amalda. Windows'da `C:\\` va `D:\\` disklari bor; Linux'da esa hammasi bitta daraxt — ildiz `/` dan boshlanadi.\n\n" +
    "```\n/            ildiz (root directory)\n├── etc      sozlamalar\n├── home     foydalanuvchilar uylari (talaba → /home/talaba)\n├── root     root foydalanuvchining uyi\n├── var      o'zgarib turadigan ma'lumot: loglar (/var/log)\n├── tmp      vaqtinchalik fayllar\n├── usr      dasturlar (/usr/bin)\n└── bin      asosiy buyruqlar\n```\n\n" +
    "**Absolute yo'l** `/` dan boshlanadi (`/var/log`), **relative yo'l** — hozirgi joydan (`log`, `../etc`). `~` — uyingiz, `.` — shu katalog, `..` — bir pog'ona yuqori.",
  shell: () => ({
    host: 'srv-lab',
    fs: {
      etc: {
        hostname: 'srv-lab\n',
        'os-release': 'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nNAME="Debian GNU/Linux"\nVERSION_ID="12"\nID=debian\n',
        passwd: 'root:x:0:0:root:/root:/bin/bash\ntalaba:x:1000:1000:Talaba:/home/talaba:/bin/bash\n',
        motd: "Xush kelibsiz! Bu server o'quv laboratoriyasi.\n",
      },
      home: {
        talaba: {
          '.bashrc': "# Bash sozlamalari\nalias ll='ls -la'\n",
          '.eslatma': "Yashirin fayllar nuqta bilan boshlanadi. Kalit so'z: ILDIZ\n",
          'salom.txt': 'Salom, Linux!\n',
          loyiha: {
            '.env': 'DB_PASSWORD=lab-uchun-soxta\n',
            src: { 'app.py': 'print("Qaydnoma")\n', 'config.py': 'DEBUG = False\n' },
            docs: { 'readme.md': '# Qaydnoma\n' },
            'ishga-tushir.sh': file("#!/bin/bash\necho 'Loyiha ishga tushdi'\n", 0o755),
            'eslatma.txt': file('Bu fayl bajarilmaydi.\n', 0o644),
          },
        },
      },
      root: dir({ 'maxfiy.txt': file('root uchun\n', 0o600, 'root') }, 0o700, 'root'),
      var: {
        log: {
          syslog: file(SYSLOG1, 0o644, 'root', BASE_TIME + DAY),
          'auth.log': file('Nov 18 10:01:17 srv-lab sshd[1402]: Accepted publickey for talaba\n', 0o640, 'root', BASE_TIME + DAY),
          'dpkg.log': file('2026-11-01 install curl\n', 0o644, 'root', BASE_TIME - 15 * DAY),
        },
        backups: { 'passwd.bak': file('root:x:0:0:root:/root:/bin/bash\n', 0o600, 'root'), '.eski': { 'bayroq.txt': 'FLAG{yashirin-katalog-topildi}\n' } },
      },
      tmp: dir({}, 0o1777, 'root'),
      usr: { bin: { python3: file('ELF', 0o755, 'root'), nano: file('ELF', 0o755, 'root') } },
      bin: { bash: file('ELF', 0o755, 'root'), ls: file('ELF', 0o755, 'root') },
    },
  }),
  tasks: [
    {
      id: 'pwd',
      teach: ['pwd'],
      text: 'Terminal ochildi. Hozir qaysi katalogda turganingizni aniqlang.',
      hint: '`pwd` (print working directory). Natija — uy katalogingiz.',
      solution: ['pwd'],
      check: ({ line, output }) => runs(line, 'pwd') && output === HOME,
    },
    {
      id: 'root-dirs',
      teach: ['ls'],
      text: "Fayl tizimining ildizida (`/`) qanday kataloglar borligini ko'ring.",
      hint: '`ls /` — yo\'l ko\'rsatsangiz, ls o\'sha katalogni ko\'rsatadi.',
      solution: ['ls /'],
      check: ({ line, output }) => /^ls\s+\/\s*$/.test(line) && output.includes('etc') && output.includes('var'),
    },
    {
      id: 'cd-absolute',
      teach: ['cd /'],
      text: "**Absolute yo'l** bilan sozlamalar katalogiga — `/etc` ga o'ting.",
      hint: '`cd /etc` — yo\'l `/` dan boshlangani uchun qayerda turganingizning ahamiyati yo\'q.',
      solution: ['cd /etc'],
      check: ({ state, line }) => state.cwd === '/etc' && /^cd\s+\//.test(line),
    },
    {
      id: 'relative-file',
      teach: ['cat'],
      text: "Endi `/etc` ichidasiz. **Relative yo'l** bilan (boshida `/` siz) kompyuter nomi yozilgan `hostname` faylini o'qing.",
      hint: '`cat hostname` — fayl shu katalogda, to\'liq yo\'l shart emas.',
      solution: ['cat hostname'],
      check: ({ line, output }) => /^cat\s+(\.\/)?hostname\s*$/.test(line) && output === 'srv-lab',
    },
    {
      id: 'cd-home',
      teach: ['cd ~'],
      text: 'Bir buyruq bilan uy katalogingizga qayting.',
      hint: '`cd ~` yoki shunchaki `cd` — ikkalasi ham uyga olib boradi.',
      solution: ['cd ~'],
      check: ({ state, line }) => state.cwd === HOME && /^cd(\s+~\/?)?\s*$/.test(line),
    },
    {
      id: 'cd-dash',
      teach: ['cd -'],
      text: 'Oldingi katalogga (`/etc`) yo\'lni yozmasdan qayting.',
      hint: '`cd -` — "orqaga" tugmasi kabi; bash qayerga borganini chiqaradi.',
      solution: ['cd -'],
      check: ({ state, line }) => /^cd\s+-\s*$/.test(line) && state.cwd === '/etc',
    },
    {
      id: 'cd-dotdot',
      teach: ['cd ..'],
      text: "`/etc` dan loglar katalogiga (`/var/log`) **relative** yo'l bilan o'ting: avval bir pog'ona yuqoriga, keyin `var/log` ga.",
      hint: '`cd ../var/log` — `..` ildizga olib chiqadi, keyin var/log ga tushasiz.',
      solution: ['cd ../var/log'],
      check: ({ state, line }) => state.cwd === '/var/log' && line.includes('..') && !/cd\s+\/var/.test(line),
    },
    {
      id: 'ls-l',
      teach: ['ls -l'],
      text: "Loglarni batafsil ro'yxat bilan ko'ring: ruxsatlar, egasi, hajmi va sana.",
      hint: "`ls -l`. Ustunlar: `-rw-r--r--` (tur va ruxsatlar) · havolalar soni · egasi · guruhi · hajmi (bayt) · o'zgartirilgan vaqti · nomi.",
      solution: ['ls -l'],
      check: ({ line, output }) => runs(line, 'ls', '-l') && output.includes('syslog') && output.includes('root'),
    },
    {
      id: 'ls-lh',
      teach: ['ls -h'],
      text: "Hajmlarni baytda emas, o'qishga oson ko'rinishda (K, M) chiqaring. `syslog` taxminan qancha?",
      hint: '`ls -lh` — `-h` faqat `-l` bilan birga ma\'noli.',
      solution: ['ls -lh'],
      check: ({ line, output }) => runs(line, 'ls', '-l', '-h') && /\d(\.\d)?K/.test(output),
    },
    {
      id: 'cd-tilde-path',
      text: '`~` ni yo\'l ichida ishlating: bitta buyruq bilan uyingizdagi `loyiha` katalogiga o\'ting.',
      hint: '`cd ~/loyiha` — `~` o\'rniga /home/talaba qo\'yiladi.',
      solution: ['cd ~/loyiha'],
      check: ({ state, line }) => state.cwd === `${HOME}/loyiha` && line.includes('~'),
    },
    {
      id: 'ls-a',
      teach: ['ls -a'],
      text: "Uy katalogingizda yashirin fayllar ham bor. Ularni ko'ring — hozirgi joydan chiqmasdan, uy katalogini `..` bilan ko'rsating.",
      hint: '`ls -a ..` (yoki `ls -a ~`). Nuqta bilan boshlanadigan nomlar — yashirin; `.` va `..` ham ro\'yxatda.',
      solution: ['ls -a ..'],
      check: ({ line, output }) => runs(line, 'ls', '-a') && output.includes('.eslatma'),
    },
    {
      id: 'hidden-read',
      text: "Yashirin `.eslatma` faylini o'qing va kalit so'zni toping.",
      hint: '`cat ~/.eslatma` yoki `cat ../.eslatma`.',
      solution: ['cat ~/.eslatma'],
      check: ({ output }) => output.includes('ILDIZ'),
    },
    {
      id: 'ls-R',
      teach: ['ls -R'],
      text: "`loyiha` ichidagi hamma narsani — ichki kataloglarni ham — bitta ro'yxatda ko'ring.",
      hint: '`ls -R` — rekursiv: har katalog alohida sarlavha bilan.',
      solution: ['ls -R'],
      check: ({ line, output }) => runs(line, 'ls', '-R') && output.includes('app.py') && output.includes('readme.md'),
    },
    {
      id: 'tree-a',
      teach: ['tree', 'tree -a'],
      text: "Loyiha tuzilmasini daraxt ko'rinishida chiqaring — yashirin `.env` ham ko'rinsin.",
      hint: '`tree -a` (hozir loyiha ichidasiz).',
      solution: ['tree -a'],
      check: ({ line, output }) => runs(line, 'tree', '-a') && output.includes('.env') && output.includes('└──'),
    },
    {
      id: 'tree-d',
      teach: ['tree -d', 'tree -L N'],
      text: "`/var` ning faqat kataloglarini (fayllarsiz) daraxt qilib ko'ring.",
      hint: '`tree -d /var`. Chuqurlikni cheklash uchun: `tree -L 1 /`.',
      solution: ['tree -d /var'],
      check: ({ line, output }) => runs(line, 'tree', '-d') && output.includes('log') && output.includes('backups') && !output.includes('syslog'),
    },
    {
      id: 'exec-bit',
      text: "`ls -l` bilan loyihadagi fayllarni ko'ring: qaysi biri bajariladigan (ruxsatlarida `x` bor)? Uni `./` bilan ishga tushiring.",
      hint: "`ls -l` → `-rwxr-xr-x ... ishga-tushir.sh`. Keyin `./ishga-tushir.sh` — `./` \"shu katalogdagi\" degani.",
      solution: ['ls -l', './ishga-tushir.sh'],
      check: ({ output }) => output.includes('Loyiha ishga tushdi'),
    },
    {
      id: 'root-denied',
      text: "root foydalanuvchining uyi — `/root`. Unga kirib ko'ring. Nima bo'ladi va nega?",
      hint: '`cd /root` → Permission denied: katalog `drwx------`, faqat root kira oladi. Buni `ls -ld /root` ko\'rsatadi.',
      solution: ['cd /root'],
      check: ({ line, output }) => /^cd\s+\/root\/?\s*$/.test(line) && output.includes('Permission denied'),
    },
    {
      id: 'challenge-hidden-dir',
      challenge: true,
      text: "Yakuniy topshiriq: `/var` ichidagi zaxiralar katalogida **yashirin katalog** bor. Uni toping va ichidagi bayroqni o'qing.",
      hint: '`ls -a /var/backups`, keyin `ls -a` bilan ichiga qarang va `cat`.',
      solution: ['ls -a /var/backups', 'cat /var/backups/.eski/bayroq.txt'],
      check: ({ output }) => output.includes('FLAG{yashirin-katalog-topildi}'),
    },
  ],
};

/* ── 2. Files and directories ──────────────────────────────────────────── */

const DL = `${HOME}/yuklamalar`;

export const lxFiles: Lab = {
  id: 'lx02-fayllar',
  title: '2-dars: papka va fayl bilan ishlash',
  summary: "Ish papkasini tartibga solish: mkdir -p, touch, cp -r, mv (ko'chirish va nom), rmdir, rm -r -f va glob, symbolic va hard link.",
  minutes: 40,
  level: 1,
  intro:
    "`yuklamalar` katalogi tartibsiz: hisobotlar, rasmlar, vaqtinchalik fayllar aralash. Vazifa — `ish` katalogida toza tuzilma yaratish va keraksizlarini o'chirish.\n\n" +
    "**Diqqat:** `rm` fayllarni savatchaga emas, butunlay o'chiradi. `rm -rf` hech narsa so'ramaydi — yo'lni ikki marta tekshiring. Simulyatorda **Qayta boshlash** bor, haqiqiy serverda yo'q.",
  shell: () => ({
    host: 'srv-lab',
    fs: {
      home: {
        talaba: {
          yuklamalar: {
            'shablon.txt': 'Kunlik hisobot\nSana:\nBajarildi:\n',
            'eski-hisobot.txt': 'Oktyabr hisoboti\n',
            'qulflangan.txt': file('faqat o\'qish uchun\n', 0o444),
            'a.tmp': 'x\n',
            'b.tmp': 'y\n',
            'muhim.pdf': '%PDF-1.7\n',
            rasmlar: { 'logo.png': 'PNG\n', 'banner.png': 'PNG\n' },
            bosh: {},
            vaqtincha: { 'kesh.dat': 'kesh\n', ichki: { 'eski.log': 'log\n' } },
          },
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'mkdir',
      teach: ['mkdir'],
      text: 'Uy katalogingizda `ish` nomli katalog yarating.',
      hint: '`mkdir ish`',
      solution: ['mkdir ish'],
      check: ({ state }) => isDir(state, `${HOME}/ish`),
    },
    {
      id: 'mkdir-p',
      teach: ['mkdir -p'],
      text: 'Bitta buyruq bilan ichma-ich tuzilma yarating: `ish/2026/noyabr/hisobotlar`.',
      hint: '`mkdir -p ish/2026/noyabr/hisobotlar` — `-p` yo\'qdagi oraliq kataloglarni ham yaratadi. Usiz: "No such file or directory".',
      solution: ['mkdir -p ish/2026/noyabr/hisobotlar'],
      check: ({ state }) => isDir(state, `${HOME}/ish/2026/noyabr/hisobotlar`),
    },
    {
      id: 'touch',
      teach: ['touch'],
      text: "`hisobotlar` ichida bitta buyruq bilan ikkita bo'sh fayl yarating: `kun1.txt` va `kun2.txt`.",
      hint: '`touch ish/2026/noyabr/hisobotlar/kun1.txt ish/2026/noyabr/hisobotlar/kun2.txt` (yoki avval `cd` qilib, keyin `touch kun1.txt kun2.txt`).',
      solution: ['touch ish/2026/noyabr/hisobotlar/kun1.txt ish/2026/noyabr/hisobotlar/kun2.txt'],
      check: ({ state }) => fileAt(state, `${HOME}/ish/2026/noyabr/hisobotlar/kun1.txt`) === '' && fileAt(state, `${HOME}/ish/2026/noyabr/hisobotlar/kun2.txt`) === '',
    },
    {
      id: 'cp',
      teach: ['cp'],
      text: "`yuklamalar/shablon.txt` dan nusxa olib, `hisobotlar` ichiga `kun3.txt` nomi bilan qo'ying.",
      hint: '`cp yuklamalar/shablon.txt ish/2026/noyabr/hisobotlar/kun3.txt` — manba, keyin manzil.',
      solution: ['cp yuklamalar/shablon.txt ish/2026/noyabr/hisobotlar/kun3.txt'],
      check: ({ state }) => fileAt(state, `${HOME}/ish/2026/noyabr/hisobotlar/kun3.txt`) === fileAt(state, `${DL}/shablon.txt`) && fileAt(state, `${DL}/shablon.txt`) !== null,
    },
    {
      id: 'cp-r',
      teach: ['cp -r'],
      text: "`rasmlar` katalogini butunligicha `ish` ichiga nusxalang (asl nusxa joyida qolsin).",
      hint: '`cp -r yuklamalar/rasmlar ish/` — katalog uchun `-r` shart, aks holda: "omitting directory".',
      solution: ['cp -r yuklamalar/rasmlar ish/'],
      check: ({ state }) => fileAt(state, `${HOME}/ish/rasmlar/logo.png`) !== null && fileAt(state, `${DL}/rasmlar/logo.png`) !== null,
    },
    {
      id: 'mv-move',
      teach: ['mv'],
      text: "`eski-hisobot.txt` ni `yuklamalar` dan `ish/2026/` ga **ko'chiring** (nusxa emas).",
      hint: '`mv yuklamalar/eski-hisobot.txt ish/2026/` — manzil katalog bo\'lsa, fayl o\'sha nom bilan ichiga tushadi.',
      solution: ['mv yuklamalar/eski-hisobot.txt ish/2026/'],
      check: ({ state }) => fileAt(state, `${HOME}/ish/2026/eski-hisobot.txt`) !== null && nodeAt(state, `${DL}/eski-hisobot.txt`) === null,
    },
    {
      id: 'mv-rename',
      text: 'Endi o\'sha faylning nomini `oktyabr.txt` ga o\'zgartiring.',
      hint: '`mv ish/2026/eski-hisobot.txt ish/2026/oktyabr.txt` — Linux\'da alohida "rename" buyrug\'i shart emas: nom o\'zgartirish ham `mv`.',
      solution: ['mv ish/2026/eski-hisobot.txt ish/2026/oktyabr.txt'],
      check: ({ state }) => fileAt(state, `${HOME}/ish/2026/oktyabr.txt`) === 'Oktyabr hisoboti\n' && nodeAt(state, `${HOME}/ish/2026/eski-hisobot.txt`) === null,
    },
    {
      id: 'rmdir',
      teach: ['rmdir'],
      text: "`yuklamalar` dagi bo'sh `bosh` katalogini o'chiring.",
      hint: '`rmdir yuklamalar/bosh` — faqat bo\'sh katalogni o\'chiradi, shuning uchun xavfsiz.',
      solution: ['rmdir yuklamalar/bosh'],
      check: ({ state }) => nodeAt(state, `${DL}/bosh`) === null,
    },
    {
      id: 'rmdir-full',
      text: '`vaqtincha` katalogini ham `rmdir` bilan o\'chirib ko\'ring. Nima deydi?',
      hint: '`rmdir yuklamalar/vaqtincha` → "Directory not empty": ichida fayllar bor.',
      solution: ['rmdir yuklamalar/vaqtincha'],
      check: ({ line, output }) => runs(line, 'rmdir') && output.includes('Directory not empty'),
    },
    {
      id: 'rm-r',
      teach: ['rm', 'rm -r'],
      text: "`vaqtincha` ni ichidagilari bilan birga o'chiring.",
      hint: '`rm -r yuklamalar/vaqtincha` — rekursiv: ichki kataloglar ham ketadi. Qaytarib bo\'lmaydi!',
      solution: ['rm -r yuklamalar/vaqtincha'],
      check: ({ state }) => nodeAt(state, `${DL}/vaqtincha`) === null,
    },
    {
      id: 'rm-f',
      teach: ['rm -f'],
      text: "`qulflangan.txt` faqat o'qish uchun (`-r--r--r--`). Uni so'roqsiz o'chiring.",
      hint: '`rm -f yuklamalar/qulflangan.txt`. Haqiqiy `rm` yozish huquqi yo\'q faylni o\'chirishdan oldin so\'raydi; `-f` so\'ramaydi. Faylni o\'chirish uchun katalogga yozish huquqi kifoya.',
      solution: ['rm -f yuklamalar/qulflangan.txt'],
      check: ({ state, line }) => nodeAt(state, `${DL}/qulflangan.txt`) === null && runs(line, 'rm', '-f'),
    },
    {
      id: 'ln-s',
      teach: ['ln', 'ln -s'],
      text: "Uy katalogingizda `hisobotlar` nomli **symbolic link** yarating — u `ish/2026/noyabr/hisobotlar` ga ko'rsatsin. Keyin `ls -l` bilan ko'ring.",
      hint: '`ln -s ish/2026/noyabr/hisobotlar hisobotlar` — avval nishon, keyin havola nomi. `ls -l` da: `hisobotlar -> ish/2026/noyabr/hisobotlar`.',
      solution: ['ln -s ish/2026/noyabr/hisobotlar hisobotlar', 'ls -l'],
      check: ({ state }) => {
        const n = nodeAt(state, `${HOME}/hisobotlar`);
        return n?.type === 'file' && n.link === 'ish/2026/noyabr/hisobotlar';
      },
    },
    {
      id: 'ln-use',
      text: "Havola orqali ichiga kiring va fayllarni ko'ring — xuddi asl katalogdek ishlaydi.",
      hint: '`ls hisobotlar` (yoki `cd hisobotlar && ls`).',
      solution: ['ls hisobotlar'],
      check: ({ line, output }) => line.includes('hisobotlar') && output.includes('kun3.txt'),
    },
    {
      id: 'ln-hard',
      text: "`ish/2026/oktyabr.txt` ga uy katalogingizda `oktyabr-nusxa.txt` nomli **hard link** yarating. Bu nusxa emas: bitta fayl, ikki nom.",
      hint: '`ln ish/2026/oktyabr.txt oktyabr-nusxa.txt` (`-s` siz). Birini o\'zgartirsangiz, ikkinchisida ham ko\'rinadi; asl nomni o\'chirsangiz ham ma\'lumot qoladi.',
      solution: ['ln ish/2026/oktyabr.txt oktyabr-nusxa.txt'],
      check: ({ state }) => nodeAt(state, `${HOME}/oktyabr-nusxa.txt`) !== null && nodeAt(state, `${HOME}/oktyabr-nusxa.txt`) === nodeAt(state, `${HOME}/ish/2026/oktyabr.txt`),
    },
    {
      id: 'hard-proof',
      text: "Isbot: `oktyabr-nusxa.txt` ga yangi qator qo'shing, keyin `ish/2026/oktyabr.txt` ni o'qing.",
      hint: "`echo 'Tekshirildi' >> oktyabr-nusxa.txt`, so'ng `cat ish/2026/oktyabr.txt` — qator u yerda ham bor.",
      solution: ["echo 'Tekshirildi' >> oktyabr-nusxa.txt", 'cat ish/2026/oktyabr.txt'],
      check: ({ line, output }) => line.includes('oktyabr.txt') && line.startsWith('cat') && output.split('\n').length >= 2,
    },
    {
      id: 'challenge-glob',
      challenge: true,
      text: "Yakuniy topshiriq: `yuklamalar` dagi barcha `.tmp` fayllarni bitta buyruq bilan o'chiring, `muhim.pdf` va `shablon.txt` esa qolsin. Oxirida `muhim.pdf` ni `ish` ga ko'chiring.",
      hint: '`rm yuklamalar/*.tmp` — `*` istalgan belgilar. Avval `ls yuklamalar/*.tmp` bilan nima o\'chishini ko\'rib oling.',
      solution: ['rm yuklamalar/*.tmp', 'mv yuklamalar/muhim.pdf ish/'],
      check: ({ state }) =>
        nodeAt(state, `${DL}/a.tmp`) === null && nodeAt(state, `${DL}/b.tmp`) === null && fileAt(state, `${DL}/shablon.txt`) !== null && fileAt(state, `${HOME}/ish/muhim.pdf`) !== null,
    },
  ],
};

/* ── 3. Viewing and editing files ──────────────────────────────────────── */

const APP_USERS = ['aziz', 'malika', 'jasur', 'dilnoza', 'bekzod'];
const APP_LOG = Array.from({ length: 60 }, (_, i) => {
  const t = `2026-11-18 10:${String(i).padStart(2, '0')}:07`;
  const user = APP_USERS[(i * 3) % APP_USERS.length]!;
  if (i % 13 === 7) return `${t} ERROR E-${4100 + i} ${user}: ma'lumotlar bazasiga ulanib bo'lmadi`;
  if (i % 9 === 4) return `${t} WARN ${user}: sekin javob (${800 + i * 7} ms)`;
  return `${t} INFO ${user}: ${i % 2 ? 'qayd saqlandi' : 'tizimga kirdi'}`;
});
const APP_LOG_TEXT = APP_LOG.join('\n') + '\n';
const FIRST_ERROR_CODE = /E-\d+/.exec(APP_LOG.find((l) => l.includes(' ERROR '))!)![0];
const LAST_ERROR_USER = /ERROR E-\d+ (\w+):/.exec([...APP_LOG].reverse().find((l) => l.includes(' ERROR '))!)![1]!;

export const lxView: Lab = {
  id: 'lx03-korish-tahrirlash',
  title: "3-dars: fayl ko'rish va tahrirlash",
  summary: "cat -n, head, tail va tail -f, less (sahifalash va qidiruv), nano (saqlash, chiqish, qator kesish), vim (i, Esc, :wq, :q!), sudo nano, mousepad.",
  minutes: 45,
  level: 1,
  intro:
    "Serverda grafik oyna yo'q — fayllarni terminalda o'qiysiz va tahrirlaysiz. Bu labda `less`, `nano` va `vim` haqiqiydek **butun terminalni egallaydi**:\n\n" +
    "| Dastur | Chiqish | Saqlash |\n|---|---|---|\n| less | `q` | — (faqat o'qish) |\n| nano | `Ctrl+X` | `Ctrl+O`, keyin Enter |\n| vim | `Esc`, keyin `:q!` | `Esc`, keyin `:wq` |\n\n" +
    "nano'ning pastki qatoridagi `^` belgisi — **Ctrl** tugmasi.",
  shell: () => ({
    host: 'srv-lab',
    fs: {
      home: {
        talaba: {
          'eslatma.txt': "Bugun: loglarni ko'rib chiqish\nErtaga: zaxira nusxa\nHar juma: yangilanishlar\n",
          'sozlama.conf': '# Qaydnoma sozlamalari\nport=8000\ndebug=true\nlog_level=info\n',
          "ro'yxat.txt": "non\nsut\nortiqcha qator\ntuxum\n",
          'vazifa.txt': '1. Loglarni tekshirish\n',
        },
      },
      etc: { motd: file("Xush kelibsiz!\n", 0o644, 'root') },
      var: { log: { 'app.log': file(APP_LOG_TEXT, 0o644, 'root') } },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'cat-n',
      teach: ['cat', 'cat -n'],
      text: "`eslatma.txt` ni qator raqamlari bilan chiqaring.",
      hint: '`cat -n eslatma.txt`',
      solution: ['cat -n eslatma.txt'],
      check: ({ line, output }) => runs(line, 'cat', '-n') && output.includes('     1\t'),
    },
    {
      id: 'head',
      teach: ['head', 'head -n N'],
      text: "`/var/log/app.log` uzun (60 qator). Faqat boshidagi 5 qatorni ko'ring.",
      hint: '`head -n 5 /var/log/app.log` (yoki `head -5 ...`).',
      solution: ['head -n 5 /var/log/app.log'],
      check: ({ line, output }) => runs(line, 'head') && output === APP_LOG.slice(0, 5).join('\n'),
    },
    {
      id: 'tail',
      teach: ['tail', 'tail -n N'],
      text: "Endi oxirgi 3 qatorni — eng yangi yozuvlarni — ko'ring.",
      hint: '`tail -n 3 /var/log/app.log`. Loglarda yangisi pastda, shuning uchun tail ko\'p ishlatiladi.',
      solution: ['tail -n 3 /var/log/app.log'],
      check: ({ line, output }) => runs(line, 'tail') && output === APP_LOG.slice(-3).join('\n'),
    },
    {
      id: 'tail-f',
      teach: ['tail -f'],
      text: "Logni **jonli kuzatish** rejimida oching: haqiqiy serverda yangi qatorlar yozilishi bilan ekranda paydo bo'ladi.",
      hint: '`tail -f /var/log/app.log`. Haqiqiy terminalda Ctrl+C bilan chiqasiz.',
      solution: ['tail -f /var/log/app.log'],
      check: ({ line }) => runs(line, 'tail', '-f') && line.includes('app.log'),
    },
    {
      id: 'less',
      teach: ['less', 'less Space', "less /so'z", 'less q'],
      text: "Logni `less` bilan oching. Bo'sh joy bilan varaqlang, `/ERROR` deb yozib birinchi xatoni toping, `q` bilan chiqing.",
      hint: '`less /var/log/app.log`. Ichida: `Space` — keyingi sahifa, `b` — oldingi, `/ERROR` + Enter — qidirish, `n` — keyingi topilgan, `q` — chiqish.',
      solution: ['less /var/log/app.log'],
      check: ({ line }) => runs(line, 'less') && line.includes('app.log'),
    },
    {
      id: 'error-code',
      text: "Birinchi `ERROR` qatoridagi xato kodini (`E-` bilan boshlanadi) `javob.txt` fayliga yozing.",
      hint: "`echo E-XXXX > javob.txt` — kodni less'da topgansiz (yoki `grep -m 1 ERROR /var/log/app.log`).",
      solution: [`echo ${FIRST_ERROR_CODE} > javob.txt`],
      check: ({ state }) => (fileAt(state, `${HOME}/javob.txt`) ?? '').trim() === FIRST_ERROR_CODE,
    },
    {
      id: 'nano-new',
      teach: ['nano', 'nano Ctrl+O', 'nano Ctrl+X'],
      text: "nano bilan yangi `reja.txt` fayli yarating va unga kamida 3 qator reja yozing. Saqlang (`Ctrl+O`, Enter) va chiqing (`Ctrl+X`).",
      hint: '`nano reja.txt` → yozing → `Ctrl+O` → Enter → `Ctrl+X`. Saqlamay chiqsangiz, nano so\'raydi: Y — saqlash, N — yo\'q.',
      solution: [edit(`${HOME}/reja.txt`, "1. Linux buyruqlari\n2. Tarmoq asoslari\n3. Amaliyot\n"), 'nano reja.txt'],
      check: ({ state, lines: ls }) => (fileAt(state, `${HOME}/reja.txt`) ?? '').split('\n').filter((l) => l.trim()).length >= 3 && ls.some((l) => runs(l, 'nano')),
    },
    {
      id: 'nano-edit',
      text: "`sozlama.conf` dagi `debug=true` ni `debug=false` ga o'zgartiring (nano bilan).",
      hint: '`nano sozlama.conf` → strelkalar bilan qatorga boring → tuzating → `Ctrl+O`, Enter, `Ctrl+X`.',
      solution: [edit(`${HOME}/sozlama.conf`, '# Qaydnoma sozlamalari\nport=8000\ndebug=false\nlog_level=info\n'), 'nano sozlama.conf'],
      check: ({ state, lines: ls }) => {
        const c = fileAt(state, `${HOME}/sozlama.conf`) ?? '';
        return c.includes('debug=false') && !c.includes('debug=true') && c.includes('port=8000') && ls.some((l) => runs(l, 'nano', 'sozlama.conf'));
      },
    },
    {
      id: 'nano-cut',
      teach: ['nano Ctrl+K'],
      text: "`ro'yxat.txt` dagi `ortiqcha qator` ni nano'da `Ctrl+K` bilan kesib tashlang va saqlang.",
      hint: "`nano ro\\'yxat.txt` yoki `nano \"ro'yxat.txt\"` → kursorni o'sha qatorga qo'ying → `Ctrl+K` → `Ctrl+O`, Enter, `Ctrl+X`.",
      solution: [edit(`${HOME}/ro'yxat.txt`, 'non\nsut\ntuxum\n'), `nano "ro'yxat.txt"`],
      check: ({ state }) => {
        const c = fileAt(state, `${HOME}/ro'yxat.txt`) ?? '';
        return !c.includes('ortiqcha') && ['non', 'sut', 'tuxum'].every((w) => c.includes(w));
      },
    },
    {
      id: 'vim-quit',
      teach: ['vim', 'vim Esc', 'vim :q!'],
      text: "Endi mashhur sinov: `eslatma.txt` ni **vim** bilan oching va hech narsani o'zgartirmasdan chiqing.",
      hint: "`vim eslatma.txt` → `Esc` → `:q!` → Enter. Agar tasodifan biror harf bosib qo'ysangiz ham, `:q!` saqlamasdan chiqaradi.",
      solution: ['vim eslatma.txt'],
      check: ({ state, line }) => runs(line, 'vim', 'eslatma.txt') && (fileAt(state, `${HOME}/eslatma.txt`) ?? '').startsWith('Bugun:'),
    },
    {
      id: 'vim-edit',
      teach: ['vim i', 'vim :wq'],
      text: "`vazifa.txt` ni vim bilan oching, oxiriga `2. Bajarildi` qatorini qo'shing va saqlab chiqing.",
      hint: '`vim vazifa.txt` → `G` (oxirgi qator) → `o` (yangi qator ochib yozish rejimi) → matn → `Esc` → `:wq` → Enter.',
      solution: [edit(`${HOME}/vazifa.txt`, '1. Loglarni tekshirish\n2. Bajarildi\n'), 'vim vazifa.txt'],
      check: ({ state, lines: ls }) => (fileAt(state, `${HOME}/vazifa.txt`) ?? '').includes('Bajarildi') && ls.some((l) => runs(l, 'vim', 'vazifa.txt') || runs(l, 'vi', 'vazifa.txt')),
    },
    {
      id: 'sudo-nano',
      text: "Kirishda ko'rsatiladigan xabar `/etc/motd` root'ga tegishli. Uni oddiy `nano` bilan saqlab ko'ring (Permission denied), keyin `sudo nano` bilan matnini `Faqat ruxsat etilgan foydalanuvchilar` ga almashtiring.",
      hint: '`sudo nano /etc/motd` — muharrir root huquqi bilan ochiladi. Tizim fayllarini shunday tahrirlaysiz.',
      solution: [edit('/etc/motd', 'Faqat ruxsat etilgan foydalanuvchilar\n'), 'sudo nano /etc/motd'],
      check: ({ state, lines: ls }) => (fileAt(state, '/etc/motd') ?? '').includes('Faqat ruxsat etilgan foydalanuvchilar') && ls.some((l) => /^sudo\s+(nano|vim|vi)\b/.test(l)),
    },
    {
      id: 'mousepad',
      teach: ['mousepad'],
      text: "Kali ish stolida grafik muharrir ham bor — `mousepad`. Uni terminaldan ochib ko'ring: serverda nima bo'ladi?",
      hint: '`mousepad eslatma.txt` → "cannot open display": serverda grafik ekran yo\'q. Shuning uchun nano va vim muhim.',
      solution: ['mousepad eslatma.txt'],
      check: ({ line, output }) => runs(line, 'mousepad') && output.includes('cannot open display'),
    },
    {
      id: 'challenge-report',
      challenge: true,
      text: "Yakuniy topshiriq: `app.log` dagi **oxirgi** `ERROR` qatorida qaysi foydalanuvchi bor? Uning nomini nano bilan `hisobot.txt` ga yozing.",
      hint: '`grep ERROR /var/log/app.log | tail -n 1` — keyin `nano hisobot.txt`.',
      solution: ['grep ERROR /var/log/app.log | tail -n 1', edit(`${HOME}/hisobot.txt`, `${LAST_ERROR_USER}\n`), 'nano hisobot.txt'],
      check: ({ state, lines: ls }) => (fileAt(state, `${HOME}/hisobot.txt`) ?? '').trim() === LAST_ERROR_USER && ls.some((l) => runs(l, 'nano', 'hisobot.txt') || runs(l, 'vim', 'hisobot.txt')),
    },
  ],
};

/* ── 4. Packages and sudo ──────────────────────────────────────────────── */

export const lxPackages: Lab = {
  id: 'lx04-paketlar-sudo',
  title: '4-dars: paketlar va sudo',
  summary: "sudo va sudo -l, apt update/upgrade/list/search/show/install/remove, apt-get, omborlar (sources.list), dpkg -i/-l/-s/-L bilan mahalliy .deb.",
  minutes: 35,
  level: 1,
  intro:
    "Linux'da dasturlar **paket** bo'lib keladi va **omborlardan** (repository) o'rnatiladi — telefoningizdagi do'kon kabi, faqat terminalda. Debian/Ubuntu/Kali'da bu `apt`.\n\n" +
    "Tizimni o'zgartiradigan buyruqlar root huquqini talab qiladi. `sudo` buyruqni bir martalik root huquqi bilan bajaradi (parolingizni so'raydi — simulyatorda so'ralmaydi) va har chaqiruv `/var/log/auth.log` ga yoziladi.",
  shell: () => ({
    host: 'srv-lab',
    sysinfo: { packages: ['bash', 'coreutils', 'curl', 'grep', 'openssh-server', 'procps', 'python3', 'sudo', 'tar', 'vim-tiny', 'telnetd', 'sl'] },
    fs: {
      home: { talaba: { yuklamalar: { 'qaydnoma-agent_1.2.0_amd64.deb': file('!<arch>\ndebian-binary\n', 0o644) } } },
      etc: {
        apt: {
          'sources.list': 'deb http://deb.debian.org/debian bookworm main\ndeb http://security.debian.org/debian-security bookworm-security main\ndeb http://deb.debian.org/debian bookworm-updates main\n',
          'sources.list.d': {},
        },
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'apt-update-denied',
      teach: ['apt', 'apt update'],
      text: "Paketlar ro'yxatini yangilang: `apt update`. Oddiy foydalanuvchi sifatida nima bo'ladi?",
      hint: '`apt update` → "are you root?": ombor ro\'yxatlari tizim fayllari, ularni faqat root yangilaydi.',
      solution: ['apt update'],
      check: ({ line, output }) => /^apt\s+update/.test(line) && output.includes('are you root'),
    },
    {
      id: 'sudo-update',
      teach: ['sudo'],
      text: 'Endi o\'sha buyruqni `sudo` bilan bajaring.',
      hint: '`sudo apt update` — omborlardan eng yangi paketlar ro\'yxati yuklanadi (paketlarning o\'zi emas).',
      solution: ['sudo apt update'],
      check: ({ line, output }) => /^sudo\s+apt\s+update/.test(line) && output.includes('Reading package lists'),
    },
    {
      id: 'sources',
      text: "`apt` paketlarni qayerdan oladi? Omborlar ro'yxatini o'qing.",
      hint: '`cat /etc/apt/sources.list` — har qator: `deb URL DISTRIBUTIV BO\'LIM`. Qo\'shimcha omborlar `/etc/apt/sources.list.d/` da.',
      solution: ['cat /etc/apt/sources.list'],
      check: ({ output }) => output.includes('deb http://security.debian.org'),
    },
    {
      id: 'upgradable',
      teach: ['apt list --upgradable'],
      text: "Qaysi paketlarning yangi versiyasi chiqqanini ko'ring.",
      hint: '`apt list --upgradable` — xavfsizlik yangilanishlari (`-security`) birinchi navbatda o\'rnatiladi.',
      solution: ['apt list --upgradable'],
      check: ({ output }) => output.includes('[upgradable]'),
    },
    {
      id: 'upgrade',
      teach: ['apt upgrade'],
      text: "Hammasini yangilang (`-y` — \"ha\" deb so'ramasdan).",
      hint: '`sudo apt upgrade -y`. update — ro\'yxat, upgrade — paketlarning o\'zi.',
      solution: ['sudo apt upgrade -y'],
      check: ({ line, output }) => /^sudo\s+apt\s+upgrade/.test(line) && output.includes('upgraded'),
    },
    {
      id: 'search',
      teach: ["apt search SO'Z"],
      text: "Tarmoqni skanerlash dasturi kerak, lekin nomini bilmaysiz. Omborda `network mapper` tavsifi bo'yicha qidiring.",
      hint: '`apt search mapper` — nom va tavsif bo\'yicha qidiradi.',
      solution: ['apt search mapper'],
      check: ({ line, output }) => /^apt\s+search/.test(line) && output.includes('nmap/'),
    },
    {
      id: 'show',
      teach: ['apt show PAKET'],
      text: "Topilgan paket haqida batafsil ma'lumot oling: versiya, holat, tavsif.",
      hint: '`apt show nmap`',
      solution: ['apt show nmap'],
      check: ({ output }) => output.includes('Package: nmap') && output.includes('not installed'),
    },
    {
      id: 'install',
      teach: ['apt install PAKET'],
      text: "`nmap` ni o'rnating.",
      hint: '`sudo apt install nmap`',
      solution: ['sudo apt install nmap'],
      check: ({ state }) => state.packages.has('nmap'),
    },
    {
      id: 'apt-get',
      text: "Eski skriptlarda `apt-get` uchraydi — u ham ishlaydi. U bilan `htop` ni o'rnating.",
      hint: '`sudo apt-get install -y htop`. `apt` — odamlar uchun qulayroq chiqish, `apt-get` — skriptlar uchun barqaror.',
      solution: ['sudo apt-get install -y htop'],
      check: ({ state, lines: ls }) => state.packages.has('htop') && ls.some((l) => l.includes('apt-get')),
    },
    {
      id: 'installed',
      teach: ['apt list --installed'],
      text: "O'rnatilgan paketlar ro'yxatini ko'ring. Serverda nima ortiqcha turibdi?",
      hint: '`apt list --installed` — `telnetd` (parolni shifrlamay uzatadigan eski server) va `sl` (hazil dastur) ga e\'tibor bering.',
      solution: ['apt list --installed'],
      check: ({ output }) => output.includes('telnetd/') && output.includes('[installed]'),
    },
    {
      id: 'remove',
      teach: ['apt remove PAKET'],
      text: "Hazil paketi `sl` ni olib tashlang.",
      hint: '`sudo apt remove sl`. `purge` sozlama fayllarini ham o\'chiradi.',
      solution: ['sudo apt remove sl'],
      check: ({ state }) => !state.packages.has('sl'),
    },
    {
      id: 'dpkg-i',
      teach: ['dpkg', 'dpkg -i'],
      text: "Yetkazib beruvchi `qaydnoma-agent` ni ombordan emas, `.deb` fayl qilib berdi (`~/yuklamalar`). Uni `dpkg` bilan o'rnating.",
      hint: '`sudo dpkg -i ~/yuklamalar/qaydnoma-agent_1.2.0_amd64.deb`. Ombordan tashqaridagi paket — ishonchli manbadanmi, tekshiring!',
      solution: ['sudo dpkg -i ~/yuklamalar/qaydnoma-agent_1.2.0_amd64.deb'],
      check: ({ state }) => state.packages.has('qaydnoma-agent'),
    },
    {
      id: 'dpkg-l',
      teach: ['dpkg -l', 'dpkg -s'],
      text: "`dpkg` bilan paket holatini tekshiring: `qaydnoma-agent` o'rnatilganmi?",
      hint: '`dpkg -s qaydnoma-agent` → "Status: install ok installed". Hamma paketlar: `dpkg -l`.',
      solution: ['dpkg -s qaydnoma-agent'],
      check: ({ output }) => output.includes('Package: qaydnoma-agent') && output.includes('install ok installed'),
    },
    {
      id: 'dpkg-L',
      teach: ['dpkg -L'],
      text: "Bu paket diskka qaysi fayllarni qo'ydi?",
      hint: '`dpkg -L qaydnoma-agent` — notanish paketni tekshirishda foydali.',
      solution: ['dpkg -L qaydnoma-agent'],
      check: ({ line, output }) => runs(line, 'dpkg', '-L') && output.includes('/usr/bin/qaydnoma-agent'),
    },
    {
      id: 'sudo-l',
      teach: ['sudo -l'],
      text: "Sizga sudo bilan nimalar ruxsat etilgan? (Pentestda serverga kirgach birinchi tekshiriladigan narsalardan biri.)",
      hint: '`sudo -l` → `(ALL : ALL) ALL` — istalgan buyruq. Haqiqiy serverlarda bu ro\'yxat cheklangan bo\'lishi kerak.',
      solution: ['sudo -l'],
      check: ({ line, output }) => /^sudo\s+-l/.test(line) && output.includes('(ALL : ALL) ALL'),
    },
    {
      id: 'challenge-telnet',
      challenge: true,
      text: "Yakuniy topshiriq: serverda parollarni ochiq matnda uzatadigan eski masofaviy kirish serveri o'rnatilgan. Uni olib tashlang va o'rniga xavfsiz alternativasi o'rnatilganini `dpkg` bilan tasdiqlang.",
      hint: '`sudo apt remove telnetd`, keyin `dpkg -s openssh-server`.',
      solution: ['sudo apt remove telnetd', 'dpkg -s openssh-server'],
      check: ({ state, output }) => !state.packages.has('telnetd') && output.includes('Package: openssh-server'),
    },
  ],
};

/* ── 5. Redirection and pipes ──────────────────────────────────────────── */

const AUTH5 = [
  'Nov 18 09:58:02 srv-lab sshd[1311]: Failed password for root from 203.0.113.45 port 50122 ssh2',
  'Nov 18 09:58:05 srv-lab sshd[1311]: Failed password for root from 203.0.113.45 port 50124 ssh2',
  'Nov 18 09:59:11 srv-lab sshd[1320]: Failed password for invalid user admin from 198.51.100.23 port 41002 ssh2',
  'Nov 18 10:01:17 srv-lab sshd[1402]: Accepted publickey for talaba from 10.10.20.31 port 52211 ssh2',
  'Nov 18 10:03:40 srv-lab sshd[1415]: Failed password for root from 203.0.113.45 port 50190 ssh2',
  'Nov 18 10:05:02 srv-lab sshd[1431]: Failed password for invalid user test from 198.51.100.77 port 39911 ssh2',
  'Nov 18 10:07:15 srv-lab sshd[1440]: Accepted password for malika from 10.10.20.44 port 50001 ssh2',
  'Nov 18 10:09:30 srv-lab sshd[1452]: Failed password for invalid user oracle from 198.51.100.23 port 41100 ssh2',
];
const FAILED5 = AUTH5.filter((l) => l.includes('Failed'));
const FAILED_IPS5 = [...new Set(FAILED5.map((l) => / from (\S+) /.exec(l)![1]!))].sort();
const SERVERS5 = ['web01', 'web02', 'db01', 'mail01', 'backup01'];

export const lxRedirect: Lab = {
  id: 'lx05-yonaltirish',
  title: "5-dars: yo'naltirish va pipe",
  summary: "stdin, stdout, stderr; > va >>, 2>, /dev/null, 2>&1, < , | pipe, tee va tee -a, sudo bilan faylga yozish tuzog'i.",
  minutes: 40,
  level: 1,
  intro:
    "Har bir dasturda uchta oqim bor:\n\n" +
    "```\n          ┌─────────┐ 1 stdout (natija) ──▶ ekran yoki > fayl\nstdin 0 ─▶│ dastur  │\n(klaviatura yoki < fayl) └─────────┘ 2 stderr (xatolar) ──▶ ekran yoki 2> fayl\n```\n\n" +
    "`|` (pipe) bir dasturning stdout'ini keyingisining stdin'iga ulaydi. Shu tufayli kichik buyruqlardan katta tahlil yig'iladi.",
  shell: () => ({
    host: 'srv-lab',
    fs: {
      home: { talaba: { 'serverlar.txt': SERVERS5.join('\n') + '\n' } },
      etc: {
        passwd: 'root:x:0:0:root:/root:/bin/bash\ntalaba:x:1000:1000::/home/talaba:/bin/bash\n',
        'ssh': { 'sshd_config': 'PermitRootLogin no\n', 'ssh_config': 'Host *\n' },
        'host.conf': 'multi on\n',
        'resolv.conf': 'nameserver 10.10.10.1\n',
        ssl: { private: dir({ 'srv.key': file('-----BEGIN PRIVATE KEY-----\n', 0o600, 'root') }, 0o700, 'root'), 'openssl.cnf': '[ req ]\n' },
        motd: file('Xush kelibsiz!\n', 0o644, 'root'),
        sudoers: file('root ALL=(ALL:ALL) ALL\n', 0o440, 'root'),
        'sudoers.d': dir({ 'ops.conf': file('%ops ALL=(ALL) NOPASSWD: /usr/bin/systemctl\n', 0o440, 'root') }, 0o750, 'root'),
      },
      var: { log: { 'auth.log': file(AUTH5.join('\n') + '\n', 0o644, 'root') } },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'two-streams',
      text: "Bitta buyruqda ham natija, ham xato oling: `ls /etc/passwd /yoq` — biri bor, biri yo'q.",
      hint: "Ekranda ikkalasi aralash chiqadi: `/etc/passwd` — stdout, `No such file or directory` — stderr. Ular alohida oqimlar ekanini keyingi topshiriqlar ko'rsatadi.",
      solution: ['ls /etc/passwd /yoq'],
      check: ({ line, output }) => runs(line, 'ls') && output.includes('/etc/passwd') && output.includes('No such file or directory'),
    },
    {
      id: 'gt',
      text: "`echo` natijasini ekranga emas, `hisobot.txt` fayliga yozing (bir qator matn).",
      hint: "`echo 'Server tekshiruvi' > hisobot.txt`. `>` faylni yaratadi yoki **ustidan yozadi** — eski matn yo'qoladi!",
      solution: ["echo 'Server tekshiruvi' > hisobot.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/hisobot.txt`) ?? '').filter(Boolean).length === 1,
    },
    {
      id: 'gtgt',
      text: "Faylning oxiriga ikkinchi qator qo'shing — birinchisi o'chib ketmasin.",
      hint: "`echo 'Holat: yaxshi' >> hisobot.txt` — `>>` qo'shib yozadi.",
      solution: ["echo 'Holat: yaxshi' >> hisobot.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/hisobot.txt`) ?? '').filter(Boolean).length === 2,
    },
    {
      id: 'stderr-file',
      text: "1-topshiriqdagi buyruqni qayta bajaring, lekin xatolarni `xatolar.txt` ga yo'naltiring — ekranda faqat natija qolsin.",
      hint: '`ls /etc/passwd /yoq 2> xatolar.txt` — `2` stderr raqami.',
      solution: ['ls /etc/passwd /yoq 2> xatolar.txt'],
      check: ({ state, output }) => (fileAt(state, `${HOME}/xatolar.txt`) ?? '').includes('No such file') && !output.includes('No such file'),
    },
    {
      id: 'dev-null',
      text: "`/etc` dan barcha `.conf` fayllarni toping. Ruxsat yo'q kataloglar \"Permission denied\" bilan ekranni to'ldiradi — xatolarni `/dev/null` ga (\"qora tuynuk\") yuboring.",
      hint: "`find /etc -name '*.conf' 2>/dev/null` — /dev/null ga yozilgan hamma narsa yo'qoladi.",
      solution: ["find /etc -name '*.conf' 2>/dev/null"],
      check: ({ line, output }) => runs(line, 'find') && /2>\s*\/dev\/null/.test(line) && output.includes('host.conf') && !output.includes('Permission denied'),
    },
    {
      id: 'both',
      text: "Endi natija **va** xatolarni bitta `hammasi.txt` fayliga yozing.",
      hint: "`find /etc -name '*.conf' > hammasi.txt 2>&1` — avval stdout faylga, keyin `2>&1`: stderr ham stdout ketgan joyga. Tartib muhim!",
      solution: ["find /etc -name '*.conf' > hammasi.txt 2>&1"],
      check: ({ state }) => {
        const c = fileAt(state, `${HOME}/hammasi.txt`) ?? '';
        return c.includes('host.conf') && c.includes('Permission denied');
      },
    },
    {
      id: 'stdin',
      text: "`serverlar.txt` da nechta server bor? `wc -l` ga faylni **stdin orqali** bering — natijada fayl nomi chiqmasin, faqat son.",
      hint: "`wc -l < serverlar.txt`. Taqqoslang: `wc -l serverlar.txt` nomini ham chiqaradi.",
      solution: ['wc -l < serverlar.txt'],
      check: ({ line, output }) => line.includes('<') && output.trim() === String(SERVERS5.length),
    },
    {
      id: 'pipe',
      text: "`auth.log` dagi muvaffaqiyatsiz kirishlarni (`Failed`) sanang — uchta buyruqni pipe bilan ulang.",
      hint: '`cat /var/log/auth.log | grep Failed | wc -l`',
      solution: ['cat /var/log/auth.log | grep Failed | wc -l'],
      check: ({ line, output }) => line.includes('|') && output.trim() === String(FAILED5.length),
    },
    {
      id: 'tee',
      teach: ['tee'],
      text: "Muvaffaqiyatsiz kirish qatorlarini **ham ekranda ko'ring, ham** `urinishlar.txt` ga saqlang.",
      hint: '`grep Failed /var/log/auth.log | tee urinishlar.txt` — tee "T" shaklidagi quvur: oqimni ikkiga ajratadi.',
      solution: ['grep Failed /var/log/auth.log | tee urinishlar.txt'],
      check: ({ state, output }) => lines(fileAt(state, `${HOME}/urinishlar.txt`) ?? '').length === FAILED5.length && output.includes('Failed'),
    },
    {
      id: 'tee-a',
      teach: ['tee -a'],
      text: "Muvaffaqiyatli kirishlarni (`Accepted`) ham o'sha faylga **qo'shib** yozing.",
      hint: '`grep Accepted /var/log/auth.log | tee -a urinishlar.txt` — `-a` bo\'lmasa, tee faylni qaytadan yozadi.',
      solution: ['grep Accepted /var/log/auth.log | tee -a urinishlar.txt'],
      check: ({ state }) => {
        const c = fileAt(state, `${HOME}/urinishlar.txt`) ?? '';
        return c.includes('Failed') && c.includes('Accepted') && lines(c).length === AUTH5.length;
      },
    },
    {
      id: 'sudo-trap',
      text: "Tuzoq: `/etc/motd` ga `sudo echo 'Texnik ishlar' > /etc/motd` bilan yozib ko'ring.",
      hint: "Permission denied — chunki `>` ni sudo emas, **sizning** shell'ingiz ochadi. sudo faqat echo'ga tegishli.",
      solution: ["sudo echo 'Texnik ishlar' > /etc/motd"],
      check: ({ line, output }) => /^sudo\s+echo/.test(line) && output.includes('Permission denied'),
    },
    {
      id: 'sudo-tee',
      text: "To'g'ri usul: matnni `sudo tee` ga pipe qiling.",
      hint: "`echo 'Texnik ishlar' | sudo tee /etc/motd` — faylni root huquqli tee ochadi. Qo'shish uchun: `sudo tee -a`.",
      solution: ["echo 'Texnik ishlar' | sudo tee /etc/motd"],
      check: ({ state, line }) => line.includes('sudo tee') && (fileAt(state, '/etc/motd') ?? '').includes('Texnik ishlar'),
    },
    {
      id: 'challenge-ips',
      challenge: true,
      text: "Yakuniy topshiriq: muvaffaqiyatsiz urinishlar qilgan **takrorlanmas** IP manzillarni alifbo tartibida `ip-royxat.txt` ga yozing. Ekranga hech narsa chiqmasin.",
      hint: "`grep Failed /var/log/auth.log | grep -oE '[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+' | sort -u > ip-royxat.txt`",
      solution: ["grep Failed /var/log/auth.log | grep -oE '[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+' | sort -u > ip-royxat.txt"],
      check: ({ state, output }) => output === '' && lines(fileAt(state, `${HOME}/ip-royxat.txt`) ?? '').join(',') === FAILED_IPS5.join(','),
    },
  ],
};

/* ── 6. Text processing ────────────────────────────────────────────────── */

const ACCESS6_SPEC: [string, string, string, number, number][] = [
  ['203.0.113.45', 'GET', '/', 200, 5120],
  ['198.51.100.23', 'GET', '/login', 200, 2048],
  ['203.0.113.45', 'GET', '/admin', 403, 312],
  ['203.0.113.45', 'GET', '/.env', 404, 153],
  ['10.10.20.31', 'POST', '/api/notes', 201, 88],
  ['203.0.113.45', 'GET', '/wp-login.php', 404, 153],
  ['198.51.100.23', 'POST', '/login', 401, 96],
  ['203.0.113.45', 'GET', '/backup.zip', 404, 153],
  ['10.10.20.44', 'GET', '/notes/12', 200, 1440],
  ['198.51.100.23', 'POST', '/login', 401, 96],
  ['203.0.113.45', 'GET', '/admin/config', 403, 312],
  ['10.10.20.31', 'GET', '/notes', 200, 3072],
  ['198.51.100.77', 'GET', '/robots.txt', 200, 64],
  ['203.0.113.45', 'GET', '/phpmyadmin', 404, 153],
  ['198.51.100.23', 'POST', '/login', 200, 512],
  ['10.10.20.44', 'DELETE', '/api/notes/7', 204, 0],
];
const ACCESS6 = ACCESS6_SPEC.map(([ip, m, path, st, size], i) => `${ip} - - [18/Nov/2026:10:${String(10 + i).padStart(2, '0')}:00 +0000] "${m} ${path} HTTP/1.1" ${st} ${size} "-" "Mozilla/5.0"`);
const COUNT_404 = ACCESS6_SPEC.filter((r) => r[3] === 404).length;
const IPS6 = ACCESS6_SPEC.map((r) => r[0]);
const UNIQUE_IPS6 = new Set(IPS6).size;
const TOP_IP6 = [...new Set(IPS6)].map((ip) => [ip, IPS6.filter((x) => x === ip).length] as const).sort((a, b) => b[1] - a[1])[0]!;
const FIRST_ADMIN_LINE = ACCESS6.findIndex((l) => l.includes('/admin')) + 1;
const CLIENT_ERRORS6 = ACCESS6_SPEC.filter((r) => [401, 403, 404].includes(r[3])).length;
const APP6 = ['[2026-11-18 10:00] INFO server started', '[2026-11-18 10:02] Error: disk 91% full', '[2026-11-18 10:03] INFO request ok', '[2026-11-18 10:04] ERROR db timeout', '[2026-11-18 10:05] error: cache miss storm', '[2026-11-18 10:06] INFO request ok'];
const ERRORS_I6 = APP6.filter((l) => /error/i.test(l)).length;
const CONF6 = ['# Qaydnoma sozlamasi', '', 'port=8000', '# eski: port=80', 'debug=true', 'secret_key=lab-soxta-kalit', ''];
const CONF6_ACTIVE = CONF6.filter((l) => l && !l.startsWith('#'));
const SUBS6 = ['www.qaydnoma.example.com', 'API.qaydnoma.example.com', 'mail.example.org', 'api.qaydnoma.example.com', 'dev.qaydnoma.example.com', 'WWW.qaydnoma.example.com', 'cdn.example.net', 'staging.qaydnoma.example.com'];
const SUBS6_CLEAN = [...new Set(SUBS6.map((s) => s.toLowerCase()).filter((s) => s.endsWith('.qaydnoma.example.com')))].sort();
const PASSWD6 = ['root:x:0:0:root:/root:/bin/bash', 'daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin', 'www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin', 'talaba:x:1000:1000:Talaba:/home/talaba:/bin/bash', 'malika:x:1001:1001:Malika:/home/malika:/bin/bash', 'backup:x:34:34:backup:/var/backups:/usr/sbin/nologin', 'jasur:x:1002:1002:Jasur:/home/jasur:/bin/zsh'];
const HUMANS6 = PASSWD6.map((l) => l.split(':')).filter((f) => Number(f[2]) >= 1000).map((f) => f[0]!);

export const lxText: Lab = {
  id: 'lx06-matn',
  title: '6-dars: matnni qayta ishlash',
  summary: "grep -i -v -n -r -c -E -o, wc, sort, uniq -c, cut, tr, sed (va sed -i), awk — va ularni birlashtirib recon/log tahlil naqshlari.",
  minutes: 50,
  level: 2,
  intro:
    "Xavfsizlik ishining katta qismi — matn: loglar, skaner natijalari, konfiguratsiyalar. Bu labda Qaydnoma veb-serverining logi (`access.log`) va recon natijalari bilan ishlaysiz.\n\n" +
    "```\n203.0.113.45 - - [18/Nov/2026:10:10:00 +0000] \"GET / HTTP/1.1\" 200 5120 \"-\" \"Mozilla/5.0\"\n└── $1 IP ──┘          └── $4 vaqt ──┘          $6  $7 yo'l    $9 kod $10 bayt\n```\n\n" +
    "Ustun raqamlari — `awk` va `cut` uchun (bo'sh joy bilan ajratilgan).",
  shell: () => ({
    host: 'srv-lab',
    fs: {
      home: {
        talaba: {
          'access.log': ACCESS6.join('\n') + '\n',
          'app.log': APP6.join('\n') + '\n',
          'sozlama.conf': CONF6.join('\n'),
          'subdomenlar.txt': SUBS6.join('\n') + '\n',
          'havolalar.txt': 'http://qaydnoma.example.com/login\nhttp://qaydnoma.example.com/api\nhttp://cdn.example.net/app.js\n',
          'ism.txt': 'qaydnoma xavfsizlik jamoasi\n',
          loyiha: {
            'app.py': 'from flask import Flask\napp = Flask(__name__)\n',
            sozlamalar: { 'db.py': "DB_USER = 'qaydnoma'\nDB_PASSWORD = 'lab-soxta-parol'\n" },
            'README.md': '# Qaydnoma\n',
          },
        },
      },
      etc: { passwd: PASSWD6.join('\n') + '\n' },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'grep-i',
      teach: ['grep', 'grep -i'],
      text: "`app.log` da xatolar `Error`, `ERROR` va `error` deb har xil yozilgan. Hammasini bitta qidiruv bilan toping.",
      hint: '`grep -i error app.log` — `-i` katta-kichik harfni farqlamaydi.',
      solution: ['grep -i error app.log'],
      check: ({ line, output }) => runs(line, 'grep', '-i') && lines(output).length === ERRORS_I6,
    },
    {
      id: 'grep-c',
      teach: ['grep -c'],
      text: "`access.log` da nechta so'rov 404 (topilmadi) bilan tugagan? Qatorlarni chiqarmasdan, faqat sonini oling.",
      hint: "`grep -c '\" 404 ' access.log` — qo'shtirnoq va bo'sh joy 404 ni bayt yoki vaqt ichidagi 404 dan ajratadi. Yoki `grep -c ' 404 ' access.log`.",
      solution: ["grep -c ' 404 ' access.log"],
      check: ({ line, output }) => runs(line, 'grep', '-c') && output.trim() === String(COUNT_404),
    },
    {
      id: 'grep-n',
      teach: ['grep -n'],
      text: "`/admin` sahifasiga birinchi urinish logning nechanchi qatorida?",
      hint: '`grep -n /admin access.log` — har natija oldida `qator:` turadi.',
      solution: ['grep -n /admin access.log'],
      check: ({ line, output }) => runs(line, 'grep', '-n') && output.startsWith(`${FIRST_ADMIN_LINE}:`),
    },
    {
      id: 'grep-v',
      teach: ['grep -v'],
      text: "`sozlama.conf` dan izohlarni (`#` bilan boshlanadigan qatorlar) olib tashlab, qolganini ko'ring.",
      hint: "`grep -v '^#' sozlama.conf` — `-v` teskari: mos **kelmaganlarni** chiqaradi; `^` — qator boshi. Bo'sh qatorlarni ham olib tashlash: `| grep -v '^$'`.",
      solution: ["grep -v '^#' sozlama.conf | grep -v '^$'"],
      check: ({ line, output }) => runs(line, 'grep', '-v') && lines(output).join('|') === CONF6_ACTIVE.join('|'),
    },
    {
      id: 'grep-r',
      teach: ['grep -r'],
      text: "`loyiha` katalogining ichida (barcha ichki kataloglarda) parol yozilgan faylni toping.",
      hint: '`grep -ri password loyiha` — `-r` katalogni rekursiv qidiradi, natijada fayl yo\'li ham chiqadi.',
      solution: ['grep -ri password loyiha'],
      check: ({ line, output }) => runs(line, 'grep', '-r') && output.includes('loyiha/sozlamalar/db.py'),
    },
    {
      id: 'grep-E',
      teach: ['grep -E'],
      text: "Kirish bilan bog'liq xatolarni sanang: 401, 403 yoki 404 kodli so'rovlar nechta?",
      hint: "`grep -cE ' (401|403|404) ' access.log` — `-E` kengaytirilgan regex: `|` — \"yoki\".",
      solution: ["grep -cE ' (401|403|404) ' access.log"],
      check: ({ line, output }) => runs(line, 'grep', '-E') && output.trim() === String(CLIENT_ERRORS6),
    },
    {
      id: 'wc',
      teach: ['wc', 'wc -l'],
      text: "Logda jami nechta so'rov (qator) bor?",
      hint: '`wc -l access.log`',
      solution: ['wc -l access.log'],
      check: ({ line, output }) => runs(line, 'wc', '-l') && output.trim().startsWith(String(ACCESS6.length)),
    },
    {
      id: 'cut',
      teach: ['cut', 'cut -d BELGI', 'cut -f N'],
      text: "Faqat IP manzillar ustunini ajratib oling.",
      hint: "`cut -d ' ' -f1 access.log` — `-d` ajratuvchi (bo'sh joy), `-f1` birinchi ustun.",
      solution: ["cut -d ' ' -f1 access.log"],
      check: ({ line, output }) => runs(line, 'cut') && lines(output).join(',') === IPS6.join(','),
    },
    {
      id: 'sort-u',
      teach: ['sort', 'sort -u'],
      text: "Saytga nechta **turli** IP manzil murojaat qilgan?",
      hint: "`cut -d ' ' -f1 access.log | sort -u | wc -l` — `sort -u` takrorlarni olib tashlaydi.",
      solution: ["cut -d ' ' -f1 access.log | sort -u | wc -l"],
      check: ({ line, output }) => line.includes('sort') && output.trim() === String(UNIQUE_IPS6),
    },
    {
      id: 'uniq-c',
      teach: ['uniq', 'uniq -c', 'sort -n', 'sort -r'],
      text: "Eng faol IP qaysi va u nechta so'rov yuborgan? Har IP uchun sonini hisoblab, kamayish tartibida saralang.",
      hint: "`cut -d ' ' -f1 access.log | sort | uniq -c | sort -rn` — uniq faqat **yonma-yon** takrorlarni sanaydi, shuning uchun avval sort.",
      solution: ["cut -d ' ' -f1 access.log | sort | uniq -c | sort -rn"],
      check: ({ line, output }) => line.includes('uniq -c') && new RegExp(`^\\s*${TOP_IP6[1]} ${TOP_IP6[0].replace(/\./g, '\\.')}`).test(output),
    },
    {
      id: 'grep-o',
      teach: ['grep -o'],
      text: "Hujumchi `203.0.113.45` qaysi yo'llarni so'raganini (faqat yo'llarni) chiqaring.",
      hint: "`grep 203.0.113.45 access.log | grep -oE '(GET|POST) [^ ]+'` — `-o` butun qatorni emas, faqat mos kelgan qismini chiqaradi.",
      solution: ["grep 203.0.113.45 access.log | grep -oE '(GET|POST) [^ ]+'"],
      check: ({ line, output }) => runs(line, 'grep') && line.includes('-o') && output.includes('GET /.env') && !output.includes('Mozilla'),
    },
    {
      id: 'awk',
      teach: ['awk', 'awk {print $N}'],
      text: "`awk` bilan har so'rovning IP manzili va javob kodini (1- va 9-ustun) chiqaring.",
      hint: "`awk '{print $1, $9}' access.log`",
      solution: ["awk '{print $1, $9}' access.log"],
      check: ({ line, output }) => runs(line, 'awk') && lines(output)[0] === `${ACCESS6_SPEC[0]![0]} ${ACCESS6_SPEC[0]![3]}`,
    },
    {
      id: 'awk-F',
      teach: ['awk -F BELGI', 'awk SHART'],
      text: "`/etc/passwd` dan haqiqiy odamlarning (UID ≥ 1000) foydalanuvchi nomlarini chiqaring.",
      hint: "`awk -F: '$3 >= 1000 {print $1}' /etc/passwd` — `-F:` ajratuvchi `:`, `$3` — UID.",
      solution: ["awk -F: '$3 >= 1000 {print $1}' /etc/passwd"],
      check: ({ line, output }) => runs(line, 'awk') && lines(output).join(',') === HUMANS6.join(','),
    },
    {
      id: 'tr',
      teach: ['tr', 'tr a-z A-Z'],
      text: "`ism.txt` dagi matnni katta harflarga o'tkazing.",
      hint: '`cat ism.txt | tr a-z A-Z` (yoki `tr a-z A-Z < ism.txt`).',
      solution: ['tr a-z A-Z < ism.txt'],
      check: ({ line, output }) => line.includes('tr') && output.trim() === 'QAYDNOMA XAVFSIZLIK JAMOASI',
    },
    {
      id: 'sed',
      teach: ['sed', 'sed s/a/b/g'],
      text: "`havolalar.txt` dagi barcha `http://` larni `https://` ga almashtirib chiqaring (faylning o'zi o'zgarmasin).",
      hint: "`sed 's|http://|https://|g' havolalar.txt` — `/` o'rniga `|` ajratuvchi: yo'llardagi `/` xalaqit bermaydi.",
      solution: ["sed 's|http://|https://|g' havolalar.txt"],
      check: ({ state, line, output }) => runs(line, 'sed') && !output.includes('http://') && output.includes('https://cdn.example.net') && (fileAt(state, `${HOME}/havolalar.txt`) ?? '').includes('http://'),
    },
    {
      id: 'sed-i',
      teach: ['sed -i'],
      text: "Endi `sozlama.conf` ning **o'zida** `debug=true` ni `debug=false` ga almashtiring.",
      hint: "`sed -i 's/debug=true/debug=false/' sozlama.conf` — `-i` faylni joyida o'zgartiradi (ehtiyot bo'ling).",
      solution: ["sed -i 's/debug=true/debug=false/' sozlama.conf"],
      check: ({ state }) => {
        const c = fileAt(state, `${HOME}/sozlama.conf`) ?? '';
        return c.includes('debug=false') && !c.includes('debug=true');
      },
    },
    {
      id: 'challenge-subs',
      challenge: true,
      text: "Yakuniy topshiriq (recon naqshi): `subdomenlar.txt` da turli manbalardan yig'ilgan nomlar bor — katta-kichik harf aralash, takrorlar va boshqa domenlar ham. Faqat `qaydnoma.example.com` subdomenlarini kichik harfda, takrorlarsiz, alifbo tartibida `toza.txt` ga yozing.",
      hint: "`tr A-Z a-z < subdomenlar.txt | grep '\\.qaydnoma\\.example\\.com$' | sort -u > toza.txt`",
      solution: ["tr A-Z a-z < subdomenlar.txt | grep '\\.qaydnoma\\.example\\.com$' | sort -u > toza.txt"],
      check: ({ state }) => lines(fileAt(state, `${HOME}/toza.txt`) ?? '').join(',') === SUBS6_CLEAN.join(','),
    },
  ],
};

