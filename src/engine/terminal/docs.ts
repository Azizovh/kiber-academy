/*
 * The command reference: one entry per command, with every flag the simulator supports, each explained in Uzbek
 * with an example. It feeds `help` and `man` in the terminal, the "Buyruqlar" page, and the "new command" cards a
 * lab shows before a task that needs a command for the first time.
 */

import { PS_DOCS } from '../pwsh/docs';
import { SIEM_DOCS } from '../siem/docs';
import { DETECT_DOCS } from './detectDocs';
import { SQL_DOCS } from './sqlDocs';

export type DocCategory = 'fayl' | 'matn' | 'ruxsat' | 'jarayon' | 'foydalanuvchi' | 'tarmoq' | 'tizim' | 'xavfsizlik' | 'skript' | 'trafik' | 'konteyner' | 'kod' | 'aniqlash' | 'sql' | 'powershell' | 'siem';

export interface CommandDoc {
  name: string;
  /** Shown instead of the name where it differs (SIEM entries: name spl:stats, title | stats). */
  title?: string;
  category: DocCategory;
  /** One sentence: what it is for. */
  summary: string;
  usage: string;
  /** [flag, what it does, example] */
  flags: [string, string, string?][];
  /** [command line, what it shows] */
  examples: [string, string][];
  /** Where the simulator does less than the real tool. */
  note?: string;
  /** Other names the shell accepts (PowerShell: ls, ps, ?...). */
  aliases?: string[];
}

export const DOC_CATEGORIES: Record<DocCategory, string> = {
  fayl: 'Fayl va kataloglar',
  matn: 'Matn bilan ishlash',
  ruxsat: 'Ruxsatlar',
  jarayon: 'Jarayonlar va xizmatlar',
  foydalanuvchi: 'Foydalanuvchilar',
  tarmoq: 'Tarmoq',
  tizim: 'Tizim haqida',
  xavfsizlik: 'Kodlash va yaxlitlik',
  skript: 'Skript va muhit',
  trafik: 'Trafik tahlili',
  konteyner: 'Konteynerlar va Kubernetes',
  kod: 'Git va kod xavfsizligi',
  aniqlash: 'Aniqlash vositalari (Sigma, Suricata, Zeek, YARA)',
  sql: "SQL va Python",
  powershell: 'PowerShell (Windows)',
  siem: "SIEM so'rovlari (SPL va KQL)",
};

const d = (
  name: string,
  category: DocCategory,
  summary: string,
  usage: string,
  flags: [string, string, string?][],
  examples: [string, string][],
  note?: string,
): CommandDoc => ({ name, category, summary, usage, flags, examples, note });

export const DOCS: CommandDoc[] = [
  // ── files and directories
  d('pwd', 'fayl', "Hozir qaysi katalogda turganingizni ko'rsatadi (print working directory).", 'pwd', [], [['pwd', '/home/talaba']]),
  d('ls', 'fayl', "Katalog ichidagi fayl va kataloglar ro'yxati.", "ls [FLAGLAR] [YO'L...]", [
    ['-l', "Batafsil ro'yxat: ruxsatlar, egasi, hajmi, o'zgartirilgan vaqti.", 'ls -l'],
    ['-a', "Yashirin (nuqta bilan boshlanuvchi) fayllarni ham, . va .. ni ham ko'rsatadi.", 'ls -a'],
    ['-A', "Yashirinlarni ko'rsatadi, lekin . va .. siz.", 'ls -A'],
    ['-h', "-l bilan birga hajmni o'qishga oson ko'rsatadi (4.9K, 12M).", 'ls -lh'],
    ['-t', "O'zgartirilgan vaqt bo'yicha saralaydi: eng yangisi birinchi.", 'ls -lt'],
    ['-S', "Hajm bo'yicha saralaydi: eng kattasi birinchi.", 'ls -lS'],
    ['-r', 'Tartibni teskari qiladi (masalan, eng eskisi birinchi).', 'ls -ltr'],
    ['-R', "Ichki kataloglarni ham ochib ko'rsatadi (rekursiv).", 'ls -R loyiha'],
    ['-1', 'Har bir nomni alohida qatorda chiqaradi.', 'ls -1'],
    ['-d', "Katalog ichini emas, katalogning o'zini ko'rsatadi.", 'ls -ld /etc'],
    ['-F', "Turini belgi bilan ko'rsatadi: / katalog, * bajariladigan, @ havola.", 'ls -F'],
  ], [
    ['ls -la', "Hamma narsa, yashirinlari bilan, batafsil — eng ko'p ishlatiladigan shakl"],
    ['ls -lhS /var/log', 'Loglar katalogida eng katta fayllar tepada'],
    ['ls -ltr', "Oxirgi o'zgargan fayl ro'yxat oxirida"],
  ]),
  d('cd', 'fayl', 'Boshqa katalogga o\'tadi (change directory).', "cd [KATALOG]", [
    ['..', 'Bir pog\'ona yuqoriga.', 'cd ..'],
    ['~', 'Uy katalogingizga (shunchaki cd ham shunday qiladi).', 'cd ~'],
    ['-', "Oldingi turgan joyingizga qaytadi va uning yo'lini chiqaradi.", 'cd -'],
    ['/', "Mutlaq yo'l: ildizdan boshlab.", 'cd /var/log'],
  ], [['cd /etc && pwd', "/etc ga o'tib, tekshiradi"], ['cd ../..', 'Ikki pog\'ona yuqoriga']]),
  d('tree', 'fayl', "Katalog tuzilmasini daraxt ko'rinishida chiqaradi.", "tree [-a] [-d] [-L N] [YO'L]", [
    ['-a', "Yashirin fayllarni ham ko'rsatadi.", 'tree -a'],
    ['-d', "Faqat kataloglarni ko'rsatadi.", 'tree -d /etc'],
    ['-L N', 'Faqat N pog\'ona chuqurlikkacha.', 'tree -L 1'],
  ], [['tree loyiha', "Loyiha tuzilmasi bir qarashda"]]),
  d('mkdir', 'fayl', 'Yangi katalog yaratadi.', 'mkdir [-p] [-v] [-m REJIM] KATALOG...', [
    ['-p', "Oraliq kataloglarni ham yaratadi; katalog bor bo'lsa xato bermaydi.", 'mkdir -p a/b/c'],
    ['-v', 'Har yaratilgan katalog haqida xabar beradi.', 'mkdir -v zaxira'],
    ['-m REJIM', "Yaratishda ruxsatini darhol belgilaydi.", 'mkdir -m 700 maxfiy'],
  ], [['mkdir -p loyiha/{src,docs}', "Simulyatorda {a,b} ochilmaydi: mkdir -p loyiha/src loyiha/docs deb yozing"]]),
  d('touch', 'fayl', "Bo'sh fayl yaratadi yoki mavjud faylning o'zgartirilgan vaqtini yangilaydi.", 'touch [-c] [-d SANA] [-r FAYL] FAYL...', [
    ['-d SANA', "Vaqtni ko'rsatilgan sanaga qo'yadi.", 'touch -d "2026-11-01 14:30" eski.txt'],
    ['-r FAYL', "Boshqa faylning vaqtini ko'chiradi.", 'touch -r a.txt b.txt'],
    ['-c', "Fayl yo'q bo'lsa yaratmaydi.", 'touch -c yoq.txt'],
  ], [['touch hisobot.txt', "Bo'sh fayl"], ['touch -d yesterday log.txt', 'Kecha o\'zgargandek']],
  "Hujumchilar ba'zan touch -d bilan fayl vaqtini soxtalashtiradi (timestomping) — forensics'da shuni yodda tuting."),
  d('cp', 'fayl', 'Fayl yoki katalogdan nusxa oladi.', 'cp [-r] [-p] [-v] [-n] MANBA... MANZIL', [
    ['-r', 'Katalogni ichidagilari bilan nusxalaydi.', 'cp -r loyiha zaxira/'],
    ['-p', "Egasi, ruxsat va vaqtni saqlab qoladi (dalil nusxasi uchun muhim).", 'cp -p dalil.log /tmp/'],
    ['-a', "Arxiv rejimi: -r va -p birga.", 'cp -a /etc /tmp/etc-nusxa'],
    ['-v', 'Har bir nusxa haqida xabar beradi.', 'cp -v a.txt b.txt'],
    ['-n', "Mavjud faylning ustiga yozmaydi.", 'cp -n a.txt b.txt'],
    ['-i', "Ustiga yozishdan oldin so'raydi.", 'cp -i a.txt b.txt'],
  ], [['cp /etc/passwd ~/', 'Faylni uy katalogiga nusxalash']], '-i haqiqiy tizimda tasdiq so\'raydi; simulyator faqat eslatadi.'),
  d('mv', 'fayl', "Faylni ko'chiradi yoki nomini o'zgartiradi.", 'mv [-v] [-n] MANBA... MANZIL', [
    ['-v', 'Har bir ko\'chirish haqida xabar beradi.', 'mv -v eski.txt yangi.txt'],
    ['-n', "Mavjud faylning ustiga yozmaydi.", 'mv -n a.txt arxiv/'],
    ['-i', "Ustiga yozishdan oldin so'raydi.", 'mv -i a.txt b.txt'],
  ], [['mv hisobot.txt hisobotlar/', "Katalogga ko'chirish"], ['mv a.txt b.txt', 'Nomini o\'zgartirish']]),
  d('rm', 'fayl', "Fayl yoki katalogni o'chiradi. Savat yo'q — qaytarib bo'lmaydi!", 'rm [-r] [-f] [-v] [-i] FAYL...', [
    ['-r', "Katalogni ichidagilari bilan o'chiradi.", 'rm -r eski-loyiha'],
    ['-f', "Fayl yo'q bo'lsa ham xato bermaydi, so'ramaydi.", 'rm -f vaqtincha.tmp'],
    ['-v', "Har o'chirilgan narsa haqida xabar beradi.", 'rm -v *.tmp'],
    ['-i', "Har fayl uchun tasdiq so'raydi.", 'rm -i muhim.txt'],
    ['-d', "Bo'sh katalogni o'chiradi.", 'rm -d bosh-katalog'],
  ], [['rm -rf build', "Ehtiyot bo'ling: hech narsa so'ramasdan o'chiradi"]]),
  d('rmdir', 'fayl', "Faqat bo'sh katalogni o'chiradi.", 'rmdir KATALOG', [], [['rmdir bosh', "Ichida fayl bo'lsa: Directory not empty"]]),
  d('ln', 'fayl', 'Havola (link) yaratadi.', 'ln [-s] [-f] [-v] MANBA HAVOLA', [
    ['-s', "Simvolik havola: boshqa yo'lga \"yorliq\".", 'ln -s /var/log/syslog jurnal'],
    ['-f', "Shu nomdagi narsa bo'lsa, almashtiradi.", 'ln -sf yangi.conf joriy.conf'],
    ['-v', 'Yaratilgan havolani ko\'rsatadi.', 'ln -sv a.txt b'],
  ], [['ls -l jurnal', "Havola ls -l da: jurnal -> /var/log/syslog"]]),
  d('readlink', 'fayl', "Simvolik havola qayerga ko'rsatishini chiqaradi.", 'readlink [-f] HAVOLA', [['-f', "Barcha havolalarni oxirigacha kuzatib, haqiqiy yo'lni beradi.", 'readlink -f jurnal']], [['readlink jurnal', '/var/log/syslog']]),
  d('find', 'fayl', "Fayllarni nom, tur, hajm, vaqt, ruxsat va egasi bo'yicha qidiradi.", "find [YO'L] [SHARTLAR] [-exec BUYRUQ {} \\;]", [
    ['-name NAMUNA', "Nom bo'yicha (* va ? bilan). Qo'shtirnoqqa oling.", 'find / -name "*.conf"'],
    ['-iname NAMUNA', "Nom bo'yicha, katta-kichik harfga qaramasdan.", 'find . -iname "readme*"'],
    ['-type f|d|l', 'Fayl, katalog yoki simvolik havola.', 'find /etc -type d'],
    ['-size +N|-N', "Hajm: +10k kattaroq, -1k kichikroq (c bayt, k, M, G).", 'find /var -size +1M'],
    ['-mtime -N|+N', "O'zgartirilgan vaqt kunlarda: -1 oxirgi sutkada, +7 bir haftadan eski.", 'find /etc -mtime -1'],
    ['-mmin -N', "Xuddi shunday, daqiqalarda.", 'find /tmp -mmin -30'],
    ['-newer FAYL', 'Shu fayldan keyin o\'zgarganlar.', 'find / -newer /tmp/belgi'],
    ['-perm -4000', 'Ruxsat bo\'yicha: -4000 SUID, -0002 hamma yoza oladi.', 'find / -perm -4000 -type f'],
    ['-user NOM', 'Egasi bo\'yicha.', 'find /home -user root'],
    ['-empty', "Bo'sh fayl va kataloglar.", 'find . -empty'],
    ['-maxdepth N', 'Faqat N pog\'ona chuqurlikkacha.', 'find . -maxdepth 1 -type f'],
    ['-exec CMD {} \\;', 'Har topilgan fayl uchun buyruqni bajaradi ({} — fayl nomi).', 'find . -name "*.log" -exec wc -l {} \\;'],
    ['-delete', "Topilganlarni o'chiradi (ehtiyot bo'ling).", 'find /tmp -name "*.tmp" -delete'],
  ], [
    ['find / -perm -4000 -type f 2>/dev/null', 'SUID fayllar — server auditining klassik tekshiruvi'],
    ['find /var/www -mtime -2', 'Veb-saytda oxirgi ikki kunda nima o\'zgardi? (insident tergovi)'],
  ], 'Simulyatorda 2>/dev/null yo\'q: ruxsat xatolari natija bilan birga chiqadi.'),
  d('stat', 'fayl', "Fayl haqida to'liq ma'lumot: hajm, ruxsat raqam va harflarda, egasi, o'zgartirilgan vaqti.", 'stat FAYL...', [], [['stat /etc/shadow', 'Access: (0640/-rw-r-----) — ruxsat raqamda va harflarda']]),
  d('du', 'fayl', "Katalog va fayllar diskda qancha joy egallashini ko'rsatadi.", "du [-s] [-h] [-a] [-c] [-d N] [YO'L...]", [
    ['-s', 'Har bir argument uchun faqat jami.', 'du -s /var/log'],
    ['-h', "O'qishga oson birliklar (K, M).", 'du -sh *'],
    ['-a', "Kataloglar bilan birga fayllarni ham.", 'du -ah loyiha'],
    ['-c', "Oxirida umumiy jami.", 'du -ch *.log'],
    ['-d N', 'Faqat N pog\'ona chuqurlikkacha.', 'du -h -d 1 /var'],
  ], [['du -sh /var/log/*', 'Qaysi log eng ko\'p joy egallagan?']], 'Simulyatorda hajm fayl mazmunining baytlari bo\'yicha hisoblanadi.'),
  d('df', 'fayl', "Disklar (fayl tizimlari) qancha to'lganini ko'rsatadi.", 'df [-h]', [['-h', "O'qishga oson birliklar.", 'df -h']], [['df -h', 'Use% 90% dan oshsa — muammo yaqin']]),

  // ── text
  d('cat', 'matn', 'Fayl mazmunini chiqaradi; bir nechta faylni birlashtiradi.', 'cat [-n] [-b] [-s] [-E] FAYL...', [
    ['-n', 'Har qatorni raqamlaydi.', 'cat -n skript.sh'],
    ['-b', "Faqat bo'sh bo'lmagan qatorlarni raqamlaydi.", 'cat -b fayl.txt'],
    ['-s', "Ketma-ket bo'sh qatorlarni bittaga qisqartiradi.", 'cat -s fayl.txt'],
    ['-E', "Har qator oxiriga $ qo'yadi (ko'rinmas bo'sh joylarni topish uchun).", 'cat -E config.txt'],
  ], [['cat a.txt b.txt > ikkalasi.txt', 'Ikki faylni bittaga birlashtirish']]),
  d('less', 'matn', "Uzun faylni sahifalab o'qish (pager): fayl butun ekranda ochiladi, siz uni varaqlaysiz. Quvur ichida yoki natija faylga yo'naltirilsa, cat kabi hammasini chiqaradi.", 'less FAYL   yoki   BUYRUQ | less', [
    ['Space', "Keyingi sahifa (f yoki PageDown ham).", 'less /var/log/syslog'],
    ['b', 'Oldingi sahifa.', 'less /var/log/syslog'],
    ['j / k', 'Bir qator pastga / yuqoriga (strelkalar ham).', 'less fayl.txt'],
    ['g / G', 'Fayl boshiga / oxiriga.', 'less fayl.txt'],
    ["/so'z", "So'zni qidiradi; n — keyingi topilgan joy.", 'less /var/log/auth.log'],
    ['q', 'Chiqish.', 'less fayl.txt'],
  ], [['less /var/log/syslog', 'Katta logni sahifalab o\'qish'], ['ps aux | less', "Uzun natijani varaqlash (bu yerda quvurdan keyin less cat kabi ishlaydi)"]]),
  d('nano', 'matn', "Oddiy matn muharriri: yozasiz, Ctrl+O bilan saqlaysiz, Ctrl+X bilan chiqasiz. Pastki qatorda tugmalar ko'rinib turadi (^ — Ctrl).", 'nano FAYL', [
    ['Ctrl+O', "Saqlash (Write Out). Faylga yozish ruxsati bo'lmasa: Permission denied.", 'nano eslatma.txt'],
    ['Ctrl+X', "Chiqish. O'zgarish saqlanmagan bo'lsa so'raydi: Y — saqlab chiqish, N — saqlamay.", 'nano eslatma.txt'],
    ['Ctrl+K', 'Joriy qatorni kesib oladi.', 'nano ro\'yxat.txt'],
    ['Ctrl+U', 'Kesilgan qatorni kursor turgan joyga qo\'yadi.', 'nano ro\'yxat.txt'],
    ['Ctrl+G', 'Yordam.', 'nano fayl.txt'],
  ], [['nano ~/.bashrc', "Sozlama faylini tahrirlash"], ['sudo nano /etc/hosts', 'Tizim faylini root sifatida tahrirlash']], "Haqiqiy nano'da Ctrl+W qidiradi; brauzerda Ctrl+W varaqni yopadi, shuning uchun bu yerda u yo'q."),
  d('vim', 'matn', "Kuchli, lekin boshqacha ishlaydigan muharrir: oddiy (normal) rejimda tugmalar buyruq, i bosilgach yozish (insert) rejimi, Esc bilan qaytasiz, : bilan buyruq yozasiz. vi — xuddi shu.", 'vim FAYL', [
    ['i', "Yozish rejimiga o'tish (a — belgidan keyin, o — yangi qator, A — qator oxiri).", 'vim fayl.txt'],
    ['Esc', 'Oddiy rejimga qaytish.', 'vim fayl.txt'],
    [':w', 'Saqlash.', 'vim fayl.txt'],
    [':wq', 'Saqlab chiqish (:x ham).', 'vim fayl.txt'],
    [':q!', 'Saqlamay chiqish.', 'vim fayl.txt'],
    ['dd', "Oddiy rejimda: joriy qatorni o'chirish (x — bitta belgi).", 'vim fayl.txt'],
    ['gg / G', 'Fayl boshiga / oxiriga.', 'vim fayl.txt'],
  ], [['vim /etc/ssh/sshd_config', 'Serverda eng ko\'p uchraydigan muharrir'], ['vi skript.sh', 'vi — vim bilan bir xil']], "Birinchi marta vim'dan chiqolmay qolish — mashhur hazil. Eslab qoling: Esc, keyin :q! (saqlamay) yoki :wq (saqlab)."),
  d('nl', 'matn', 'Qatorlarni raqamlab chiqaradi (bo\'sh qatorlarni o\'tkazib).', 'nl FAYL', [], [['nl skript.sh', 'Kod qatorlari raqamlari bilan']]),
  d('head', 'matn', 'Faylning boshidagi qatorlar (odatda 10 ta).', 'head [-n N] [-c N] [FAYL]', [
    ['-n N', 'Boshidagi N ta qator.', 'head -n 5 /etc/passwd'],
    ['-N', 'Xuddi shu, qisqa yozuv.', 'head -3 fayl.txt'],
    ['-c N', 'Boshidagi N ta bayt.', 'head -c 16 fayl.bin'],
  ], [['ls -lt | head -n 5', "Eng yangi 5 ta fayl (pipe bilan)"]]),
  d('tail', 'matn', 'Faylning oxiridagi qatorlar (odatda 10 ta).', 'tail [-n N] [-n +N] [-c N] [FAYL]', [
    ['-n N', 'Oxirgi N ta qator.', 'tail -n 20 /var/log/auth.log'],
    ['-n +N', 'N-qatordan boshlab oxirigacha (masalan, sarlavhani tashlab).', 'tail -n +2 data.csv'],
    ['-c N', 'Oxirgi N ta bayt.', 'tail -c 100 fayl'],
    ['-f', "Faylga yangi qator qo'shilishini kuzatadi (jonli log).", 'tail -f /var/log/syslog'],
  ], [['tail -n 1 /var/log/auth.log', 'Oxirgi hodisa']], "-f simulyatorda yo'q — fayllar o'zgarmaydi."),
  d('wc', 'matn', "Qatorlar, so'zlar va baytlarni sanaydi.", 'wc [-l] [-w] [-c] [-m] [-L] [FAYL...]', [
    ['-l', 'Qatorlar soni.', 'wc -l /etc/passwd'],
    ['-w', "So'zlar soni.", 'wc -w matn.txt'],
    ['-c', 'Baytlar soni.', 'wc -c fayl'],
    ['-m', 'Belgilar soni (UTF-8 harflari bitta hisoblanadi).', 'wc -m matn.txt'],
    ['-L', 'Eng uzun qator uzunligi.', 'wc -L fayl'],
  ], [['grep Failed auth.log | wc -l', 'Nechta muvaffaqiyatsiz urinish?'], ['wc -l *.log', 'Bir nechta fayl — har biri va jami']]),
  d('grep', 'matn', 'Namuna (matn yoki regex) uchragan qatorlarni topadi.', 'grep [FLAGLAR] NAMUNA [FAYL...]', [
    ['-i', 'Katta-kichik harfga qaramaydi.', 'grep -i error syslog'],
    ['-v', "Teskarisi: namuna YO'Q qatorlar.", 'grep -v "^#" config'],
    ['-n', 'Qator raqamini ko\'rsatadi.', 'grep -n root /etc/passwd'],
    ['-c', 'Mos qatorlar soni.', 'grep -c Failed auth.log'],
    ['-r', 'Kataloglar ichida ham qidiradi.', 'grep -r password /etc'],
    ['-l', 'Faqat mos kelgan fayl nomlari.', 'grep -rl TODO loyiha'],
    ['-L', 'Mos kelMAgan fayl nomlari.', 'grep -L "set -e" *.sh'],
    ['-o', 'Qatorning faqat mos kelgan qismini chiqaradi.', 'grep -o "[0-9.]*" ips.txt'],
    ['-w', "Faqat butun so'z sifatida.", 'grep -w root /etc/passwd'],
    ['-x', 'Butun qator aynan mos kelishi kerak.', 'grep -x admin users.txt'],
    ['-E', "Kengaytirilgan regex: | + ? () qulayroq.", 'grep -E "Failed|Invalid" auth.log'],
    ['-F', "Namunani regex emas, oddiy matn deb biladi (nuqta — nuqta).", 'grep -F "1.2.3.4" log'],
    ['-A N', 'Mos qatordan keyingi N ta qatorni ham.', 'grep -A 2 error log'],
    ['-B N', 'Mos qatordan oldingi N ta qatorni ham.', 'grep -B 2 error log'],
    ['-C N', 'Oldin va keyin N tadan qator.', 'grep -C 1 error log'],
    ['-m N', 'Birinchi N ta moslikdan keyin to\'xtaydi.', 'grep -m 1 Accepted auth.log'],
    ['-q', 'Hech narsa chiqarmaydi, faqat topildi/topilmadi kodi (skriptlar uchun).', 'grep -q root /etc/passwd && echo bor'],
    ['-H / -h', 'Fayl nomini har qatorda ko\'rsatish / ko\'rsatmaslik.', 'grep -H root /etc/passwd'],
  ], [
    ['grep "Failed password" /var/log/auth.log', 'SSH orqali parol urinishlari'],
    ['grep -E -o "[0-9]{1,3}(\\.[0-9]{1,3}){3}" log | sort | uniq -c', 'Logdagi barcha IP manzillar va soni'],
  ]),
  d('sort', 'matn', 'Qatorlarni saralaydi.', 'sort [-r] [-n] [-u] [-f] [-k N] [-t AJRATGICH] [FAYL]', [
    ['-n', "Son bo'yicha (aks holda 10 2 dan oldin keladi).", 'sort -n sonlar.txt'],
    ['-r', 'Teskari tartib.', 'sort -rn'],
    ['-u', 'Takrorlarni olib tashlaydi.', 'sort -u ips.txt'],
    ['-f', 'Katta-kichik harfga qaramaydi.', 'sort -f ismlar.txt'],
    ['-k N', "N-ustun bo'yicha.", 'ps aux | sort -k3 -rn'],
    ['-t BELGI', "Ustunlarni shu belgi bo'yicha ajratadi.", 'sort -t: -k3 -n /etc/passwd'],
  ], [['sort | uniq -c | sort -rn', "Eng ko'p uchraydiganlar tepada — log tahlilining asosiy zanjiri"]]),
  d('uniq', 'matn', "Ketma-ket takrorlangan qatorlarni bittaga qisqartiradi. Odatda sort dan keyin.", 'uniq [-c] [-d] [-u] [-i] [FAYL]', [
    ['-c', 'Har qator necha marta uchraganini sanaydi.', 'sort ips.txt | uniq -c'],
    ['-d', 'Faqat takrorlangan qatorlar.', 'sort a.txt | uniq -d'],
    ['-u', 'Faqat bir marta uchragan qatorlar.', 'sort a.txt | uniq -u'],
    ['-i', 'Katta-kichik harfga qaramaydi.', 'sort -f a.txt | uniq -i'],
  ], [['cut -d" " -f1 access.log | sort | uniq -c | sort -rn | head', "Eng faol 10 ta IP"]]),
  d('cut', 'matn', 'Har qatordan kerakli ustun yoki belgilarni kesib oladi.', "cut -d AJRATGICH -f USTUNLAR [FAYL]  |  cut -c BELGILAR", [
    ['-d BELGI', 'Ustunlar ajratgichi (odatda Tab).', "cut -d: -f1 /etc/passwd"],
    ['-f N', 'Ustun(lar): 1 · 1,3 · 2-4 · 3- (oxirigacha) · -2 (boshidan).', "cut -d, -f2-4 data.csv"],
    ['-c N', 'Belgi(lar) pozitsiyasi bo\'yicha.', 'cut -c1-8 hash.txt'],
  ], [["cut -d: -f1,7 /etc/passwd", 'Foydalanuvchi nomi va qobig\'i']]),
  d('tr', 'matn', "Belgilarni almashtiradi yoki o'chiradi.", "tr TO'PLAM1 TO'PLAM2   |   tr -d TO'PLAM", [
    ['a-z A-Z', 'Kichik harflarni kattaga.', "echo salom | tr 'a-z' 'A-Z'"],
    ['-d', "Belgilarni o'chiradi.", "echo 'a-b-c' | tr -d '-'"],
  ], [["echo 'uryyb' | tr 'a-z' 'n-za-m'", 'ROT13 ni ochish']]),
  d('rev', 'matn', 'Har qatorni teskari yozadi.', 'rev [FAYL]', [], [['echo salom | rev', 'molas'], ["rev | cut -d. -f1,2 | rev", "Domenning oxirgi ikki qismini olish usuli"]]),
  d('awk', 'matn', 'Ustunlar bilan ishlash: tanlash, shart bo\'yicha filtrlash.', "awk [-F AJRATGICH] '[SHART] {print $1, $3}' [FAYL]", [
    ['{print $N}', 'N-ustunni chiqaradi ($0 — butun qator, $NF — oxirgisi).', "awk '{print $1}' access.log"],
    ['-F BELGI', 'Ustun ajratgichi.', "awk -F: '{print $1}' /etc/passwd"],
    ['SHART', 'Faqat shartga mos qatorlar: $9 == 404, $3 > 100, $7 ~ /admin/, NR > 1.', "awk '$9 == 404' access.log"],
    ['&&', 'Bir nechta shart birga.', "awk '$1 == \"10.0.0.5\" && $9 == 200' access.log"],
  ], [["awk -F: '$3 == 0 {print $1}' /etc/passwd", 'UID 0 — ya\'ni root huquqli akkauntlar']], "Simulyatorda faqat shart va { print ... } bor; o'zgaruvchilar, BEGIN/END yo'q."),
  d('sed', 'matn', "Matnni almashtiradi yoki qatorlarni o'chiradi; -i bilan faylning o'zini o'zgartiradi.", "sed [-i] [-n] 's/ESKI/YANGI/g' [FAYL]", [
    ['s/a/b/', 'Har qatordagi birinchi a ni b ga almashtiradi.', "sed 's/http/https/' urls.txt"],
    ['s/a/b/g', 'Barcha uchrashlarni almashtiradi.', "sed 's/ /_/g' fayl"],
    ['-i', "Faylning o'zini o'zgartiradi (natija ekranga chiqmaydi).", "sudo sed -i 's/yes/no/' /etc/ssh/sshd_config"],
    ['/namuna/d', "Mos qatorlarni o'chiradi.", "sed '/^#/d' config"],
    ['-n /namuna/p', 'Faqat mos qatorlarni chiqaradi.', "sed -n '/error/p' log"],
  ], [["sed 's/^PermitRootLogin yes/PermitRootLogin no/' sshd_config", 'Konfiguratsiyani tuzatishning xavfsiz ko\'rinishi (avval -i siz tekshiring)']]),
  d('diff', 'matn', 'Ikki faylni qatorma-qator solishtiradi.', 'diff [-u] [-q] [-i] ESKI YANGI', [
    ['-u', "Birlashgan format: - olib tashlangan, + qo'shilgan qatorlar.", 'diff -u eski.conf yangi.conf'],
    ['-q', "Faqat farq bor-yo'qligini aytadi.", 'diff -q a b'],
    ['-i', 'Katta-kichik harfga qaramaydi.', 'diff -i a b'],
  ], [['diff /etc/passwd /tmp/passwd.bak', "Kecha va bugun o'rtasida qaysi akkaunt qo'shilgan?"]]),
  d('tee', 'matn', "Kirgan ma'lumotni ham ekranga, ham faylga yozadi.", 'tee [-a] FAYL...', [['-a', "Faylning oxiriga qo'shadi.", 'echo qator | tee -a log.txt']], [['grep Failed auth.log | tee natija.txt | wc -l', 'Natijani saqlab, ayni paytda sanash']]),
  d('xargs', 'matn', "Kirgan ro'yxatni boshqa buyruqqa argument qilib beradi.", 'xargs [-n N] [-I {}] BUYRUQ', [
    ['-n N', 'Har safar N tadan argument.', 'echo a b c | xargs -n 1 echo'],
    ['-I {}', "Har element uchun alohida, {} o'rniga qo'yib.", 'ls | xargs -I {} echo fayl: {}'],
  ], [['find . -name "*.log" | xargs wc -l', 'Topilgan har bir logdagi qatorlar soni']]),
  d('jq', 'matn', "JSON bilan ishlaydi: maydon olish, filtrlash, jadval qilish.", "jq [-r] [-c] [-s] 'FILTR' [FAYL]", [
    ['.', 'Butun JSON ni chiroyli chiqaradi.', 'jq . data.json'],
    ['.maydon', 'Maydon qiymati (.a.b — ichma-ich).', "jq '.userIdentity.userName' event.json"],
    ['.[]', "Massiv elementlari bittadan.", "jq '.Records[]' trail.json"],
    ['select(SHART)', 'Shartga mos obyektlar.', "jq 'select(.status == 404)' log.json"],
    ['[.a, .b] | @tsv', 'Bir nechta maydonni jadval qatori qilib.', "jq -r '[.time, .ip] | @tsv' log.json"],
    ['-r', "Matnni qo'shtirnoqsiz chiqaradi.", "jq -r '.ip' log.json"],
    ['-c', 'Har obyekt bir qatorda.', "jq -c 'select(.EventID == 4625)' events.json"],
    ['-s', "Hamma qatorlarni bitta massivga yig'adi.", "jq -s 'length' events.json"],
    ['keys', 'Obyekt maydon nomlari (alifbo tartibida).', "jq -c 'keys' event.json"],
    ['length', 'Massiv uzunligi yoki obyektdagi maydonlar soni.', "jq -s 'length' events.json"],
    ['and / or', "Shartlarni birlashtirish: ikkalasi ham (and) yoki bittasi (or).", "jq 'select(.EventID == 4625 and .LogonType == 10)' ev.json"],
    ['test(REGEX)', 'Matn regexga mos keladimi (true/false).', "jq 'select(.path | test(\"admin\"))' log.json"],
    ['map(F)', "Massivning har bir elementiga F ni qo'llaydi.", "jq -s 'map(.ip)' log.json"],
    ['unique', 'Massivni tartiblab, takrorlarni olib tashlaydi.', "jq -s -c 'map(.user) | unique' log.json"],
  ], [["jq -r '.sourceIPAddress' cloudtrail.json | sort | uniq -c", 'CloudTrail: qaysi IP lardan chaqiruvlar bo\'lgan']]),

  // ── permissions
  d('chmod', 'ruxsat', "Fayl ruxsatlarini o'zgartiradi.", 'chmod REJIM FAYL...', [
    ['644', "Raqamli: egasi o'qiydi-yozadi, qolganlar faqat o'qiydi (r=4, w=2, x=1).", 'chmod 644 index.html'],
    ['600', "Faqat egasi o'qiydi va yozadi — maxfiy kalitlar uchun.", 'chmod 600 id_rsa'],
    ['755', "Egasi hamma narsa, qolganlar o'qish va bajarish — skript va kataloglar.", 'chmod 755 skript.sh'],
    ['u+x', "Belgili: egasiga (u) bajarishni (x) qo'shish. g — guruh, o — boshqalar, a — hamma.", 'chmod u+x skript.sh'],
    ['o-w', 'Boshqalardan yozish huquqini olish.', 'chmod o-w fayl'],
    ['u-s', "SUID bitini olib tashlash.", 'sudo chmod u-s /usr/local/bin/dastur'],
    ['4755', "SUID (4000) + 755: dastur egasining huquqi bilan ishlaydi (ls -l da rws). Root'niki bo'lsa — xavfli.", 'sudo chmod 4755 /usr/local/bin/dastur'],
    ['2755', "SGID (2000): katalogda yangi fayllar katalog guruhini oladi (ls -l da rws guruh o'rnida).", 'sudo chmod 2775 /srv/jamoa'],
    ['+t', "Sticky bit (1000): katalogdagi faylni faqat egasi o'chira oladi — /tmp shunday (drwxrwxrwt). Raqamda: 1777.", 'sudo chmod +t /srv/umumiy'],
  ], [['chmod -R 750 /srv/app', "Butun katalogga (simulyatorda -R e'tiborsiz qoldiriladi)"]]),
  d('chown', 'ruxsat', "Fayl egasini o'zgartiradi (faqat root).", 'sudo chown EGA[:GURUH] FAYL', [], [['sudo chown www-data /var/www/index.html', 'Veb-server foydalanuvchisiga berish']]),
  d('sudo', 'ruxsat', 'Buyruqni root (administrator) nomidan bajaradi.', 'sudo BUYRUQ', [['-l', 'Sizga sudo orqali nima ruxsat etilganini ko\'rsatadi.', 'sudo -l']], [['sudo cat /etc/shadow', "Oddiy foydalanuvchi o'qiy olmaydigan fayl"]], "Simulyatorda parol so'ralmaydi va root sessiyasiga (sudo su) o'tilmaydi."),

  // ── processes and services
  d('ps', 'jarayon', 'Ishlayotgan jarayonlar ro\'yxati.', 'ps [aux | -ef]', [
    ['aux', "Hamma foydalanuvchilarning jarayonlari, CPU va xotira bilan.", 'ps aux'],
    ['-ef', "Ota jarayon (PPID) bilan to'liq ro'yxat.", 'ps -ef'],
  ], [['ps aux | sort -k3 -rn | head -n 5', "Eng ko'p CPU ishlatayotgan 5 ta jarayon"], ['ps aux | grep nginx', 'Muayyan dastur ishlayaptimi']]),
  d('pgrep', 'jarayon', "Nomi bo'yicha jarayon PID'ini topadi.", 'pgrep [-l] [-a] [-f] NAMUNA', [
    ['-l', 'PID bilan birga nomini.', 'pgrep -l ssh'],
    ['-a', "PID bilan to'liq buyruq qatorini.", 'pgrep -a python'],
    ['-f', 'Butun buyruq qatoridan qidiradi.', 'pgrep -f config.json'],
  ], [['pgrep -l nginx', '812 nginx']]),
  d('kill', 'jarayon', "Jarayonga signal yuboradi — odatda to'xtatish uchun.", 'kill [-9] PID...', [
    ['(signalsiz)', "SIGTERM (15): jarayondan to'xtashni so'raydi.", 'kill 2231'],
    ['-9', "SIGKILL: darhol majburan to'xtatadi.", 'kill -9 2231'],
    ['-l', "Signallar ro'yxati.", 'kill -l'],
  ], [['sudo kill -9 2231', "Boshqa foydalanuvchining jarayoni uchun sudo kerak"]], 'Insidentda avval dalillarni saqlang, keyin to\'xtating.'),
  d('systemctl', 'jarayon', 'systemd xizmatlarini boshqaradi.', 'systemctl BUYRUQ XIZMAT', [
    ['status', "Holati, asosiy PID, oxirgi jurnal qatorlari.", 'systemctl status nginx'],
    ['start / stop / restart', 'Ishga tushirish, to\'xtatish, qayta ishga tushirish (sudo).', 'sudo systemctl restart nginx'],
    ['enable / disable', 'Yuklanishda avtomatik ishga tushishni yoqish/o\'chirish.', 'sudo systemctl disable telnet'],
    ['--now', 'enable/disable bilan birga darhol start/stop ham.', 'sudo systemctl disable --now xizmat'],
    ['is-active / is-enabled', "Qisqa javob: active/inactive, enabled/disabled.", 'systemctl is-active ssh'],
    ['cat', "Xizmatning unit faylini ko'rsatadi (qaysi dasturni ishga tushiradi).", 'systemctl cat ssh'],
    ['list-units --type=service', "Xizmatlar ro'yxati; --state=running yoki --state=failed bilan filtr.", 'systemctl list-units --state=failed'],
    ['list-unit-files', "Barcha xizmatlar va yuklanishdagi holati.", 'systemctl list-unit-files'],
  ], [['systemctl list-units --type=service --state=running', 'Hozir nima ishlayapti — begona xizmat bormi?']]),
  d('journalctl', 'jarayon', 'systemd jurnali: xizmat nima uchun ishlamayotgani shu yerda.', 'journalctl -u XIZMAT [-n N]', [
    ['-u XIZMAT', 'Faqat shu xizmat yozuvlari.', 'journalctl -u nginx'],
    ['-n N', 'Oxirgi N ta yozuv.', 'journalctl -u ssh -n 20'],
    ['-xeu', "Oxirgi xatolar izohlari bilan (status xabarida tavsiya qilinadi).", 'journalctl -xeu nginx'],
  ], [['journalctl -u nginx -n 5', 'Oxirgi besh yozuv — odatda xato sababi shunda']]),
  d('ss', 'jarayon', 'Tinglayotgan portlar va ularni ochgan jarayonlar.', 'ss -tulpn', [
    ['-t', 'TCP.', 'ss -t'],
    ['-u', 'UDP.', 'ss -u'],
    ['-l', 'Faqat tinglayotganlar.', 'ss -l'],
    ['-p', 'Jarayon nomi va PID (boshqalarniki uchun sudo).', 'sudo ss -tlp'],
    ['-n', 'Port va manzillarni raqam ko\'rinishida.', 'ss -tln'],
  ], [['sudo ss -tulpn', "Serverdagi barcha ochiq portlar — auditning birinchi qadami. 0.0.0.0 — hamma interfeysda, 127.0.0.1 — faqat shu kompyuterdan"]]),
  d('crontab', 'jarayon', "Rejalashtirilgan vazifalar (cron): ma'lum vaqtda avtomatik bajariladigan buyruqlar.", 'crontab -l | crontab FAYL | crontab -r', [
    ['-l', "Joriy foydalanuvchining vazifalari.", 'crontab -l'],
    ['FAYL', "Fayldagi vazifalarni o'rnatadi.", 'crontab mycron'],
    ['-r', "Barcha vazifalarni o'chiradi.", 'crontab -r'],
    ['-u NOM', 'Boshqa foydalanuvchiniki (root).', 'sudo crontab -u www-data -l'],
    ['-e', "Vazifalarni nano'da tahrirlash; saqlab chiqqaningizda (Ctrl+O, Ctrl+X) tekshiriladi va o'rnatiladi.", 'crontab -e'],
  ], [["echo '0 3 * * * /home/talaba/zaxira.sh' > mycron", "Format: daqiqa soat kun oy hafta_kuni buyruq — bu yerda har kuni 03:00 da"]], "Tizim vazifalari /etc/crontab va /etc/cron.d/ da — ularda foydalanuvchi ustuni ham bor."),

  // ── users
  d('whoami', 'foydalanuvchi', 'Joriy foydalanuvchi nomi.', 'whoami', [], [['sudo whoami', 'root']]),
  d('id', 'foydalanuvchi', 'Foydalanuvchi va guruh identifikatorlari (UID, GID, guruhlar).', 'id [-u] [-G] [FOYDALANUVCHI]', [
    ['-u', 'Faqat UID.', 'id -u'],
    ['-G', "Faqat guruh raqamlari.", 'id -G'],
  ], [['id talaba', 'uid=1000(talaba) ... groups=...,27(sudo) — sudo guruhida']]),
  d('groups', 'foydalanuvchi', 'Foydalanuvchi qaysi guruhlarda.', 'groups [FOYDALANUVCHI]', [], [['groups ali', 'ali : ali developers']]),
  d('useradd', 'foydalanuvchi', "Yangi foydalanuvchi yaratadi (root). /etc/passwd va /etc/group o'zgaradi.", 'sudo useradd [-m] [-s QOBIQ] [-G GURUHLAR] NOM', [
    ['-m', 'Uy katalogini (/home/NOM) yaratadi.', 'sudo useradd -m ali'],
    ['-s QOBIQ', 'Kirish qobig\'i (odatda /bin/bash).', 'sudo useradd -m -s /bin/bash ali'],
    ['-G G1,G2', "Qo'shimcha guruhlar.", 'sudo useradd -m -G developers ali'],
  ], [['grep ali /etc/passwd', "Natijani tekshirish"]]),
  d('usermod', 'foydalanuvchi', "Mavjud foydalanuvchini o'zgartiradi (root).", 'sudo usermod -aG GURUH FOYDALANUVCHI', [['-aG', "Guruhga qo'shadi (-a siz boshqa guruhlardan chiqarib yuboradi!).", 'sudo usermod -aG sudo ali']], [['groups ali', 'Tekshirish']]),
  d('userdel', 'foydalanuvchi', "Foydalanuvchini o'chiradi (root).", 'sudo userdel [-r] FOYDALANUVCHI', [['-r', "Uy katalogini ham o'chiradi.", 'sudo userdel -r eski']], [['sudo userdel -r test', "Test akkauntini butunlay olib tashlash"]]),
  d('passwd', 'foydalanuvchi', "Parolni o'zgartiradi.", 'passwd [-S] [-l] [FOYDALANUVCHI]', [
    ['-S', 'Parol holati.', 'sudo passwd -S ali'],
    ['-l', 'Akkauntni parol bo\'yicha bloklaydi.', 'sudo passwd -l eski'],
  ], [['passwd', "O'z parolingizni almashtirish"]], "Simulyatorda parol so'ralmaydi."),
  d('su', 'foydalanuvchi', 'Boshqa foydalanuvchiga o\'tish.', 'su [-] FOYDALANUVCHI', [], [['su - ali', "Haqiqiy tizimda ali ning paroli so'raladi"]], "Simulyatorda boshqa foydalanuvchiga o'tilmaydi — sudo ishlating."),
  d('who', 'foydalanuvchi', 'Hozir tizimda kim bor.', 'who', [], [['who', "Kim, qaysi terminalda, qayerdan ulangan"]]),
  d('w', 'foydalanuvchi', 'Kim tizimda va nima qilyapti, yuklama bilan.', 'w', [], [['w', 'Notanish IP dan ulangan sessiya — tekshirish kerak']]),
  d('last', 'foydalanuvchi', 'Oxirgi kirishlar tarixi.', 'last [-n N] [FOYDALANUVCHI]', [['-n N', 'Oxirgi N ta yozuv.', 'last -n 5']], [['last root', 'root qachon kirgan']]),

  // ── network
  d('ip', 'tarmoq', 'Tarmoq interfeyslari, manzillar va marshrutlar.', 'ip a | ip r | ip link | ip neigh', [
    ['a', "Interfeyslar va IP manzillar (inet qatori).", 'ip a'],
    ['r', "Marshrutlar: default via — shlyuz.", 'ip r'],
    ['link', 'Interfeyslar va MAC manzillar.', 'ip link'],
    ['neigh', 'ARP jadvali: tarmoqdagi qo\'shnilar.', 'ip neigh'],
  ], [['ip a', 'Mening manzilim: inet 10.10.10.2/24']], 'Eski ifconfig va netstat o\'rniga ip va ss ishlatiladi.'),
  d('ping', 'tarmoq', 'Host javob beradimi va qanchalik tez (ICMP).', 'ping [-c N] HOST', [['-c N', "N ta so'rovdan keyin to'xtaydi.", 'ping -c 3 srv.lab']], [['ping -c 1 db.lab', "Javob yo'q — host o'chiq yoki ICMP firewall'da yopilgan"]]),
  d('traceroute', 'tarmoq', "Paket manzilga qaysi routerlar orqali borishini ko'rsatadi.", 'traceroute HOST', [], [['traceroute example.com', 'Har qator — bitta "sakrash" (hop)']]),
  d('dig', 'tarmoq', "DNS so'rovi: nom qaysi manzilga va boshqa yozuvlar.", 'dig [@SERVER] [+short] NOM [TUR]  |  dig -x IP  |  dig axfr @NS ZONA', [
    ['+short', 'Faqat javobning o\'zi.', 'dig +short srv.lab'],
    ['MX / TXT / NS', "Yozuv turi: pochta serveri, matn (SPF), nom serverlari.", 'dig example.com MX'],
    ['A / AAAA / CNAME / SOA', "IPv4, IPv6, taxallus (boshqa nomga yo'naltirish), zona boshlig'i (asosiy NS, admin, seriya). ANY — hammasi.", 'dig AAAA qaydnoma.lab'],
    ['-x IP', "Teskari so'rov: IP qaysi nomga tegishli (PTR).", 'dig -x 10.10.10.20'],
    ['@SERVER', "So'rovni aynan shu DNS serverga yuboradi (standart: tizim resolveri).", 'dig @ns1.qaydnoma.lab qaydnoma.lab'],
    ['axfr', "Zone transfer: serverdan butun zonani so'raydi. To'g'ri sozlangan server faqat o'z ikkilamchi serverlariga beradi.", 'dig axfr @ns1.qaydnoma.lab qaydnoma.lab'],
    ['+trace', "So'rov yo'lini ko'rsatadi: ildiz (.) → TLD (.com) → domenning authoritative serveri.", 'dig +trace example.com'],
  ], [['dig +short example.com TXT', 'SPF yozuvi — pochta xavfsizligi (s5 phishing darsi)'], ['dig axfr @ns1.qaydnoma.lab qaydnoma.lab', '"Transfer failed" — yaxshi sozlangan server']]),
  d('nslookup', 'tarmoq', "DNS so'rovi (oddiyroq chiqish; Windows'da ham bor).", 'nslookup [-type=TUR] NOM|IP', [['-type=TUR', 'Yozuv turi: MX, NS, TXT, AAAA, SOA.', 'nslookup -type=MX example.com']], [['nslookup example.com', 'Name va Address']]),
  d('host', 'tarmoq', "Eng qisqa DNS so'rovi.", 'host [-t TUR] NOM|IP   |   host -l ZONA', [['-t TUR', 'Yozuv turi.', 'host -t MX example.com'], ['-l', "Zonani ro'yxatlash (AXFR) — ruxsat bo'lsa.", 'host -l qaydnoma.lab ns1.qaydnoma.lab']], [['host example.com', 'has address ... mail is handled by ...']]),
  d('nc', 'tarmoq', 'netcat: portga ulanish yoki port ochiqligini tekshirish.', 'nc -zv HOST PORT[-PORT]  |  nc HOST PORT', [
    ['-z', "Ma'lumot yubormasdan faqat ochiqligini tekshiradi.", 'nc -z srv.lab 22'],
    ['-v', 'Batafsil: har port natijasi.', 'nc -zv srv.lab 20-25'],
    ['-l', "Tinglash (listen) rejimi: portni ochib, ulanishni kutadi. Simulyatorda fonda ishga tushiring (oxiriga &).", 'nc -lvnp 4444 > qabul.txt &'],
    ['-p PORT', '-l bilan: qaysi portda tinglash.', 'nc -lvp 4444 &'],
    ['-n', "Nomlarni DNS orqali so'ramaydi — faqat IP manzillar.", 'nc -lvnp 4444 &'],
    ['< FAYL', "Faylni ulanish orqali yuboradi (qabul qiluvchi tomonda nc -l > fayl).", 'nc 127.0.0.1 4444 < hisobot.txt'],
  ], [['nc srv.lab 22', "Xizmat o'zi haqida aytgan qator (banner): SSH versiyasi"], ['nc -lvnp 4444 > qabul.txt &   keyin   nc 127.0.0.1 4444 < sir.txt', "Fayl uzatish: bir tomonda tinglovchi, ikkinchisida yuboruvchi"]], 'Faqat o\'z laboratoriyangiz yoki ruxsat berilgan tizimlarda. Tinglovchi bitta ulanishni qabul qilib, keyin yopiladi.'),
  d('nmap', 'tarmoq', 'Tarmoqdagi hostlar, ochiq portlar va xizmatlarni aniqlaydi (faqat ruxsat berilgan tarmoqda!).', 'nmap [-sn] [-sV] [-sC] [-sU] [-O] [-Pn] [-p PORTLAR] [--script NOM] NISHON', [
    ['-sn', "Faqat qaysi hostlar tirikligini (portlarsiz).", 'nmap -sn 10.10.10.0/24'],
    ['-sV', "Ochiq portlardagi dastur va versiyani aniqlaydi.", 'nmap -sV srv.lab'],
    ['-p PORTLAR', "Faqat shu portlar: 22,80 yoki 1-1000; -p- — hammasi (65535).", 'nmap -p 22,80 srv.lab'],
    ['-sU', "UDP portlar (DNS 53, SNMP 161...). Sekin, shuning uchun odatda -p bilan.", 'sudo nmap -sU -p 161 srv.lab'],
    ['-sC', "Standart NSE skriptlari: har ochiq xizmatdan qo'shimcha ma'lumot.", 'nmap -sC -sV srv.lab'],
    ['--script NOM', "Aniq NSE skripti: ftp-anon, smb-enum-shares, ssl-cert, http-title...", 'nmap --script ftp-anon -p 21 ftp.lab'],
    ['-O', 'Operatsion tizimni taxmin qiladi.', 'sudo nmap -O srv.lab'],
    ['-Pn', "Ping'siz: host ping'ga javob bermasa ham portlarini tekshiradi.", 'nmap -Pn api.lab'],
    ['-oN FAYL', 'Natijani faylga ham yozadi (hisobot uchun).', 'nmap -sV -oN skan.txt srv.lab'],
    ['-oG FAYL', "\"Grepable\" format: har host bitta qatorda — grep/awk bilan qayta ishlash uchun.", 'nmap -sV -oG skan.gnmap srv.lab'],
    ['-oA ASOS', 'Uchala formatda: ASOS.nmap, ASOS.gnmap, ASOS.xml.', 'nmap -sV -oA skan srv.lab'],
    ['-sS', "SYN skan (\"yarim ochiq\"): handshake tugatilmaydi. Root kerak. Standart (root bo'lsa).", 'sudo nmap -sS srv.lab'],
    ['-sT', "TCP connect skan: to'liq ulanish, root shart emas, lekin loglarda ko'proq iz qoldiradi.", 'nmap -sT srv.lab'],
    ['-T0–T5', "Tezlik: T0-T1 sekin (IDS'dan ehtiyot), T3 standart, T4 tez, T5 juda tez (aniqlikni yo'qotadi).", 'nmap -T4 -p- srv.lab'],
    ['--script vuln', "Kategoriya bo'yicha skriptlar: default, safe, vuln, auth, discovery. vuln — ma'lum zaifliklarni tekshiradi (shovqinli!).", 'nmap --script vuln -p 80 srv.lab'],
    ['-A', "Kengaytirilgan: -sV -sC -O birga.", 'sudo nmap -A srv.lab'],
  ], [['nmap -sV -p 3306 portal.lab', "Ma'lumotlar bazasi porti va versiyasi"]], "Port holatlari: open — xizmat javob beradi, closed — port yopiq (host javob beradi), filtered — firewall paketni tashlab yuboradi. Simulyatsiya: natijalar o'quv tarmog'i ma'lumotidan. Haqiqiy hayotda faqat o'z tarmog'ingiz yoki yozma ruxsat bilan."),
  d('fping', 'tarmoq', "Ko'p hostga bir vaqtda ping: qaysilari tirik.", 'fping [-a] [-g TARMOQ] [HOST...]', [
    ['-a', 'Faqat tiriklarini chiqaradi.', 'fping -a -g 10.10.10.0/24'],
    ['-g', "Tarmoqdagi barcha manzillarni yasaydi (diapazon).", 'fping -a -g 10.10.10.0/24'],
  ], [['fping srv.lab db.lab', 'is alive / is unreachable']], "Ping'ga javob bermaydigan host ham tirik bo'lishi mumkin (firewall) — keyin nmap -Pn."),
  d('whatweb', 'tarmoq', "Sayt qanday texnologiyada ishlashini aniqlaydi: server, framework, CMS, sarlavha, cookie.", 'whatweb URL...', [], [['whatweb http://qaydnoma.example', 'HTTPServer[nginx], X-Powered-By[PHP], MetaGenerator[WordPress]']], "Ma'lumot header'lar va HTML'dan (meta generator) olinadi. Faqat ruxsat berilgan saytda."),
  d('nikto', 'tarmoq', "Veb-server zaiflik skaneri: eskirgan versiyalar, xavfsizlik header'lari, xavfli fayllar (.git, .env, backup).", 'nikto -h URL', [['-h', 'Nishon (host yoki URL).', 'nikto -h http://qaydnoma.example']], [['nikto -h http://srv.lab', 'Har "+" qatori — tekshirilishi kerak bo\'lgan topilma']], "Juda shovqinli: minglab so'rov yuboradi, loglarda darhol ko'rinadi. Faqat yozma ruxsat bilan."),
  d('ffuf', 'tarmoq', "Tez fuzzer: URL yoki header'dagi FUZZ so'zini ro'yxatdagi har so'z bilan almashtirib so'rov yuboradi — yashirin katalog, fayl, vhost topish.", 'ffuf -u http://HOST/FUZZ -w ROYXAT [-mc KODLAR] [-fc KODLAR] [-fs HAJM] [-e .php,.bak] [-H "Host: FUZZ.domen"]', [
    ['-u', "URL; FUZZ — o'rniga so'z qo'yiladigan joy.", 'ffuf -u http://srv.lab/FUZZ -w common.txt'],
    ['-w', "So'zlar ro'yxati (wordlist): SecLists, common.txt, raft.", 'ffuf -u http://srv.lab/FUZZ -w common.txt'],
    ['-mc', "Faqat shu status kodlari (match). Standart: 200-299,301,302,307,401,403,405,500.", 'ffuf -u http://srv.lab/FUZZ -w common.txt -mc 200,301'],
    ['-fc', "Shu kodlarni chiqarmaydi (filter).", 'ffuf -u http://srv.lab/FUZZ -w common.txt -fc 403'],
    ['-fs', "Shu hajmdagi javoblarni chiqarmaydi — \"soxta 200\" va vhost fuzzing'da standart sahifani olib tashlash uchun.", 'ffuf -u http://10.10.40.20/ -H "Host: FUZZ.qaydnoma.example" -w subs.txt -fs 1234'],
    ['-e', "Har so'zga kengaytmalar qo'shib ham sinaydi.", 'ffuf -u http://srv.lab/FUZZ -w common.txt -e .php,.bak,.zip'],
    ['-H', "Header; FUZZ header ichida bo'lsa — vhost fuzzing.", 'ffuf -u http://10.10.40.20/ -H "Host: FUZZ.qaydnoma.example" -w subs.txt'],
    ['-recursion', "Topilgan kataloglar ichini ham fuzz qiladi.", 'ffuf -u http://srv.lab/FUZZ -w common.txt -recursion'],
    ['-s', "Jim: faqat topilgan so'zlar.", 'ffuf -u http://srv.lab/FUZZ -w common.txt -s'],
  ], [['ffuf -u http://srv.lab/FUZZ -w common.txt -mc 200,301,403', 'Status: 301 — katalog, 403 — bor, lekin taqiqlangan']], "Shovqinli: har so'z — bitta so'rov. Faqat ruxsat berilgan saytda; real loyihada tezlikni (-rate) cheklang."),
  d('gobuster', 'tarmoq', "Katalog, DNS subdomen va vhost brute-force vositasi.", 'gobuster dir|dns|vhost ...', [
    ['dir', "Katalog va fayllar: -u URL -w ROYXAT [-x php,bak].", 'gobuster dir -u http://srv.lab -w common.txt -x php,bak'],
    ['dns', "Subdomenlar: -d DOMEN -w ROYXAT (DNS so'rovlari).", 'gobuster dns -d qaydnoma.example -w subs.txt'],
    ['vhost', "Virtual hostlar (Host header): -u URL -w ROYXAT --append-domain.", 'gobuster vhost -u http://qaydnoma.example -w subs.txt --append-domain'],
    ['-x', "Kengaytmalar (dir rejimi).", 'gobuster dir -u http://srv.lab -w common.txt -x txt,zip'],
    ['-b', "Ko'rsatilmaydigan kodlar (standart 404).", 'gobuster dir -u http://srv.lab -w common.txt -b 404,403'],
  ], [['gobuster dir -u http://srv.lab -w common.txt', '/admin (Status: 301) [--> http://srv.lab/admin/]']], "Faqat ruxsat berilgan nishonda."),
  d('ipcalc', 'tarmoq', "IP manzil va niqobdan tarmoqni hisoblaydi: tarmoq manzili, broadcast, birinchi va oxirgi host, hostlar soni.", 'ipcalc IP/PREFIKS   |   ipcalc IP NIQOB', [], [['ipcalc 192.168.10.37/26', 'Network 192.168.10.0/26, 62 ta host'], ['ipcalc 10.10.10.15 255.255.255.0', 'Niqob bilan ham bo\'ladi']], "O'ng ustundagi ikkilik ko'rinish: probeldan chapdagi bitlar — tarmoq qismi, o'ngdagisi — host qismi."),
  d('smbclient', 'tarmoq', "SMB (Windows fayl almashish) klienti: share'lar ro'yxati va fayllar.", 'smbclient -L //HOST -N   |   smbclient //HOST/SHARE [-N|-U login%parol] -c \'BUYRUQ\'', [
    ['-L', "Serverdagi share'lar ro'yxati.", 'smbclient -L //fs.lab -N'],
    ['-N', "Parolsiz (null session) — server ruxsat bersa. Ruxsat berishi — topilma.", 'smbclient -L //fs.lab -N'],
    ['-U', "Login va parol: login%parol (o'quv akkaunti).", "smbclient //fs.lab/hr -U auditor%Lab-2026 -c 'ls'"],
    ['-c', "Buyruq: ls yoki get FAYL.", "smbclient //fs.lab/umumiy -N -c 'get reja.txt'"],
  ], [['smbclient -L //fs.lab -N', "Anonim ko'rinadigan share'lar"]], "Simulyatsiya. Faqat o'z serveringiz yoki ruxsat berilgan tarmoqda."),
  d('snmpwalk', 'tarmoq', "SNMP agentidan ma'lumot daraxtini o'qiydi: tizim nomi, interfeyslar, jarayonlar, o'rnatilgan dasturlar.", 'snmpwalk -v2c -c COMMUNITY HOST [OID]', [
    ['-v2c', 'Protokol versiyasi (1, 2c, 3). v1/v2c — community string ochiq matnda.', 'snmpwalk -v2c -c public router.lab'],
    ['-c', "Community string — aslida parol. public/private standartlari o'zgartirilmagani — topilma.", 'snmpwalk -v2c -c public router.lab'],
  ], [['snmpwalk -v2c -c public router.lab system', "Faqat system bo'limi"]], "Noto'g'ri community'ga agent javob bermaydi (Timeout). Simulyatsiya; faqat o'z qurilmangizda."),
  d('ldapsearch', 'tarmoq', "LDAP katalogidan yozuvlarni qidiradi (Active Directory ham LDAP).", 'ldapsearch -x -H ldap://HOST -b BAZA [-D DN -w PAROL] [FILTR] [ATRIBUTLAR]', [
    ['-x', "Oddiy (simple) bog'lanish.", 'ldapsearch -x -H ldap://dc.lab -b dc=qaydnoma,dc=lab'],
    ['-b', 'Qidiruv boshlanadigan joy (base DN).', 'ldapsearch -x -H ldap://dc.lab -b ou=Users,dc=qaydnoma,dc=lab'],
    ['-D', "Kim nomidan bog'lanish (DN); bo'lmasa — anonim.", 'ldapsearch -x -H ldap://dc.lab -D cn=auditor,dc=qaydnoma,dc=lab -w Lab-2026 -b dc=qaydnoma,dc=lab'],
  ], [['ldapsearch -x -H ldap://dc.lab -b dc=qaydnoma,dc=lab "(uid=*)" cn mail', 'Hamma foydalanuvchilarning ismi va pochtasi']], "Anonim bog'lanish butun katalogni ko'rsatsa — topilma. Simulyatsiya."),
  // ── git and code security
  d('git', 'kod', "Versiyalar tarixi: holat, tarix, o'zgarishlar, kim yozgan, tarmoqlar va tarixni tozalash.", 'git BUYRUQ [FLAGLAR]', [
    ['status', "Ishchi papka holati: o'zgargan, indeksga qo'shilgan, kuzatilmayotgan fayllar. -s — qisqa.", 'git status'],
    ['log', 'Commitlar tarixi (eng yangisi tepada).', 'git log'],
    ['log --oneline', "Har commit bitta qatorda: qisqa ID va sarlavha.", 'git log --oneline'],
    ['log -n N', 'Faqat oxirgi N ta commit (-3 ham bo\'ladi).', 'git log -n 3'],
    ['log --all', "Barcha tarmoqlar (branch), teglar va stash.", 'git log --oneline --all'],
    ['log --author', "Muallif bo'yicha.", 'git log --author=ali'],
    ['log --grep', "Commit xabarida qidirish (-i — katta-kichik harfsiz).", 'git log --grep=parol -i'],
    ['log -S', "Shu matn qo'shilgan yoki o'chirilgan commitlar (pickaxe) — sirlarni ovlashda eng foydali.", 'git log -S AKIA --oneline'],
    ['log -p', "Har commitning o'zgarishlari (diff) bilan.", 'git log -p -n 1'],
    ['log --stat', "Qaysi fayllar qancha o'zgargan.", 'git log --stat -n 2'],
    ['log --format', "O'z formatingiz: %h %an %ad %s (--date=short bilan).", "git log --format='%h %an %ad %s' --date=short"],
    ['log --diff-filter', "Faqat qo'shilgan (A), o'zgargan (M) yoki o'chirilgan (D) fayllar bor commitlar.", 'git log --diff-filter=D --name-only --oneline'],
    ['log -- YO\'L', "Faqat shu faylga tegishli commitlar.", 'git log --oneline -- config/.env'],
    ['show', "Bitta commit: muallif, xabar va o'zgarishlar. --stat, --name-only.", 'git show a1b2c3d'],
    ['show REV:YO\'L', "Fayl o'sha commitdagi ko'rinishda (o'chirilgan fayl ham).", 'git show a1b2c3d:config/.env'],
    ['diff', "O'zgarishlar: diff — ishchi papka va indeks, --cached — indeks va oxirgi commit, A B — ikki commit orasida.", 'git diff main feature/export'],
    ['blame', "Har qatorni kim va qaysi commitda yozgan. -L 10,20 — qator oralig'i.", 'git blame src/db.js'],
    ['grep', "Kuzatilayotgan fayllarda qidirish (-n qator raqami, -i). REV bersangiz — o'sha commitda.", 'git grep -n password'],
    ['branch', "Tarmoqlar; -a — masofadagilari bilan, -v — oxirgi commit bilan.", 'git branch -a'],
    ['checkout / switch', "Boshqa tarmoqqa o'tish (-b yangi tarmoq). checkout REV -- YO'L — faylni tiklash.", 'git switch feature/export'],
    ['add', "Faylni keyingi commitga qo'shish (indeksga).", 'git add .gitignore'],
    ['rm --cached', "Faylni gitdan chiqarish, lekin diskda qoldirish (masalan .env).", 'git rm --cached config/.env'],
    ['commit -m', 'Indeksdagini yangi commit qilib saqlash.', 'git commit -m "Remove .env from repo"'],
    ['restore', "Ishchi papkadagi faylni qaytarish; --staged — indeksdan chiqarish.", 'git restore --staged config/.env'],
    ['reflog', "HEAD qayerlarda bo'lgani: reset qilingan, \"yo'qolgan\" commitlar ham shu yerda.", 'git reflog'],
    ['stash list / show -p', "Vaqtincha saqlangan o'zgarishlar va ularning mazmuni.", 'git stash show -p stash@{0}'],
    ['check-ignore -v', "Fayl .gitignore'dagi qaysi qoida bilan e'tiborsiz qolayotganini ko'rsatadi.", 'git check-ignore -v config/.env'],
    ['tag / remote -v', 'Teglar va masofadagi repozitoriylar.', 'git remote -v'],
    ['filter-repo', "Tarixni qayta yozish: --path FAYL --invert-paths — faylni barcha commitlardan olib tashlash; --replace-text — matnni almashtirish. --force kerak.", 'git filter-repo --path config/.env --invert-paths --force'],
  ], [['git log -S "sk_live_" --all --oneline', "Stripe kaliti qaysi commitda paydo bo'lgan"], ['git show HEAD~3:config/.env', "3 commit oldingi .env mazmuni"]], "Simulyatorda tarmoq yo'q (clone, push, pull, fetch); muharrir ochilmaydi — commit xabari -m bilan. Tarixni qayta yozgandan keyin sirni baribir almashtirish kerak: u allaqachon ko'chirilgan bo'lishi mumkin."),
  d('gitleaks', 'kod', "Git tarixi va fayllardagi sirlarni (kalit, token, parol, shaxsiy kalit) topadi.", 'gitleaks git [-v] [--redact] [PAPKA]  |  gitleaks dir [-v] [PAPKA]', [
    ['git', 'Butun git tarixini tekshiradi (barcha tarmoqlar).', 'gitleaks git -v'],
    ['dir', "Faqat hozirgi fayllarni (gitsiz).", 'gitleaks dir -v .'],
    ['-v', "Har bir topilmani batafsil ko'rsatadi: fayl, qator, commit, muallif.", 'gitleaks git -v'],
    ['--redact', "Hisobotda sir qiymatini yashiradi (REDACTED).", 'gitleaks git -v --redact'],
    ['--report-path', 'Topilmalarni JSON faylga yozadi.', 'gitleaks git --redact --report-path leaks.json'],
  ], [['gitleaks git -v --redact', "Natija: RuleID (aws-access-token, github-pat, private-key...), Commit, File, Line"]], ".gitleaksignore faylidagi Fingerprint'lar e'tiborsiz qoldiriladi. Eski usul: gitleaks detect [--no-git] ham ishlaydi."),
  d('npm', 'kod', "Node.js bog'liqliklari: npm audit — package-lock.json dagi versiyalarni ma'lum zaifliklar bilan solishtiradi.", 'npm audit [--omit=dev] [--audit-level=DARAJA]  |  npm audit fix  |  npm ls PAKET', [
    ['audit', "Zaif paketlar: nomi, zaif versiyalar oralig'i, darajasi, advisory havolasi.", 'npm audit'],
    ['audit --omit=dev', "Faqat production bog'liqliklari (devDependencies'siz).", 'npm audit --omit=dev'],
    ['audit --audit-level', "Shu darajadan pastlari uchun xato kodi qaytarmaydi (CI uchun): low, moderate, high, critical.", 'npm audit --audit-level=high'],
    ['audit fix', "Tuzatilgan versiyalarga yangilaydi (package-lock.json o'zgaradi).", 'npm audit fix'],
    ['ls PAKET', "Bu paket qaysi bog'liqlik orqali kelganini ko'rsatadi.", 'npm ls minimist'],
  ], [['npm audit --omit=dev --audit-level=high', 'CI quvurida: high va critical bo\'lsa to\'xtatish']], "Simulyatorda internet yo'q: advisory'lar ro'yxati lab ichida berilgan, npm install ishlamaydi."),
  d('semgrep', 'kod', "Kodni qoidalar bo'yicha statik tahlil qiladi (SAST): xavfli andozalarni topadi.", 'semgrep [scan] --config QOIDALAR.yml [--severity ERROR] [PAPKA]', [
    ['--config', "Qoidalar fayli (rules: id, pattern-regex, message, severity, languages).", 'semgrep --config qoidalar.yml src/'],
    ['--severity', 'Faqat shu darajadagi qoidalar: ERROR, WARNING, INFO.', 'semgrep --config qoidalar.yml --severity ERROR .'],
  ], [['semgrep --config qoidalar.yml src/', "Har topilma: fayl, qoida, xabar va qator"]], "Simulyatorda faqat lokal qoidalar fayli va pattern-regex qoidalari ishlaydi (registry'dagi qoidalar internet talab qiladi)."),
  // ── containers and Kubernetes
  d('docker', 'konteyner', "Konteynerlar va image'lar bilan ishlaydi: ro'yxat, sozlama, loglar, ichida buyruq, tarix, xavfsiz ishga tushirish.", 'docker BUYRUQ [FLAGLAR] [NOM]', [
    ['ps', "Ishlayotgan konteynerlar. -a — to'xtaganlari ham, -q — faqat ID.", 'docker ps -a'],
    ['ps --format', "Kerakli ustunlar (Go shablon): {{.Names}}, {{.Image}}, {{.Status}}, {{.Ports}}.", "docker ps --format '{{.Names}}\\t{{.Ports}}'"],
    ['ps --filter', "Filtr: status=exited, name=web, ancestor=nginx.", 'docker ps -a --filter status=exited'],
    ['images', "Lokal image'lar: nomi, tegi, hajmi.", 'docker images'],
    ['inspect', "Konteyner yoki image'ning to'liq sozlamasi (JSON).", 'docker inspect web'],
    ['inspect -f', "JSON'dan bitta maydon (Go shablon): {{.Config.User}}, {{.HostConfig.Privileged}}, {{json .Mounts}}.", "docker inspect -f '{{.HostConfig.Privileged}}' web"],
    ['logs', "Konteyner loglari. --tail N — oxirgi N qator.", 'docker logs --tail 20 web'],
    ['exec', "Ishlayotgan konteyner ichida buyruq bajaradi. -u — boshqa foydalanuvchi sifatida.", 'docker exec web cat /etc/passwd'],
    ['top', 'Konteyner ichidagi jarayonlar.', 'docker top web'],
    ['stats --no-stream', 'CPU va xotira sarfi (bir martalik).', 'docker stats --no-stream'],
    ['port', "Qaysi portlar xostga ochilgan.", 'docker port web'],
    ['diff', "Image'ga nisbatan konteynerda o'zgargan fayllar: A — qo'shilgan, C — o'zgargan, D — o'chirilgan.", 'docker diff web'],
    ['history', "Image qatlamlari — har biri Dockerfile qatori. --no-trunc — to'liq.", 'docker history --no-trunc app:1.4'],
    ['run', "Image'dan yangi konteyner. -d — fonda, --name — nom, -p XOST:KONTEYNER — port.", 'docker run -d --name web -p 127.0.0.1:8080:80 nginx:1.27'],
    ['run --user', 'Konteyner ichida root emas, oddiy foydalanuvchi.', 'docker run -d --user 1000:1000 app:1.4'],
    ['run --read-only', "Konteyner fayl tizimini faqat o'qiladigan qiladi.", 'docker run -d --read-only app:1.4'],
    ['run --cap-drop', "Linux imkoniyatlarini (capabilities) olib tashlaydi: ALL — hammasi.", 'docker run -d --cap-drop ALL app:1.4'],
    ['run --memory', "Xotira chegarasi (256m, 1g). --pids-limit — jarayonlar soni.", 'docker run -d --memory 256m --pids-limit 100 app:1.4'],
    ['run --security-opt', 'no-new-privileges — jarayon huquqini oshira olmaydi.', 'docker run -d --security-opt no-new-privileges app:1.4'],
    ['stop / start / restart', "To'xtatish, ishga tushirish, qayta ishga tushirish.", 'docker stop web'],
    ['rm', "Konteynerni o'chirish (ishlayotgan bo'lsa -f).", 'docker rm -f web'],
    ['rmi', "Image'ni o'chirish.", 'docker rmi app:old'],
    ['network ls / volume ls', 'Tarmoqlar va volume\'lar.', 'docker network ls'],
  ], [["docker ps --format '{{.Names}} {{.Image}}'", "Qaysi konteyner qaysi image'dan"], ["docker inspect -f '{{range .Mounts}}{{.Source}} -> {{.Destination}} {{end}}' web", 'Xostdan nimalar ulangan']], "Simulyatorda internetdan image yuklab olinmaydi va interaktiv qobiq (docker exec -it ... sh) yo'q: buyruqni to'g'ridan-to'g'ri bering."),
  d('trivy', 'konteyner', "Image'dagi ma'lum zaifliklarni (CVE) va qatlamlarga tushib qolgan sirlarni topadi.", 'trivy image [--severity DARAJA] [--scanners vuln,secret] [--ignore-unfixed] IMAGE', [
    ['image', "Image'ni tekshiradi.", 'trivy image nginx:1.21'],
    ['--severity', "Faqat shu darajalar: CRITICAL, HIGH, MEDIUM, LOW (vergul bilan).", 'trivy image --severity HIGH,CRITICAL app:1.4'],
    ['--scanners', "vuln — zaifliklar, secret — sirlar (kalit, parol).", 'trivy image --scanners secret app:1.4'],
    ['--ignore-unfixed', "Tuzatishi hali chiqmaganlarni ko'rsatmaydi.", 'trivy image --ignore-unfixed app:1.4'],
  ], [['trivy image --severity CRITICAL app:1.4 | grep Total', 'Nechta kritik zaiflik']], "Simulyatorda zaifliklar ro'yxati lab ichida berilgan (internet bazasiga ulanmaydi)."),
  d('hadolint', 'konteyner', "Dockerfile'ni eng yaxshi amaliyotlar bo'yicha tekshiradi (DL qoidalari).", 'hadolint Dockerfile', [], [['hadolint Dockerfile', "DL3007 — :latest teg, DL3002 — oxirgi USER root, DL3020 — ADD o'rniga COPY"]]),
  d('kubectl', 'konteyner', "Kubernetes klasterini boshqaradi: resurslarni ko'rish, tavsif, loglar, pod ichida buyruq, huquqlar, o'zgartirish.", 'kubectl BUYRUQ [TUR] [NOM] [-n NAMESPACE] [-o FORMAT]', [
    ['get', "Resurslar ro'yxati: pods, deploy, svc, secrets, sa, ns, nodes, rolebindings...", 'kubectl get pods'],
    ['-n NAMESPACE', "Qaysi namespace (standart: default).", 'kubectl get pods -n prod'],
    ['-A', 'Barcha namespace\'lar.', 'kubectl get pods -A'],
    ['-o wide', "Qo'shimcha ustunlar (IP, NODE).", 'kubectl get pods -o wide'],
    ['-o yaml', "To'liq obyekt YAML ko'rinishida (-o json ham bor).", 'kubectl get pod web-0 -o yaml'],
    ['-o jsonpath', "Obyektdan maydon(lar)ni ajratish: {.items[*].metadata.name}, {range}...{end}.", "kubectl get pods -o jsonpath='{.items[*].spec.containers[*].image}'"],
    ['-l', "Label bo'yicha filtr: app=web.", 'kubectl get pods -l app=web'],
    ['--show-labels', "Label'larni ustun qilib ko'rsatadi.", 'kubectl get pods --show-labels'],
    ['describe', "Batafsil tavsif va oxirgi hodisalar (Events).", 'kubectl describe pod web-0'],
    ['logs', "Pod loglari. --tail N, -c KONTEYNER.", 'kubectl logs web-0 --tail 20'],
    ['exec', "Pod ichida buyruq: -- dan keyin.", 'kubectl exec web-0 -- env'],
    ['top', 'CPU va xotira sarfi: top pods, top nodes. --sort-by=cpu.', 'kubectl top pods -A --sort-by=cpu'],
    ['auth can-i', "Ruxsat bormi? --as bilan boshqa nomidan; --list — hammasi.", 'kubectl auth can-i create pods --as=system:serviceaccount:prod:ci-bot'],
    ['get events', "Klasterdagi hodisalar: kim qachon nima yaratdi, xatolar.", 'kubectl get events -n prod'],
    ['delete', "O'chirish: delete TUR NOM.", 'kubectl delete pod miner-5d8f -n prod'],
    ['scale', "Replikalar soni: --replicas=0 — vaqtincha to'xtatish.", 'kubectl scale deployment/web --replicas=0'],
    ['apply -f', "YAML fayldagi obyektni yaratadi yoki yangilaydi.", 'kubectl apply -f deny-all.yaml'],
    ['cordon', "Node'ga yangi pod joylashtirishni to'xtatadi (uncordon — qaytaradi).", 'kubectl cordon worker-2'],
    ['config current-context', 'Hozir qaysi klaster bilan ishlayapsiz.', 'kubectl config current-context'],
  ], [["kubectl get secret db-cred -o jsonpath='{.data.password}' | base64 -d", "Secret qiymati — faqat Base64, shifrlanmagan"], ['kubectl get clusterrolebindings -o wide', 'Kimga klaster bo\'yicha qanday rol berilgan']], "Simulyatorda tarmoq yo'q (port-forward, proxy), interaktiv qobiq yo'q; apply qo'llab-quvvatlaydigan turlar: NetworkPolicy, Role, RoleBinding, ServiceAccount, Secret, Pod, Deployment, Namespace."),
  // ── traffic analysis
  d('capinfos', 'trafik', "Yozib olingan trafik fayli haqida qisqa ma'lumot: nechta paket, qancha vaqt, qachondan qachongacha.", 'capinfos FAYL.pcap', [], [['capinfos ofis.pcap', 'Tahlilni shundan boshlang: fayl qanchalik katta va qaysi vaqtni qamraydi']]),
  d('tcpdump', 'trafik', "Paketlarni bir qatordan ko'rsatadi va BPF filtri bilan saralaydi. Bu yerda tayyor faylni o'qiydi (-r).", "tcpdump -r FAYL [-n|-nn] [-c N] [-A] [-X] [-e] [-t] [-w YANGI.pcap] [FILTR]", [
    ['-r FAYL', "Tayyor .pcap faylni o'qiydi (jonli tarmoq o'rniga).", 'tcpdump -r ofis.pcap'],
    ['-n', "IP manzillarni nomga aylantirmaydi (port nomlari qoladi: http, domain).", 'tcpdump -n -r ofis.pcap'],
    ['-nn', 'Na manzil, na port nomga aylantiriladi — hammasi raqam.', 'tcpdump -nn -r ofis.pcap'],
    ['-c N', 'Faqat birinchi N ta paket.', 'tcpdump -nn -c 5 -r ofis.pcap'],
    ['-A', "Paket mazmunini matn (ASCII) sifatida ham chiqaradi — HTTP, FTP ko'rinadi.", 'tcpdump -nn -A -r ofis.pcap port 80'],
    ['-X', "Mazmunni hex va ASCII ko'rinishida.", 'tcpdump -nn -X -r ofis.pcap port 21'],
    ['-e', "MAC manzillarni ham ko'rsatadi (Ethernet sarlavhasi).", 'tcpdump -e -nn -r ofis.pcap arp'],
    ['-t', "Vaqt ustunisiz.", 'tcpdump -t -nn -r ofis.pcap icmp'],
    ['-w FAYL', "Filtrga mos paketlarni yangi faylga yozadi.", 'tcpdump -r ofis.pcap -w dns.pcap port 53'],
    ['host IP', "Shu manzildan yoki shu manzilga.", 'tcpdump -nn -r ofis.pcap host 10.10.20.31'],
    ['src host / dst host', "Faqat manba yoki faqat manzil bo'yicha (src IP / dst IP qisqasi).", 'tcpdump -nn -r ofis.pcap src host 10.10.20.31'],
    ['port N', "Shu port (manba yoki manzil).", 'tcpdump -nn -r ofis.pcap port 53'],
    ['src port / dst port', "Faqat manba yoki faqat manzil porti.", 'tcpdump -nn -r ofis.pcap dst port 443'],
    ['net TARMOQ/N', "Butun tarmoq: 10.10.20.0/24.", 'tcpdump -nn -r ofis.pcap net 10.10.20.0/24'],
    ['tcp / udp / icmp / arp', 'Protokol bo\'yicha.', 'tcpdump -nn -r ofis.pcap icmp'],
    ['and / or / not', "Shartlarni birlashtirish; qavs uchun butun filtrni qo'shtirnoqqa oling.", "tcpdump -nn -r ofis.pcap 'tcp and not port 443'"],
    ["tcp[tcpflags] & (tcp-syn|tcp-ack) == tcp-syn", "Faqat ulanish boshlovchi SYN paketlar (SYN bor, ACK yo'q) — skanerni topishda.", "tcpdump -nn -r hujum.pcap 'tcp[tcpflags] & (tcp-syn|tcp-ack) == tcp-syn'"],
    ['greater N', "Uzunligi N baytdan katta paketlar (less N — kichik).", 'tcpdump -nn -r ofis.pcap greater 1000'],
  ], [['tcpdump -nn -r ofis.pcap port 53 | wc -l', "DNS paketlari soni (birinchi qator — \"reading from file\" xabari)"]], "Simulyatorda jonli yozib olish yo'q (-i): faqat tayyor fayl o'qiladi. Ilova ma'lumoti matn ko'rinishida saqlangan."),
  d('tshark', 'trafik', "Wireshark'ning terminal ko'rinishi: har paketning protokoli va mazmuni, display filtrlari, maydonlarni ajratish va statistika.", "tshark -r FAYL [-Y 'FILTR'] [-T fields -e MAYDON ...] [-c N] [-q -z STATISTIKA]", [
    ['-r FAYL', "Faylni o'qiydi.", 'tshark -r ofis.pcap'],
    ['-Y FILTR', "Display filtri (Wireshark'dagi filtr qatori bilan bir xil). Qo'shtirnoqqa oling.", "tshark -r ofis.pcap -Y 'dns'"],
    ['-T fields', "Jadval o'rniga faqat tanlangan maydonlar (-e bilan).", "tshark -r ofis.pcap -Y 'http.request' -T fields -e http.host"],
    ['-e MAYDON', "Chiqariladigan maydon; bir nechta -e bo'lishi mumkin (Tab bilan ajraladi).", "tshark -r ofis.pcap -T fields -e ip.src -e ip.dst"],
    ['-E separator=,', "Maydonlar ajratgichi (masalan vergul — CSV uchun). header=y — sarlavha qatori.", "tshark -r ofis.pcap -T fields -E separator=, -e ip.src -e ip.dst"],
    ['-c N', 'Birinchi N ta (filtrdan keyin).', "tshark -r ofis.pcap -c 10"],
    ['-q', "Paketlar ro'yxatini chiqarmaydi (faqat -z statistikasi).", 'tshark -r ofis.pcap -q -z io,phs'],
    ['-z conv,ip', "Kim kim bilan qancha gaplashgan (IP juftliklari, baytlar). conv,tcp — portlar bilan.", 'tshark -r ofis.pcap -q -z conv,ip'],
    ['-z endpoints,ip', "Har bir manzil qancha yuborgan va qabul qilgan.", 'tshark -r ofis.pcap -q -z endpoints,ip'],
    ['-z io,phs', "Protokollar ierarxiyasi: qaysi protokol qancha.", 'tshark -r ofis.pcap -q -z io,phs'],
    ['-z io,stat,N', "Har N soniyada nechta paket — davriy (beacon) trafikni ko'rishda.", "tshark -r hujum.pcap -q -z io,stat,60"],
    ['-z follow,tcp,ascii,N', "N-oqim (tcp.stream) suhbatini to'liq matn qilib tiklaydi.", 'tshark -r ofis.pcap -q -z follow,tcp,ascii,3'],
    ['ip.addr == IP', "Manba yoki manzil shu IP (ip.addr == 10.10.20.0/24 — tarmoq).", "tshark -r ofis.pcap -Y 'ip.addr == 10.10.20.31'"],
    ['ip.src / ip.dst', 'Faqat manba yoki faqat manzil.', "tshark -r ofis.pcap -Y 'ip.src == 10.10.20.31'"],
    ['tcp.port == N', "TCP port (tcp.srcport, tcp.dstport; UDP uchun udp.port).", "tshark -r ofis.pcap -Y 'tcp.port == 21'"],
    ['tcp.flags.syn == 1', "TCP bayroqlari: syn, ack, fin, reset, push (0 yoki 1).", "tshark -r hujum.pcap -Y 'tcp.flags.syn == 1 && tcp.flags.ack == 0'"],
    ['tcp.stream', "Har TCP ulanishning raqami (follow uchun).", "tshark -r ofis.pcap -Y 'http.request' -T fields -e tcp.stream -e http.request.uri"],
    ['dns.qry.name', "DNS so'rovidagi domen. dns.flags.response == 0 — faqat so'rovlar, dns.a — javobdagi IP, dns.flags.rcode == 3 — mavjud emas.", "tshark -r ofis.pcap -Y 'dns.flags.response == 0' -T fields -e dns.qry.name"],
    ['http.request', "HTTP so'rovlari. Maydonlar: http.request.method, http.request.uri, http.host, http.user_agent, http.authorization.", "tshark -r ofis.pcap -Y 'http.request.method == \"POST\"'"],
    ['http.response.code', "HTTP javob kodi (200, 404...). http.content_type, http.file_data — javob mazmuni.", "tshark -r ofis.pcap -Y 'http.response.code == 404'"],
    ['ftp.request.command', "FTP buyrug'i (USER, PASS, RETR); ftp.request.arg — uning qiymati.", "tshark -r ofis.pcap -Y 'ftp.request.command == \"PASS\"' -T fields -e ftp.request.arg"],
    ['tls.handshake.extensions_server_name', "HTTPS'da ham ochiq ko'rinadigan sayt nomi (SNI).", "tshark -r ofis.pcap -Y 'tls.handshake.type == 1' -T fields -e tls.handshake.extensions_server_name"],
    ['contains', "Matn ichida bor: http contains \"parol\", frame contains \"admin\".", "tshark -r ofis.pcap -Y 'http contains \"password\"'"],
    ['frame.time_delta_displayed', "Ko'rsatilgan oldingi paketdan beri o'tgan soniyalar (-T fields uchun).", "tshark -r hujum.pcap -Y 'http.request' -T fields -e frame.time_delta_displayed"],
    ['and / or / not', "Shartlar: && || ! ham bo'ladi.", "tshark -r ofis.pcap -Y 'tcp && !tls'"],
  ], [["tshark -r ofis.pcap -Y 'dns.flags.response == 0' -T fields -e dns.qry.name | sort | uniq -c | sort -rn", "Eng ko'p so'ralgan domenlar"]], "Display filtri (-Y) va tcpdump'ning BPF filtri — ikki xil til: ip.addr == X va host X."),
  d('curl', 'tarmoq', "URL bo'yicha so'rov yuboradi va javobni chiqaradi.", 'curl [-i] [-I] [-s] [-L] [-X METOD] [-H SARLAVHA] [-o FAYL] URL', [
    ['-i', 'Javob sarlavhalari bilan birga.', 'curl -i http://srv.lab/'],
    ['-I', 'Faqat sarlavhalar (HEAD).', 'curl -I http://srv.lab/'],
    ['-s', 'Jim rejim: progress chiqmaydi.', 'curl -s http://srv.lab/api/status'],
    ['-L', 'Yo\'naltirishlarga (301/302) ergashadi.', 'curl -L http://srv.lab/old'],
    ['-o FAYL', "Javobni faylga saqlaydi.", 'curl -o sahifa.html http://srv.lab/'],
    ['-X METOD', 'HTTP metodi: GET, POST, DELETE, OPTIONS...', 'curl -i -X OPTIONS http://srv.lab/'],
    ['-H SARLAVHA', "So'rovga sarlavha qo'shadi (bir nechta -H mumkin).", 'curl -H "Accept: application/json" http://srv.lab/api/status'],
    ["-d MA'LUMOT", "So'rov tanasi (forma ma'lumoti); metod avtomatik POST bo'ladi. Bir nechta -d & bilan qo'shiladi.", "curl -d 'user=talaba&pass=lab123' http://app.lab/login"],
    ['-b COOKIE', "Cookie yuboradi: 'nom=qiymat' yoki -c bilan saqlangan fayl.", 'curl -b cookies.txt http://app.lab/profil'],
    ['-c FAYL', "Server bergan cookie'larni faylga saqlaydi (Netscape formati) — keyingi so'rovda -b bilan ishlatiladi.", 'curl -c cookies.txt -d user=talaba http://app.lab/login'],
    ['-v', "Batafsil: yuborilgan (>) va qaytgan (<) sarlavhalar. stderr'ga chiqadi.", 'curl -v http://srv.lab/'],
    ['-u LOGIN:PAROL', "Basic autentifikatsiya: Authorization sarlavhasini o'zi yasaydi (Base64 — shifr emas!).", 'curl -u admin:parol http://srv.lab/admin/'],
    ['-A AGENT', "User-Agent sarlavhasini almashtiradi.", "curl -A 'Mozilla/5.0' http://srv.lab/"],
    ['-x PROXY', "So'rovni HTTP proxy orqali yuboradi — server proxy manzilini ko'radi.", 'curl -x http://proxy.lab:3128 http://myip.lab/'],
    ['--socks5 HOST:PORT', "SOCKS5 proxy orqali (masalan ssh -D tunneli).", 'curl --socks5 127.0.0.1:1080 http://panel.ichki/'],
    ['ftp://', "FTP serverdan ro'yxat yoki fayl (standart: anonymous; -u login:parol).", 'curl ftp://ftp.lab/pub/'],
    ['-w FORMAT', "Javobdan keyin chiqariladigan ma'lumot: %{http_code}, %{content_type}, %{size_download}.", "curl -s -o /dev/null -w '%{http_code}' http://srv.lab/"],
  ], [['curl -s http://srv.lab/api/status | jq .', "API javobini chiroyli ko'rish"], ['curl -c j.txt -d user=talaba -d pass=lab123 http://app.lab/login && curl -b j.txt http://app.lab/profil', "Kirish va sessiya cookie'si bilan himoyalangan sahifani ochish"]]),
  d('wget', 'tarmoq', 'Faylni yuklab oladi.', 'wget [-q] [-O FAYL] URL', [
    ['-O FAYL', 'Shu nom bilan saqlaydi (-O - ekranga).', 'wget -O r.txt http://srv.lab/robots.txt'],
    ['-q', 'Jim rejim.', 'wget -q http://srv.lab/robots.txt'],
  ], [['wget http://srv.lab/robots.txt', "robots.txt ni yuklab olish"]]),

  // ── system
  d('hostname', 'tizim', 'Kompyuter nomi.', 'hostname', [], [['hostname', 'srv01']]),
  d('uname', 'tizim', "Operatsion tizim va yadro haqida ma'lumot.", 'uname [-a] [-r] [-n] [-m]', [
    ['-a', "Hammasi.", 'uname -a'],
    ['-r', 'Yadro versiyasi (zaifliklarni tekshirishda muhim).', 'uname -r'],
    ['-n', 'Kompyuter nomi.', 'uname -n'],
    ['-m', 'Arxitektura.', 'uname -m'],
  ], [['uname -r', '6.8.11-amd64']]),
  d('uptime', 'tizim', "Tizim qancha vaqtdan beri ishlayapti va yuklama.", 'uptime [-p]', [['-p', "Oddiy so'zlar bilan.", 'uptime -p']], [['uptime', 'load average — oxirgi 1, 5, 15 daqiqadagi o\'rtacha yuklama']]),
  d('free', 'tizim', 'Operativ xotira va swap holati.', 'free [-h]', [['-h', "O'qishga oson birliklar.", 'free -h']], [['free -h', 'available — haqiqatan bo\'sh xotira']]),
  d('date', 'tizim', 'Joriy sana va vaqt (simulyator soati).', 'date [+FORMAT]', [
    ['+%F', 'YYYY-MM-DD.', 'date +%F'],
    ['+%T', 'HH:MM:SS.', 'date +%T'],
    ['+%s', 'Unix vaqti (1970 dan beri soniyalar).', 'date +%s'],
  ], [['cp log.txt log-$(date +%F).txt', "Fayl nomiga sana qo'shish: $(...) ichidagi buyruq natijasi o'rniga qo'yiladi"]]),
  d('apt', 'tizim', "Debian/Ubuntu/Kali paket menejeri: dastur o'rnatish va yangilash.", 'apt update | upgrade | install | remove | list | search | show', [
    ['update', "Paketlar ro'yxatini yangilaydi (sudo).", 'sudo apt update'],
    ['upgrade', 'O\'rnatilganlarni yangilaydi — xavfsizlik yamoqlari (sudo).', 'sudo apt upgrade'],
    ['install PAKET', "O'rnatadi (sudo).", 'sudo apt install tree'],
    ['remove PAKET', "O'chiradi (sudo).", 'sudo apt remove telnet'],
    ['list --installed', "O'rnatilgan paketlar.", 'apt list --installed'],
    ['list --upgradable', 'Yangilanishi kerak bo\'lganlar.', 'apt list --upgradable'],
    ['search SO\'Z', 'Paket qidirish.', 'apt search firewall'],
    ['show PAKET', "Paket haqida.", 'apt show fail2ban'],
  ], [['sudo apt update && sudo apt upgrade', 'Muntazam yangilash — eng oddiy va eng muhim himoya']], "Simulyatorda internetdan hech narsa yuklanmaydi; o'rnatilganlar ro'yxati o'zgaradi xolos."),
  d('history', 'tizim', 'Kiritilgan buyruqlar tarixi.', 'history', [], [['history | grep ssh', 'Avval qaysi ssh buyruqlari yozilgan']]),
  d('which', 'tizim', 'Buyruq dasturi qayerda joylashganini ko\'rsatadi.', 'which BUYRUQ', [], [['which python3', '/usr/bin/python3']]),
  d('man', 'tizim', 'Buyruq qo\'llanmasi: barcha flaglar va misollar.', 'man BUYRUQ', [], [['man grep', 'grep ning barcha flaglari']]),
  d('help', 'tizim', "Barcha buyruqlar ro'yxati.", 'help', [], [['help', "Ro'yxat"]]),
  d('clear', 'tizim', 'Ekranni tozalaydi (Ctrl+L ham).', 'clear', [], [['clear', '']]),

  // ── encoding and integrity
  d('base64', 'xavfsizlik', "Base64 ga kodlaydi yoki qayta ochadi. Bu shifrlash emas!", 'base64 [-d] [FAYL]', [['-d', 'Dekodlash (ochish).', 'echo c2Fsb20= | base64 -d']], [['echo salom | base64', 'c2Fsb20K']]),
  d('xxd', 'xavfsizlik', "Faylni hex ko'rinishida ko'rsatadi; hex'dan qayta tiklaydi.", 'xxd [-p] [-r -p] [FAYL]', [
    ['-p', 'Faqat hex, manzil va matn ustunisiz.', 'echo hi | xxd -p'],
    ['-r -p', "Hex'dan asl ma'lumotga.", 'echo 6869 | xxd -r -p'],
  ], [['xxd fayl.bin | head', 'Fayl boshidagi "sehrli baytlar" — haqiqiy turini aniqlash']]),
  d('sha256sum', 'xavfsizlik', 'Faylning SHA-256 xeshi; ro\'yxat bilan solishtirib, o\'zgarganini topadi.', 'sha256sum FAYL...  |  sha256sum -c RO\'YXAT', [['-c', "Ro'yxatdagi xeshlarni tekshiradi: OK yoki FAILED.", 'sha256sum -c baseline.sha256']], [['sha256sum /usr/bin/ls', 'Ishonchli manbadagi xesh bilan solishtiring']]),
  d('file', 'xavfsizlik', "Fayl turini mazmuniga qarab aniqlaydi (kengaytmaga emas).", 'file FAYL...', [], [['file hisobot.pdf', 'PNG image data — kengaytma aldagan']]),

  // ── scripts and environment
  d('echo', 'skript', 'Matnni chiqaradi; > bilan faylga yozadi, >> bilan oxiriga qo\'shadi.', 'echo [-n] [-e] MATN', [
    ['-e', '\\n (yangi qator) va \\t (tab) ni tushunadi.', 'echo -e "a\\nb"'],
    ['-n', 'Oxirida yangi qator qo\'ymaydi.', 'echo -n salom'],
  ], [['echo "salom" > fayl.txt', 'Faylga yozish (eski mazmun o\'chadi)'], ['echo "yana" >> fayl.txt', "Oxiriga qo'shish"]]),
  d('node', 'skript', "JavaScript'ni serverda (Node.js) bajaradi. Bu yerda: require('fs') lab fayllarini o'qiydi/yozadi, fetch() lab serverlariga so'rov yuboradi, process.argv — argumentlar.", 'node FAYL.js [ARGUMENTLAR]   yoki   node -e "KOD"', [
    ['FAYL', 'Fayldagi dasturni bajaradi.', 'node app.js'],
    ['-e', 'Bir qatorli kod.', 'node -e "console.log(2 ** 10)"'],
    ['-p', "Ifodani hisoblab, natijani chiqaradi.", 'node -p "[1, 2, 3].map(x => x * 2)"'],
    ['--version', 'Node versiyasi.', 'node --version'],
  ], [['node tahlil.js access.log', "Skriptga fayl nomini argument qilib berish (process.argv[2])"]], "Simulyatsiya: modullar faqat fs, path va o'z fayllaringiz (require('./fayl.js'), module.exports); import/export yo'q. Cheksiz sikl 3 soniyadan keyin to'xtatiladi. window/document yo'q — DOM brauzerda bo'ladi."),
  d('bash', 'skript', 'Skriptni bajaradi.', 'bash SKRIPT [ARGUMENTLAR]   yoki   ./SKRIPT', [], [['bash skript.sh', "Bajarish ruxsati shart emas"], ['./skript.sh', 'chmod +x kerak']], "Skriptda: o'zgaruvchilar, $1..$9, $@, $#, $?, if/elif/else, for (ro'yxat va ((i=0; i<5; i++))), while/until, break/continue, funksiyalar (local, return), read, [ ] va [[ ]], $(...), $((...)), ${x:-standart}, ${f%.log}; yo'naltirish > >> < 2> 2>&1 &>. case ... esac va heredoc (<<) hali yo'q."),
  d('read', 'skript', "Klaviaturadan (yoki fayldan) bir qator o'qib, o'zgaruvchiga yozadi.", 'read [-p SAVOL] [-r] NOM...', [
    ['-p SAVOL', "Avval savolni chiqaradi, keyin javobni kutadi.", "read -p 'Ismingiz: ' ism"],
    ['-r', "Teskari chiziqni (\\) maxsus belgi deb hisoblamaydi — fayldan o'qishda doim qo'shing.", 'while read -r qator; do echo "$qator"; done < fayl.txt'],
  ], [["read -p 'Port: ' port; echo \"Tanlandi: $port\"", "Foydalanuvchidan qiymat so'rash"], ['read a b', "Bir nechta nom: birinchi so'z a ga, qolgani b ga"]]),
  d('test', 'skript', "Shartni tekshiradi; [ ... ] — xuddi shu buyruqning boshqa yozilishi. if, while va && || bilan ishlatiladi.", '[ SHART ]   yoki   test SHART   yoki   [[ SHART ]]', [
    ['-f FAYL', 'Oddiy fayl mavjud.', '[ -f /etc/passwd ] && echo bor'],
    ['-d KATALOG', 'Katalog mavjud.', '[ -d ~/zaxira ] || mkdir ~/zaxira'],
    ['-z MATN', "Matn bo'sh (-n — bo'sh emas).", '[ -z "$1" ] && echo "Argument bering"'],
    ['-eq / -ne / -gt / -lt', 'Sonlarni solishtirish.', '[ "$#" -lt 1 ]'],
    ['= / !=', 'Matnlarni solishtirish.', '[ "$USER" = root ]'],
  ], [['if [ -r /etc/shadow ]; then echo "o\'qish mumkin"; fi', "Fayl o'qilishini tekshirish"]], "Qavslar ichida bo'sh joy shart: [ -f x ] to'g'ri, [-f x] xato. O'zgaruvchini qo'shtirnoqqa oling: \"$1\"."),
  // ── v1.26: the course plan's Linux lessons
  d('printf', 'matn', "Matnni formatlab chiqaradi — echo'dan aniqroq: o'rinlar, kenglik, sonlar.", 'printf FORMAT [QIYMATLAR...]', [
    ['%s', "Matn o'rni.", "printf '%s\\n' salom"],
    ['%d', 'Butun son.', "printf '%d port\\n' 22"],
    ['%5s / %-5s', "Kenglik: o'ngga / chapga tekislash.", "printf '%-10s|\\n' ali"],
    ['%.2f', 'Kasr son, 2 xona.', "printf '%.2f\\n' 3.14159"],
    ['\\n \\t', 'Yangi qator, tab — printf o\'zi qator qo\'shmaydi.', "printf 'a\\tb\\n'"],
  ], [["printf '%s:%s\\n' root 0 talaba 1000", 'Format qiymatlar tugaguncha takrorlanadi']]),
  d('seq', 'skript', 'Sonlar ketma-ketligini chiqaradi — for sikllari uchun qulay.', 'seq [-s AJRATGICH] [-w] [BOSHI [QADAM]] OXIRI', [
    ['-s AJRATGICH', "Sonlar orasiga yangi qator o'rniga shu belgi.", "seq -s ' ' 1 5"],
    ['-w', "Hammasini bir xil kenglikda, oldiga 0 qo'shib.", 'seq -w 1 10'],
  ], [['seq 5', '1 dan 5 gacha'], ['seq 0 5 20', "0, 5, 10, 15, 20 — o'rtadagi son qadam"], ['for i in $(seq 1 3); do echo "10.10.10.$i"; done', 'Manzillar ro\'yxati']]),
  d('locate', 'fayl', 'Fayl nomini tez topadi — tayyor baza (updatedb) bo\'yicha qidiradi.', 'locate [-i] [-c] NAQSH', [
    ['-i', 'Katta-kichik harfni farqlamaydi.', 'locate -i readme'],
    ['-c', 'Faqat sonini chiqaradi.', 'locate -c .conf'],
  ], [['locate passwd', "Nomi 'passwd' ni o'z ichiga olgan barcha yo'llar"]], "Haqiqiy locate kunda bir marta yangilanadigan bazadan qidiradi: yangi fayl sudo updatedb'dan keyin chiqadi. Simulyatorda baza doim yangi."),
  d('whereis', 'fayl', 'Buyruqning dastur fayli va qo\'llanmasi qayerdaligini ko\'rsatadi.', 'whereis BUYRUQ...', [], [['whereis ls', '/usr/bin/ls va man sahifasi'], ['whereis cd', "cd: — bu bash'ning ichki buyrug'i, alohida fayli yo'q"]]),
  d('chgrp', 'ruxsat', "Fayl guruhini o'zgartiradi.", 'chgrp [-R] GURUH FAYL...', [['-R', 'Papka ichidagilar bilan.', 'chgrp -R dev loyiha']], [['chgrp www-data sayt.html', "ls -l ning 4-ustunida guruh o'zgaradi"]]),
  d('umask', 'ruxsat', "Yangi fayl va papkalarning standart ruxsatini belgilaydi (niqob).", 'umask [-S] [NIQOB]', [
    ['', "Hozirgi niqob: 0022 — fayl 644, papka 755 bo'ladi.", 'umask'],
    ['-S', 'Belgili ko\'rinish: u=rwx,g=rx,o=rx.', 'umask -S'],
  ], [['umask 077', "Bundan keyin yangi fayllar faqat sizga ochiq (600/700)"]]),
  d('getcap', 'ruxsat', "Fayl capability'larini ko'rsatadi — root'siz beriladigan alohida huquqlar.", 'getcap [-r] FAYL...', [['-r', 'Papkani rekursiv tekshiradi.', 'getcap -r / 2>/dev/null']], [['getcap /usr/bin/ping', 'cap_net_raw=ep — ping root bo\'lmasa ham raw paket yubora oladi']], "Kutilmagan capability (masalan python'da cap_setuid) — imtiyoz oshirish yo'li: auditda shu qidiriladi."),
  d('setcap', 'ruxsat', "Faylga capability beradi yoki olib tashlaydi (root kerak).", 'setcap CAP+ep FAYL   |   setcap -r FAYL', [['-r', 'Capability\'ni olib tashlaydi.', 'sudo setcap -r /usr/bin/python3']], [['sudo setcap cap_net_bind_service+ep ./server', '1024 dan kichik portni root\'siz ochish huquqi']]),
  d('top', 'jarayon', "Jarayonlarni CPU va xotira bo'yicha jonli ko'rsatadi.", 'top [-b -n 1]', [['-b -n 1', "Bir martalik ro'yxat (skript va fayl uchun).", 'top -b -n 1 | head -15']], [['top', "Eng ko'p CPU ishlatayotgan jarayon tepada — kriptomayner shunday ko'rinadi"]], "Haqiqiy top ekranni yangilab turadi (q — chiqish, P — CPU, M — xotira); simulyatorda bir lahzalik ko'rinish."),
  d('htop', 'jarayon', "top'ning rangli, qulay ko'rinishi.", 'htop', [], [['htop', 'CPU/xotira chiziqlari va jarayonlar jadvali']], "Interaktiv: F9 — to'xtatish, F6 — saralash, q — chiqish. Simulyatorda bir lahzalik ko'rinish."),
  d('killall', 'jarayon', "Nomi bo'yicha barcha jarayonlarni to'xtatadi.", 'killall [-9] NOM', [['-9', 'Majburan (SIGKILL).', 'killall -9 kworkerds']], [['killall nginx', "Barcha nginx jarayonlari"]]),
  d('pkill', 'jarayon', "Naqsh bo'yicha jarayonlarni to'xtatadi (pgrep'ning juftligi).", 'pkill [-f] [-9] NAQSH', [['-f', "Butun buyruq qatori bo'yicha moslaydi.", "pkill -f 'pool.example.net'"]], [['pkill sshd', "Nomida sshd bor jarayonlar"]]),
  d('service', 'jarayon', "Xizmatni boshqarishning eski usuli (systemctl'ga uzatadi).", 'service NOM start|stop|restart|status   |   service --status-all', [['--status-all', "Barcha xizmatlar: [ + ] ishlayapti, [ - ] to'xtagan.", 'service --status-all']], [['sudo service ssh restart', 'systemctl restart ssh bilan bir xil']]),
  d('hostnamectl', 'tizim', "Kompyuter nomi, OT, yadro va arxitekturani ko'rsatadi.", 'hostnamectl   |   sudo hostnamectl set-hostname NOM', [['set-hostname', "Kompyuter nomini o'zgartiradi (root).", 'sudo hostnamectl set-hostname srv01']], [['hostnamectl', 'Operating System, Kernel, Architecture qatorlari']]),
  d('printenv', 'tizim', "Muhit o'zgaruvchilarini chiqaradi.", 'printenv [NOM...]', [], [['printenv PATH', "Buyruqlar qidiriladigan papkalar"], ['printenv', "Hammasi (env bilan bir xil)"]], "Muhit o'zgaruvchilarida ba'zan parol yoki token qoladi — razvedkada env/printenv tekshiriladi."),
  d('lsblk', 'tizim', "Disklar va bo'limlarni daraxt ko'rinishida ko'rsatadi.", 'lsblk [-f]', [['-f', 'Fayl tizimi turi va UUID bilan.', 'lsblk -f']], [['lsblk', "sda disk, sda1 — / bo'limi, sda5 — swap"]]),
  d('mount', 'tizim', "Ulangan fayl tizimlarini ko'rsatadi yoki yangisini ulaydi (root).", 'mount   |   sudo mount QURILMA PAPKA', [], [['mount', 'Qaysi qurilma qayerga, qaysi parametrlar bilan ulangan']], "Simulyatorda yangi qurilma ulanmaydi."),
  d('at', 'tizim', "Buyruqni bir marta, belgilangan vaqtda bajaradi (cron — takroriy).", "echo 'BUYRUQ' | at VAQT", [
    ['now + N minutes', 'Hozirdan N daqiqa keyin.', "echo 'touch /tmp/x' | at now + 5 minutes"],
    ['HH:MM', 'Shu vaqtda (bugun yoki ertaga).', "echo 'reboot' | at 23:30"],
  ], [['atq', 'Navbatdagi vazifalar'], ['atrm 1', "1-vazifani o'chirish"]], "Haqiqiy at buyruqlarni at> taklifida so'raydi; simulyatorda ular | orqali beriladi."),
  d('atq', 'tizim', "at navbatidagi vazifalarni ko'rsatadi.", 'atq', [], [['atq', 'Raqam, vaqt, foydalanuvchi']]),
  d('atrm', 'tizim', "at vazifasini o'chiradi.", 'atrm RAQAM', [], [['atrm 2', "2-vazifa bekor qilindi"]]),
  d('dpkg', 'tizim', "Debian paketlarining past darajadagi boshqaruvchisi (apt uning ustida ishlaydi).", 'dpkg -l | -s PAKET | -L PAKET | -i FAYL.deb | -r PAKET', [
    ['-l', "O'rnatilgan paketlar ro'yxati.", 'dpkg -l | grep ssh'],
    ['-s', 'Paket holati.', 'dpkg -s curl'],
    ['-L', "Paket qaysi fayllarni o'rnatgan.", 'dpkg -L curl'],
    ['-i', '.deb faylni o\'rnatadi (root).', 'sudo dpkg -i paket.deb'],
  ], [['dpkg -l', "ii — o'rnatilgan va sozlangan"]]),
  d('mousepad', 'fayl', "Kali ish stolidagi grafik matn muharriri.", 'mousepad FAYL', [], [['mousepad eslatma.txt', "Grafik oynada ochiladi (terminalda emas)"]], "Terminal ichida ishlamaydi — nano ishlating."),
  d('jobs', 'jarayon', "Shu terminalda fonda ishlayotgan vazifalar.", 'jobs [-l]', [['-l', 'PID bilan.', 'jobs -l']], [['sleep 100 &', '[1] 4243 — fonga yuborildi'], ['jobs', '[1]+ Running sleep 100 &']]),
  d('fg', 'jarayon', "Fondagi vazifani oldingi planga qaytaradi.", 'fg [%N]', [], [['fg %1', '1-vazifa yana terminalni egallaydi']]),
  d('bg', 'jarayon', "To'xtatilgan (Ctrl+Z) vazifani fonda davom ettiradi.", 'bg [%N]', [], [['bg %1', '1-vazifa fonda davom etadi']]),
  d('nohup', 'jarayon', "Buyruqni terminal yopilsa ham to'xtamaydigan qilib ishga tushiradi.", 'nohup BUYRUQ [&]', [], [['nohup ./skan.sh &', "Chiqish nohup.out fayliga yoziladi"]]),
  d('sleep', 'jarayon', "Berilgan soniya kutadi (skriptlarda pauza).", 'sleep SONIYA', [], [['sleep 5 && echo tayyor', '5 soniyadan keyin']], "Simulyatorda vaqt o'tmaydi — darhol qaytadi; fonda (sleep 100 &) ishlayotgan vazifa sifatida ko'rinadi."),
  d('watch', 'jarayon', "Buyruqni har N soniyada qayta bajarib, natijani yangilab turadi.", 'watch [-n N] BUYRUQ', [['-n', 'Oraliq (soniya).', 'watch -n 5 ss -tn']], [["watch -n 1 'ls -l /tmp'", "Papka o'zgarishini kuzatish"]], "Simulyatorda bir marta bajariladi."),
  d('tar', 'fayl', "Fayl va papkalarni bitta arxivga yig'adi yoki ochadi.", 'tar -czvf ARXIV.tar.gz PAPKA   |   tar -xzvf ARXIV.tar.gz [-C PAPKA]   |   tar -tvf ARXIV', [
    ['-c', 'Arxiv yaratish.', 'tar -cf zaxira.tar hujjatlar'],
    ['-x', 'Arxivdan chiqarish.', 'tar -xf zaxira.tar'],
    ['-t', "Ichidagilar ro'yxati.", 'tar -tvf zaxira.tar'],
    ['-z', 'gzip bilan siqish (.tar.gz).', 'tar -czf zaxira.tar.gz hujjatlar'],
    ['-v', "Har faylni ko'rsatadi.", 'tar -xzvf zaxira.tar.gz'],
    ['-f', 'Arxiv fayli nomi (oxirgi bayroq).', 'tar -cvf a.tar papka'],
    ['-C', 'Shu papkaga chiqarish.', 'tar -xzf zaxira.tar.gz -C /tmp'],
  ], [['tar -czf loglar.tar.gz /var/log/nginx', "Loglarni bitta faylga yig'ish (dalil to'plash)"]]),
  d('gzip', 'fayl', "Faylni siqadi (FAYL → FAYL.gz).", 'gzip [-k] [-d] [-c] [-l] FAYL', [
    ['-k', 'Asl faylni ham qoldiradi.', 'gzip -k access.log'],
    ['-d', 'Ochadi (gunzip bilan bir xil).', 'gzip -d access.log.gz'],
    ['-c', 'Natijani ekranga (standart chiqishga).', 'gzip -c f > f.gz'],
    ['-l', "Siqilgan fayl haqida ma'lumot.", 'gzip -l access.log.gz'],
  ], [['gzip access.log', 'access.log.gz qoladi, asl fayl o\'chadi']], "Simulyatorda haqiqiy siqish yo'q — format va buyruqlar o'rgatiladi."),
  d('gunzip', 'fayl', ".gz faylni ochadi.", 'gunzip [-k] FAYL.gz', [['-k', 'Siqilganini ham qoldiradi.', 'gunzip -k a.gz']], [['gunzip auth.log.2.gz', 'auth.log.2 qaytadi']]),
  d('zcat', 'fayl', ".gz fayl ichini ochmasdan ko'rsatadi.", 'zcat FAYL.gz', [], [["zcat auth.log.2.gz | grep 'Failed'", "Eski siqilgan loglarda qidirish"]]),
  d('zip', 'fayl', 'Fayllarni .zip arxivga joylaydi.', 'zip [-r] ARXIV.zip FAYL...', [['-r', 'Papka ichidagilar bilan.', 'zip -r loyiha.zip loyiha']], [['zip hisobot.zip hisobot.txt rasm.png', '"adding:" qatorlari']]),
  d('unzip', 'fayl', '.zip arxivni ochadi yoki ichini ko\'rsatadi.', 'unzip [-l] [-o] ARXIV.zip [-d PAPKA]', [
    ['-l', "Ochmasdan ro'yxat.", 'unzip -l arxiv.zip'],
    ['-d', 'Shu papkaga.', 'unzip arxiv.zip -d /tmp/x'],
    ['-o', "Bor fayllarni so'ramasdan ustiga yozadi.", 'unzip -o arxiv.zip'],
  ], [['unzip -l shubhali.zip', "Ichida nima borligini ochishdan oldin ko'ring"]]),
  d('7z', 'fayl', '7-Zip: a — qo\'shish, l — ro\'yxat, x — chiqarish.', '7z a ARXIV.7z FAYL...   |   7z l ARXIV   |   7z x ARXIV [-oPAPKA]', [
    ['a', "Arxivga qo'shish.", '7z a zaxira.7z hujjatlar'],
    ['l', "Ro'yxat.", '7z l zaxira.7z'],
    ['x', 'Yo\'llari bilan chiqarish.', '7z x zaxira.7z -o/tmp/z'],
  ], [['7z l arxiv.7z', 'Sana, hajm va nomlar']]),
  d('netstat', 'tarmoq', "Tinglayotgan portlar, ulanishlar va marshrutlar (ss'ning eski juftligi).", 'netstat -tulpn | -an | -r | -i', [
    ['-t / -u', 'TCP / UDP.', 'netstat -tun'],
    ['-l', 'Faqat tinglayotganlar.', 'netstat -tln'],
    ['-p', "Jarayon (PID/nomi) — boshqalarniki uchun root kerak.", 'sudo netstat -tulpn'],
    ['-n', 'Raqamli (DNS so\'ramaydi).', 'netstat -tn'],
    ['-r', 'Marshrutlash jadvali.', 'netstat -rn'],
  ], [['sudo netstat -tulpn', "Qaysi dastur qaysi portni ochgan — ss -tulpn bilan bir xil"]]),
  d('scp', 'tarmoq', 'SSH orqali fayl nusxalaydi (kompyuterlar orasida).', 'scp [-r] MANBA MANZIL   (masofaviy: user@host:/yo\'l)', [['-r', 'Papkani.', 'scp -r loglar admin@10.10.10.5:/tmp/'], ['-P', 'SSH porti.', 'scp -P 2222 f user@host:']], [['scp hisobot.txt admin@10.10.10.5:/tmp/', 'Yuklash'], ['scp admin@10.10.10.5:/var/log/auth.log .', 'Yuklab olish']]),
  d('ssh', 'tarmoq', 'Masofaviy kompyuterga xavfsiz ulanish; port forwarding.', 'ssh [-p PORT] [-L|-R|-D ...] user@host [BUYRUQ]', [
    ['-p', 'Port (standart 22).', 'ssh -p 2222 admin@srv.lab'],
    ['-L', "Local forwarding: o'z portingizni masofadagi manzilga.", 'ssh -L 8080:127.0.0.1:80 admin@srv.lab'],
    ['-R', "Remote forwarding: masofadagi portni o'zingizga.", 'ssh -R 9000:127.0.0.1:22 user@host'],
    ['-D', 'Dynamic: SOCKS proxy.', 'ssh -D 1080 user@host'],
    ['-i', 'Kalit fayli.', 'ssh -i ~/.ssh/id_ed25519 user@host'],
    ['-N', 'Buyruq bajarmaydi — faqat tunnel.', 'ssh -N -L 8080:panel.ichki:80 admin@bastion.lab'],
    ['-f', "Ulanishdan keyin fonga o'tadi — tunnel ochiq qoladi, terminal bo'shaydi.", 'ssh -f -N -D 1080 admin@bastion.lab'],
  ], [['ssh admin@10.10.10.5', "Birinchi ulanishda kalit barmoq izi so'raladi"], ['ssh -f -N -L 8080:panel.ichki:80 admin@bastion.lab && curl http://localhost:8080/', 'Ichki panelga bastion orqali']], "Simulyatorda masofaviy terminal ochilmaydi; -f bilan -L va -D tunnellari haqiqatan ochiladi (curl ular orqali ishlaydi)."),
  d('ssh-keygen', 'tarmoq', "SSH kalit juftligini yaratadi (maxfiy + ochiq .pub).", 'ssh-keygen [-t ed25519|rsa] [-f FAYL] [-C IZOH]', [['-t', 'Kalit turi.', 'ssh-keygen -t ed25519'], ['-f', 'Fayl nomi.', 'ssh-keygen -f ~/.ssh/lab_key'], ['-C', 'Izoh.', "ssh-keygen -C 'talaba@kali'"]], [['ssh-keygen -t ed25519', '~/.ssh/id_ed25519 va id_ed25519.pub']], "Ochiq kalit (.pub) serverdagi ~/.ssh/authorized_keys ga yoziladi; maxfiy kalit hech kimga berilmaydi."),
  d('whois', 'tarmoq', "Domen yoki IP kimga tegishli: registr, sanalar, name server, IP diapazoni.", 'whois DOMEN|IP', [], [['whois example.com', 'Hujjatlar uchun ajratilgan domen (RFC 2606)'], ['whois 203.0.113.45', 'TEST-NET-3 — hujjatlar uchun manzillar (RFC 5737)']], "Simulyatorda javob labning o'z ma'lumotidan keladi."),
  d('exiftool', 'xavfsizlik', "Fayl ichidagi metama'lumotni o'qiydi: muallif, dastur, sana, kamera, ba'zan joylashuv.", 'exiftool [-TEG] [-r] FAYL|PAPKA...   |   exiftool -all= FAYL', [
    ['-Author', "Faqat bitta teg (boshqalari: -Creator, -GPSPosition, -Model ...).", 'exiftool -Author hisobot.pdf'],
    ['-r', "Papka ichidagi barcha fayllar (rekursiv).", 'exiftool -r -Author hujjatlar/'],
    ['-all=', "Barcha metama'lumotni o'chiradi (himoya: e'lon qilishdan oldin). Asl nusxa FAYL_original bo'lib qoladi.", 'exiftool -all= rasm.jpg'],
  ], [['exiftool hisobot.pdf', 'Author maydoni ko\'pincha ichki foydalanuvchi nomi bo\'ladi']], "OSINT: tashkilot saytidagi hujjatlardan foydalanuvchi nomlari va dastur versiyalari shu bilan topiladi."),
  d('md5sum', 'xavfsizlik', "Faylning MD5 xeshi (eskirgan — faqat butunlikni tez tekshirish uchun).", 'md5sum FAYL...   |   md5sum -c ROYXAT', [['-c', "Ro'yxatdagi xeshlarni tekshiradi.", 'md5sum -c xeshlar.md5']], [['md5sum skript.sh', '32 belgili xesh']], "MD5 va SHA-1 to'qnashuvga chidamsiz: xavfsizlik uchun sha256sum ishlating."),
  d('sha1sum', 'xavfsizlik', "Faylning SHA-1 xeshi (eskirgan).", 'sha1sum FAYL...   |   sha1sum -c ROYXAT', [['-c', "Ro'yxatni tekshiradi.", 'sha1sum -c xeshlar.sha1']], [['sha1sum skript.sh', '40 belgili xesh']]),
  d('openssl', 'xavfsizlik', "Kriptografiya vositasi: xesh, Base64, tasodifiy qiymat, sertifikatlarni o'qish.", 'openssl dgst|enc|base64|rand|x509|s_client|version ...', [
    ['dgst -sha256', 'Xesh.', 'openssl dgst -sha256 fayl'],
    ['base64 [-d]', 'Base64 kodlash / ochish.', 'echo salom | openssl base64'],
    ['rand -hex N', 'N bayt tasodifiy (hex).', 'openssl rand -hex 16'],
    ['x509 -text -noout', "Sertifikatni o'qish.", 'openssl x509 -in cert.pem -noout -text'],
    ['s_client -connect', "Serverning TLS sertifikatini ko'rish.", 'openssl s_client -connect qaydnoma.example.com:443'],
    ['s_client -tls1_2', "Faqat shu TLS versiyasi bilan ulanib ko'radi (-tls1, -tls1_1, -tls1_2, -tls1_3): eski versiya qabul qilinsa — topilma.", 'openssl s_client -connect eski.lab:443 -tls1'],
    ['s_client -showcerts', "Butun ishonch zanjiri: server sertifikati va oraliq (intermediate) CA.", 'openssl s_client -connect qaydnoma.lab:443 -showcerts'],
    ['enc -aes-256-cbc', "Simmetrik shifrlash: bitta parol bilan shifrlanadi va ochiladi (-d). -pbkdf2 — paroldan kalitni to'g'ri yasash.", 'openssl enc -aes-256-cbc -pbkdf2 -in a.txt -out a.enc -k PAROL'],
    ['genpkey', "Asimmetrik kalit juftligi: maxfiy kalit (pkey -pubout bilan ochiq kalitini chiqarasiz).", 'openssl genpkey -algorithm RSA -out maxfiy.key'],
    ['pkey -pubout', "Maxfiy kalitdan uning ochiq (public) qismini chiqaradi — shuni boshqalarga berasiz.", 'openssl pkey -in maxfiy.key -pubout -out ochiq.pem'],
    ['pkeyutl', "Ochiq kalit bilan shifrlash (-encrypt -pubin), maxfiy kalit bilan ochish (-decrypt).", 'openssl pkeyutl -encrypt -pubin -inkey ochiq.pem -in xat.txt -out xat.enc'],
  ], [['openssl x509 -in cert.pem -noout -subject -dates', 'Kim uchun va qachongacha amal qiladi']], "rand natijasi takrorlanuvchan. enc, genpkey va pkeyutl fayl formatlari simulyatsiya (haqiqiy AES/RSA emas), lekin xatti-harakati haqiqiy: noto'g'ri parol yoki boshqa kalit faylni ocha olmaydi."),
  d('export', 'skript', "O'zgaruvchini muhitga qo'shadi.", 'export NOM=QIYMAT', [], [['export LOYIHA=qaydnoma && echo $LOYIHA', 'qaydnoma']]),
  d('unset', 'skript', "O'zgaruvchini o'chiradi.", 'unset NOM', [], [['unset LOYIHA', '']]),
  d('env', 'skript', "Muhit o'zgaruvchilari ro'yxati.", 'env', [], [['env | grep PATH', 'Dasturlar qidiriladigan kataloglar']]),
  d('basename', 'skript', "Yo'ldan faqat fayl nomini oladi.", 'basename YO\'L [SUFFIKS]', [], [['basename /var/log/auth.log .log', 'auth']]),
  d('dirname', 'skript', "Yo'ldan katalog qismini oladi.", "dirname YO'L", [], [['dirname /var/log/auth.log', '/var/log']]),
  d('realpath', 'skript', "To'liq, havolalarsiz yo'lni beradi.", "realpath YO'L", [], [['realpath ../a.txt', '/home/a.txt']]),
];

/** Linux and PowerShell together, for the reference page. */
export const ALL_DOCS: CommandDoc[] = [...DOCS, ...DETECT_DOCS, ...SQL_DOCS, ...PS_DOCS, ...SIEM_DOCS];

const index = new Map(ALL_DOCS.map((c) => [c.name, c]));

export function getDoc(name: string): CommandDoc | null {
  return index.get(name) ?? null;
}

/** Plain-text manual page for the terminal's `man`. */
export function manText(doc: CommandDoc): string {
  const lines = [doc.name.toUpperCase(), '', `  ${doc.summary}`, '', `  Ishlatilishi: ${doc.usage}`];
  if (doc.flags.length) {
    lines.push('', '  Flaglar:');
    const w = Math.min(22, Math.max(...doc.flags.map(([f]) => f.length)));
    for (const [f, t, e] of doc.flags) lines.push(`    ${f.padEnd(w)}  ${t}${e ? `\n    ${''.padEnd(w)}  masalan: ${e}` : ''}`);
  }
  if (doc.examples.length) {
    lines.push('', '  Misollar:');
    for (const [c, n] of doc.examples) lines.push(`    $ ${c}${n ? `\n      ${n}` : ''}`);
  }
  if (doc.note) lines.push('', `  Eslatma: ${doc.note}`);
  return lines.join('\n');
}
