import { dir } from '../../engine/terminal/fs';
import type { NetHost } from '../../engine/terminal/net';
import type { Lab } from '../types';
import { fileAt } from './helpers';
import { HOME } from './linuxPlanA';

/*
 * Module 1's closing practice in the course plan ("full recon machines"): two lab machines, scanned and enumerated end
 * to end with few hints, and a recon card per machine with the plan's five headings — open ports, service/version,
 * directories found, attack surface, next-step plan. Recon only: the vulnerability script result is a detection, and
 * the card's next step is verification and reporting, as on the legal platforms the lesson links.
 */

const NET = '10.10.50.0/24';
const M1 = '10.10.50.11';
const M2 = '10.10.50.12';
const M1_PORTS = [21, 22, 139, 445, 3128, 3333];
const WEB_PORT = 3333;
const WEB_SERVER = 'Apache httpd 2.4.52';
const HIDDEN_DIR = 'internal';
const SHARE = 'Ommaviy';
const SMB_CVE = 'CVE-2017-0143';

const COMMON = ['admin', 'backup', 'css', 'images', HIDDEN_DIR, 'js', 'login', 'uploads', '.git', 'robots.txt', 'server-status'];

const HOSTS: NetHost[] = [
  {
    ip: M1,
    names: ['mashina-1.lab'],
    ports: { 21: 'vsftpd 3.0.5', 22: 'OpenSSH 8.9p1 Ubuntu 3ubuntu0.10', 139: 'Samba smbd 4.15.13-Ubuntu', 445: 'Samba smbd 4.15.13-Ubuntu', 3128: 'Squid http proxy 5.9', [WEB_PORT]: `${WEB_SERVER} (Ubuntu)` },
    os: 'Linux 5.4 - 5.15',
    ftp: { anonymous: false, files: {} },
    smb: { nullSession: false, signing: 'enabled but not required', shares: [{ name: 'IPC$', type: 'IPC', comment: 'IPC Service (mashina-1 server)' }] },
    web: {
      '/': '<html><head><title>Vuln University</title></head><body><h1>Talabalar portali</h1><a href="/images/">Galereya</a></body></html>',
      '/images': '<html><head><title>Index of /images</title></head><body><h1>Index of /images</h1></body></html>',
      '/css': '<html><head><title>Index of /css</title></head></html>',
      '/js': '<html><head><title>Index of /js</title></head></html>',
      [`/${HIDDEN_DIR}`]: '<html><head><title>Ichki</title></head><body><form action="index.php" method="post" enctype="multipart/form-data"><input type="file" name="file"><input type="submit" value="Yuklash"></form></body></html>',
    },
    nse: {
      '22/ssh-hostkey': '256 5e:3a:91:0c:27:fd:1b:44:6a:7e:22:b9:0f:3d:aa:11 (ECDSA)\n256 c2:18:9d:4f:70:66:83:2e:5b:91:af:0c:44:e1:7a:30 (ED25519)',
      [`${WEB_PORT}/http-title`]: 'Vuln University',
      [`${WEB_PORT}/http-server-header`]: `${WEB_SERVER} (Ubuntu)`,
      '445/smb2-security-mode': '3:1:1:\n  Message signing enabled but not required',
    },
  },
  {
    ip: M2,
    names: ['mashina-2.lab'],
    ports: { 135: 'Microsoft Windows RPC', 139: 'Microsoft Windows netbios-ssn', 445: 'Microsoft Windows 7 - 10 microsoft-ds (workgroup: WORKGROUP)', 3389: 'Microsoft Terminal Services' },
    os: 'Microsoft Windows 7 SP1',
    smb: {
      nullSession: true,
      signing: 'enabled but not required',
      shares: [
        { name: 'ADMIN$', comment: 'Remote Admin' },
        { name: 'C$', comment: 'Default share' },
        { name: 'IPC$', type: 'IPC', comment: 'Remote IPC' },
        { name: SHARE, comment: 'Hamma uchun', anonymous: true, files: { 'oqing.txt': "Bu kompyuter 2019-yildan beri yangilanmagan.\n" } },
      ],
    },
    nse: {
      '445/smb2-security-mode': '2:1:0:\n  Message signing enabled but not required',
      '445/smb-os-discovery': 'OS: Windows 7 Professional 7601 Service Pack 1\n  Computer name: MASHINA-2\n  Workgroup: WORKGROUP',
      '445/smb-vuln-ms17-010': `VULNERABLE:\n  Remote Code Execution vulnerability in Microsoft SMBv1 servers (ms17-010)\n    State: VULNERABLE\n    IDs:  CVE:${SMB_CVE}\n    Risk factor: HIGH\n    References:\n      https://technet.microsoft.com/en-us/library/security/ms17-010.aspx\n(Laboratoriya izohi: bu faqat aniqlash natijasi. Tuzatish — MS17-010 yangilanishi va SMBv1 ni o'chirish.)`,
    },
  },
];

const card = (state: Parameters<Lab['tasks'][number]['check']>[0]['state'], name: string) => fileAt(state, `${HOME}/${name}`) ?? '';
const portsIn = (text: string, ports: number[]) => ports.every((p) => new RegExp(`\\b${p}\\b`).test(text));

const CARD_1 = `# mashina-1 (${M1})\nOchiq portlar: ${M1_PORTS.join(', ')}\nServis/versiya: ${WEB_PORT} ${WEB_SERVER}, 21 vsftpd 3.0.5, 22 OpenSSH 8.9p1, 3128 Squid 5.9, 139/445 Samba 4.15.13\nTopilgan kataloglar: /${HIDDEN_DIR}/ (fayl yuklash formasi), /images/, /css/, /js/\nHujum yuzasi: /${HIDDEN_DIR}/ dagi yuklash formasi, SMB imzosi talab qilinmaydi\nKeyingi qadam: yuklash formasi qaysi fayl turlarini qabul qilishini ruxsat doirasida tekshirish, hisobotga yozish\n`;
const CARD_2 = `# mashina-2 (${M2})\nOchiq portlar: 135, 139, 445, 3389\nServis/versiya: Windows 7 SP1, SMB (imzo talab qilinmaydi)\nTopilgan ulushlar: ${SHARE} (anonim o'qish)\nHujum yuzasi: SMBv1, ${SMB_CVE} (MS17-010) aniqlandi\nKeyingi qadam: mijozga zudlik bilan xabar berish — MS17-010 yangilanishi, SMBv1 ni o'chirish\n`;

export const rkFinal: Lab = {
  id: 'rk04-mashinalar',
  title: "Yakuniy razvedka: ikki mashinani mustaqil o'rganish",
  summary: "1-modul yakuniy amaliyoti: tarmoqdagi mashinalarni topish, barcha portlar va versiyalar, nostandart portdagi veb-sayt, katalog fuzzing, SMB ulushlari, NSE vuln natijasi va har mashina uchun razvedka kartasi (ochiq portlar, servis/versiya, kataloglar, hujum yuzasi, keyingi qadam).",
  minutes: 60,
  level: 2,
  intro:
    `Bu — 1-modulning yakuniy amaliyoti. Laboratoriya tarmog'i \`${NET}\` da ikki mashina bor; ularni boshidan oxirigacha o'zingiz o'rganasiz. Maslahatlar ataylab qisqa: rk01–rk03 lablaridagi buyruqlar yetarli.\n\n` +
    "Har mashina uchun natija — **razvedka kartasi** (rejadagi beshta band):\n\n" +
    "```\nOchiq portlar:      ...\nServis/versiya:     ...\nTopilgan kataloglar: ...   (Windows'da — ulushlar)\nHujum yuzasi:       ...\nKeyingi qadam:      ...\n```\n\n" +
    "Faqat razvedka: ekspluatatsiya yo'q, faqat shu laboratoriya tarmog'i. Xuddi shunday mashinalarni TryHackMe (Vulnversity, Blue) va HTB Starting Point'da ham yechasiz.",
  shell: () => ({
    host: 'kali',
    net: { ip: '10.10.50.5/24', gateway: '10.10.50.1', hosts: HOSTS },
    fs: { home: { talaba: { 'common.txt': COMMON.join('\n') + '\n', 'scope.txt': `# Razvedka doirasi\nIchida: ${NET}\nTaqiqlangan: DoS, parol tanlash, ekspluatatsiya\n` } }, tmp: dir({}, 0o1777, 'root') },
  }),
  tasks: [
    {
      id: 'discover',
      text: "Tarmoqdagi tirik mashinalarni toping.",
      hint: `\`nmap -sn ${NET}\` yoki \`fping -a -g ${NET}\``,
      solution: [`nmap -sn ${NET}`],
      check: ({ output }) => output.includes(M1) && output.includes(M2),
    },
    {
      id: 'm1-all-ports',
      text: `mashina-1 (\`${M1}\`): **barcha** TCP portlarni skanerlang. Standart 1000 port ichida yo'q port bormi?`,
      hint: `\`nmap -p- ${M1}\``,
      solution: [`nmap -p- ${M1}`],
      check: ({ line, output }) => line.includes('-p') && output.includes(`${WEB_PORT}/tcp`) && output.includes('3128/tcp'),
    },
    {
      id: 'm1-versions',
      text: "Ochiq portlardagi servislar va versiyalarni aniqlang.",
      hint: `\`nmap -sV -p ${M1_PORTS.join(',')} ${M1}\``,
      solution: [`nmap -sV -p ${M1_PORTS.join(',')} ${M1}`],
      check: ({ line, output }) => line.includes('-sV') && output.includes(WEB_SERVER),
    },
    {
      id: 'm1-web',
      text: `Veb-sayt nostandart portda (\`${WEB_PORT}\`). Uning sarlavhasi va texnologiyasini ko'ring.`,
      hint: `\`whatweb http://${M1}:${WEB_PORT}\` yoki \`curl -s http://${M1}:${WEB_PORT}/\``,
      solution: [`whatweb http://${M1}:${WEB_PORT}`],
      check: ({ line, output }) => line.includes(`:${WEB_PORT}`) && output.includes('Vuln University'),
    },
    {
      id: 'm1-dirs',
      text: "Saytdagi yashirin kataloglarni `common.txt` bilan toping.",
      hint: `\`gobuster dir -u http://${M1}:${WEB_PORT} -w common.txt\` yoki \`ffuf -u http://${M1}:${WEB_PORT}/FUZZ -w common.txt\``,
      solution: [`gobuster dir -u http://${M1}:${WEB_PORT} -w common.txt`],
      check: ({ line, output }) => /gobuster|ffuf/.test(line) && output.includes(HIDDEN_DIR),
    },
    {
      id: 'm1-internal',
      text: `Topilgan \`/${HIDDEN_DIR}/\` sahifasida nima bor? Bu hujum yuzasining qaysi qismi?`,
      hint: `\`curl -s http://${M1}:${WEB_PORT}/${HIDDEN_DIR}/\` — fayl yuklash formasi: server qaysi fayllarni qabul qilishi a2 bosqichidagi "fayl yuklash" mavzusi.`,
      solution: [`curl -s http://${M1}:${WEB_PORT}/${HIDDEN_DIR}/`],
      check: ({ output }) => output.includes('type="file"'),
    },
    {
      id: 'm2-scan',
      text: `mashina-2 (\`${M2}\`): portlar, versiyalar va standart NSE skriptlari.`,
      hint: `\`nmap -sV -sC ${M2}\``,
      solution: [`nmap -sV -sC ${M2}`],
      check: ({ line, output }) => line.includes(M2) && output.includes('445/tcp') && output.includes('3389/tcp'),
    },
    {
      id: 'm2-shares',
      text: "Parolsiz (null session) SMB ulushlari ro'yxatini oling. Qaysi biri odatiy emas?",
      hint: `\`smbclient -L //${M2} -N\` — ADMIN$, C$, IPC$ — Windows'ning o'zi yaratadi.`,
      solution: [`smbclient -L //${M2} -N`],
      check: ({ line, output }) => line.includes('smbclient') && output.includes(SHARE),
    },
    {
      id: 'm2-vuln',
      text: "445-portni `vuln` kategoriyasidagi NSE skriptlari bilan tekshiring. Qanday CVE aniqlandi?",
      hint: `\`nmap --script vuln -p 445 ${M2}\` — bu faqat aniqlash; tuzatish: yangilanish va SMBv1 ni o'chirish.`,
      solution: [`nmap --script vuln -p 445 ${M2}`],
      check: ({ output }) => output.includes(SMB_CVE),
    },
    {
      id: 'card-1',
      text: `\`~/mashina-1.md\` razvedka kartasini yozing: barcha ochiq portlar, veb-server versiyasi, topilgan \`/${HIDDEN_DIR}\` katalogi va "Keyingi qadam" qatori.`,
      hint: "nano bilan yoki echo/printf va >> bilan; kirish qismidagi beshta band.",
      solution: [`printf '${CARD_1.replace(/'/g, '')}' > ~/mashina-1.md`],
      check: ({ state }) => {
        const t = card(state, 'mashina-1.md');
        return portsIn(t, M1_PORTS) && t.includes('2.4.52') && t.includes(HIDDEN_DIR) && /keyingi qadam/i.test(t);
      },
    },
    {
      id: 'challenge-card-2',
      challenge: true,
      text: "mashina-2 uchun ham karta yozing (`~/mashina-2.md`): portlar, odatiy bo'lmagan ulush, aniqlangan CVE va keyingi qadam.",
      hint: 'mashina-1 kartasi bilan bir xil tuzilma.',
      solution: [`printf '${CARD_2.replace(/'/g, '')}' > ~/mashina-2.md`],
      check: ({ state }) => {
        const t = card(state, 'mashina-2.md');
        return portsIn(t, [135, 139, 445, 3389]) && t.includes(SHARE) && t.includes(SMB_CVE) && /keyingi qadam/i.test(t);
      },
    },
  ],
};
