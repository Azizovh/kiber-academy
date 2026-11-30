import type { Lab } from '../types';
import { encodings, grepAndPipes, networkRecon } from './analysis';
import { filesAndDirs, firstSteps, permissions } from './basics';
import { httpAudit } from './appsec';
import { cloudTrailInvestigation } from './cloud';
import { webLogInvestigation, windowsEvents } from './soc';
import { bashScripts, processesAndServices, serverAudit } from './sysadmin';
import { winAudit, winBasics, winIncident } from './windows';
import { trafficBasics, trafficCleartext, trafficIncident } from './traffic';
import { containerAudit, dockerBasics, k8sIncident } from './containers';
import { codeSecurity, gitBasics, gitSecrets } from './code';
import { splBasics } from './siem';
import { siemIncident } from './siemIncident';
import { sigmaLab } from './detection';
import { networkDetection } from './network';
import { yaraHunt } from './yaraLab';
import { sqlBasics } from './sqlLabs';
import { socSql } from './sqlSoc';
import { pyBasics } from './pyBasics';
import { pyLogs } from './pyLogs';
import { pyTools } from './pyTools';
import { pySqli } from './pySqli';
import { lxFiles, lxNavigation, lxPackages, lxRedirect, lxText, lxView } from './linuxPlanA';
import { lxCron, lxPerms, lxProcs, lxSearch, lxSystem, lxUsers } from './linuxPlanB';
import { lxBash, lxEncoding, lxFinal, lxNetwork, lxTransfer } from './linuxPlanC';
import { ntBasics, ntDns, ntTcp } from './netPlanA';
import { ntHttp, ntTls, ntTunnel } from './netPlanB';
import { prAccess, prMail, prWindows } from './protoPlan';
import { osDomain, osMetadata, osPeople, osShodan } from './osintPlan';
import { rkNotebook, rkScan, rkWeb } from './reconPlan';
import { rkFinal } from './reconFinal';
import { cdHtml, cdJs } from './codePlan';
import { cdPhp } from './phpPlan';
import { dtWeb } from './detectPlan';
import { dtAd } from './detectAd';
import { dtLinux } from './detectLinux';
import { hsReport } from './reportPlan';

export interface LabGroup {
  id: string;
  title: string;
  /** One sentence: what this group trains. */
  text: string;
  labs: Lab[];
}

/** Labs grouped by direction, in the recommended order (groups and labs inside them: easy to hard). */
export const LAB_GROUPS: LabGroup[] = [
  {
    id: 'linux-reja',
    title: "Linux: kurs rejasi bo'yicha (17 dars)",
    text: "O'quv markazi rejasining 1-modul Linux darslari: har darsga bitta lab, darsdagi har bir buyruq va termin amalda.",
    labs: [lxNavigation, lxFiles, lxView, lxPackages, lxRedirect, lxText, lxSearch, lxUsers, lxPerms, lxProcs, lxSystem, lxCron, lxNetwork, lxTransfer, lxEncoding, lxBash, lxFinal],
  },
  {
    id: 'dasturlash-reja',
    title: "Dasturlash poydevori: kurs rejasi bo'yicha",
    text: "O'quv markazi rejasining 0-bosqichi: HTML va CSS, JavaScript (node) va PHP — kod o'qish va zaiflik qayerdan kelishini tushunish.",
    labs: [cdHtml, cdJs, cdPhp],
  },
  {
    id: 'aniqlash-reja',
    title: "Hujumlar izi: kurs rejasining 2–5-modullari",
    text: "Rejadagi veb, exploitation va Active Directory hujumlarini himoyachi tomonidan: loglar va SIEM'da izini topish, testerni hujumchidan ajratish, nima tuzatilishini aniqlash.",
    labs: [dtWeb, dtAd, dtLinux],
  },
  {
    id: 'hisobot-reja',
    title: "Metodologiya va hisobot: kurs rejasining 6-moduli",
    text: "Test natijalarini mijozga topshiriladigan hisobotga aylantirish: ko'lam, takrorlar, CVSS darajalari, tavsiyalar, dalillar gigiyenasi.",
    labs: [hsReport],
  },
  {
    id: 'osint-reja',
    title: "OSINT va razvedka: kurs rejasi bo'yicha",
    text: "O'quv markazi rejasining OSINT va razvedka darslari: WHOIS, subdomenlar, qidiruv operatorlari, metama'lumot, Shodan, skanerlash, veb razvedka, fuzzing va razvedka daftari.",
    labs: [osDomain, osPeople, osMetadata, osShodan, rkScan, rkWeb, rkNotebook, rkFinal],
  },
  {
    id: 'tarmoq-reja',
    title: "Tarmoq va protokollar: kurs rejasi bo'yicha",
    text: "O'quv markazi rejasining tarmoq darslari va asosiy protokollari: IP va subnet, TCP/UDP, DNS, HTTP, TLS, tunnellar, FTP/SSH/SMTP/SMB/SNMP/LDAP va boshqalar.",
    labs: [ntBasics, ntTcp, ntDns, ntHttp, ntTls, ntTunnel, prAccess, prMail, prWindows],
  },
  {
    id: 'linux',
    title: 'Linux asoslari',
    text: "Terminal, fayllar, ruxsatlar, jarayonlar va xizmatlar, bash skriptlar va server auditi.",
    labs: [firstSteps, filesAndDirs, permissions, processesAndServices, bashScripts, serverAudit],
  },
  {
    id: 'loglar',
    title: 'Matn, kodlash va loglar',
    text: "grep va quvurlar, Base64 va xeshlar, veb-server va Windows hodisalari loglarini tahlil qilish.",
    labs: [grepAndPipes, encodings, webLogInvestigation, windowsEvents],
  },
  {
    id: 'dasturlash',
    title: 'Dasturlash: SQL va Python',
    text: "Haqiqiy SQLite bazasida so'rovlar va kod muharririda yozilgan skriptlar: ma'lumotdan javob topish.",
    labs: [sqlBasics, socSql, pyBasics, pyLogs, pyTools, pySqli],
  },
  {
    id: 'tarmoq',
    title: 'Tarmoq va trafik',
    text: "Tarmoqni o'rganish, tcpdump va tshark bilan trafik tahlili: odatiy trafik, ochiq parollar, hujum.",
    labs: [networkRecon, trafficBasics, trafficCleartext, trafficIncident],
  },
  {
    id: 'siem',
    title: 'SIEM va aniqlash',
    text: "Splunk SPL va Sentinel KQL bilan qidiruv, hujumni SIEM'da tiklash, Sigma, Suricata, Zeek va YARA bilan aniqlash.",
    labs: [splBasics, siemIncident, sigmaLab, networkDetection, yaraHunt],
  },
  {
    id: 'windows',
    title: 'Windows (PowerShell)',
    text: "PowerShell asoslari, Windows server auditi va RDP orqali kirgan hujumchiga javob.",
    labs: [winBasics, winAudit, winIncident],
  },
  {
    id: 'kod',
    title: 'Web va kod xavfsizligi',
    text: "HTTP auditi, git tarixini tergov qilish, repozitoriydagi sirlar, SAST va bog'liqliklar.",
    labs: [httpAudit, gitBasics, gitSecrets, codeSecurity],
  },
  {
    id: 'bulut',
    title: 'Konteynerlar va bulut',
    text: "Docker asoslari va xavfsizligi, Kubernetes insidenti, CloudTrail tergovi.",
    labs: [dockerBasics, containerAudit, k8sIncident, cloudTrailInvestigation],
  },
];

/** Terminal labs in the recommended order (group by group). */
export const LABS: Lab[] = LAB_GROUPS.flatMap((g) => g.labs);

const index = new Map(LABS.map((lab) => [lab.id, lab]));

export function getLab(id: string): Lab | null {
  return index.get(id) ?? null;
}
