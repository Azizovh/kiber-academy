import { dir, file } from '../../engine/terminal/fs';
import { at, Capture } from '../../engine/terminal/pcapBuild';
import type { NetHost } from '../../engine/terminal/net';
import { fail, ok, type CustomCommand } from '../../engine/terminal/shell';
import type { Lab } from '../types';
import { fileAt } from './helpers';
import { HOME, runs } from './linuxPlanA';

/*
 * The training centre's protocol lessons (Kurs rejasi, m1-proto-*), grouped into three audits of the lab company's own
 * servers: remote access and file transfer, mail and DNS, Windows and directory services. Every step is what an
 * auditor checks and what the defender fixes; there is no password guessing and no exploitation here.
 */

const lines = (text: string) => text.replace(/\n$/, '').split('\n').filter(Boolean);
const answer = (state: Parameters<Lab['tasks'][number]['check']>[0]['state'], name: string) => (fileAt(state, `${HOME}/${name}`) ?? '').trim();

/* ── 1. FTP, SSH, Telnet ───────────────────────────────────────────────── */

const FTP = 'ftp.qaydnoma.lab';
const ROUTER = 'router-eski.qaydnoma.lab';
const TELNET_PASS = 'Router2019';

function telnetCapture(): string {
  const c = new Capture();
  // Telnet sends every keystroke as it is typed: the login appears letter by letter.
  const typed = (s: string) => [...s].map((ch) => ({ c: ch, dt: 0.12 }));
  c.tcp(at(9, 30, 0), '10.10.10.31', 51022, '10.10.10.30', 23, [
    { s: 'Router OS 4.2\r\nlogin: ' },
    ...typed('admin\r\n'),
    { s: 'Password: ' },
    ...typed(`${TELNET_PASS}\r\n`),
    { s: '\r\nrouter-eski> ' },
    ...typed('show running-config\r\n'),
    { s: 'hostname router-eski\r\nsnmp-server community public RO\r\n' },
  ]);
  return c.build();
}
const TELNET_PCAP = telnetCapture();

const SSHD = [
  '# /etc/ssh/sshd_config',
  'Port 22',
  'PermitRootLogin yes',
  'PubkeyAuthentication yes',
  'PasswordAuthentication yes',
  'PermitEmptyPasswords no',
  'X11Forwarding yes',
  'AllowTcpForwarding yes',
  'MaxAuthTries 6',
  '',
].join('\n');

const VSFTPD = ['# /etc/vsftpd.conf (ftp.qaydnoma.lab dan nusxa)', 'listen=YES', 'anonymous_enable=YES', 'anon_upload_enable=NO', 'local_enable=YES', 'write_enable=YES', 'ssl_enable=NO', 'pasv_enable=YES', 'pasv_min_port=40000', 'pasv_max_port=40100', ''].join('\n');

const ACCESS_HOSTS: NetHost[] = [
  {
    ip: '10.10.10.21',
    names: [FTP],
    ports: { 21: 'vsftpd 3.0.5', 22: 'OpenSSH 9.6p1 Debian 3' },
    ftp: { anonymous: true, files: { '/pub/readme.txt': "Qaydnoma ommaviy fayllari.\nYangi versiya: 2.3.1\n", '/pub/narxlar-2026.txt': 'Tarif: 49 000 so\'m/oy\n', '/pub/zaxira/db-2026-11-15.sql': "-- ichki baza nusxasi\nINSERT INTO users VALUES ('aziz','$2b$12$SOXTAxesh');\n" } },
    nse: {
      '21/ftp-anon': 'Anonymous FTP login allowed (FTP code 230)\ndrwxr-xr-x    3 0        0            4096 Nov 16 09:00 pub',
      '21/ftp-syst': 'STAT:\nFTP server status:\n     Connected to 10.10.10.2\n     Logged in as ftp\n     TYPE: ASCII\n     Session bandwidth limit in byte/s is 0\n     At session startup, client count was 1\n     vsFTPd 3.0.5 - secure, fast, stable\nEnd of status',
      '22/ssh-hostkey': '256 3f:6b:2c:1e:8d:4a:4f:0e:9c:3b:1a:2b:3c:4d:5e:6f (ECDSA)\n256 9a:8b:7c:6d:5e:4f:4a:3b:8c:2d:1e:0f:9a:8b:7c:6d (ED25519)',
    },
  },
  { ip: '10.10.10.30', names: [ROUTER], ports: { 23: 'Router OS telnetd', 80: 'lighttpd 1.4.35' } },
];

export const prAccess: Lab = {
  id: 'pr01-kirish',
  title: 'FTP, SSH va Telnet xizmatlari',
  summary: "FTP (21/20, active/passive, anonymous, vsftpd.conf, ftp-anon), SSH (22, kalit va parol, authorized_keys, known_hosts, sshd_config) va Telnet (23, ochiq matn) — kompaniya serverlarini tekshirib, xavfli sozlamalarni tuzatish.",
  minutes: 50,
  level: 2,
  intro:
    "Qaydnoma kompaniyasi uchta \"masofaviy kirish\" xizmatini tekshirishni so'radi (yozma ruxsat bor). Har protokol uchun savol bir xil: **nima uchun kerak, qaysi port, qanday ishlaydi, xavfli sozlamasi nima, qanday tekshiriladi va tuzatiladi.**\n\n" +
    "| Protokol | Port | Shifrlash | Xulosa |\n|---|---|---|---|\n| FTP | 21 (buyruqlar), 20 yoki 40000+ (ma'lumot) | yo'q | SFTP/FTPS bilan almashtiring |\n| SSH | 22 | bor | kalit bilan, root'siz |\n| Telnet | 23 | yo'q | butunlay o'chiring → SSH |\n\n" +
    "**Active FTP**: server mijozga 20-portdan o'zi ulanadi (firewall'lar to'sadi). **Passive FTP**: server port ochib beradi, mijoz o'zi ulanadi (bugungi standart).",
  shell: () => ({
    host: 'kali',
    net: { hosts: ACCESS_HOSTS },
    fs: {
      home: {
        talaba: {
          audit: { 'vsftpd.conf': VSFTPD },
          'telnet.pcap': TELNET_PCAP,
          '.ssh': dir(
            {
              authorized_keys: file('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5SOXTA1 talaba@kali\nssh-rsa AAAAB3NzaC1yc2ESOXTA2 eski-pudratchi@laptop\n', 0o600),
              known_hosts: file('bastion.lab ssh-ed25519 AAAAC3NzaC1lZDI1NTE5SOXTA3\n', 0o644),
              id_ed25519: file('-----BEGIN OPENSSH PRIVATE KEY-----\nSOXTA\n-----END OPENSSH PRIVATE KEY-----\n', 0o600),
              'id_ed25519.pub': file('ssh-ed25519 AAAAC3NzaC1lZDI1NTE5SOXTA1 talaba@kali\n', 0o644),
            },
            0o700,
          ),
        },
      },
      etc: { ssh: { sshd_config: file(SSHD, 0o644, 'root') } },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  tasks: [
    {
      id: 'nmap-sv',
      teach: ['nmap', 'nmap -sV'],
      text: "FTP serverda qaysi xizmatlar va versiyalar ishlayapti?",
      hint: `\`nmap -sV ${FTP}\` → 21/tcp vsftpd 3.0.5, 22/tcp OpenSSH.`,
      solution: [`nmap -sV ${FTP}`],
      check: ({ line, output }) => runs(line, 'nmap', '-sV') && output.includes('vsftpd 3.0.5'),
    },
    {
      id: 'ftp-anon',
      teach: ['nmap --script NOM'],
      text: "Anonim kirish (login: `anonymous`) ruxsat etilganmi? nmap skripti bilan tekshiring.",
      hint: `\`nmap --script ftp-anon -p 21 ${FTP}\` → "Anonymous FTP login allowed (FTP code 230)".`,
      solution: [`nmap --script ftp-anon -p 21 ${FTP}`],
      check: ({ output }) => output.includes('Anonymous FTP login allowed'),
    },
    {
      id: 'ftp-dialog',
      text: "FTP — matnli protokol. `nc` bilan qo'lda gaplashing: anonim kiring, server turini so'rang (SYST) va imkoniyatlarini (FEAT) ko'ring.",
      hint: `\`printf 'USER anonymous\\r\\nPASS test@lab\\r\\nSYST\\r\\nFEAT\\r\\nQUIT\\r\\n' | nc ${FTP} 21\` → 230 Login successful, PASV/EPSV (passive rejim). Login va parol ochiq matnda ketdi!`,
      solution: [`printf 'USER anonymous\\r\\nPASS test@lab\\r\\nSYST\\r\\nFEAT\\r\\nQUIT\\r\\n' | nc ${FTP} 21`],
      check: ({ output }) => output.includes('230 Login successful') && output.includes(' PASV'),
    },
    {
      id: 'ftp-list',
      teach: ['curl ftp://'],
      text: "Anonim foydalanuvchiga nimalar ko'rinadi? `pub` katalogi va uning ichidagi kataloglarni ko'ring.",
      hint: `\`curl ftp://${FTP}/pub/\`, keyin \`curl ftp://${FTP}/pub/zaxira/\`.`,
      solution: [`curl ftp://${FTP}/pub/`, `curl ftp://${FTP}/pub/zaxira/`],
      check: ({ output }) => output.includes('db-2026-11-15.sql'),
    },
    {
      id: 'ftp-leak',
      text: "Ommaviy papkada ichki baza nusxasi turibdi — bu jiddiy topilma. Dalil uchun uni `dalil.sql` nomi bilan yuklab oling.",
      hint: `\`curl -o dalil.sql ftp://${FTP}/pub/zaxira/db-2026-11-15.sql\` — ichida foydalanuvchilar va parol xeshlari (soxta).`,
      solution: [`curl -o dalil.sql ftp://${FTP}/pub/zaxira/db-2026-11-15.sql`],
      check: ({ state }) => answer(state, 'dalil.sql').includes('INSERT INTO users'),
    },
    {
      id: 'vsftpd-read',
      text: "Server sozlamasining nusxasi `~/audit/vsftpd.conf` da. Qaysi qatorlar muammoli?",
      hint: "`grep -E 'anonymous_enable|ssl_enable' audit/vsftpd.conf` → anonim kirish yoqilgan, SSL o'chiq.",
      solution: ["grep -E 'anonymous_enable|ssl_enable' audit/vsftpd.conf"],
      check: ({ output }) => output.includes('anonymous_enable=YES') && output.includes('ssl_enable=NO'),
    },
    {
      id: 'ssh-banner',
      text: "SSH xizmati o'zini qanday tanishtiradi? Banner'ni `nc` bilan oling.",
      hint: `\`nc ${FTP} 22\` → \`SSH-2.0-OpenSSH_9.6p1_Debian_3\`. Versiya — zaifliklar bazasida tekshirish uchun.`,
      solution: [`nc ${FTP} 22`],
      check: ({ output }) => output.startsWith('SSH-2.0-OpenSSH_9.6p1'),
    },
    {
      id: 'ssh-first',
      teach: ['ssh'],
      text: "Birinchi marta SSH bilan ulanganda nima so'raladi va nega bu muhim?",
      hint: `\`ssh admin@${FTP}\` → "The authenticity of host ... can't be established. ED25519 key fingerprint is SHA256:..." — server kaliti \`~/.ssh/known_hosts\` ga yoziladi. Keyinroq kalit o'zgarsa, ssh ogohlantiradi (MITM belgisi bo'lishi mumkin).`,
      solution: [`ssh admin@${FTP}`],
      check: ({ line, output }) => runs(line, 'ssh') && output.includes('key fingerprint is SHA256:'),
    },
    {
      id: 'known-hosts',
      text: "O'zingizdagi `known_hosts` va SSH kalit fayllaringiz ruxsatlarini ko'ring.",
      hint: "`ls -la ~/.ssh` — maxfiy kalit `id_ed25519` 600, katalog 700 bo'lishi shart; `.pub` va `known_hosts` — 644.",
      solution: ['ls -la ~/.ssh'],
      check: ({ line, output }) => line.includes('.ssh') && output.includes('id_ed25519') && output.includes('known_hosts'),
    },
    {
      id: 'authorized-keys',
      text: "`authorized_keys` — kim kalit bilan **sizning** akkauntingizga kira oladi. Ishdan ketgan pudratchining kaliti qolib ketgan: uni o'chiring.",
      hint: "`cat ~/.ssh/authorized_keys`, keyin `sed -i '/eski-pudratchi/d' ~/.ssh/authorized_keys`.",
      solution: ["sed -i '/eski-pudratchi/d' ~/.ssh/authorized_keys"],
      check: ({ state }) => {
        const c = fileAt(state, `${HOME}/.ssh/authorized_keys`) ?? '';
        return !c.includes('eski-pudratchi') && c.includes('talaba@kali');
      },
    },
    {
      id: 'sshd-audit',
      text: "Serverning SSH sozlamasini tekshiring: root to'g'ridan-to'g'ri kira oladimi, parol bilan kirish yoqilganmi?",
      hint: "`grep -E '^(PermitRootLogin|PasswordAuthentication)' /etc/ssh/sshd_config` → ikkalasi `yes`: parol taxmin qilish hujumlariga ochiq.",
      solution: ["grep -E '^(PermitRootLogin|PasswordAuthentication)' /etc/ssh/sshd_config"],
      check: ({ output }) => output.includes('PermitRootLogin yes') && output.includes('PasswordAuthentication yes'),
    },
    {
      id: 'sshd-fix',
      text: "Tuzating: root kirishi va parol bilan kirish o'chirilsin (faqat kalit).",
      hint: "`sudo sed -i 's/^PermitRootLogin yes/PermitRootLogin no/; s/^PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config`. Haqiqiy serverda keyin `sudo sshd -t` (tekshirish) va `sudo systemctl reload ssh` — va boshqa oynada kalit bilan kira olishingizni tekshirmasdan sessiyani yopmang!",
      solution: ["sudo sed -i 's/^PermitRootLogin yes/PermitRootLogin no/; s/^PasswordAuthentication yes/PasswordAuthentication no/' /etc/ssh/sshd_config"],
      check: ({ state }) => {
        const c = fileAt(state, '/etc/ssh/sshd_config') ?? '';
        return /^PermitRootLogin no$/m.test(c) && /^PasswordAuthentication no$/m.test(c);
      },
    },
    {
      id: 'telnet',
      text: "Eski router hali Telnet'da. 23-portga ulanib ko'ring.",
      hint: `\`nc ${ROUTER} 23\` → login so'rovi. Telnet hamma narsani shifrlamay yuboradi.`,
      solution: [`nc ${ROUTER} 23`],
      check: ({ line, output }) => line.includes('23') && output.includes('login:'),
    },
    {
      id: 'telnet-pcap',
      teach: ['tshark'],
      text: "Isbot: kimdir routerga Telnet bilan kirgan va trafik yozib olingan (`telnet.pcap`). Mijoz yuborgan belgilarni ketma-ket chiqaring — parol ko'rinadimi?",
      hint: "`tshark -r telnet.pcap -Y 'telnet && tcp.dstport == 23' -T fields -e telnet.data | tr -d '\\n'` — har harf alohida paketda ketadi, lekin hammasi ochiq.",
      solution: ["tshark -r telnet.pcap -Y 'telnet && tcp.dstport == 23' -T fields -e telnet.data | tr -d '\\n'"],
      check: ({ output }) => output.includes(TELNET_PASS),
    },
    {
      id: 'challenge-vsftpd',
      challenge: true,
      text: "Yakuniy topshiriq: `~/audit/vsftpd.conf` ni tuzating — anonim kirish o'chirilsin, SSL yoqilsin va oddiy foydalanuvchilar faqat SSL orqali kira olsin (`force_local_logins_ssl=YES` qatorini qo'shing).",
      hint: "`sed -i 's/^anonymous_enable=YES/anonymous_enable=NO/; s/^ssl_enable=NO/ssl_enable=YES/' audit/vsftpd.conf && echo 'force_local_logins_ssl=YES' >> audit/vsftpd.conf`",
      solution: ["sed -i 's/^anonymous_enable=YES/anonymous_enable=NO/; s/^ssl_enable=NO/ssl_enable=YES/' audit/vsftpd.conf", "echo 'force_local_logins_ssl=YES' >> audit/vsftpd.conf"],
      check: ({ state }) => {
        const c = fileAt(state, `${HOME}/audit/vsftpd.conf`) ?? '';
        return /^anonymous_enable=NO$/m.test(c) && /^ssl_enable=YES$/m.test(c) && /^force_local_logins_ssl=YES$/m.test(c);
      },
    },
  ],
};


/* ── 2. Mail and DNS services ──────────────────────────────────────────── */

const MAIL = 'mail.qaydnoma.lab';
const OLD_MAIL = 'mail-eski.qaydnoma.lab';
const NS1 = 'ns1.qaydnoma.lab';
const NS2 = 'ns2.qaydnoma.lab';
const MAIL_ZONE = ['qaydnoma.lab.\t3600\tIN\tSOA\tns1.qaydnoma.lab. hostmaster.qaydnoma.lab. 2026111801 3600 900 604800 300'];

const MAIL_HOSTS: NetHost[] = [
  { ip: '10.10.10.60', names: ['qaydnoma.lab'], ports: { 80: 'nginx 1.24.0' }, mx: [`10 ${MAIL}.`, `20 ${OLD_MAIL}.`], txt: ['"v=spf1 mx -all"'], ns: [`${NS1}.`, `${NS2}.`] },
  {
    ip: '10.10.10.65',
    names: [MAIL],
    ports: { 25: 'Postfix smtpd', 110: 'Dovecot pop3d', 143: 'Dovecot imapd', 465: 'Postfix smtpd', 587: 'Postfix smtpd', 993: 'Dovecot imapd', 995: 'Dovecot pop3d' },
    smtp: { domain: 'qaydnoma.lab', vrfy: false, openRelay: false, users: ['aziz', 'malika'] },
    mail: { plaintextLogin: false },
    tls: { subject: `CN=${MAIL}`, san: [MAIL] },
  },
  {
    ip: '10.10.10.66',
    names: [OLD_MAIL],
    ports: { 25: 'Postfix smtpd', 110: 'Dovecot pop3d' },
    smtp: { domain: 'qaydnoma.lab', vrfy: true, openRelay: true, users: ['aziz', 'malika', 'admin'] },
    mail: { plaintextLogin: true },
  },
  { ip: '10.10.10.53', names: [NS1], ports: { 53: 'ISC BIND 9.18.28' }, udp: { 53: 'ISC BIND 9.18.28' }, zone: { name: 'qaydnoma.lab', axfr: false, records: MAIL_ZONE }, recursion: true },
  { ip: '10.10.10.54', names: [NS2], ports: { 53: 'ISC BIND 9.18.28' }, udp: { 53: 'ISC BIND 9.18.28' }, zone: { name: 'qaydnoma.lab', axfr: false, records: MAIL_ZONE }, recursion: false },
];

const PROBLEM_HOSTS = [OLD_MAIL, NS1].sort();

export const prMail: Lab = {
  id: 'pr02-pochta-dns',
  title: 'SMTP, POP3/IMAP va DNS xizmatlari',
  summary: "SMTP (25/465/587, EHLO, VRFY tekshiruvi, ochiq relay testi, STARTTLS), POP3 va IMAP (110/995, 143/993, ochiq matnli login, farqi) va DNS server (53 UDP/TCP, rekursiya — open resolver, AXFR) — pochta va nom serverlari auditi.",
  minutes: 50,
  level: 2,
  intro:
    "Pochta uch protokolda ishlaydi:\n\n" +
    "```\nyuboruvchi ──SMTP 587──▶ mail.qaydnoma.lab ──SMTP 25──▶ qabul qiluvchi server\n                                                          │\n                              qabul qiluvchi ◀──POP3 / IMAP──┘\n```\n\n" +
    "| Port | Protokol | Izoh |\n|---|---|---|\n| 25 | SMTP | serverlar orasida |\n| 587 | SMTP submission | mijoz → server, STARTTLS + login |\n| 465 | SMTPS | darhol TLS |\n| 110 / 995 | POP3 / POP3S | xatni yuklab oladi (odatda serverdan o'chadi) |\n| 143 / 993 | IMAP / IMAPS | xat serverda qoladi, papkalar sinxron |\n\n" +
    "Kompaniyada ikkita pochta serveri (yangi `mail` va eski `mail-eski`) va ikkita nom serveri bor. Vazifa — qaysi biri xavfli sozlanganini topish. SMTP buyruqlarini `printf '...\\r\\n' | nc HOST PORT` bilan yuborasiz.",
  shell: () => ({ host: 'kali', net: { hosts: MAIL_HOSTS }, fs: { home: { talaba: {} }, tmp: dir({}, 0o1777, 'root') } }),
  tasks: [
    {
      id: 'mx',
      text: "Domen pochtasini qaysi serverlar qabul qiladi?",
      hint: '`dig MX qaydnoma.lab` → 10 mail, 20 mail-eski (zaxira). Ikkalasi ham tekshirilishi kerak.',
      solution: ['dig MX qaydnoma.lab'],
      check: ({ output }) => output.includes(OLD_MAIL),
    },
    {
      id: 'ports',
      teach: ['nmap -p PORTLAR'],
      text: "Yangi pochta serverida qaysi pochta portlari ochiq?",
      hint: `\`nmap -p 25,110,143,465,587,993,995 ${MAIL}\``,
      solution: [`nmap -p 25,110,143,465,587,993,995 ${MAIL}`],
      check: ({ line, output }) => runs(line, 'nmap') && output.includes('587/tcp   open') && output.includes('993/tcp   open'),
    },
    {
      id: 'ehlo',
      teach: ['nc'],
      text: "SMTP server bilan salomlashing (`EHLO`) va u qanday imkoniyatlarni e'lon qilishini ko'ring.",
      hint: `\`printf 'EHLO auditor.lab\\r\\nQUIT\\r\\n' | nc ${MAIL} 25\` → \`250-STARTTLS\` bor, \`VRFY\` yo'q — yaxshi.`,
      solution: [`printf 'EHLO auditor.lab\\r\\nQUIT\\r\\n' | nc ${MAIL} 25`],
      check: ({ output }) => output.includes('250-STARTTLS') && output.includes('221 2.0.0 Bye'),
    },
    {
      id: 'vrfy-new',
      text: "`VRFY` buyrug'i \"bunday foydalanuvchi bormi?\" deb so'raydi — yoqilgan bo'lsa, hujumchi foydalanuvchilar ro'yxatini tuzib oladi. Yangi serverda tekshiring.",
      hint: `\`printf 'EHLO auditor.lab\\r\\nVRFY aziz\\r\\nQUIT\\r\\n' | nc ${MAIL} 25\` → \`502 5.5.1 VRFY command is disabled\` — to'g'ri sozlama.`,
      solution: [`printf 'EHLO auditor.lab\\r\\nVRFY aziz\\r\\nQUIT\\r\\n' | nc ${MAIL} 25`],
      check: ({ line, output }) => line.includes(MAIL) && output.includes('VRFY command is disabled'),
    },
    {
      id: 'vrfy-old',
      text: "Endi eski serverda xuddi shuni tekshiring.",
      hint: `\`printf 'EHLO auditor.lab\\r\\nVRFY aziz\\r\\nQUIT\\r\\n' | nc ${OLD_MAIL} 25\` → \`252\` — foydalanuvchi borligi tasdiqlandi. Topilma: Postfix'da \`disable_vrfy_command = yes\`.`,
      solution: [`printf 'EHLO auditor.lab\\r\\nVRFY aziz\\r\\nQUIT\\r\\n' | nc ${OLD_MAIL} 25`],
      check: ({ line, output }) => line.includes(OLD_MAIL) && output.includes('252 2.0.0 aziz'),
    },
    {
      id: 'relay-new',
      text: "Ochiq relay testi: server begona domendan begona domenga xat uzatishga rozi bo'ladimi? (Faqat `RCPT TO` gacha — xat yuborilmaydi.)",
      hint: `\`printf 'EHLO auditor.lab\\r\\nMAIL FROM:<test@example.org>\\r\\nRCPT TO:<test@example.net>\\r\\nQUIT\\r\\n' | nc ${MAIL} 25\` → \`554 5.7.1 Relay access denied\` — yaxshi.`,
      solution: [`printf 'EHLO auditor.lab\\r\\nMAIL FROM:<test@example.org>\\r\\nRCPT TO:<test@example.net>\\r\\nQUIT\\r\\n' | nc ${MAIL} 25`],
      check: ({ line, output }) => line.includes(MAIL) && output.includes('Relay access denied'),
    },
    {
      id: 'relay-old',
      text: "Eski serverda ham relay testini qiling.",
      hint: `Xuddi shu buyruq \`${OLD_MAIL}\` bilan → \`250 2.1.5 Ok\`: **ochiq relay** — spamerlar serverni o'z xatlari uchun ishlatadi, domen qora ro'yxatga tushadi.`,
      solution: [`printf 'EHLO auditor.lab\\r\\nMAIL FROM:<test@example.org>\\r\\nRCPT TO:<test@example.net>\\r\\nQUIT\\r\\n' | nc ${OLD_MAIL} 25`],
      check: ({ line, output }) => line.includes(OLD_MAIL) && output.includes('250 2.1.5 Ok'),
    },
    {
      id: 'starttls',
      teach: ['openssl s_client -connect'],
      text: "587-port mijozlar uchun: avval ochiq matn, keyin `STARTTLS` bilan shifrlashga o'tadi. TLS ulanishni tekshiring.",
      hint: `\`openssl s_client -connect ${MAIL}:587 -starttls smtp\` → sertifikat va TLSv1.3.`,
      solution: [`openssl s_client -connect ${MAIL}:587 -starttls smtp`],
      check: ({ line, output }) => line.includes('-starttls') && output.includes('STARTTLS') && output.includes('TLSv1.3'),
    },
    {
      id: 'pop3-new',
      text: "POP3: yangi server shifrlanmagan 110-portda parol qabul qiladimi?",
      hint: `\`printf 'CAPA\\r\\nUSER aziz\\r\\nQUIT\\r\\n' | nc ${MAIL} 110\` → \`STLS\` bor, \`USER\` yo'q va "Plaintext authentication disallowed" — yaxshi.`,
      solution: [`printf 'CAPA\\r\\nUSER aziz\\r\\nQUIT\\r\\n' | nc ${MAIL} 110`],
      check: ({ line, output }) => line.includes(MAIL) && output.includes('Plaintext authentication disallowed'),
    },
    {
      id: 'pop3-old',
      text: "Eski serverda POP3 qanday?",
      hint: `\`printf 'CAPA\\r\\nUSER aziz\\r\\nQUIT\\r\\n' | nc ${OLD_MAIL} 110\` → \`USER\` → \`+OK\`: parol ochiq matnda ketadi. Topilma: Dovecot'da \`disable_plaintext_auth = yes\` va faqat 995.`,
      solution: [`printf 'CAPA\\r\\nUSER aziz\\r\\nQUIT\\r\\n' | nc ${OLD_MAIL} 110`],
      check: ({ line, output }) => line.includes(OLD_MAIL) && /\nUSER\n/.test(output) && output.includes('\n+OK'),
    },
    {
      id: 'imap',
      text: "IMAP (143): server imkoniyatlarini so'rang. Login qanday holatda?",
      hint: `\`printf 'a1 CAPABILITY\\r\\na2 LOGOUT\\r\\n' | nc ${MAIL} 143\` → \`STARTTLS LOGINDISABLED\`: TLS'siz login taqiqlangan. POP3 xatni yuklab oladi, IMAP esa serverda saqlab, hamma qurilmada bir xil ko'rsatadi.`,
      solution: [`printf 'a1 CAPABILITY\\r\\na2 LOGOUT\\r\\n' | nc ${MAIL} 143`],
      check: ({ output }) => output.includes('LOGINDISABLED') && output.includes('a2 OK Logout completed.'),
    },
    {
      id: 'dns-udp',
      teach: ['nmap -sU'],
      text: "DNS xizmati: nom serveri 53-portni UDP'da ham, TCP'da ham ochadi. `ns1` ning UDP 53 portini tekshiring.",
      hint: `\`sudo nmap -sU -p 53 ${NS1}\` → open. Oddiy so'rovlar UDP'da, katta javoblar va zone transfer — TCP'da.`,
      solution: [`sudo nmap -sU -p 53 ${NS1}`],
      check: ({ line, output }) => runs(line, 'nmap', '-sU') && output.includes('53/udp    open'),
    },
    {
      id: 'recursion',
      teach: ['dig @SERVER'],
      text: "Rekursiya: authoritative server begona domenlar uchun javob bermasligi kerak. Ikkala NS'dan `example.com` ni so'rang.",
      hint: `\`dig @${NS2} example.com\` → REFUSED (yaxshi); \`dig @${NS1} example.com\` → javob berdi: **open resolver** — DDoS kuchaytirish hujumlarida ishlatiladi. BIND'da \`recursion no;\`.`,
      solution: [`dig @${NS2} example.com`, `dig @${NS1} example.com`],
      check: ({ line, output }) => line.includes(NS1) && output.includes('status: NOERROR') && output.includes('ANSWER SECTION'),
    },
    {
      id: 'axfr',
      teach: ['dig axfr'],
      text: "Zone transfer ikkala serverda yopiqmi?",
      hint: `\`dig axfr @${NS1} qaydnoma.lab\` va \`dig axfr @${NS2} qaydnoma.lab\` → ikkalasi "Transfer failed" — yaxshi.`,
      solution: [`dig axfr @${NS1} qaydnoma.lab`, `dig axfr @${NS2} qaydnoma.lab`],
      check: ({ line, output }) => line.includes('axfr') && line.includes(NS2) && output.includes('Transfer failed'),
    },
    {
      id: 'challenge-report',
      challenge: true,
      text: "Yakuniy topshiriq: muammoli sozlangan serverlarning nomlarini (har biri alohida qatorda, alifbo tartibida) `muammolar.txt` ga yozing. Muammosizlarini yozmang.",
      hint: `Topilmalar: \`${OLD_MAIL}\` (VRFY, ochiq relay, ochiq matnli POP3) va \`${NS1}\` (open resolver). \`printf '%s\\n' ${PROBLEM_HOSTS.join(' ')} > muammolar.txt\``,
      solution: [`printf '%s\\n' ${PROBLEM_HOSTS.join(' ')} > muammolar.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/muammolar.txt`) ?? '').map((l) => l.trim()).join(',') === PROBLEM_HOSTS.join(','),
    },
  ],
};

/* ── 3. Windows and directory services ─────────────────────────────────── */

const DC = 'dc01.qaydnoma.local';
const FS = 'fs01.qaydnoma.local';
const APP = 'app01.qaydnoma.local';
const DB = 'db01.qaydnoma.local';
const LDAP = 'ldap.qaydnoma.local';
const BASE = 'dc=qaydnoma,dc=local';

const LDAP_ENTRIES: Record<string, string | string[]>[] = [
  { dn: `ou=Users,${BASE}`, objectClass: ['organizationalUnit'], ou: 'Users' },
  { dn: `uid=aziz,ou=Users,${BASE}`, objectClass: ['inetOrgPerson', 'posixAccount'], uid: 'aziz', cn: 'Aziz Karimov', mail: 'aziz@qaydnoma.local', title: 'IT administrator' },
  { dn: `uid=malika,ou=Users,${BASE}`, objectClass: ['inetOrgPerson', 'posixAccount'], uid: 'malika', cn: 'Malika Karimova', mail: 'malika@qaydnoma.local', title: 'Moliya' },
  { dn: `uid=svc-backup,ou=Users,${BASE}`, objectClass: ['inetOrgPerson', 'posixAccount'], uid: 'svc-backup', cn: 'Backup service', description: 'zaxira xizmati, parol: Zaxira2024 (eslatma uchun)' },
  { dn: `ou=Groups,${BASE}`, objectClass: ['organizationalUnit'], ou: 'Groups' },
  { dn: `cn=admins,ou=Groups,${BASE}`, objectClass: ['groupOfNames'], cn: 'admins', member: [`uid=aziz,ou=Users,${BASE}`] },
];
const LDAP_UIDS = LDAP_ENTRIES.filter((e) => typeof e.uid === 'string').map((e) => e.uid as string);

const SNMP_WALK: [string, string][] = [
  ['SNMPv2-MIB::sysDescr.0', 'STRING: Hardware: Intel64 Family 6 Model 85 - Software: Windows Version 6.3 (Build 17763 Multiprocessor Free)'],
  ['SNMPv2-MIB::sysContact.0', 'STRING: aziz@qaydnoma.local'],
  ['SNMPv2-MIB::sysName.0', 'STRING: APP01'],
  ['SNMPv2-MIB::sysLocation.0', 'STRING: Server xonasi, 2-qavat'],
  ['IF-MIB::ifDescr.1', 'STRING: Software Loopback Interface 1'],
  ['IF-MIB::ifDescr.2', 'STRING: Intel(R) 82574L Gigabit Network Connection'],
  ['IP-MIB::ipAdEntAddr.10.10.30.30', 'IpAddress: 10.10.30.30'],
  ['IP-FORWARD-MIB::ipCidrRouteNextHop.0.0.0.0.0.0.0.0.0.10.10.30.1', 'IpAddress: 10.10.30.1'],
  ['TCP-MIB::tcpConnState.0.0.0.0.3389.0.0.0.0.0', 'INTEGER: listen(2)'],
  ['TCP-MIB::tcpConnState.0.0.0.0.5985.0.0.0.0.0', 'INTEGER: listen(2)'],
  ['HOST-RESOURCES-MIB::hrSWRunName.1824', 'STRING: "sqlservr.exe"'],
  ['HOST-RESOURCES-MIB::hrSWRunName.2210', 'STRING: "w3wp.exe"'],
  ['HOST-RESOURCES-MIB::hrSWRunName.3016', 'STRING: "backup-agent.exe"'],
  ['HOST-RESOURCES-MIB::hrSWInstalledName.4', 'STRING: "Microsoft SQL Server 2019 (64-bit)"'],
  ['SNMPv2-SMI::enterprises.77.1.2.25.1.1.13.65.100.109.105.110.105.115.116.114.97.116.111.114', 'STRING: "Administrator"'],
  ['SNMPv2-SMI::enterprises.77.1.2.25.1.1.4.97.122.105.122', 'STRING: "aziz"'],
  ['SNMPv2-SMI::enterprises.77.1.2.25.1.1.10.115.118.99.45.98.97.99.107.117.112', 'STRING: "svc-backup"'],
];
const SNMP_USERS = SNMP_WALK.filter(([o]) => o.includes('enterprises.77.1.2.25')).map(([, v]) => /"(.+)"/.exec(v)![1]!);

const LOGONS = [
  ['2026-11-18 03:10:02', '4625', 'Administrator', '198.51.100.23'],
  ['2026-11-18 03:10:04', '4625', 'Administrator', '198.51.100.23'],
  ['2026-11-18 03:10:07', '4625', 'admin', '198.51.100.23'],
  ['2026-11-18 03:11:30', '4625', 'Administrator', '203.0.113.99'],
  ['2026-11-18 08:55:12', '4624', 'aziz', '10.10.30.51'],
  ['2026-11-18 03:10:11', '4625', 'Administrator', '198.51.100.23'],
];
const FAILED_BY_IP = Object.entries(LOGONS.filter((l) => l[1] === '4625').reduce<Record<string, number>>((m, l) => ({ ...m, [l[3]!]: (m[l[3]!] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1]);

const WIN_HOSTS: NetHost[] = [
  {
    ip: '10.10.30.10',
    names: [DC],
    ports: { 53: 'Simple DNS Plus', 88: 'Microsoft Windows Kerberos (server time: 2026-11-18 10:20:01Z)', 135: 'Microsoft Windows RPC', 139: 'Microsoft Windows netbios-ssn', 389: 'Microsoft Windows Active Directory LDAP (Domain: qaydnoma.local)', 445: 'Microsoft Windows Server 2019 microsoft-ds', 3389: 'Microsoft Terminal Services', 5985: 'Microsoft HTTPAPI httpd 2.0' },
    os: 'Microsoft Windows Server 2019',
    smb: { nullSession: false, signing: 'required', shares: [{ name: 'SYSVOL', comment: 'Logon server share' }, { name: 'NETLOGON', comment: 'Logon server share' }] },
    ldap: { base: BASE, anonymous: false, entries: [] },
    nse: {
      '445/smb2-security-mode': '3:1:1:\n  Message signing enabled and required',
      '3389/rdp-enum-encryption': 'Security layer\n  CredSSP (NLA): SUCCESS\n  CredSSP with Early User Auth: SUCCESS\n  RDSTLS: SUCCESS',
    },
  },
  {
    ip: '10.10.30.20',
    names: [FS],
    ports: { 139: 'Samba smbd 4.19.5-Debian', 445: 'Samba smbd 4.19.5-Debian' },
    smb: {
      nullSession: true,
      signing: 'enabled but not required',
      shares: [
        { name: 'Umumiy', comment: 'Hamma uchun', anonymous: true, files: { 'reja-2027.txt': "2027 reja: yangi filial\n", 'it-eslatma.txt': "VPN server: vpn.qaydnoma.lab\nYangi xodimlar uchun vaqtinchalik parol: Qaydnoma2026!\n" } },
        { name: 'Moliya', comment: 'Moliya bo\'limi', files: { 'byudjet.xlsx': 'XLSX' } },
        { name: 'IPC$', type: 'IPC', comment: 'IPC Service (Samba 4.19.5-Debian)' },
      ],
    },
    nse: {
      '445/smb-enum-shares': 'account_used: <blank>\n\\\\10.10.30.20\\IPC$:\n  Type: STYPE_IPC_HIDDEN\n  Anonymous access: READ/WRITE\n\\\\10.10.30.20\\Moliya:\n  Type: STYPE_DISKTREE\n  Anonymous access: <none>\n\\\\10.10.30.20\\Umumiy:\n  Type: STYPE_DISKTREE\n  Anonymous access: READ',
      '445/smb2-security-mode': '3:1:1:\n  Message signing enabled but not required',
    },
  },
  {
    ip: '10.10.30.30',
    names: [APP],
    ports: { 135: 'Microsoft Windows RPC', 3389: 'Microsoft Terminal Services', 5985: 'Microsoft HTTPAPI httpd 2.0' },
    udp: { 161: 'SNMPv1 server (public)' },
    os: 'Microsoft Windows Server 2019',
    snmp: { communities: ['public'], walk: SNMP_WALK },
    web: { '/wsman': { status: 405, headers: { Server: 'Microsoft-HTTPAPI/2.0', Allow: 'POST' }, body: '' } },
    nse: { '3389/rdp-enum-encryption': 'Security layer\n  CredSSP (NLA): FAILED\n  Native RDP: SUCCESS\n  SSL: SUCCESS\nRDP Encryption level: Client Compatible' },
  },
  {
    ip: '10.10.30.40',
    names: [DB],
    ports: { 1433: 'Microsoft SQL Server 2019 15.00.2000', 3306: 'MySQL 8.0.36' },
    nse: {
      '3306/mysql-info': 'Protocol: 10\nVersion: 8.0.36\nThread ID: 412\nCapabilities flags: 65535\nStatus: Autocommit\nSalt: SOXTA-lab-salt',
      '1433/ms-sql-info': '10.10.30.40:1433:\n  Version:\n    name: Microsoft SQL Server 2019 RTM\n    number: 15.00.2000.00\n  TCP port: 1433',
    },
  },
  {
    ip: '10.10.30.50',
    names: [LDAP],
    ports: { 389: 'OpenLDAP 2.6.7' },
    ldap: { base: BASE, anonymous: true, accounts: { [`cn=auditor,${BASE}`]: 'Lab-2026' }, entries: LDAP_ENTRIES },
  },
];

const klist: CustomCommand = (args, ctx) => {
  if (args.includes('-h') || args.includes('--help')) return ok('Usage: klist [-e] [-l]\n(Kerberos chiptalari keshini ko\'rsatadi)');
  void ctx;
  return fail("klist: No credentials cache found (filename: /tmp/krb5cc_1000)\n(Hali chipta yo'q: kirishda `kinit aziz@QAYDNOMA.LOCAL` TGT oladi; keyin har xizmat uchun TGS chiptasi olinadi.)");
};

export const prWindows: Lab = {
  id: 'pr03-windows',
  title: 'SMB, SNMP, LDAP, Kerberos, RDP, SQL va WinRM',
  summary: "Windows/AD tarmog'i xizmatlari auditi: SMB share'lari, null session va imzolash (smbclient, NSE), SNMP community va undan chiqadigan ma'lumot (snmpwalk), LDAP katalogi va anonim bind (ldapsearch), Kerberos (88, TGT/TGS, krb5.conf), RDP va NLA, 4624/4625 loglari, tashqariga ochiq MySQL/MSSQL, WinRM (5985/5986).",
  minutes: 60,
  level: 3,
  intro:
    "Qaydnoma'ning ichki Windows tarmog'i (`qaydnoma.local`, 10.10.30.0/24) auditi. Har xizmat uchun: nima uchun kerak, port, nima oshkor bo'ladi va qanday tuzatiladi.\n\n" +
    "| Xizmat | Port | Asosiy xavf |\n|---|---|---|\n| SMB | 445 (139) | anonim share'lar, imzolashsiz SMB |\n| SNMP | 161/UDP | standart `public` community → tizim haqida hamma narsa |\n| LDAP | 389 (636 TLS) | anonim bind → butun katalog |\n| Kerberos | 88 | AD'ning autentifikatsiyasi (TGT → TGS chiptalar) |\n| RDP | 3389 | NLA'siz, internetga ochiq |\n| MySQL / MSSQL | 3306 / 1433 | baza tarmoqqa ochiq |\n| WinRM | 5985 (HTTP) / 5986 (HTTPS) | PowerShell masofadan |\n\n" +
    "```\nKerberos:  foydalanuvchi ──parol isboti──▶ KDC (dc01)  → TGT (\"kirish chiptasi\")\n           foydalanuvchi ──TGT──────────▶ KDC          → TGS (aniq xizmat uchun chipta)\n           foydalanuvchi ──TGS──────────▶ fs01 (SMB)   → kirish\n```\n\n" +
    "Bu labda faqat **ko'rish va hisobot** — parol tanlash yoki xizmatlardan foydalanish yo'q. AD hujumlari amaliyoti — qonuniy platformalarda (TryHackMe, HackNow).",
  shell: () => ({
    host: 'kali',
    net: { ip: '10.10.30.5/24', gateway: '10.10.30.1', hosts: WIN_HOSTS },
    fs: {
      home: { talaba: { 'security-logons.csv': ['vaqt,EventID,foydalanuvchi,manba_ip', ...LOGONS.map((l) => l.join(','))].join('\n') + '\n' } },
      etc: { 'krb5.conf': '[libdefaults]\n    default_realm = QAYDNOMA.LOCAL\n    dns_lookup_kdc = true\n\n[realms]\n    QAYDNOMA.LOCAL = {\n        kdc = dc01.qaydnoma.local\n        admin_server = dc01.qaydnoma.local\n    }\n' },
      tmp: dir({}, 0o1777, 'root'),
    },
  }),
  commands: { klist },
  tasks: [
    {
      id: 'discover',
      teach: ['nmap -sn'],
      text: "Ichki tarmoqda qaysi hostlar bor?",
      hint: '`nmap -sn 10.10.30.0/24`',
      solution: ['nmap -sn 10.10.30.0/24'],
      check: ({ line, output }) => runs(line, 'nmap', '-sn') && output.includes(FS) && output.includes(DB),
    },
    {
      id: 'dc-services',
      teach: ['nmap -sV'],
      text: "Domen kontrollerida (`dc01`) qaysi xizmatlar ishlayapti? Bu port to'plami nimani anglatadi?",
      hint: `\`nmap -sV ${DC}\` → 53 DNS, 88 Kerberos, 389 LDAP, 445 SMB — Active Directory domen kontrolleri belgisi.`,
      solution: [`nmap -sV ${DC}`],
      check: ({ line, output }) => runs(line, 'nmap', '-sV') && output.includes('88/tcp') && output.includes('Kerberos'),
    },
    {
      id: 'kerberos',
      text: "Kerberos: tizim qaysi realm va KDC'dan foydalanadi? Sizda hozir chipta bormi?",
      hint: "`cat /etc/krb5.conf` → realm QAYDNOMA.LOCAL, KDC dc01. `klist` → chipta yo'q. Kerberos vaqtga sezgir: soatlar 5 daqiqadan ko'p farq qilsa, kirish ishlamaydi.",
      solution: ['cat /etc/krb5.conf', 'klist'],
      check: ({ line, output }) => runs(line, 'klist') && output.includes('No credentials cache'),
    },
    {
      id: 'smb-list',
      teach: ['smbclient', 'smbclient -L', 'smbclient -N'],
      text: "Fayl serveri (`fs01`) parolsiz (null session) share'lar ro'yxatini beradimi?",
      hint: `\`smbclient -L //${FS} -N\` → Umumiy, Moliya, IPC$. Domen kontrolleri bilan solishtiring: \`smbclient -L //${DC} -N\` → ACCESS_DENIED (to'g'ri).`,
      solution: [`smbclient -L //${FS} -N`],
      check: ({ line, output }) => line.includes(FS) && output.includes('Umumiy') && output.includes('Moliya'),
    },
    {
      id: 'smb-enum',
      text: "Qaysi share'ga anonim kirish mumkin? nmap skripti bilan aniqlang.",
      hint: `\`nmap --script smb-enum-shares -p 445 ${FS}\` → Umumiy: READ, Moliya: <none>.`,
      solution: [`nmap --script smb-enum-shares -p 445 ${FS}`],
      check: ({ output }) => output.includes('smb-enum-shares') && output.includes('Anonymous access: READ'),
    },
    {
      id: 'smb-read',
      teach: ['smbclient -c'],
      text: "Anonim share ichida nima bor? Ro'yxatni ko'ring va `it-eslatma.txt` ni yuklab oling.",
      hint: `\`smbclient //${FS}/Umumiy -N -c 'ls'\`, keyin \`smbclient //${FS}/Umumiy -N -c 'get it-eslatma.txt'\` va \`cat it-eslatma.txt\` — vaqtinchalik parol ochiq turibdi: jiddiy topilma.`,
      solution: [`smbclient //${FS}/Umumiy -N -c 'get it-eslatma.txt'`, 'cat it-eslatma.txt'],
      check: ({ output }) => output.includes('vaqtinchalik parol'),
    },
    {
      id: 'smb-signing',
      text: "SMB imzolash: ikkala serverda talab qilinadimi? Imzosiz SMB'da trafikni o'rtada o'zgartirish (relay) mumkin.",
      hint: `\`nmap --script smb2-security-mode -p 445 ${FS}\` → "enabled but not required" (topilma); \`${DC}\` da → "enabled and required".`,
      solution: [`nmap --script smb2-security-mode -p 445 ${FS}`],
      check: ({ output }) => output.includes('signing enabled but not required'),
    },
    {
      id: 'snmp',
      teach: ['snmpwalk', 'snmpwalk -c'],
      text: "`app01` UDP 161 da SNMP ishlatadi. Standart `public` community bilan tizim haqida asosiy ma'lumotni o'qing.",
      hint: `\`snmpwalk -v2c -c public ${APP} SNMPv2-MIB::sys\` → OS (Windows Server 2019, build 17763), admin pochtasi, joylashuv.`,
      solution: [`snmpwalk -v2c -c public ${APP} SNMPv2-MIB::sys`],
      check: ({ line, output }) => runs(line, 'snmpwalk') && output.includes('Build 17763') && output.includes('sysLocation'),
    },
    {
      id: 'snmp-more',
      text: "SNMP yana nimalarni ochadi? Butun daraxtni o'qing: jarayonlar, tinglanayotgan portlar, routing va o'rnatilgan dasturlarni toping.",
      hint: `\`snmpwalk -v2c -c public ${APP}\` → hrSWRunName (sqlservr.exe, backup-agent.exe), tcpConnState (3389, 5985), ipCidrRouteNextHop (gateway), hrSWInstalledName.`,
      solution: [`snmpwalk -v2c -c public ${APP}`],
      check: ({ line, output }) => runs(line, 'snmpwalk') && output.includes('hrSWRunName') && output.includes('ipCidrRouteNextHop'),
    },
    {
      id: 'snmp-users',
      text: "Windows SNMP agenti foydalanuvchilar ro'yxatini ham beradi (LanManager MIB, OID `1.3.6.1.4.1.77.1.2.25`). Foydalanuvchi nomlarini `snmp-users.txt` ga ajrating.",
      hint: `\`snmpwalk -v2c -c public ${APP} enterprises.77.1.2.25 | grep -o '"[^"]*"' | tr -d '"' > snmp-users.txt\` — topilma: community'ni o'zgartiring, SNMPv3 ga o'ting yoki SNMP'ni o'chiring.`,
      solution: [`snmpwalk -v2c -c public ${APP} enterprises.77.1.2.25 | grep -o '"[^"]*"' | tr -d '"' > snmp-users.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/snmp-users.txt`) ?? '').sort().join(',') === [...SNMP_USERS].sort().join(','),
    },
    {
      id: 'ldap-dc',
      teach: ['ldapsearch', 'ldapsearch -x', 'ldapsearch -b'],
      text: "LDAP: domen kontrolleri anonim (login'siz) qidiruvga ruxsat beradimi?",
      hint: `\`ldapsearch -x -H ldap://${DC} -b ${BASE}\` → \`result: 50 Insufficient access\` — to'g'ri: AD anonim qidiruvni rad etadi.`,
      solution: [`ldapsearch -x -H ldap://${DC} -b ${BASE}`],
      check: ({ line, output }) => line.includes(DC) && output.includes('Insufficient access'),
    },
    {
      id: 'ldap-anon',
      text: "Eski OpenLDAP serveri (`ldap.qaydnoma.local`) chi? Anonim qidiruv bilan barcha foydalanuvchilarni (`uid`) toping.",
      hint: `\`ldapsearch -x -H ldap://${LDAP} -b ${BASE} "(uid=*)" uid cn\` → butun katalog ochiq: DN tuzilishi (ou=Users), ismlar, lavozimlar.`,
      solution: [`ldapsearch -x -H ldap://${LDAP} -b ${BASE} "(uid=*)" uid cn`],
      check: ({ line, output }) => line.includes(LDAP) && LDAP_UIDS.every((u) => output.includes(`uid: ${u}`)),
    },
    {
      id: 'ldap-desc',
      text: "Katalog yozuvlarining `description` maydonlarini tekshiring — administratorlar ba'zan u yerga sir yozib qo'yadi.",
      hint: `\`ldapsearch -x -H ldap://${LDAP} -b ${BASE} "(description=*)" description\` → svc-backup tavsifida parol. Topilma ikki karra: anonim bind va sir katalogda.`,
      solution: [`ldapsearch -x -H ldap://${LDAP} -b ${BASE} "(description=*)" description`],
      check: ({ output }) => output.includes('svc-backup') && output.includes('parol'),
    },
    {
      id: 'rdp-nla',
      text: "RDP: ikkala server NLA (Network Level Authentication) ni talab qiladimi? NLA'siz server login ekranini autentifikatsiyadan oldin ko'rsatadi va ko'proq hujumlarga ochiq.",
      hint: `\`nmap --script rdp-enum-encryption -p 3389 ${APP}\` → "CredSSP (NLA): FAILED" (topilma); \`${DC}\` da → SUCCESS.`,
      solution: [`nmap --script rdp-enum-encryption -p 3389 ${APP}`],
      check: ({ line, output }) => line.includes(APP) && output.includes('CredSSP (NLA): FAILED'),
    },
    {
      id: 'rdp-logs',
      text: "RDP kirishlari Windows Security jurnaliga yoziladi: 4624 — muvaffaqiyatli, 4625 — muvaffaqiyatsiz. `security-logons.csv` dan muvaffaqiyatsiz urinishlarni IP bo'yicha sanang.",
      hint: "`grep ',4625,' security-logons.csv | cut -d, -f4 | sort | uniq -c | sort -rn` — bitta IP'dan ketma-ket urinishlar: parol tanlash belgisi.",
      solution: ["grep ',4625,' security-logons.csv | cut -d, -f4 | sort | uniq -c | sort -rn"],
      check: ({ output }) => new RegExp(`^\\s*${FAILED_BY_IP[0]![1]} ${FAILED_BY_IP[0]![0].replace(/\./g, '\\.')}`).test(output),
    },
    {
      id: 'sql',
      text: "Ma'lumotlar bazalari: `db01` dagi MySQL va MSSQL kimga ochiq va qaysi versiyada?",
      hint: `\`nmap -sV --script mysql-info,ms-sql-info -p 3306,1433 ${DB}\` — baza portlari faqat ilova serverlariga ochiq bo'lishi kerak (firewall), butun tarmoqqa emas.`,
      solution: [`nmap -sV --script mysql-info,ms-sql-info -p 3306,1433 ${DB}`],
      check: ({ output }) => output.includes('mysql-info') && output.includes('Version: 8.0.36') && output.includes('ms-sql-info'),
    },
    {
      id: 'winrm',
      teach: ['curl -i'],
      text: "WinRM (PowerShell remoting): `app01` ning 5985-porti nima deydi? 5985 bilan 5986 farqi nima?",
      hint: `\`curl -i http://${APP}:5985/wsman\` → 405 va \`Server: Microsoft-HTTPAPI/2.0\`: WinRM shu yerda. 5985 — HTTP (Kerberos/NTLM bilan shifrlanadi, lekin sertifikatsiz), 5986 — HTTPS. Kirish huquqi faqat administratorlarga, faqat ma'lum IP'lardan bo'lishi kerak.`,
      solution: [`curl -i http://${APP}:5985/wsman`],
      check: ({ output }) => output.includes('405 Method Not Allowed') && output.includes('Microsoft-HTTPAPI/2.0'),
    },
    {
      id: 'challenge-findings',
      challenge: true,
      text: "Yakuniy topshiriq: topilmalar jadvalini `topilmalar.txt` ga yozing — har qatorda `HOST:PORT` (alifbo tartibida): anonim SMB share, imzolashsiz SMB, public SNMP, anonim LDAP, NLA'siz RDP. Bir host-port bir marta.",
      hint: `Javob: \`${FS}:445\`, \`${APP}:161\`, \`${APP}:3389\`, \`${LDAP}:389\`. \`printf '%s\\n' ... | sort > topilmalar.txt\``,
      solution: [`printf '%s\\n' ${FS}:445 ${APP}:161 ${APP}:3389 ${LDAP}:389 | sort > topilmalar.txt`],
      check: ({ state }) => lines(fileAt(state, `${HOME}/topilmalar.txt`) ?? '').map((l) => l.trim()).join(',') === [`${FS}:445`, `${APP}:161`, `${APP}:3389`, `${LDAP}:389`].sort().join(','),
    },
  ],
};
