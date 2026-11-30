// Answers a learner might plausibly type instead of the sample solution: the check must accept the reasonable ones
// and still refuse the wrong ones. Add a line here when a lab check turns out too strict or too loose.
import { expect, it } from 'vitest';
import { createShell } from '../engine/terminal/shell';
import { runLabLine, spl, kql } from './labs/run';
import type { Lab, LabCheckCtx } from './types';
import { dtWeb } from './labs/detectPlan';
import { dtAd } from './labs/detectAd';
import { dtLinux } from './labs/detectLinux';
import { hsReport } from './labs/reportPlan';
import { loadSql } from '../engine/runtime/sql';

const ALT: [Lab, string, string, boolean][] = [
  // [lab, task id, learner line, should pass]
  [dtWeb, 'not-tester', spl('index=waf NOT clientip=198.51.100.50 | stats count by clientip'), true],
  [dtWeb, 'detected-only', spl('index=waf action=detected | stats count by uri_path'), true],
  [dtWeb, 'sqli-success', spl('index=web clientip=203.0.113.99 uri_path=/api/qidiruv | sort - bytes | table uri status bytes'), true],
  [dtWeb, 'sqli-success', spl('index=web clientip=203.0.113.99 uri_path=/api/qidiruv | sort - bytes | head 1'), true],
  [dtWeb, 'lfi-success', spl('index=web clientip=203.0.113.99 uri="*../*" status=200 | table uri status'), true],
  [dtWeb, 'lfi-success', spl('index=web clientip=203.0.113.99 status=200 | search uri=*..* | table uri'), true],
  [dtWeb, 'ssrf-targets', spl('index=web uri_path=/api/preview | rex field=uri "url=(?<target>.+)" | stats count by target'), true],
  [dtWeb, 'spray', spl('index=app event=login result=fail | stats dc(user) as hisoblar by src_ip | where hisoblar>5'), true],
  [dtWeb, 'spray', spl('index=app event=login result=fail | stats dc(user) as n by src_ip | where n > 5'), true],
  [dtWeb, 'challenge-xss', spl('index=app event=note_create "<script" | table note_id user'), true],
  [dtWeb, 'challenge-xss', spl('index=app event=note_create | where match(title, "<script") | table note_id user'), true],
  [dtWeb, 'challenge-xss', spl('index=app event=note_create title="*<script*" | table note_id user'), true],
  [dtAd, 'spray-success', kql('SecurityEvent | where EventID == 4624 and IpAddress == "10.10.20.37" | summarize count() by TargetUserName'), true],
  [dtAd, 'kerberoast', kql('SecurityEvent | where EventID == 4769 | where TicketEncryptionType == "0x17" | summarize dcount(ServiceName) by TargetUserName'), true],
  [dtAd, 'dcsync', kql('SecurityEvent | where EventID == 4662 and Properties contains "1131f6ad-9c07-11d1-f79f-00c04fc2dcd2" | summarize count() by SubjectUserName'), true],
  [dtAd, 'challenge-admins', kql('SecurityEvent | where EventID == 4728 | project TimeGenerated, SubjectUserName, MemberName'), true],
  [dtLinux, 'brute', 'grep "Failed password" /var/log/auth.log | awk \'{print $(NF-3)}\' | sort | uniq -c | sort -rn', true],
  [dtLinux, 'brute', 'grep "Failed password" /var/log/auth.log | grep -oE "[0-9]+\\.[0-9]+\\.[0-9]+\\.[0-9]+" | sort | uniq -c | sort -rn', true],
  [dtLinux, 'uid0', "grep ':0:0:' /etc/passwd", true],
  [dtLinux, 'uid0', "awk -F: '$3==0' /etc/passwd", true],
  [dtLinux, 'suid', 'find / -perm -u=s -type f 2>/dev/null', true],
  [dtLinux, 'suid', 'find / -perm /4000 2>/dev/null', true],
  [dtLinux, 'cron', 'cat /etc/cron.d/*', true],
  [dtLinux, 'process', 'ps aux', true],
  [dtLinux, 'socket', 'ss -tlpn', true],
  [dtLinux, 'socket', 'netstat -tlnp', true],
  [dtLinux, 'accepted', 'grep Accepted /var/log/auth.log', true],
  [hsReport, 'raw-count', 'grep -c "^R-" notes/xom.csv', true],
  [hsReport, 'raw-count', 'wc -l notes/xom.csv', false],
  [hsReport, 'duplicates', 'grep -v dev-old notes/xom.csv | cut -d, -f2 | sort | uniq -d', true],
  [hsReport, 'duplicates', 'cut -d, -f2 notes/xom.csv | sort | uniq -d', false],
  [hsReport, 'sort', 'sort -t, -k3 -rn notes/topilmalar.csv', true],
  [hsReport, 'sort', 'sort -t, -k3 -nr notes/topilmalar.csv | head -6', true],
  [hsReport, 'medium', "awk -F, '$3 >= 4 && $3 < 7' notes/topilmalar.csv | wc -l", true],
  [hsReport, 'medium', "awk -F, '$3>=4 && $3<7 {print $1}' notes/topilmalar.csv | wc -l", true],
  [hsReport, 'redact', "sed -i 's/sessiya=[^ ]*/sessiya=[REDACTED]/' evidence/F-02-request.txt", false],
  [hsReport, 'challenge-package', 'tar -czvf PT-2026-07-hisobot.tar.gz report/ evidence/', true],
];

it('lab checks accept reasonable alternative answers', async () => {
  await loadSql();
  const out: string[] = [];
  for (const [lab, taskId, alt, expect] of ALT) {
    const state = createShell(lab.shell());
    const lines: string[] = [];
    let got = false;
    let shown = '';
    for (const task of lab.tasks) {
      if (task.id === taskId) {
        const ctx: LabCheckCtx = await runLabLine(state, alt, lines, lab.commands);
        got = !!(await task.check(ctx));
        shown = (ctx.siem ? JSON.stringify(ctx.siem.result.rows.slice(0, 4)) + (ctx.siem.result.error ?? '') : ctx.output).slice(0, 260);
        break;
      }
      for (const l of task.solution) await runLabLine(state, l, lines, lab.commands);
    }
    out.push(`${got === expect ? 'OK  ' : 'DIFF'} ${lab.id}/${taskId} expect=${expect} got=${got}\n     ${alt}\n     -> ${shown.replace(/\n/g, ' | ')}`);
  }
  expect(out.filter((l) => l.startsWith('DIFF'))).toEqual([]);
}, 120_000);
