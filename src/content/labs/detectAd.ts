import type { Lab } from '../types';
import { colIs, prng, utc } from './siem';
import { kql } from './run';

/*
 * The course plan's Active Directory module (5) from the defender's side: Windows Security events in a Sentinel
 * SecurityEvent table, and the trail of one intrusion — password spraying, Kerberoasting, lateral movement with a
 * remotely installed service, DCSync and a new Domain Admin. Only the traces; no attack is carried out.
 */

const AD_DAY = '2026-11-27';
const DOMAIN = 'QAYDNOMA';
const PATIENT_IP = '10.10.20.37';
const PATIENT_HOST = 'WS-07';
const SPRAYED_OK = 'k.ergasheva';
const ROASTED = 'svc_backup';
const NEW_ADMIN = 'support_it';
const AD_USERS = ['a.karimov', 'd.rahimova', 'n.yusupova', 'j.aliyev', 'm.saidova', 'b.qodirov', 's.nazarov', 'k.ergasheva', 'u.tursunov', 'z.hamidova'];
const SERVICE_ACCOUNTS = ['svc_sql', 'svc_backup', 'svc_web'];
const SPRAY_NAMES = [...AD_USERS, 'administrator', 'admin', 'test', 'guest', 'helpdesk', 'scanner', 'kassa', 'hr', 'reception', 'training', 'backup', 'sql'];
const EXISTING = new Set([...AD_USERS, 'administrator', 'guest']);
const LATERAL_HOSTS = ['SRV-FILE01', 'SRV-SQL01', 'WS-03', 'DC01'];
const PSEXEC_HOSTS = ['SRV-FILE01', 'SRV-SQL01'];
// Real Active Directory control access rights: DS-Replication-Get-Changes and DS-Replication-Get-Changes-All.
const REPL_GET_CHANGES = '1131f6aa-9c07-11d1-f79f-00c04fc2dcd2';
const REPL_GET_CHANGES_ALL = '1131f6ad-9c07-11d1-f79f-00c04fc2dcd2';

const ACTIVITY: Record<number, string> = {
  4624: '4624 - An account was successfully logged on.',
  4625: '4625 - An account failed to log on.',
  4662: '4662 - An operation was performed on an object.',
  4697: '4697 - A service was installed in the system.',
  4720: '4720 - A user account was created.',
  4728: '4728 - A member was added to a security-enabled global group.',
  4768: '4768 - A Kerberos authentication ticket (TGT) was requested.',
  4769: '4769 - A Kerberos service ticket was requested.',
};

type AdRow = { TimeGenerated: number; Computer: string; EventID: number; Activity: string } & Record<string, string | number>;

function buildAd(): AdRow[] {
  const rnd = prng(20261127);
  const rows: AdRow[] = [];
  const ev = (t: number, computer: string, id: number, f: Record<string, string | number>) =>
    rows.push({ TimeGenerated: t, Computer: computer, EventID: id, Activity: ACTIVITY[id]!, TargetDomainName: DOMAIN, ...f });
  const day0 = utc(`${AD_DAY}T00:00:00Z`);

  // Nightly backup: svc_backup from the backup server to two servers.
  ev(day0 + 2 * 3600, 'SRV-FILE01', 4624, { TargetUserName: ROASTED, LogonType: 3, IpAddress: '10.10.30.5', WorkstationName: 'SRV-BACKUP01' });
  ev(day0 + 2 * 3600 + 300, 'SRV-SQL01', 4624, { TargetUserName: ROASTED, LogonType: 3, IpAddress: '10.10.30.5', WorkstationName: 'SRV-BACKUP01' });
  // Domain controllers replicate with each other all day: the legitimate twin of DCSync.
  for (let h = 0; h < 24; h += 2) {
    ev(day0 + h * 3600 + 17, 'DC01', 4662, { SubjectUserName: 'DC02$', ObjectServer: 'DS', Properties: `%%7688 {${REPL_GET_CHANGES}} {${REPL_GET_CHANGES_ALL}}` });
  }

  // An ordinary morning: each user signs in at their workstation and opens the file and SQL servers.
  AD_USERS.forEach((user, i) => {
    const ws = `WS-${String(i + 1).padStart(2, '0')}`;
    const ip = `10.10.20.${11 + i * 2}`;
    let t = day0 + Math.floor((3.5 + rnd() * 1.5) * 3600);
    if (rnd() < 0.3) {
      ev(t, 'DC01', 4625, { TargetUserName: user, LogonType: 2, IpAddress: ip, WorkstationName: ws, Status: '0xC000006D', SubStatus: '0xC000006A' });
      t += 8;
    }
    ev(t, 'DC01', 4768, { TargetUserName: user, IpAddress: ip, TicketEncryptionType: '0x12', Status: '0x0' });
    ev(t + 1, ws, 4624, { TargetUserName: user, LogonType: 2, IpAddress: '-', WorkstationName: ws });
    for (const svc of ['SRV-FILE01$', 'SRV-SQL01$']) {
      t += 30 + Math.floor(rnd() * 600);
      ev(t, 'DC01', 4769, { TargetUserName: user, ServiceName: svc, IpAddress: ip, TicketEncryptionType: '0x12', Status: '0x0' });
      ev(t + 1, svc.replace('$', ''), 4624, { TargetUserName: user, LogonType: 3, IpAddress: ip, WorkstationName: ws });
    }
  });
  // One legacy application still asks for an RC4 ticket every day: the noise a Kerberoasting rule must tolerate.
  ev(day0 + 6 * 3600, 'DC01', 4769, { TargetUserName: 'u.tursunov', ServiceName: 'svc_web', IpAddress: '10.10.20.27', TicketEncryptionType: '0x17', Status: '0x0' });

  // 10:12: password spraying from WS-07 over SMB, one password, one try per name.
  let t = utc(`${AD_DAY}T10:12:00Z`);
  for (const user of SPRAY_NAMES) {
    t += 2 + Math.floor(rnd() * 3);
    if (user === SPRAYED_OK) {
      ev(t, 'DC01', 4624, { TargetUserName: user, LogonType: 3, IpAddress: PATIENT_IP, WorkstationName: PATIENT_HOST });
      continue;
    }
    ev(t, 'DC01', 4625, { TargetUserName: user, LogonType: 3, IpAddress: PATIENT_IP, WorkstationName: PATIENT_HOST, Status: '0xC000006D', SubStatus: EXISTING.has(user) ? '0xC000006A' : '0xC0000064' });
  }

  // 10:25: Kerberoasting, RC4 service tickets for every service account, seconds apart.
  t = utc(`${AD_DAY}T10:25:00Z`);
  for (const svc of SERVICE_ACCOUNTS) {
    t += 3;
    ev(t, 'DC01', 4769, { TargetUserName: SPRAYED_OK, ServiceName: svc, IpAddress: PATIENT_IP, TicketEncryptionType: '0x17', Status: '0x0' });
  }

  // 11:40: svc_backup (its weak password recovered offline) used from WS-07, hop after hop.
  t = utc(`${AD_DAY}T11:40:00Z`);
  for (const host of LATERAL_HOSTS) {
    t += 90 + Math.floor(rnd() * 120);
    ev(t, host, 4624, { TargetUserName: ROASTED, LogonType: 3, IpAddress: PATIENT_IP, WorkstationName: PATIENT_HOST });
    if (PSEXEC_HOSTS.includes(host)) {
      ev(t + 4, host, 4697, { SubjectUserName: ROASTED, ServiceName: 'PSEXESVC', ServiceFileName: '%SystemRoot%\\PSEXESVC.exe', ServiceType: '0x10', ServiceStartType: '3' });
    }
  }

  // 12:05: DCSync, replication rights used by an account that is not a domain controller.
  ev(utc(`${AD_DAY}T12:05:00Z`), 'DC01', 4662, { SubjectUserName: ROASTED, ObjectServer: 'DS', Properties: `%%7688 {${REPL_GET_CHANGES}} {${REPL_GET_CHANGES_ALL}}` });

  // 12:20: persistence, a new account straight into Domain Admins.
  t = utc(`${AD_DAY}T12:20:00Z`);
  ev(t, 'DC01', 4720, { SubjectUserName: ROASTED, TargetUserName: NEW_ADMIN });
  ev(t + 40, 'DC01', 4728, { SubjectUserName: ROASTED, TargetUserName: 'Domain Admins', MemberName: `CN=${NEW_ADMIN},CN=Users,DC=qaydnoma,DC=local` });
  return rows.sort((a, b) => a.TimeGenerated - b.TimeGenerated);
}

const AD = buildAd();
const AD_4625 = AD.filter((r) => r.EventID === 4625).length;
const SPRAY_DISTINCT = new Set(AD.filter((r) => r.EventID === 4625 && r.IpAddress === PATIENT_IP).map((r) => r.TargetUserName)).size;
const SPRAY_MISSING = AD.filter((r) => r.EventID === 4625 && r.IpAddress === PATIENT_IP && r.SubStatus === '0xC0000064').length;

type Ctx = { lang: string; result: { rows: Record<string, unknown>[]; columns: string[] } } | undefined;
const isKql = (s: Ctx) => s?.lang === 'kql';
const numIn = (s: Ctx, keyCol: string, key: string, col: string) => {
  const row = s?.result.rows.find((r) => String(r[keyCol]) === key);
  return row ? Number(row[col]) : NaN;
};

export const dtAd: Lab = {
  id: 'dt02-ad-hujumlar',
  title: 'Active Directory hujumlari izi: spraying, Kerberoasting, lateral movement, DCSync',
  summary: "5-modul himoyachi tomonidan: Windows Security hodisalari (4624, 4625, 4769, 4697, 4662, 4720, 4728) bilan password spraying, Kerberoasting, PsExec orqali lateral movement, DCSync va Domain Admins'ga yangi hisob qo'shilishini Sentinel KQL'da topish.",
  minutes: 70,
  level: 3,
  panes: ['siem'],
  intro:
    "27-noyabr, `qaydnoma.local` domeni. Kechqurun administrator Domain Admins guruhida tanimagan hisobni ko'rdi. Sentinel'da domen kontrollerlari, serverlar va ishchi stansiyalarning **Security** jurnali bor — `SecurityEvent` jadvali (vaqtlar UTC).\n\n" +
    "| EventID | Ma'nosi | Muhim ustunlar |\n| --- | --- | --- |\n| 4624 / 4625 | Kirish muvaffaqiyatli / muvaffaqiyatsiz | `TargetUserName`, `LogonType` (2 — klaviatura, 3 — tarmoq), `IpAddress`, `SubStatus` |\n| 4768 / 4769 | Kerberos TGT / xizmat chiptasi | `TargetUserName` (so'ragan), `ServiceName`, `TicketEncryptionType` (0x12 AES, 0x17 RC4) |\n| 4697 | Tizimga xizmat o'rnatildi | `SubjectUserName`, `ServiceName`, `ServiceFileName` |\n| 4662 | Katalog obyektida amal | `SubjectUserName`, `Properties` (huquq GUID'lari) |\n| 4720 / 4728 | Hisob yaratildi / guruhga qo'shildi | `SubjectUserName` (kim qildi), `TargetUserName`, `MemberName` |\n\n" +
    "Vazifa — hujumlarni bajarish emas, ularning izini o'qib, zanjirni tiklash. AD hujumlarining o'zi qonuniy laboratoriyalarda (TryHackMe, Hack The Box) mashq qilinadi.",
  shell: () => ({
    fs: { home: { talaba: {} } },
    siem: { now: '2026-11-28T06:00:00Z', tables: { SecurityEvent: AD } },
  }),
  tasks: [
    {
      id: 'count',
      teach: ['kql:count'],
      text: '`SecurityEvent` jadvalida nechta hodisa bor?',
      hint: '`SecurityEvent | count`',
      solution: [kql('SecurityEvent | count')],
      check: ({ siem }) => isKql(siem) && Number(siem!.result.rows[0]?.Count) === AD.length,
    },
    {
      id: 'by-id',
      teach: ['kql:summarize', 'kql:summarize count'],
      text: "Hodisalar `EventID` bo'yicha qanday taqsimlangan?",
      hint: '`SecurityEvent | summarize count() by EventID`',
      solution: [kql('SecurityEvent | summarize count() by EventID')],
      check: ({ siem }) => isKql(siem) && numIn(siem, 'EventID', '4625', 'count_') === AD_4625,
    },
    {
      id: 'spray',
      teach: ['kql:where', 'kql:where ==', 'kql:summarize dcount'],
      text: "Muvaffaqiyatsiz kirishlarni (4625) manba IP bo'yicha guruhlang: har IP'dan nechta **turli** hisob sinalgan?",
      hint: "`SecurityEvent | where EventID == 4625 | summarize dcount(TargetUserName) by IpAddress` — bitta IP, ko'p hisob, har biriga bitta urinish: password spraying (bloklanmaslik uchun bitta parolni ko'p hisobga sinash).",
      solution: [kql('SecurityEvent | where EventID == 4625 | summarize dcount(TargetUserName) by IpAddress')],
      check: ({ siem }) => isKql(siem) && numIn(siem, 'IpAddress', PATIENT_IP, 'dcount_TargetUserName') === SPRAY_DISTINCT,
    },
    {
      id: 'substatus',
      teach: ['kql:summarize countif'],
      text: `\`${PATIENT_IP}\` dan kelgan 4625'larning nechtasida hisob umuman **mavjud emas** edi (\`SubStatus\` 0xC0000064)? Bunday nomlar hujumchi tayyor ro'yxat ishlatganini ko'rsatadi.`,
      hint: `\`SecurityEvent | where EventID == 4625 and IpAddress == "${PATIENT_IP}" | summarize countif(SubStatus == "0xC0000064")\` — 0xC000006A esa: hisob bor, parol noto'g'ri.`,
      solution: [kql(`SecurityEvent | where EventID == 4625 and IpAddress == "${PATIENT_IP}" | summarize countif(SubStatus == "0xC0000064")`)],
      check: ({ siem }) => isKql(siem) && Number(siem!.result.rows[0]?.countif_) === SPRAY_MISSING,
    },
    {
      id: 'spray-success',
      teach: ['kql:distinct'],
      text: `\`${PATIENT_IP}\` dan qaysi hisoblar bilan muvaffaqiyatli (4624) kirilgan?`,
      hint: `\`SecurityEvent | where EventID == 4624 and IpAddress == "${PATIENT_IP}" | distinct TargetUserName\` — ikkinchi hisob keyinroq paydo bo'ladi; u qayerdan kelganini keyingi topshiriqlar ko'rsatadi.`,
      solution: [kql(`SecurityEvent | where EventID == 4624 and IpAddress == "${PATIENT_IP}" | distinct TargetUserName`)],
      check: ({ siem }) => isKql(siem) && colIs(siem!.result as never, 'TargetUserName', [SPRAYED_OK, ROASTED]),
    },
    {
      id: 'kerberoast',
      text: "Kerberoasting: RC4 shifrlashli (`TicketEncryptionType` 0x17) xizmat chiptalarini (4769) so'ragan har hisob nechta **turli** xizmat (`ServiceName`) uchun so'raganini chiqaring.",
      hint: "`SecurityEvent | where EventID == 4769 and TicketEncryptionType == \"0x17\" | summarize dcount(ServiceName) by TargetUserName` — bitta hisob soniyalar ichida hamma xizmat hisoblariga RC4 chipta so'rasa, chiptalar oflayn buzish uchun yig'ilmoqda. Bitta eski ilova har kuni bitta RC4 so'raydi — bu shovqin.",
      solution: [kql('SecurityEvent | where EventID == 4769 and TicketEncryptionType == "0x17" | summarize dcount(ServiceName) by TargetUserName')],
      check: ({ siem }) => isKql(siem) && numIn(siem, 'TargetUserName', SPRAYED_OK, 'dcount_ServiceName') === SERVICE_ACCOUNTS.length,
    },
    {
      id: 'roasted-services',
      text: `\`${SPRAYED_OK}\` qaysi xizmat hisoblari uchun RC4 chipta olgan? Shu hisoblarning parollari xavf ostida — himoya: uzun tasodifiy parol yoki gMSA, faqat AES.`,
      hint: `\`SecurityEvent | where EventID == 4769 and TargetUserName == "${SPRAYED_OK}" and TicketEncryptionType == "0x17" | distinct ServiceName\``,
      solution: [kql(`SecurityEvent | where EventID == 4769 and TargetUserName == "${SPRAYED_OK}" and TicketEncryptionType == "0x17" | distinct ServiceName`)],
      check: ({ siem }) => isKql(siem) && colIs(siem!.result as never, 'ServiceName', SERVICE_ACCOUNTS),
    },
    {
      id: 'lateral',
      teach: ['kql:summarize make_set'],
      text: `\`${ROASTED}\` tarmoq orqali (LogonType 3) qaysi manzillardan kirgan va har manzildan nechta, qaysi kompyuterlarga? \`IpAddress\` bo'yicha chiqaring.`,
      hint: `\`SecurityEvent | where EventID == 4624 and TargetUserName == "${ROASTED}" and LogonType == 3 | summarize dcount(Computer), make_set(Computer) by IpAddress\` — kechasi zaxira serveridan ikki serverga — odatiy ish. Kunduzi ishchi stansiyadan to'rtta kompyuterga, jumladan DC'ga — lateral movement.`,
      solution: [kql(`SecurityEvent | where EventID == 4624 and TargetUserName == "${ROASTED}" and LogonType == 3 | summarize dcount(Computer), make_set(Computer) by IpAddress`)],
      check: ({ siem }) => isKql(siem) && numIn(siem, 'IpAddress', PATIENT_IP, 'dcount_Computer') === LATERAL_HOSTS.length,
    },
    {
      id: 'psexec',
      teach: ['kql:project'],
      text: "Lateral movement ko'pincha masofadan xizmat o'rnatib bajariladi (PsExec shunday ishlaydi). 4697 hodisalarini vaqt, kompyuter, xizmat nomi va fayli bilan chiqaring.",
      hint: '`SecurityEvent | where EventID == 4697 | project TimeGenerated, Computer, ServiceName, ServiceFileName`',
      solution: [kql('SecurityEvent | where EventID == 4697 | project TimeGenerated, Computer, ServiceName, ServiceFileName')],
      check: ({ siem }) => isKql(siem) && colIs(siem!.result as never, 'Computer', PSEXEC_HOSTS) && siem!.result.columns.includes('ServiceName'),
    },
    {
      id: 'dcsync',
      teach: ['kql:where has'],
      text: `DCSync: kimdir domen kontrolleridan replikatsiya huquqi bilan parol xeshlarini so'ragan. \`Properties\` da \`${REPL_GET_CHANGES_ALL}\` (DS-Replication-Get-Changes-All) bo'lgan 4662 hodisalarini \`SubjectUserName\` bo'yicha sanang.`,
      hint: `\`SecurityEvent | where EventID == 4662 and Properties has "${REPL_GET_CHANGES_ALL}" | summarize count() by SubjectUserName\` — DC02$ — ikkinchi domen kontrolleri, u buni doim qiladi. Nomi $ bilan tugamaydigan (kompyuter bo'lmagan) hisob — DCSync.`,
      solution: [kql(`SecurityEvent | where EventID == 4662 and Properties has "${REPL_GET_CHANGES_ALL}" | summarize count() by SubjectUserName`)],
      check: ({ siem }) => isKql(siem) && colIs(siem!.result as never, 'SubjectUserName', ['DC02$', ROASTED]),
    },
    {
      id: 'challenge-admins',
      challenge: true,
      text: "Zanjirning oxiri: Domain Admins guruhiga kim kimni qo'shdi? Faqat vaqt, qo'shgan hisob va qo'shilgan a'zo bo'lgan jadval chiqaring.",
      hint: "Guruhga a'zo qo'shilishi va hisob yaratilishi alohida hodisalar; kirish qismidagi jadvalga qarang.",
      solution: [kql('SecurityEvent | where EventID == 4728 and TargetUserName == "Domain Admins" | project TimeGenerated, SubjectUserName, MemberName')],
      check: ({ siem }) => {
        const r = siem?.result;
        return isKql(siem) && !!r && r.rows.length === 1 && String(r.rows[0]!.SubjectUserName) === ROASTED && String(r.rows[0]!.MemberName).includes(NEW_ADMIN) && r.columns.length <= 4;
      },
    },
  ],
};
