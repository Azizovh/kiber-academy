# KiberAkademiya — working notes for Claude

A local-first learning app that takes a complete beginner to a first cybersecurity job.
Specification: `docs/TZ.md`. Architecture: `docs/ARCHITECTURE.md`. Read both before large changes.

## Talking to the user

- Reply in **Uzbek (Latin script)**. Lesson content is Uzbek; code, comments and commit messages are English.
- The user is the product owner and currently the only learner; not a professional developer. Explain decisions plainly.
- For big features, ask several rounds of questions first, then build in phases without stopping.
- In November 2026 the user asked that finished work be committed and pushed to `origin main`
  (`github.com/Azizovh/kiber-academy`) as it lands. End commit messages with the `Co-Authored-By` line your session specifies.

## State (v1.35.0)

Done: the whole platform, the full roadmap (foundation + 4 specialities + career), **full lessons for all six
foundation stages** (`s0`–`s5`, 52 topics), **the whole SOC / Blue Team track** (`b1`–`b4`, 33 topics:
logs, SIEM and detection, IR and forensics, hunting, automation, cloud logs, purple team, portfolio,
certification), **the Career stage** (`k1-karyera`, 8 topics, written for all tracks), **the whole AppSec
track** (`a1`–`a4`, 28 topics) and **the whole Cloud track** (`c1`–`c4`, 24 topics: servers and networks, AWS,
IAM, cloud network and data protection, monitoring, misconfigurations, CSPM, secrets, Docker, Kubernetes,
Terraform, IaC scanning, cloud IR, zero trust, compliance, portfolio, certification). **Pentest is partial by
decision** (19 topics written: all of `p1` (10) and `p4` (6), plus three `p2` topics — see "Content boundaries"). 77 labs (10–29 tasks each, last one a `challenge`; 3 for the plan's HTML/CSS, JavaScript and PHP lessons; 3 detection labs for its attack modules 2–5; 1 report lab for module 6; 17 follow the course plan's Linux lessons one to one, 9 its network and protocol lessons, 8 its OSINT and recon lessons (rk04 is module 1's closing practice); three are PowerShell on Windows, three traffic
analysis, three Docker/Kubernetes, three Git/code security, two SIEM labs, three detection labs: Sigma with terminal + SIEM tabs, Zeek/Suricata, YARA, two SQL labs and four Python labs with terminal + code editor), 61 CTF challenges (Linux admin, Windows, traffic,
containers, git, SOC logs, SIEM, SQL, Python, AppSec, Cloud included), glossary, interview bank (68 questions: general 12, Pentest 15, SOC 15, AppSec 14, Cloud 12). Final exams (v1.19–v1.20):
one per track — Foundation, SOC, AppSec, Cloud and Pentest (written part only) — see "Exams".

The Cloud lessons take Qaydnoma to AWS (`qaydnoma-web-01`, `qaydnoma.example.com`, 203.0.113.20, VPC 10.10.0.0/16,
account 111122223333, eu-central-1) and reuse the b4 leaked-key story (`ci-deploy`, `backup-svc`, 203.0.113.77,
2026-11-16 UTC) as the c4 incident-response case.

The AppSec lessons share one example app, **Qaydnoma** (a Flask notes app with sharing, an admin panel and a JSON
API): built in a1, its vulnerabilities found and fixed in a2 (with `load_note(id, Action)` as the central
authorization layer and pytest security tests), threat-modelled and scanned in a3, put into CI/CD and containers in
a4, and turned into the portfolio project. Keep using it in later tracks where it fits.

The Pentest lessons follow engagement **PT-2026-07** against Qaydnoma (grey box; tester IP 198.51.100.50; test
accounts tester1, tester2, testadmin; in scope `api.qaydnoma.example.com` and 203.0.113.16/29; `staging` added to
scope by the client, `dev-old` being removed by the client). The p4 report lesson lists its findings F-01…F-06 with
CVSS 3.1 vectors computed by script.

The SOC lessons share one running incident (WS-BUX-014, d.karimova, Word → PowerShell, C2 203.0.113.45,
update-check.example-cdn.net; local time UTC+5, first execution 04:32 UTC). Other tracks may refer back to it.

Not written yet — every topic below has goals and resources only ("map mode"):

| Track | Stage ids | Notes |
|---|---|---|
| Pentest | `p2-web` (13 of 16: the OWASP Top 10 and advanced-attacks modules), `p3-tizim` (all 12) | Paused by decision — see "Content boundaries" |

Topic ids, titles, goals and hours live in `src/content/curriculum/*.ts`. Other backlog is at the end of this file.

## Commands

```bash
npm run dev        # http://localhost:5183
npm test           # engine + content-integrity tests — run after every lesson batch
npm run build      # typecheck + build; REQUIRED before the desktop shortcut shows new content
npm run desktop    # open the built app in an Electron window
node scripts/check-links.mjs   # check external resource links
node_modules/electron/dist/electron.exe scripts/desktop-check.cjs   # after a build: drive dist/ in a hidden
                               # Electron window (PHP lab, detection labs) and print JSON
```

## Adding a lesson

1. Create `src/content/lessons/<stage-id>/<topic-id>.md`. The file name must equal the topic id and the folder the
   stage id. No code change is needed: the lesson, its quiz tab and its flashcards appear automatically.
2. When every topic of a stage has a lesson, add the stage id to `FINISHED_STAGES` in `src/content/content.test.ts`.
3. `npm test`, then `npm run build`.
4. For a release: bump `version` in `package.json` **and** `src/version.ts`, tick the row in `docs/TZ.md` §7.

### How lessons reach the app

Each lesson is its own lazily loaded chunk (`src/content/lessons.ts`, `useLesson`, `loadCards`). Pages that only need
"has a lesson / quiz count / reading time" use `lessonMeta`/`lessonInfo`, which come from `virtual:lesson-meta`, built
from the Markdown by `scripts/lessonMetaPlugin.ts`. A test checks the metadata matches the parsed lessons. Only tests may
import `lessonsEager.ts` — anywhere else it pulls every lesson back into the main bundle.

The share image and home-screen icons in `public/` are rendered by `npx electron scripts/make-og.cjs`.

### Format

Plain Markdown plus `:::` blocks (the marker must be alone on its line; a block ends with `:::`):

```
:::key   :::tip   :::info   :::warn   :::try      callouts (Markdown inside)
:::lab terminal-birinchi-qadam                    one line, no closing marker — link card to a terminal lab

:::quiz
? Question text
- wrong option
+ correct option            (several + lines make it multi-select)
! Explanation of the right answer
:::

:::cards
Front :: Back
:::
```

Glossary reference: `[[term-id]]` or `[[term-id|shown text]]`. Ids are in `src/content/glossary.ts`; add the term there
if it is missing.

### What the content test enforces

More than 3 segments (so at least two callouts), ≥ 5 quiz questions and ≥ 5 cards per lesson; every question has ≥ 3
options, at least one right and one wrong, unique option texts and an explanation; every `[[ref]]`, `:::lab` id and
curriculum `labs`/`ctf` id exists; glossary and curriculum ids are unique; every lab is solvable with its `solution`
commands; every CTF flag matches its hash.

### Pitfalls that already bit

- **`|` inside a table cell** must be written `\|` — also inside backticks.
- **Cards split on the first `::`** — never put `::` in card text (IPv6 addresses, Python slices like `[::2]`).
- **Glossary ids must be bare lower-case slugs** (`[a-z0-9-]`). This is deliberate: Bash tests such as
  `[[ -f file ]]` in code samples would otherwise be parsed as glossary links.
- **No labelled glossary refs inside table rows**: `[[id|text]]` has a raw `|` that splits the cell, and `[[id\|text]]`
  no longer matches the glossary pattern. Link the term in prose instead.
- **Do not bulk-rewrite lessons with a regex inside a shell-quoted `node -e`.** Shell quoting turned `\\|` into an
  alternation once and stripped every `]]` from five lessons. Put such scripts in a file, use plain string
  replacement, and check `git diff` before going on.
- In `:::quiz`, every line must start with `?`, `+`, `-` or `!`; a multi-line question is only allowed before its options.
- **`String.replace(a, b)` treats `$` in `b` as a pattern** (`` $` `` inserts everything before the match). Inserting text
  that contains `$` this way once duplicated half of this file. Use a function replacement or slice and concatenate.
- **No Cyrillic letters.** A Cyrillic "о" slipped into the word `daho` twice. After a batch, search lessons for
  `[а-яА-Я]`. The one deliberate exception is the Unicode example `ў` in `s1-kompyuter/malumot-kodlash.md`.
- **Gate commits on the test exit code**, not on `grep` output: `npx vitest run | grep ... && git commit` commits even
  when tests fail, because grep happily matches the "failed" line. This pushed a broken lesson once.
- Every lesson needs at least two callouts besides the quiz and cards (`:::key`, `:::warn`, `:::tip`, `:::info`,
  `:::try`) — a lesson with only `:::try` fails the segment test.
- Never invent computed values (hashes, Base64, hex, subnets, CVSS scores): compute them with a tool, or leave them out.
- Raw HTML only inside code spans or fences.

### Style of the existing lessons — keep it

- Open with a concrete hook (a scene or a question), not a definition.
- `##` sections, many small tables, ASCII diagrams in code fences, real commands with comments.
- Technical terms stay in English, explained in Uzbek, glossary-linked on first mention.
- Constantly tie back to earlier lessons ("tarmoq bosqichidan eslaysiz…") — the course is cumulative.
- Each lesson states honestly what a tool or control does **not** do.
- End with `:::try` hands-on tasks (with answers), then `## Xulosa` (bullets), then `:::quiz` (8–12 questions) and
  `:::cards` (9–12).
- Use documentation ranges and fictional names: `example.com`, `mybank.uz`, `203.0.113.x`, `198.51.100.x`,
  `10.10.10.x`. No real brands as phishing or attack targets.
- A topic's `minutes` is total study time (lesson + practice), far more than the reading time.

## Content boundaries

Lessons are written from the defender's and the auditor's side: how something works, how it is detected, how it is
fixed. A session that drifted into step-by-step privilege-escalation detail was stopped by the safety filter, and the
lesson was rewritten without it. Practical consequences:

- Explain mechanisms and defences; send learners to legal training platforms (TryHackMe, PortSwigger Academy,
  OverTheWire, Hack The Box) for hands-on exploitation practice. The roadmap already links them per topic.
- Do not write exploit recipes, payload lists, password-cracking or evasion walkthroughs, or malware code.
- The Pentest track therefore concentrates on methodology, scoping and rules of engagement, reconnaissance concepts,
  reading tool output, reporting, and the defensive meaning of each finding.
- Network tools in examples target only the learner's own lab; say so in the lesson.
- In November 2026 a second session was stopped by the safety filter while writing the Pentest lesson on finding
  SQL injection from the tester's side. Do not retry that lesson in any wording. The per-vulnerability Pentest topics
  (p2 vulnerability lessons, p3 privilege escalation and Active Directory attacks) stay in map mode unless the user
  decides otherwise; each vulnerability is already covered defensively in a2. In November 2026 the user chose
  "safe topics only". Written so far: all of p1, all of p4 (report writing, independent boxes, bug bounty,
  red team concepts, how defensive tools detect, certification), and `burp-suite`, `web-razvedka`,
  `pt-web-amaliyot` in p2. `himoyadan-otish` is written strictly as "how AV/EDR detect and what traces a tester
  leaves"; it says outright that evasion is not taught. Keep it that way.
- In November 2026 the `p2-web` and `p3-tizim` topics were restructured to mirror the training centre's plan the user
  teaches from (Notion "Cybersecurity plan", modules 2–5: OWASP Top 10, advanced web attacks, exploitation and network
  security, Active Directory). They stay in map mode — goals worded as detect / prove safely / remediate, resources
  only — and each links a legal practice platform, including the local Uzbek one, HackNow (`r.hacknow`,
  platform.hacknow.uz). Metasploit, exploits and password attacks from the plan's module 4 are the written p1 lessons.
  Two later sessions were again stopped by the safety filter while reading or restructuring this plan: keep this work
  to curriculum structure and resources, never lesson text about carrying out the attacks.

## Kurs rejasi — the training centre's plan (v1.24, in progress)

- `src/content/coursePlan.ts` mirrors the Notion "Cybersecurity plan" (read in full 2026-11-28, 123 pages) module →
  section → lesson: m0 programming (HTML/CSS, JS, PHP, Python, code↔vulnerability), m1 (intro, 17 Linux lessons, network
  basics/OSI/TCP/DNS/HTTP/TLS/traffic/VPN, 15 protocols, OSINT 1–9 + tools, recon 1–9, final machines), m2–m5 attack
  modules (concepts only, no payloads — see Content boundaries), m6 methodology/report/exams/interview/capstone/ethics.
  Each lesson: `terms` (every topic the plan names), links to topics/labs/CTF, `tasks` (platform tasks, ★ = plan's
  core) and `soon` for in-app practice not written yet. Page `/reja` (PlanPage); progress = linked app items done +
  manual ticks (`progress.plan`, `PlanTick { done, at }`, newer wins in `mergeData`, synced, in backups).
- TryHackMe room slugs were checked in the browser (a missing room shows the title "Hacktivities"; a locked one
  "Cyber Security Training"); HTB Academy has no stable module URLs, so tasks link the catalogue. The link checker
  skips template URLs, so check new task URLs by hand.
- Phases done: bash control flow (v1.25), the missing commands (v1.26), one lab per Linux lesson (v1.27:
  `labs/linuxPlanA|B|C.ts`, ids `lx01-navigatsiya` … `lx17-yakuniy`, group `linux-reja`, linked first in each
  `m1-linux-NN` lesson; `runs(line, cmd, ...flags)` in linuxPlanA.ts checks a command line, `-l` matches `-la`),
  network and protocol labs (v1.28: `labs/netPlanA|B.ts` tr01–tr06 for m1-net-*, `labs/protoPlan.ts` pr01–pr03 for
  the 15 m1-proto-* lessons grouped as remote access, mail+DNS, Windows/directory; group `tarmoq-reja`), OSINT and
  recon labs (v1.29: `labs/osintPlan.ts` os01–os04 on the fictional Qaydnoma MChJ at `qaydnoma.example`, with
  lab-only stand-ins `qidir` (search operators), `subfinder`, `theharvester`, `sherlock`, `shodan`, `searchsploit` —
  real CVEs with their real affected ranges, no exploit code — and `crt.example`/`breach.example`/`pwned.example`
  hosts; `labs/reconPlan.ts` rk01–rk03 on 10.10.40.0/24 under a written scope; group `osint-reja`), HTML/CSS and
  JavaScript labs (v1.30: `labs/codePlan.ts` web01-html-css, js01-javascript; group `dasturlash-reja`), real PHP and
  its lab (v1.32: `labs/phpPlan.ts` php01-php, hidden tests through `phpCases` in that file). All eight phases are done.
  v1.33 (user's choice, 2026-11-30): detection labs for modules 2–5, group `aniqlash-reja` — `labs/detectPlan.ts`
  dt01-veb-hujumlar (SPL; WAF index with `action` blocked/detected, /api/* left in detection-only mode, tester
  198.51.100.50 vs attacker 203.0.113.99, spraying + IDOR in the audit log), `labs/detectAd.ts` dt02-ad-hujumlar (KQL
  `SecurityEvent`; real replication GUIDs for DCSync), `labs/detectLinux.ts` dt03-linux-iz (terminal triage of a
  compromised server). Logs hold only well-known test strings and traces, never working attack steps.
  v1.35: `labs/reconFinal.ts` rk04-mashinalar (two machines on 10.10.50.0/24, few hints, recon cards) for
  m1-yakun-mashinalar; m1-kirish links terminal-birinchi-qadam and python-vositalar (its "Python recon script" term
  needs a network, which Pyodide lacks). Every module 1 lesson now has a lab.
  v1.34: `labs/reportPlan.ts` hs01-hisobot (group `hisobot-reja`, linked from m6-metod/hisobot/capstone): editor +
  terminal, builds the PT-2026-07 report from raw notes; uses only the p4 lesson's computed CVSS scores.
  Shell-quoted `node -e` patches once wrote `\b` as backspace bytes into a lab's regex: patch regexes with Edit.
  Glossary: 129 plan terms added 2026-11-29 under the "v1.31" comment in glossary.ts (551 in all; modules 2–6 as
  concepts with defences only). When a phase adds a lab, link it from the
  lesson and drop the lesson's `soon`.

## Accounts and cloud sync (v1.8.0)

- Optional sign-in through Supabase (email + password everywhere, Google on the website only; Electron cannot take an
  OAuth redirect to `file://`). Without `VITE_SUPABASE_*` keys the app is local-only, exactly as before — keep that
  path working. Setup guide for the user: `docs/SUPABASE.md`; schema and RLS: `supabase/schema.sql`.
- PKCE flow on purpose: the implicit flow puts tokens in the URL hash, which HashRouter owns.
- `services/sync.ts` stores the whole local state as one JSON row (`user_state.data`) plus `summary` for the admin page.
  Every save is read-merge-write with the pure rules in `engine/merge.ts` ("keep the furthest progress", idempotent).
  Consequence: deletions (a cleared note) can come back from another device; the full reset writes the cloud copy
  directly (`resetEverywhere`). Adding a store means adding it to `SyncData`, `readLocal`, `applyLocal` and the merge.
- Admin = `profiles.is_admin`, set only by SQL in the Supabase dashboard; users cannot update that column.
- Lab runs are saved (v1.23): `LabProgress.run = { step, journal, at }` in the progress store, so it syncs with `labs`.
  The journal holds every terminal line, SIEM search (`spl>`/`kql>`) and editor save (`edit> {json}`, consecutive
  saves of one file collapse); LabPage saves after each command and edit and, on opening, replays it with
  `replayJournal` (`labs/run.ts`) before showing the terminal — the simulator is deterministic, so files, cwd and
  history come back. `mergeLab` keeps the run with the newer `at`; finishing or restarting a lab writes an empty run
  with a fresh stamp so an older run from another device does not return. A content test replays half of every lab's
  solution and solves the rest. Leaving the tab sends a pending cloud save at once (`visibilitychange` → hidden).
  A lab command must therefore stay deterministic for the same input (no Math.random in lab state).
- Vercel hosts the site (`cbersecurity-learning-platform.vercel.app`) and deploys from GitHub; env vars live there.
  For the desktop shortcut the same keys go into a local `.env` before `npm run build`.

## Terminal simulator

`src/engine/terminal/`: `bash.ts` (v1.25: lexer → AST → maybe-async interpreter: lists ; && ||, pipelines, redirects
> >> < 2> 2>&1 >&2 &> /dev/null, quoting, $VAR ${VAR:-x} ${#x} ${x%pat} ${x#pat} ${x/a/b}, $(...) and backticks,
$((...)) and ((...)), globbing and word splitting, if/elif/else, for (list and C-style), while/until, break/continue,
functions with local/return, { } and ( ), builtins [ test [[ read shift set source; `set -e`; a step budget against
endless loops), `shell.ts` (runArgv, redirect writing, globbing, `execLine` sync / `execLineAsync`; scripts via `bash f`
or `./f` go to `runScriptFile`), `commands.ts` (file and text basics), `system.ts` (processes, systemd services, sockets: ps, pgrep, kill,
systemctl, journalctl, ss — a lab describes them in `ShellInit.system`), `text.ts` (awk, sed, jq, sha256sum subsets).
Single quotes keep `$` literal, as in bash. Labs may add their own commands (`Lab.commands`, e.g. curl, nmap). Every
lab and terminal CTF has a scripted solution that the content tests run.
v1.26 added the course plan's missing commands: `admin.ts` (printf, locate, whereis, chgrp, umask — applied to touch/
mkdir/redirects, getcap/setcap via `FsFile.caps`, top/htop, killall/pkill, service, hostnamectl, printenv, lsblk, mount,
at/atq/atrm, dpkg, mousepad), `jobs.ts` (`cmd &` in bash.ts, jobs/fg/bg/kill %n, nohup → nohup.out, sleep, watch — nothing
runs in parallel; long-running commands stay "Running"), `archive.ts` (tar -czvxtf -C, gzip/gunzip/zcat, zip/unzip,
7z: magic bytes + Base64 JSON, no real compression), `netextra.ts` (netstat, scp to/from `NetHost.files`, ssh — no remote
shell, shows first-connection and -L/-R/-D, ssh-keygen), `recon.ts` (whois from `ShellInit.whois`, else only the true
facts of RFC 2606/5737/1918; exiftool reads PDF /Author ... and `withMeta()` blocks), `crypto.ts` (md5sum/sha1sum via
`hashes.ts`, checked against Node crypto; openssl dgst/base64/rand — counter-based, replayable — x509/s_client on
`makeCert()` PEMs). `FsNode.group` is ls -l's group column (chgrp, chown user:group). cat goes on after a missing file.
v1.27: `screens.ts` + `components/TerminalScreen.tsx` — nano (^O ^X ^K ^U ^G; no ^W, the browser closes the tab),
vim (normal/insert/command, i a o O A I x dd gg G, :w :wq :x :q :q!) and less (Space b j k g G /word n q) take over the
terminal through `ShellState.requestScreen`; in pipes, scripts and tests less prints like cat and the editors explain
themselves. Their saves go to `ShellState.onFileSaved`, which LabPage journals as `edit>` lines (lab solutions use
`edit(path, text)` followed by the `nano FILE` line). `sudo` runs only these four through `ctx.runMaybe` (async);
`crontab -e` opens nano and journals the installed spool file. Editor state lives in refs and the caret is placed in a
layout effect, not a timer: keys arrive faster than renders, and hidden windows throttle timers. Some keyboards and the
Browser pane's tool send Shift+; / Shift+g — `keyOf()` maps them to ":" / "G". `serve.ts`: `python3 -m http.server`
and `nc -l` register themselves only when started with `&` (`ShellState.background`, set by bash's execBackground with
the job's `> file` target); curl/wget to localhost read the served directory and append to the job's access log, `nc
127.0.0.1 PORT < file` delivers into the listener's redirect file (one connection, then it exits); kill/killall/pkill end
them (a server counts only while its process row exists). curl has -X -d -H -b -c (Netscape jar) -v -u -A; a lab web page
may be a function of `HttpRequest` (method, headers, body, cookies). Also `seq`, `tail -f` (last lines + a note), $PATH/
$SHELL, `dig TYPE NAME`, `ls LINK-TO-DIR`, `file` on ELF, `fileWith()` (group, caps) and `dir(..., group)` in lab specs.
v1.28: `services.ts` — the global `nmap` (states open/closed/filtered from `NetHost.ports`/`filtered`, `-sU` from `udp`,
`-sV -sC -O -Pn -p- -oN`, `--script` prints `NetHost.nse["PORT/script"]` the way nmap does: first line after the name,
block ends with `|_`; `-Pn` needed for hosts with `ping: false`; the analysis lab still has its own nmap), `ipcalc`,
`smbclient -L/-N/-U/-c 'ls|get'`, `snmpwalk -v2c -c` (wrong community → Timeout), `ldapsearch -x -H -b -D -w FILTER
ATTRS` (anonymous refused → result 50), `dialog()` — SMTP/POP3/IMAP/FTP/HTTP/Telnet answers to lines piped into `nc
HOST PORT`, and `curl ftp://`. net.ts: DNS records (aaaa, cname — followed like a resolver, soa, `zone` with axfr and
`recursion`), `dig @server`, `axfr`, `+trace`, `-t`; `host -t/-l`, `nslookup -type=`; internal hosts (`via: [bastion]`)
time out unless reached through `curl -x`/`--socks5` or an `ssh -f -N -L/-D` forward (serve.ts `fwd`, ssh registers
with -f or `&`); `HttpRequest.client` is the address the server sees; `curl -w '%{http_code}'`, `-o /dev/null`; `ip -6 a`.
crypto.ts: `s_client -tls1|-tls1_1|-tls1_2|-tls1_3` against `tls.versions`, `-showcerts` with `tls.chain`, `-starttls`;
`enc -aes-256-cbc -pbkdf2 -k` and `genpkey`/`pkey -pubout`/`pkeyutl -encrypt|-decrypt` with simulated file formats and
real behaviour (wrong password or key fails). sed takes several commands separated by `;`.
v1.29: `webrecon.ts` — `whatweb` (headers + HTML title/meta generator), `nikto -h` (missing headers, robots.txt entries,
known risky paths only when the site serves them), `ffuf -u .../FUZZ -w -mc -fc -fs -fw -e -H -recursion -s -o`
(default match 200-299,301,302,307,401,403,405,500), `gobuster dir|dns|vhost`, `fping -a -g`; fetchPage routes by the
`Host` header among hosts sharing an IP (virtual hosts) and is exported. nmap: `-oG`/`-oA`, `-sS`/`-O`/`-sU`/`-A` need
root ("requires root privileges"), NSE categories by script name (default, safe, vuln incl. *backdoor*, auth incl.
*-anon*, discovery). exiftool: `-r DIR`, `-all=` (strips PDF info and the meta block, keeps FILE_original).
Also `files.ts` (ls/grep/find/cp/... with most real flags), `users.ts` (users, cron, apt, env, date, uname), `net.ts`
(ip, ping, dig, nc, curl, wget on simulated hosts) and `docs.ts`: one entry per command with flag rows and examples,
used by `help`, `man`, the /buyruqlar page and lab teaching notes. A lab task's `teach: ["cmd", "cmd FLAG"]` shows that
flag's row before the task (TeachPanel); a content test fails if the doc or flag row is missing — add the row to
`docs.ts` first. `challenge: true` marks the final task, which has a vaguer hint on purpose. Lab checks compare with
values computed from the lab's own data, never hand-typed counts.

**PowerShell** (`src/engine/pwsh/`): a lab whose `shell()` returns `windows: WinSpec` gets a PowerShell 7 terminal
(`ShellState.win`; `execLine`, `promptPath` and `complete` dispatch on it). `fs` is the C:\ drive (`Users/talaba` =
`C:\Users\talaba`; names match case-insensitively). `parse.ts` (argument vs expression mode, script blocks, hashtables,
`[Type]::Member`), `eval.ts` (object pipeline, parameter binding with prefixes, aliases, PS7 concise errors),
`format.ts` (table for ≤4 properties or a `view`, list otherwise; `group`/`header` for directory and event listings),
`cmdlets/` (files and registry, processes/services/tasks/users/CIM, network and firewall, Get-WinEvent and Defender),
`docs.ts` (`PS_DOCS`, category `powershell`, merged into `ALL_DOCS`). Lab checks read `state.win` (services, tasks,
registry map keyed by lower-cased `HKLM:\...` path, firewall, defender). Doc names must not clash with Linux docs —
native tools are `whoami.exe`, `hostname.exe`, `ping.exe`. Shell heredocs mangle backslashes: write Windows content
with the Write tool and `String.raw` (`W`) in lab files.

**Traffic captures** (`pcap.ts`, `pcaptools.ts`, `pcapBuild.ts` in `src/engine/terminal/`): a capture file is the pcap
magic bytes plus Base64 JSON of `Pkt` records (addresses, ports, TCP flags, text payload, DNS/ICMP/ARP/TLS details), so
`file` recognises it and `cat` shows noise. `dissect()` turns packets into frames with Wireshark field names
(`ip.addr`, `tcp.stream`, `http.request.uri`, `dns.qry.name`, `ftp.request.arg`, `tls.handshake.extensions_server_name`...).
`tcpdump -r` (BPF subset, `-n/-nn`, `-A`, `-X`, `-e`, `-w`), `tshark -r` (display filters, `-T fields -e`, `-z conv|
endpoints|io,phs|io,stat|follow`) and `capinfos` print like the real tools. Labs build captures with `Capture`
(`dns`, `tcp` sessions with exchanges, `tls`, `probe`, `ping`, `arp`) and compute expected answers with `dissect`.

**Containers** (`docker.ts`, `kube.ts`, `yaml.ts`, `templates.ts` in `src/engine/terminal/`): `ShellInit.docker`
(images with layers, vulns, secrets, fs; containers with config, logs, procs, diff, fs) drives `docker` (ps/images/
inspect -f/history/logs/exec/run with hardening flags/stop/rm/rmi/top/stats/port/diff), `trivy image` and `hadolint`
(real DL rule codes). `ShellInit.k8s` (namespaces, nodes, pods, deployments, services, secrets, RBAC, network
policies, events) drives `kubectl` (get with -n/-A/-o wide|yaml|json|jsonpath/-l, describe, logs, exec, top,
auth can-i with --as, delete, scale, apply -f, cordon). `docker exec`/`kubectl exec` run in a per-container
`ShellState` built from the container's fs and env. Go templates and JSONPath live in `templates.ts`; YAML subset
in `yaml.ts`. Vulnerability data in labs uses real CVEs with their real affected/fixed versions only. When array
literals of lab objects mix different keys (secrets data, pods with/without logs), TypeScript widens them — add a
type assertion (`<KPod[]>`, `<K8sSpec['secrets']>`).

**Git and code security** (`git.ts`, `codesec.ts`): `ShellInit.git` describes repositories commit by commit
(`changes` per commit, `branch`/`from`/`merge`, `orphan` for reset-away commits, explicit `reflog`, `stash`,
`worktree` edits); the working tree is written into `fs`, ids are computed (labs get them with `idOf`, which runs
`createRepos` on a throwaway root). `git` covers status/log (-S, --author, --grep, --stat, -p, --format, --diff-filter,
A..B, -- path)/show (REV:path)/diff/blame/grep/branch/switch/checkout/add/rm --cached/commit/restore/reflog/stash/
check-ignore/filter-repo (--path --invert-paths, --replace-text; needs --force; drops remotes, reflog, stash).
`gitleaks git|dir|detect` uses gitleaks' rule IDs and scans refs + stash (not orphans); `npm audit|audit fix|ls`
reads package-lock.json against `ShellInit.npm.advisories` (real GHSA ids only); `semgrep --config` runs the lab's
pattern-regex rules. `sed` uses basic regex like GNU sed (`-E`/`-r` for extended). **Fake secrets in source files
are assembled from parts** (`fake('sk_', 'live_', ...)`): GitHub push protection rejected a commit with a literal
fake Slack webhook URL.

**SIEM** (`src/engine/siem/`): `ShellInit.siem` (`indexes` of `SiemEvent`s for Splunk, `tables` of rows for Sentinel,
`lookups`, a fixed `now`; times are Unix seconds UTC) gives a lab or CTF the SIEM pane (`panes: ['siem']`, or
`['terminal', 'siem']` for tabs over one shared machine). `spl.ts`: implicit `search` (whole-token term matching,
OR binds tighter than AND, `!=` vs `NOT`, earliest/latest) plus where, eval (`expr.ts`, Splunk eval semantics:
bare words are fields, `where` is case-sensitive), stats, eventstats, timechart, chart, bin, table, fields, rename,
sort, head, tail, reverse, dedup, top, rare, rex, lookup, inputlookup, fillnull, mvexpand, makeresults; no
subsearch, it says so. `kusto.ts`: where, project(-away/-rename), extend, summarize (count_/dcount_X names,
arg_max, expressions over aggregates), sort/order (desc by default), take, top, count, distinct, join
(inner/innerunique/leftouter/leftanti/leftsemi), getschema, render; unknown columns are errors. Errors use the real
products' wording. Lab solutions write SIEM searches as `spl('...')` / `kql('...')` (`labs/run.ts`, lines
"spl> q"); a check gets `ctx.siem = { lang, query, result }`, and helpers `colIs`, `oneNumber`, `rowWhere` in
`labs/siem.ts`. Lab data is generated with the seeded `prng`, and expected answers are computed from it. The
reference docs are `siem/docs.ts` (names `spl:stats`, `kql:summarize`, shown by `title`); teach entries use those
names. The SOC incident data (`labs/siemIncident.ts`) follows the timeline in `b3-ir-forensics/ir-hisobot.md`;
`buildIncident(extend)` adds lab-specific events before the Defender tables are derived.

**Detection tools** (`sigma.ts`, `suricata.ts`, `zeek.ts`, `yara.ts`, shared file helpers in `toolio.ts`, docs in
`detectDocs.ts`, category `aniqlash`): `sigma check|convert -t splunk -p sysmon|-t kusto -p microsoft_xdr` (modifiers
contains/startswith/endswith/all; no re/cidr; adds EventID per logsource category — SIEM data for Sigma labs carries
`EventID` as well as `EventCode`); `suricata -r pcap -S rules -l dir [-T]` writes fast.log and eve.json (sticky
buffers http.*/dns.query/tls.sni, flow, flags, threshold, detection_filter; HOME_NET from
/etc/suricata/suricata.yaml; per-packet matching); `zeek -r pcap` writes conn/dns/http/ssl.log in the cwd and
`zeek-cut` reads stdin (`cat conn.log | zeek-cut ...`, the shell has no `<`); `yara` (text/wide/nocase/fullword, hex
with wildcards and jumps, regex, uint16(0), filesize, N of them; unreferenced strings are errors, no modules); `strings
-n/-e l/-t`. Lab files hold binary samples as one character per byte (`pe()`, `wide()` in `labs/yaraLab.ts`). Checks
that need to run a tool use a `quiet` helper that removes the call from the learner's history. `sed` replacement
follows GNU sed (`\` is one backslash, `&` the match, `$` literal).

**SQL and the code editor** (v1.17): `engine/runtime/` holds WebAssembly runtimes loaded on demand — `sql.ts`
(sql.js; `loadSql()` is async, everything after it is sync). A lab or CTF lists them in `runtimes: ['sql']`; the lab
page shows a loading card until they are ready (`useRuntimes`), and `content.test.ts` awaits `loadSql()` at the top.
`ShellInit.sqlite` maps absolute paths to SQL scripts that become real database files (bytes stored one character per
byte; `file` says "SQLite 3.x database"). `sqlite3` (`terminal/sqlite.ts`) is one-shot only: `sqlite3 [-box|-column|
-csv|-json|-line|-header] DB "SQL"` or `".tables" ".schema" ".indexes" ".read file.sql"`; it writes changes back and
records `state.sqliteLast` (result sets), which checks read through `labs/sqlHelpers.ts` (`lastResult`, `column`,
`sameSet`, `hasRows`, `expectRows`/`queryDb` against the lab's own database — expected answers are always computed).
The `editor` pane (`components/CodeEditor.tsx`, CodeMirror, lazily loaded) lists text files under `Lab.editor.root`,
autosaves into the shared shell's fs and re-reads files when its tab is shown. Docs: `terminal/sqlDocs.ts`
(`sqlite3` plus `sql:select`, `sql:join` ... shown by title, category `sql`). Electron loads WASM from `file://`
without problems (fetch works there; checked). **Bash heredocs in this environment can halve backslashes** — write
scripts that contain regexes or `\n` with the Write tool, not `cat <<EOF`.

**JavaScript** (v1.30, `terminal/nodeCmd.ts`): `node FILE|-e|-p|--version` runs the learner's code in the page (not a
worker), so `require('fs')` (readFileSync/writeFileSync/appendFileSync/existsSync/readdirSync on the lab fs), `path`,
local `require('./x')` with `module.exports`, `process.argv/env/exit` and `fetch` (fetchPage on the lab network, a
Promise resolved at once) work synchronously against the simulator. The body runs inside an async function (top-level
await works); `guardLoops()` inserts `__guard()` into every braced loop (1 000 000 iterations or 3 s → RangeError);
window/document/localStorage/globalThis are shadowed with undefined parameters; promise chains get 50 microtask turns
after the body, fake `setTimeout` callbacks run afterwards in delay order. console.log follows util.inspect (long
top-level values one entry per line). No ES modules. Hidden tests: `labs/jsHelpers.ts` `jsCases(file, fn, [[args,
expected]])`, like pyCases. Vite dev pitfall met here: two quick writes to commands.ts left the browser on a stale
cached module (`COMMANDS.node` undefined) — restart the dev server when a new command is missing only in the browser.

**PHP** (v1.32, `runtime/php.ts`, `phpCore.ts`, `php.worker.ts`, `terminal/phpCmd.ts`): real PHP 8.3 from php-wasm —
`@php-wasm/universal` + the asyncify build of `@php-wasm/web-8-3` (alias `php-wasm-8-3` in vite.config.ts, so only one
~18 MB wasm lands in dist; the package index would add the JSPI build and the intl extension) in a module Web Worker;
`@php-wasm/node-8-3` (dev dependency) runs the same code in-process for tests. A PHP instance can run `php` only once,
so every run builds a fresh one (~0.2 s), mirrors the lab's files in (python.ts `snapshot`/`applyChanges`), runs
`php -d log_errors=0 -d html_errors=0 ...` and reports changed files. php-wasm ignores max_execution_time: the page
terminates the worker after PHP_TIME_LIMIT (10 s) or on Ctrl+C and starts a new one. `php FILE|-r|-l|-f|-v`; `-S` and
the interactive mode explain themselves. A lab lists `runtimes: ['php']`. Lab solve tests have a 30 s timeout because
PHP checks run PHP. Checked in the browser and in Electron (2026-11-30: worker from file://, endless loop stopped at
10 s, PHP usable again afterwards).

**Python** (v1.18, worker since v1.21): Pyodide (CPython 3.14 in WebAssembly, ~13 MB) runs in a Web Worker
(`runtime/python.worker.ts`); `runtime/python.ts` is the page-side facade, `runtime/pyCore.ts` the code next to Pyodide
(bootstrap, file mirroring, capture). Each run sends a snapshot of the lab's files and gets back only what the program
created, changed or deleted. Stop (Ctrl+C, the terminal's stop button) and a watchdog (TIME_LIMIT 10 s + 3 s, for code
stuck in one C call such as a backtracking regex) terminate the worker and start a fresh one. Where a worker cannot start,
and in tests (Node), the same code runs in-process ("inline" mode). Running is asynchronous: commands may be
`AsyncCommand`s, and the shell's pipeline code uses `terminal/maybe.ts` (`andThen`, `each`) so that lines without
python3 stay synchronous. `execLine` is sync and python3 refuses there (also under sudo, find -exec, xargs, docker exec);
`execLineAsync` is what the terminal and `runLabLine` use. A lab task's `check`/`feedback` may return a Promise (only
`pyCases` does); exam checks stay synchronous. Live output: python3 passes `live` when its output goes to the screen
(`!ctx.piped`), and the terminal shows those lines while the program runs (`watchPythonOutput`, flushed by a 50 ms timer —
`requestAnimationFrame` never fires in a hidden pane or a minimised window); the finished output then replaces them.
The same live channel (`ShellState.liveOutput`, set by TerminalView) shows a running line's own output, so a script's
question is visible while `read` waits; `read` asks through `ShellState.requestInput` (TerminalView shows an input
line; Ctrl+C ends the script). Lab checks use sync `execLine`, which neither streams nor asks. Replays of saved lab
runs happen before TerminalView mounts, so a journaled `read` gets EOF. LabPage replays a run once per page: React
development mode mounts effects twice, and two concurrent replays doubled every `>>` line. **Never export a function named `then` from a module**: dynamic
`import()` treats the module as a Promise and every test suite failed to load. Electron runs the worker from `file://`
(checked with a hidden window in v1.21). In the browser Pyodide is
served from `public/pyodide`, which `scripts/copy-runtimes.mjs` fills from `node_modules/pyodide` before
`npm run dev` / `npm run build` (gitignored; Vercel runs the prebuild hook too); in tests `loadPyodide()` reads the
package directly. `runPython` mirrors the lab's file system into Pyodide's (every top-level dir except Pyodide's own;
under `/home` each user dir), runs `_ka_run` (runpy, fresh user modules each run, argv, cwd, tracebacks without
runtime frames, a `sys.settrace` deadline of 10 s against endless loops, output capped) and copies created, changed
and deleted files back. `python3 FILE|-c CODE|--version`; `python` and `pip` only explain themselves. Python's own
`sqlite3` works on the lab's database files. Hidden tests: `labs/pyHelpers.ts` `pyCases(file, func, [[args, expected]])`
spreads `check` + `feedback` into a task — it imports the learner's file (main block not run), calls the function
(expected values are Python literals computed from lab data in TS; `'raises ValueError'` expects an exception) and the
lab page prints the first failing case in amber (`LabTask.feedback`, `CommandMessage { warn }`). Sample solutions write
files the way the editor would: `edit(path, content)` and `editFn(path, func, body)` lines in `labs/run.ts`.

## Exams (v1.19–v1.20)

- One exam per track (`src/content/exams/`): `<track>Bank.ts` holds the question bank as text (`## topic`, then quiz-style
  `? - + !` lines; written with `§` for the backtick because the bank is a `String.raw` template), `<track>.ts` the
  topics (each maps to roadmap stages, for readiness and recommendations) and the practicals, `index.ts` the list and
  `trackReadiness`. `index.ts` imports the terminal shell first: entering the engine through `text.ts` breaks a cycle.
- Rules live in `EXAM_RULES` (`engine/exam.ts`): 30 questions drawn evenly per topic with a seed, 45 + 45 minutes, pass 70%,
  theory 60% / practice 40%, retake after 24 h. Readiness = exam 0.5, lessons 0.2, labs 0.15, CTF 0.15.
- **Wrong options must look as plausible and as long as the right one.** The first Foundation bank let "pick the longest
  option" pass (48 of 56); a content test now fails when a right option is >1.25× the longest wrong one, or is the longest
  (or the shortest) in more than 40% of single-answer questions. Keep right answers short, lengthen wrong ones with
  plausible detail, and put the reasons in the `!` explanation. Every new bank failed this check at first — run it early.
- The Pentest exam's practicals stay inside the content boundaries: reading saved nmap results against the scope,
  `dig` on the lab's own DNS and the findings database (F-01…F-06 with the lesson's computed CVSS). No exploitation.
- Simulator gaps met while writing practicals: `grep` takes the pattern as a JavaScript regex (`|` is alternation, so
  `'|safe'` matches everything) and has no `-f`.
- Practicals are new scenarios (not the lesson incidents), solved in any order, without hints. A task's check must
  demand the answer itself ("print only the IP", a SIEM column), not output that dumping a file would also give.
  The exam page ignores lines that only print text (`echo`, `printf`, `seq`), so typing a guessed answer does not count.
- `store/exams.ts`: finished attempts (synced, union by id) and the active attempt (this device only; timers are
  deadlines, so a reload does not stop the clock; terminal state is not kept, accepted answers are).

## UI quality checks

- `scripts/ui-audit.js` is a browser-console audit: paste it into the running app (or `eval` it from
  `fetch('/scripts/ui-audit.js')` in the dev server), then `await kaAudit()` — `{ links: true }` also opens every
  internal link. It reports horizontal overflow, WCAG AA contrast against the real (blended) background, unnamed
  buttons/links, unlabeled form fields and internal links that redirect. Run it at 375 px and 768 px and in both
  themes after UI changes; screenshots alone missed every issue it found.
- Found and fixed with it in November 2026: onboarding (the first screen) ran 36 px off a 375 px phone because the
  centered grid had no explicit column; the command reference table overflowed phones and tablets on space-less
  registry paths; light-theme accent, track tones and callout colours were 3.3–4.4:1 on their own soft tints. Light
  tokens in `tokens.css` are now chosen to keep 4.5:1 on their tint over `--surface-2` — keep that when adding colours.
- In a hidden Browser pane timers are throttled and a long `javascript_tool` call times out after 45 s: run long
  checks in the background and poll, or pass a short `routes` list.
- Wait ~2 s after switching `data-theme` before auditing: buttons have a 0.15 s colour transition, and in a hidden pane
  the audit once measured mid-transition colours (1.1:1 and 1.6:1 reports that vanished on a re-run).

## Code conventions

- React 19 + TypeScript (strict) + Vite, zustand with `persist`, `HashRouter`, hand-written CSS with tokens in
  `src/styles/tokens.css` (dark default, light via `data-theme`). No UI framework, no Tailwind.
- Three layers, kept apart: `content/` is data, `engine/` is pure functions with tests, `store/` holds state.
  Derived values (status, percentages, dates, streak) are computed, never stored.
- UI strings are Uzbek and live in the components (single-language by decision; see TZ §7).
- Comments say why, not what. Match the surrounding style.
- The terminal simulator prints real English error texts on purpose ("Permission denied").

## Environment facts

- Windows 11. An Application Control policy blocks freshly built unsigned executables, so the packaged
  `release/*.exe` does not run on this PC and the NSIS installer cannot be built. Do not try to get around it.
  The desktop app is launched through `KiberAkademiya.lnk`, which starts the stock
  `node_modules\electron\dist\electron.exe` with this folder. It loads `dist/`, hence `npm run build`.
- npm here skips dependency install scripts: after a fresh install run `node node_modules/electron/install.js`.
- Browser and desktop window keep separate localStorage; progress moves between them via Sozlamalar → Ma'lumotlar.

## Backlog beyond lessons

- Python in the browser has no network (socket, requests): those lesson parts are still practised on the learner's
  own machine. python3 has no stdin. A screen-bound line inside a script that is itself piped (`bash x.sh | grep`)
  still shows its raw lines live until the run ends.
- bash.ts (v1.25) has no case ... esac, heredocs (<<), arrays, here-strings or job control; it says so. Endless loops stop
  after 10 000 iterations / 20 000 commands per line.
- OWASP Top 10 follows the 2025 edition since v1.22 (checked against top10.owasp.org/2025 in November 2026: A01 Broken
  Access Control incl. SSRF, A02 Security Misconfiguration, A03 Software Supply Chain Failures, A04 Cryptographic Failures,
  A05 Injection, A06 Insecure Design, A07 Authentication Failures, A08 Software or Data Integrity Failures, A09 Security
  Logging and Alerting Failures, A10 Mishandling of Exceptional Conditions). The s5 lesson keeps a 2021 → 2025 mapping
  table; other lessons name a category's place in both editions. The site gives no release date — do not invent one.
- No subject-matter expert has reviewed the lessons; the tests check structure, not facts.
- Links were last checked at v1.34 (2026-11-30): 199 links, 186 answer, the other 13 are the same bot checks and
  unreachable hosts as at v1.20 (plus crt.sh's JSON API in a lesson code sample, which often answers 502). The course
  plan's task URLs are templates the checker skips: the 33 non-TryHackMe ones answered (fetched by script); the 54
  TryHackMe rooms were checked by title in the browser on 2026-11-28. Earlier notes (v1.20) follow:
  (`node scripts/check-links.mjs`, which also reads lesson Markdown and skips
  example/simulated addresses, API endpoints and URL templates from code samples): every real link answers, HackNow
  included, or is behind a bot check (Cloudflare "Just a moment" on rhinosecuritylabs.com and abuseipdb.com;
  cloudflare.com/learning, securityheaders.com and linkedin.com open in a browser).
  `git-scm.com`, `catb.org` and `neverssl.com` cannot be reached from this network at all and were not verified.
- Lessons must not use real domains as examples: the v1.16 check found `bank.uz`, `shop.uz`, `tolov.com`,
  `gooogle.com`/`paypa1.com` and others; they now use `mybank.uz`, `rnybank.uz`/`mybamk.uz` for look-alikes, and
  `*.example` / `*.example.com` for attacker and placeholder sites.
- Main JS is ~420 kB (~133 kB gzip; it was ~640/190 before November 2026): lessons, secondary pages, onboarding and
  the Supabase client are separate chunks. `services/supabase.ts` exposes `cloudEnabled` and `getSupabase()` (a
  memoised dynamic import) — never import `@supabase/supabase-js` statically, or ~210 kB returns to the first load
  (a keyless build then never downloads it at all). Most of what is left is react-dom (~200 kB), react-router and
  the curriculum. Measure with a sourcemap build before guessing: `vite build --sourcemap` and attribute bytes per
  source from the map.
- v2 (see TZ): AI tutor, Russian/English interface, code signing for a real `.exe`.
