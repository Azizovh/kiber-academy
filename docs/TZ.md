# KiberAkademiya — Texnik topshiriq (TZ)

Versiya: 1.0 · Sana: 2026-11-16

## 1. Maqsad

KiberAkademiya — kiberxavfsizlikni **noldan ishga kirish darajasigacha** olib chiquvchi o'quv dasturi.
Kiberxavfsizlik nima ekanini bilmaydigan odam dasturni ochib, undagi reja bo'yicha har kuni o'qib,
oxirida Junior Pentester / SOC Analyst / AppSec / Cloud Security lavozimlaridan biriga
hujjat topshira oladigan bo'lishi kerak.

Dastur uch savolga doim javob beradi:

1. **Hozir nima o'rganishim kerak?** — keyingi mavzu har doim aniq.
2. **Buni qayerdan va qanday o'rganaman?** — dars, test, amaliyot va eng yaxshi tashqi manbalar bir joyda.
3. **Qayerdaman va qachon tugataman?** — progress, kunlik maqsad va taxminiy tugash sanasi.

## 2. Foydalanuvchi va ishlatish sharoiti

| | Hozir (v1) | Keyin (v2+) |
|---|---|---|
| Foydalanuvchilar | 1 kishi | ko'p foydalanuvchi |
| Ishga tushish | Windows `.exe` (yoki brauzerda lokal) | sayt + `.exe` |
| Ma'lumot saqlash | kompyuterning o'zida (localStorage) | Supabase bilan sinxronlash |
| Internet | shart emas (tashqi manbalardan tashqari) | kerak |
| AI-ustoz | yo'q, arxitekturada joyi bor | ulanadi |

Boshlang'ich daraja: **to'liq noldan** — o'quvchi kompyuterdan oddiy foydalanuvchi sifatida foydalana oladi, xolos.

## 3. Savol-javobda qabul qilingan qarorlar

| Savol | Qaror |
|---|---|
| Joylashuv | Alohida loyiha: `Desktop\kiberakademiya` (kerakli kod KiberTyping'dan olinadi) |
| Yo'nalish | Umumiy poydevor → o'quvchi tarmoq tanlaydi |
| Tarmoqlar | Pentest/Red Team, SOC/Blue Team, AppSec, Cloud — to'rttalasi |
| O'qitish formati | Yo'l xaritasi + tashqi manbalar, o'z darslari, testlar, amaliy mashqlar |
| Amaliyot | Brauzer terminali, CTF, o'z laboratoriyasini qurish, tashqi platformalar |
| Kontent tili | O'zbekcha, texnik atamalar inglizcha va izohlangan |
| O'tish qoidasi | Tavsiya etilgan tartib, lekin hamma mavzu ochiq; bilgan mavzuni test bilan yopish mumkin |
| Motivatsiya | Kunlik streak va kunlik maqsad (XP, reyting, sertifikat — yo'q) |
| Kunlik vaqt | Dasturda tanlanadi (30 daq / 1 / 2 / 3 / 4 soat), muddatlar avtomatik hisoblanadi |
| Stack | React + Vite + TypeScript, veb-yadro + Electron `.exe` |
| Akkaunt | v1'da yo'q — bitta lokal profil |
| AI-ustoz | Keyingi bosqich |
| Kontent tartibi | v1: to'liq xarita + poydevor darslari; tarmoq darslari bosqichma-bosqich |
| Dizayn | Zamonaviy qorong'i (yorug' rejim ham), vizual yo'l xaritasi; UI/UX'ga alohida e'tibor |
| Qo'shimchalar | Karyera moduli, atamalar lug'ati, takrorlash kartochkalari, shaxsiy qaydlar |

## 4. O'quv dasturi tuzilmasi

Ierarxiya: **Yo'nalish → Bosqich → Modul → Mavzu**. Har bir mavzu — bitta o'quv birligi.

### 4.1 Poydevor (hamma uchun majburiy) — ~300 soat

| # | Bosqich | Natija | Soat |
|---|---|---|---|
| 0 | Kirish | Soha, kasblar, etika va qonunni biladi; laboratoriyasi tayyor | 15 |
| 1 | Kompyuter asoslari | Kompyuter, OT, sanoq tizimlari, kodlash, Windows, virtualizatsiya | 35 |
| 2 | Tarmoq asoslari | TCP/IP, subnetting, DNS, HTTP, protokollar, Wireshark | 60 |
| 3 | Linux | Terminalda erkin ishlaydi, ruxsatlar, jarayonlar, Bash skript | 60 |
| 4 | Dasturlash | Python, Git, web asoslari (HTML/JS), SQL | 80 |
| 5 | Xavfsizlik asoslari | CIA, hujum turlari, kriptografiya, autentifikatsiya, CVE, ATT&CK, OWASP | 50 |

### 4.2 Mutaxassislik tarmoqlari (bittasi tanlanadi) — har biri ~400 soat

- **Pentest / Red Team** — metodologiya va razvedka → web pentest → tizim va tarmoq (privilege escalation) → Active Directory → hisobot, bug bounty, sertifikat.
- **SOC / Blue Team** — SOC va loglar → SIEM va aniqlash → incident response → forensics va malware tahlili → threat hunting.
- **AppSec** — xavfsiz arxitektura → OWASP zaifliklari va himoyasi → kod tahlili (SAST/DAST) → DevSecOps → API va mobil.
- **Cloud va infratuzilma** — bulut asoslari → IAM va tarmoq → konteynerlar va Kubernetes → IaC va avtomatlashtirish → bulutda aniqlash va javob.

### 4.3 Karyera — ~40 soat

Kasblar va maoshlar, sertifikatlar yo'l xaritasi, portfolio, rezyume, LinkedIn, intervyu savollari bazasi, birinchi ishni qidirish strategiyasi.

**Ishga tayyor daraja = Poydevor + 1 tarmoq + Karyera ≈ 740 soat**
(kuniga 2 soat → ~12 oy; 3–4 soat → ~7–8 oy; 1 soat → ~24 oy).

## 5. Funksional talablar

### F1. Birinchi ishga tushirish
- Xush kelibsiz ekrani, ism, kunlik vaqt va haftadagi o'quv kunlari tanlanadi.
- Tanlovga qarab taxminiy tugash muddati darhol ko'rsatiladi.

### F2. Bosh sahifa ("Bugun")
- "Davom etish" — keyingi tavsiya etilgan mavzu.
- Kunlik maqsad halqasi (bugun o'qilgan daqiqa / maqsad), streak, oxirgi haftalar faollik taqvimi.
- Bugun takrorlanadigan kartochkalar soni.
- Umumiy progress va taxminiy tugash sanasi.

### F3. Yo'l xaritasi
- Barcha bosqichlar vizual xarita ko'rinishida: poydevor yo'li → 4 tarmoqqa ayrilish → karyera.
- Har bosqichda: progress, soat hajmi, taxminiy tugash sanasi.
- Bosqich sahifasi: modullar va mavzular ro'yxati, holat belgisi bilan.
- Hamma mavzu ochiq; tavsiya etilgan keyingi mavzu ajratib ko'rsatiladi.

### F4. Mavzu sahifasi
- **Dars** — dastur ichidagi tushuntirish matni: sxemalar, misollar, ogohlantirish va maslahat bloklari, atamalarga izoh.
- **Test** — bir yoki bir nechta to'g'ri javobli savollar, har javobga izoh; o'tish chegarasi 80%.
- **Amaliyot** — terminal lablari, CTF topshiriqlari, tashqi platforma topshiriqlari.
- **Manbalar** — tanlangan bepul tashqi manbalar (video, kurs, hujjat, lab).
- **Maqsadlar** — "nima qila olishim kerak" ro'yxati; darsi hali yozilmagan mavzular shu ro'yxat bilan yopiladi.
- **Qayd** — mavzu yonida shaxsiy konspekt.
- Mavzu tugagach keyingisiga o'tish tugmasi.

### F5. Terminal simulyatori
- Brauzer ichidagi virtual Linux: fayl tizimi, 40 ga yaqin buyruq, pipe (`|`), yo'naltirish (`>`, `>>`), `&&`.
- Lab = boshlang'ich muhit + ketma-ket topshiriqlar; har biri avtomatik tekshiriladi, maslahat (hint) bor.
- Buyruqlar tarixi (↑/↓), `Tab` bilan to'ldirish, `help` va `man`.

### F6. CTF topshiriqlari
- Toifalar: kodlash, kriptografiya, Linux, tarmoq, web, forensics, loglar.
- Javob `flag{...}` ko'rinishida kiritiladi; bosqichma-bosqich maslahatlar.
- Ba'zi topshiriqlar ichida o'z terminali bor.

### F7. Takrorlash kartochkalari
- Dars tugatilganda uning kartochkalari takrorlash navbatiga qo'shiladi.
- Oraliqli takrorlash (1, 2, 4, 8, 16, 32, 64 kun); "bilmadim / qiyin / bildim" baholari.

### F8. Atamalar lug'ati
- Inglizcha atama, o'zbekcha izoh, toifa; qidiruv.
- Dars matnidagi atama ustiga bosilsa izoh oynasi chiqadi.

### F9. Shaxsiy qaydlar
- Har mavzuda qayd yozish; barcha qaydlar bitta sahifada, qidiruv bilan.

### F10. Karyera moduli
- Karyera bosqichi darslari + intervyu savollari bazasi (yo'nalish va daraja bo'yicha, namunaviy javob bilan).

### F11. Kunlik maqsad va streak
- O'qish vaqti dars, lab, CTF va takrorlash sahifalarida faol bo'lgan vaqt bo'yicha avtomatik hisoblanadi.
- Streak — ketma-ket o'qilgan kunlar (kamida bitta o'quv harakati bajarilgan kun).

### F12. Sozlamalar va ma'lumot xavfsizligi
- Ism, kunlik vaqt, o'quv kunlari, mavzu (qorong'i/yorug'/tizim), tanlangan tarmoq.
- Butun progressni JSON faylga eksport/import qilish, progressni tozalash.

## 6. Nofunksional talablar

- **UI/UX**: toza va tinch interfeys, uzoq o'qishga qulay tipografiya, klaviatura bilan boshqarish, 1280px dan 380px gacha moslashuvchan.
- **Oflayn**: barcha dars, test va lablar internetsiz ishlaydi; shriftlar dastur ichida.
- **Tezlik**: sahifalar orasida o'tish bir lahzada; og'ir kutubxonalarsiz.
- **Ishonchlilik**: progress har o'zgarishda saqlanadi; dvijoklar unit-testlar bilan qoplanadi; kontent yaxlitligi avtomatik tekshiriladi.
- **Kengayuvchanlik**: yangi dars = bitta `.md` fayl; yangi mavzu = xaritaga bitta yozuv. Kod o'zgartirish shart emas.
- **Ko'chuvchanlik**: yadro oddiy statik veb-ilova — istalgan hostingga o'zgarishsiz joylanadi.

## 7. Versiyalar rejasi

| Versiya | Tarkib |
|---|---|
| **v1.0** ✓ | Platforma to'liq (F1–F12), barcha bosqichlar xaritasi, 0–1-bosqich to'liq darslari, 6 terminal lab, CTF to'plami, lug'at, desktop oyna |
| **v1.1** ✓ | 2-bosqich (Tarmoq) va 3-bosqich (Linux) darslari va testlari (ularning lablari v1.0 da qurilgan) |
| **v1.2** ✓ | 4-bosqich (Dasturlash) va 5-bosqich (Xavfsizlik asoslari) darslari — poydevor to'liq |
| **v1.3** ✓ | SOC / Blue Team tarmog'i darslari to'liq (b1–b4, 33 mavzu) — eng keng va to'liq himoyaviy yo'nalish bo'lgani uchun birinchi |
| **v1.4** ✓ | Karyera bo'limi darslari (k1, 8 mavzu); intervyu bazasiga SOC va xulq-atvor savollari qo'shildi |
| **v1.5** ✓ | AppSec tarmog'i darslari to'liq (a1–a4, 28 mavzu) — butun tarmoq bo'ylab o'quv ilovasi “Qaydnoma” bilan |
| **v1.6** ✓ | Cloud tarmog'i darslari to'liq (c1–c4, 24 mavzu) — Qaydnoma'ni bulutga chiqarish orqali; intervyu bazasiga bulut savollari qo'shildi |
| **v1.7** ✓ | Pentest tarmog'i darslari qisman (17 mavzu): p1 to'liq (metodologiya, qamrov, razvedka, skanerlash, vositalar), p4 to'liq (hisobot, mustaqil amaliyot, bug bounty, red team, himoya vositalari, sertifikat), p2 dan Burp Suite, web razvedka va web amaliyot. Zaifliklar bo'yicha p2 darslari (8 ta) va p3 (imtiyoz oshirish, tarmoq, Active Directory) ataylab faqat roadmap rejimida qoldi — kontent chegaralari sababli; har bir zaiflik a2 da himoyachi tomondan yoritilgan |
| **v1.8** ✓ | Ixtiyoriy akkaunt (Google va email), Supabase orqali bulut sinxroni (progress avtomatik birlashtiriladi), admin panel, maxfiylik siyosati sahifasi; sayt Vercel'da |
| **v1.9** ✓ | Sayt tezlashtirildi (darslar va sahifalar kerak bo'lganda yuklanadi, ulashish rasmi, 404, bosh ekran ikonkasi); intervyu bazasi 68 savolga; terminalga jarayonlar, xizmatlar, awk, sed, jq, sha256sum va skriptlar; 7 ta yangi lab (jami 13) va 18 ta yangi CTF (jami 29) — Linux, SOC, AppSec, Cloud |
| **v1.10** ✓ | Yon menyu yig'iladi (Ctrl+B, lab va CTF da avtomatik); lab va CTF ish maydoni ekranga sig'adi, joriy topshiriq terminal ustida, telefonga moslangan; kontrast va qulaylik tuzatishlari; 13 ta labning har biri 20–24 topshiriqqa kengaytirildi, har topshiriqdan oldin yangi buyruq va flaglar misol bilan tushuntiriladi, oxirida mustaqil vazifa; yangi "Buyruqlar" ma'lumotnomasi (~90 buyruq); terminalga ko'plab flaglar va fayl, foydalanuvchi, tizim, tarmoq buyruqlari |
| **v1.11** ✓ | Windows amaliyoti: PowerShell 7 simulyatori (obyektlar quvuri, C:\ fayl tizimi, jarayon, xizmat, rejalashtirilgan vazifa, registr, foydalanuvchi va guruh, tarmoq va firewall, hodisalar jurnali, Defender); 3 ta Windows labi (asoslar, server auditi, insidentga javob) va 5 ta Windows CTF; Buyruqlar sahifasida PowerShell bo'limi (~90 cmdlet) |
| **v1.12** ✓ | Tarmoq trafigi tahlili: tcpdump, tshark va capinfos simulyatori (BPF va display filtrlari, maydonlarni ajratish, suhbatlar, protokollar ierarxiyasi, oqimni tiklash); 3 ta trafik labi (ofisdagi odatiy trafik, ochiq matndagi parollar, skanerdan ma'lumot chiqarishgacha bo'lgan hujum) va 5 ta trafik CTF; Buyruqlar sahifasida "Trafik tahlili" bo'limi |
| **v1.13** ✓ | Konteynerlar amaliyoti: docker, trivy, hadolint va kubectl simulyatori (inspect va Go shablonlari, history, exec, xavfsiz docker run, -o yaml/jsonpath, auth can-i, apply -f); 3 ta lab (Docker asoslari, konteyner xavfsizligi auditi, Kubernetes insidenti) va 5 ta konteyner CTF; Buyruqlar sahifasida "Konteynerlar va Kubernetes" bo'limi |
| **v1.14** ✓ | Git va kod xavfsizligi: git simulyatori (log -S, blame, show REV:yo'l, reflog, stash, filter-repo), gitleaks, npm audit va semgrep; 3 ta lab (xatoni kim kiritgan, repozitoriydagi sirlar va tarixni tozalash, SAST va bog'liqliklar) va 5 ta CTF; Buyruqlar sahifasida "Git va kod xavfsizligi" bo'limi. Amaliyot rejasining to'rt yo'nalishi yakunlandi |
| **v1.15** ✓ | SIEM amaliyoti: Splunk'ka o'xshash qidiruv oynasi (hodisalar, vaqt grafigi, maydonlar ro'yxati, jadval va grafiklar); SPL (search, stats, timechart, where, eval, rex, lookup va boshqalar) va Sentinel KQL (where, summarize, join, render va boshqalar) simulyatori; 2 ta SIEM labi (SPL asoslari Qaydnoma loglarida, WS-BUX-014 insidentini SPL va KQL'da tiklash) va 4 ta SIEM CTF; lab va CTF'da Terminal/SIEM yorliqlari; Buyruqlar sahifasida "SIEM so'rovlari" bo'limi |
| **v1.16** ✓ | Aniqlash vositalari: sigma (check, convert — Splunk sysmon va Defender KQL), Suricata (qoidalar, fast.log, eve.json), Zeek (conn/dns/http/ssl loglari) va zeek-cut, YARA (matn, wide, hex, regex satrlar) va strings simulyatori; 3 ta lab (Sigma qoidasini sinash va sozlash — Terminal va SIEM yorliqlari bilan; Zeek va Suricata bilan tarmoqda aniqlash; YARA bilan fayl serverida ovlash) va 3 ta CTF; Buyruqlar sahifasida "Aniqlash vositalari" bo'limi. SIEM va aniqlash yo'nalishi yakunlandi |
| **v1.17** ✓ | SQL amaliyoti: brauzer ichida haqiqiy SQLite (sql.js, internetsiz ham ishlaydi) va `sqlite3` buyrug'i (list, box, column, csv, json; .tables, .schema, .read); lablarda kod muharriri (CodeMirror: sintaksis rangi, avtomatik saqlash) — so'rovni muharrirda yozib terminalda bajarish; 2 ta lab (SQL asoslari Qaydnoma bazasida, SOC uchun SQL — server buzilishi tergovi) va 2 ta CTF; Buyruqlar sahifasida "SQL va SQLite" bo'limi |
| **v1.18** ✓ | Python amaliyoti: brauzer ichida haqiqiy Python 3.14 (Pyodide, ~13 MB, internetsiz ham ishlaydi; dasturga qo'shilgan) va `python3` buyrug'i — skript lab fayllarini o'qiydi, yozgan fayllari terminalga qaytadi, xatolar haqiqiy traceback, cheksiz sikl 5 soniyada to'xtatiladi; funksiyalar yashirin testlar bilan tekshiriladi va o'tmagan test terminalda ko'rsatiladi; 4 ta lab (Python asoslari, log tahlili skriptlari, xavfsizlik vositalari, SQL injection'ni topish va tuzatish) va 3 ta CTF. SQL va Python yo'nalishi yakunlandi |
| **v1.19** ✓ | Yakuniy imtihonlar: yo'nalish bo'yicha haqiqiy imtihon sharoiti — katta bankdan har safar mavzular bo'yicha teng taqsimlangan 30 ta vaziyatli savol (45 daqiqa, variantlar aralashtiriladi) va 2 ta maslahatsiz amaliy topshiriq (45 daqiqa: terminal, SIEM yoki SQL), o'tish bali 70%, qayta topshirish 24 soatdan keyin; natija sahifasi (mavzular bo'yicha ball, har savol izohi bilan) va chop etiladigan natija varaqasi (rasmiy sertifikat emasligi yozilgan); imtihon, darslar, lablar va CTF asosidagi "ishga tayyorlik" bahosi va tavsiyalar; Poydevor (60 savol, 4 amaliy topshiriq) va SOC (64 savol, 4 amaliy topshiriq: Splunk, veb-loglar, buzilgan Linux server, Sentinel KQL) imtihonlari; urinishlar bulut bilan sinxronlanadi |
| **v1.20** ✓ | Qolgan uchta imtihon: AppSec (61 savol; amaliyot — Qaydnoma kodini ko'rib chiqish, repozitoriydagi sir va npm audit, API logi bo'yicha kirish nazorati SQL'da), Cloud (60 savol; Sentinel'da CloudTrail tergovi, bulut serverini mustahkamlash, IAM siyosatlari va credential report) va Pentest — faqat yozilgan qismi (59 savol: metodologiya, qamrov, razvedka, natijalarni o'qish, hisobot; amaliyot — qamrov va saqlangan skan natijalari, o'quv tarmog'ida DNS razvedkasi, topilmalar bazasi va qayta test). Endi har yo'nalish imtihoni bor; to'g'ri javob uzunligi (eng uzun yoki eng qisqa) bo'yicha bilinmasligini test tekshiradi |
| **v1.21** ✓ | Python alohida oqimda (Web Worker): sekin yoki cheksiz dastur sahifani muzlatmaydi; ishlayotgan dasturni Ctrl+C yoki "To'xtatish" tugmasi darhol to'xtatadi; vaqt chegarasi 10 soniya, bitta og'ir amal ichida qotib qolgan kod (masalan, cheksiz qaytuvchi regex) 13 soniyada majburan to'xtatiladi va Python orqa fonda qayta yuklanadi; dastur faqat o'zi o'zgartirgan fayllarni qaytaradi (muharrirda shu payt saqlangan fayl yo'qolmaydi). Tashqi havolalar qayta tekshirildi |
| **v1.22** ✓ | OWASP Top 10:2025: tanishuv darsi rasmiy 2025-yilgi ro'yxat bo'yicha qayta yozildi (owasp.org bilan solishtirilgan) — Security Misconfiguration ikkinchi o'rinda, yangi Software Supply Chain Failures va Mishandling of Exceptional Conditions, SSRF Broken Access Control ichida, A09 "Logging and Alerting"; 2021 → 2025 o'tish jadvali, yangi test savollari va mashqlar; AppSec darslaridagi o'rin va toifa havolalari, roadmap havolalari 2025-yilga yangilandi; glossariyga CWE, Poydevor imtihoniga 2 ta savol |
| **v1.23** ✓ | Lab ishini saqlash: har bir buyruq va har bir tahrirdan keyin lab avtomatik saqlanadi — sahifa yangilansa, dastur yopilsa yoki boshqa qurilmada ochilsa, bajarilgan topshiriqlar, yaratilgan fayllar, turgan katalog va muharrirdagi kod tiklanadi (buyruqlar jurnali qayta bajariladi); "Qayta boshlash" saqlangan ishni o'chiradi; bulut sinxroni tab yashirilganda darhol saqlaydi. Python chiqishi dastur ishlayotganda jonli ko'rinadi. Birinchi terminal labida `cd ..` va `cd -` topshiriqlari tuzatildi, `cd -` bash'dagidek borgan katalogini chiqaradi |
| **v1.24** ✓ | "Kurs rejasi" sahifasi: o'quv markazining Notion rejasi to'liq (7 modul, 108 dars — 0-bosqich, Linux 17 dars, tarmoq va 15 protokol, OSINT va razvedka 9 tadan, 2–6-modullar, sertifikatlar, baholash, etika); har darsda barcha atamalari, ilovadagi mos dars/lab/CTF (avtomatik belgilanadi) va rejadagi platforma topshiriqlari (★ asosiylari, TryHackMe xonalari, Bandit darajalari, HTB Academy, PortSwigger) — qo'lda belgilanadi va sinxronlanadi |
| **v1.25** ✓ | Terminalda to'liq bash (kurs rejasi, 16-dars): if/elif/else, for (ro'yxat, glob va C uslubi), while/until, break/continue, funksiyalar (local, return), read (skript savol beradi, terminal javob kutadi; savolgacha chiqqan matn jonli ko'rinadi), [ ], [[ ]], test, $(...), `...`, $((...)), ${x:-standart}, ${f%.log} kabi kesishlar, `||`, `<`, `2>`, `2>&1`, `&>`, /dev/null, ( ) va { }, set -e; cheksiz tsikl 10 000 aylanishda to'xtaydi. Lab ishini tiklashda bir xil buyruq ikki marta bajarilib qolishi tuzatildi |
| **v1.26** ✓ | Kurs rejasining Linux darslaridagi yetishmagan 44 ta buyruq: printf, locate, whereis, chgrp, umask (yangi fayl ruxsatlariga ta'sir qiladi), getcap/setcap, top, htop, killall, pkill, service, hostnamectl, printenv, lsblk, mount, at/atq/atrm, dpkg, mousepad, fon vazifalari (`&`, jobs, fg, bg, kill %1), nohup, sleep, watch, tar, gzip/gunzip/zcat, zip/unzip, 7z, netstat, scp, ssh (birinchi ulanish va -L/-R/-D), ssh-keygen, whois, exiftool, md5sum, sha1sum, openssl (dgst, base64, rand, x509, s_client); `ls -l` guruh ustuni; `cat` topilmagan fayldan keyin davom etadi. Har biriga ma'lumotnoma (man) |
| **v1.27** ✓ | Kurs rejasining 17 ta Linux darsi uchun 17 ta lab (har darsga bitta, darsdagi har buyruq va termin amalda; yakuniy topshiriq bilan), "Kurs rejasi" sahifasida darslarga ulangan. Terminalda haqiqiy nano, vim va less oynalari (sudo nano, crontab -e ham), curl -X/-d/-H/-b/-c/-v/-u, `python3 -m http.server &`, `nc -l` bilan fayl uzatish, seq, tail -f |
| **v1.28** ✓ | Kurs rejasining tarmoq va protokol darslari uchun 9 ta lab: tarmoq asoslari (IP, MAC, subnet, NAT, DHCP), OSI/TCP/UDP va portlar, DNS (AXFR, +trace, subdomenlar, tunneling), HTTP, HTTPS/TLS (shifrlash, sertifikat zanjiri, TLS versiyalari), proxy/VPN/SSH tunnellar; FTP/SSH/Telnet, SMTP/POP3/IMAP/DNS, SMB/SNMP/LDAP/Kerberos/RDP/SQL/WinRM auditi. Simulyatorda: to'liq nmap (NSE, UDP, filtered), ipcalc, smbclient, snmpwalk, ldapsearch, nc orqali protokol dialoglari, curl ftp:// va proxy, ssh -L/-D tunnellari, openssl enc/genpkey/pkeyutl |
| **v1.29** ✓ | Kurs rejasining OSINT va razvedka darslari uchun 7 ta lab: domen, WHOIS va subdomenlar (crt.sh, subfinder), qidiruv operatorlari, xodimlar, kod va breach (k-anonimlik), hujjat va rasm metama'lumoti (exiftool, tozalash), Shodan va versiyadan CVE; host discovery, port skan, NSE kategoriyalari, veb texnologiya va fuzzing (ffuf, gobuster, vhost), razvedka daftari. Simulyatorda: whatweb, nikto, ffuf, gobuster, fping, virtual hostlar, nmap -oG/-oA va root talabi, exiftool -r/-all= |
| **v1.30** ✓ | Kurs rejasining dasturlash poydevori: HTML/CSS labi (teglar, forma, CSS box model, flexbox, grid, media query, forma maydonlari — hujum kiradigan joylar) va JavaScript labi (turlar, funksiyalar, massiv/obyekt, JSON va fs, process.argv, fetch/await, innerHTML → DOM-based XSS va tuzatish, client-side validatsiya, cookie) yashirin testlar bilan. Terminalda `node` buyrug'i. Haqiqiy PHP keyingi versiyada |
| **v1.31** ✓ | Glossariy kurs rejasi bo'yicha to'ldirildi: 129 ta yangi termin (422 → 551) — tarmoq va protokollar, OSINT va razvedka, Linux, dasturlash, shuningdek 2–6-modullarning hujum tushunchalari (faqat ta'rif va himoya) |
| **v1.32** ✓ | Haqiqiy PHP 8.3 (php-wasm, WebAssembly, talab bo'lganda yuklanadi, Web Worker'da; cheksiz sikl 10 s da to'xtatiladi) va `php` buyrug'i; kurs rejasining PHP darsi uchun `php01-php` labi (12 vazifa: asoslar, massivlar, fayllar, $argv, htmlspecialchars, PDO prepared statement, include allowlist) — rejaning 8 bosqichi tugadi |
| **v1.33** ✓ | Kurs rejasining 2–5-modullari uchun aniqlash lablari (hujumni bajarmasdan, izini topish): `dt01-veb-hujumlar` (SPL: WAF va nginx loglarida SQLi, XSS, LFI, SSRF, SSTI, tester va hujumchi farqi, password spraying, IDOR), `dt02-ad-hujumlar` (KQL: 4625/4769/4697/4662/4728 bilan spraying, Kerberoasting, lateral movement, DCSync), `dt03-linux-iz` (terminal: SSH parol hujumi, sudo qoidasi, UID 0 hisob, SUID, cron, implant, SSH kalit, IOC) |
| **v1.34** ✓ | Kurs rejasining 6-moduli uchun `hs01-hisobot` labi: PT-2026-07 xom eslatmalaridan hisobot — ko'lam tekshiruvi, takrorlar, CVSS bo'yicha tartib va darajalar, dalilsiz topilma, tekshiriladigan tavsiya, dalillardan token va cookie'ni yashirish, SHA-256 yig'indi, topshirish arxivi. `scripts/desktop-check.cjs` — desktop ilovani avtomatik tekshirish |
| **v1.34.1** ✓ | Yangi lablar o'quvchi ko'zi bilan sinaldi: 37 ta muqobil javob (`labAlternatives.test.ts`) — 4 ta tekshiruv yumshatildi, awk'ga `$(NF-N)`, find'ga `-perm -u=s` qo'shildi; kod bloki yorlig'ining kontrasti tuzatildi |
| **v1.35** ✓ | 1-modulning yakuniy amaliyoti uchun `rk04-mashinalar` labi: ikki mashinani mustaqil razvedka (barcha portlar, versiyalar, nostandart portdagi sayt, katalog fuzzing, SMB ulushlari, NSE vuln) va har biri uchun razvedka kartasi. Endi Kurs rejasining barcha 1-modul darslari lablarga ulangan |
| **v2.0** | AI-ustoz, rus/ingliz interfeysi |

v1 doirasidan tashqarida: akkauntlar, server, AI-ustoz, XP/reyting/sertifikat, interfeysning boshqa tillari, matn ichida rang bilan belgilash.

## 8. Qabul mezonlari (v1.0)

1. Dastur Ish stolidagi yorliq orqali o'z oynasida, internetsiz ochiladi va progress qayta ochilganda saqlanib qoladi.
   (Mustaqil `.exe` fayl ham yig'iladi, lekin imzolanmagani uchun Smart App Control yoqilgan Windows'da ishlamaydi —
   `docs/ARCHITECTURE.md`, 7-bo'lim.)
2. Yo'l xaritasida poydevor, 4 tarmoq va karyeraning barcha mavzulari maqsad va manbalari bilan ko'rinadi.
3. 0–1-bosqichning har bir mavzusida to'liq dars, test va kartochkalar bor.
4. Terminal lablari topshiriqlarni avtomatik tekshiradi.
5. Kunlik vaqt o'zgartirilganda barcha taxminiy sanalar qayta hisoblanadi.
6. `npm test` va `npm run build` xatosiz o'tadi.
