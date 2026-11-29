/*
 * OSINT tools of the course plan: whois and exiftool.
 *
 * whois answers from the lab's own data (ShellInit.whois). Without it, it only says what is true of the reserved
 * names and ranges the course uses: example.com/.net/.org are reserved for documentation (RFC 2606), 192.0.2.0/24,
 * 198.51.100.0/24 and 203.0.113.0/24 are documentation ranges (RFC 5737), and 10/8, 172.16/12, 192.168/16 are private
 * (RFC 1918). It never makes up a registrant.
 *
 * exiftool reads metadata a lab put into a file: PDF info entries (/Author (..)) and a `<?ka-meta {json} ?>` block
 * that stands for EXIF/XMP data (see `withMeta`).
 */

import { basename, dirname, getNode, mtimeOf, walk } from './fs';
import { fail, ok, type Command } from './shell';
import { locate } from './commands';

const RESERVED_DOMAINS = new Set(['example.com', 'example.net', 'example.org']);

function ipNum(ip: string): number | null {
  const m = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(ip);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  if (parts.some((p) => p > 255)) return null;
  return ((parts[0]! << 24) >>> 0) + (parts[1]! << 16) + (parts[2]! << 8) + parts[3]!;
}

const RANGES: { cidr: string; first: string; last: string; name: string; comment: string }[] = [
  { cidr: '192.0.2.0/24', first: '192.0.2.0', last: '192.0.2.255', name: 'TEST-NET-1', comment: 'Hujjatlar va misollar uchun ajratilgan manzillar (RFC 5737).' },
  { cidr: '198.51.100.0/24', first: '198.51.100.0', last: '198.51.100.255', name: 'TEST-NET-2', comment: 'Hujjatlar va misollar uchun ajratilgan manzillar (RFC 5737).' },
  { cidr: '203.0.113.0/24', first: '203.0.113.0', last: '203.0.113.255', name: 'TEST-NET-3', comment: 'Hujjatlar va misollar uchun ajratilgan manzillar (RFC 5737).' },
  { cidr: '10.0.0.0/8', first: '10.0.0.0', last: '10.255.255.255', name: 'PRIVATE-ADDRESS-ABLK-RFC1918', comment: "Xususiy (ichki) tarmoq manzillari (RFC 1918) — internetda marshrutlanmaydi." },
  { cidr: '172.16.0.0/12', first: '172.16.0.0', last: '172.31.255.255', name: 'PRIVATE-ADDRESS-BBLK-RFC1918', comment: "Xususiy (ichki) tarmoq manzillari (RFC 1918) — internetda marshrutlanmaydi." },
  { cidr: '192.168.0.0/16', first: '192.168.0.0', last: '192.168.255.255', name: 'PRIVATE-ADDRESS-CBLK-RFC1918', comment: "Xususiy (ichki) tarmoq manzillari (RFC 1918) — internetda marshrutlanmaydi." },
];

export const whois: Command = (args, ctx) => {
  const query = args.filter((a) => !a.startsWith('-'))[0]?.toLowerCase();
  if (!query) return fail('Usage: whois [OPTION]... OBJECT...');
  const lab = ctx.state.whois[query];
  if (lab) return ok(lab.replace(/\n$/, ''));
  const n = ipNum(query);
  if (n !== null) {
    const range = RANGES.find((r) => n >= ipNum(r.first)! && n <= ipNum(r.last)!);
    if (!range) return ok(`% Bu lab ${query} uchun whois ma'lumotini bermagan.\n% (Haqiqiy tizimda javob IP'ni boshqaradigan registr — ARIN, RIPE NCC, APNIC... — bazasidan keladi.)`);
    return ok(
      [
        `NetRange:       ${range.first} - ${range.last}`,
        `CIDR:           ${range.cidr}`,
        `NetName:        ${range.name}`,
        'NetType:        IANA Special Use',
        'OrgName:        Internet Assigned Numbers Authority',
        'OrgId:          IANA',
        `Comment:        ${range.comment}`,
      ].join('\n'),
    );
  }
  if (RESERVED_DOMAINS.has(query)) {
    return ok(
      [
        `   Domain Name: ${query.toUpperCase()}`,
        '   Registrar: RESERVED-Internet Assigned Numbers Authority',
        '   Name Server: A.IANA-SERVERS.NET',
        '   Name Server: B.IANA-SERVERS.NET',
        '% Bu domen hujjatlar va misollar uchun ajratilgan (RFC 2606) — uni hech kim ro\'yxatdan o\'tkaza olmaydi.',
      ].join('\n'),
    );
  }
  if (query.endsWith('.example') || query.endsWith('.test') || query.endsWith('.lab')) return ok(`No match for "${query.toUpperCase()}".\n% .example, .test va .lab — o'quv/sinov uchun ajratilgan nomlar.`);
  return ok(`No match for "${query.toUpperCase()}".`);
};

/* ── exiftool ────────────────────────────────────────────────────── */

/** Puts a metadata block into a sample file (labs): what exiftool shows as EXIF/XMP/document tags. */
export function withMeta(content: string, meta: Record<string, string>): string {
  return `${content}\n<?ka-meta ${JSON.stringify(meta)} ?>\n`;
}

function fileType(content: string, name: string): [string, string] {
  if (content.startsWith('%PDF')) return ['PDF', 'application/pdf'];
  if (content.startsWith('ÿØÿ')) return ['JPEG', 'image/jpeg'];
  if (content.startsWith('\u0089PNG')) return ['PNG', 'image/png'];
  if (content.startsWith('PK')) return name.endsWith('.docx') ? ['DOCX', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'] : name.endsWith('.xlsx') ? ['XLSX', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'] : ['ZIP', 'application/zip'];
  return ['TXT', 'text/plain'];
}

function pdfDate(raw: string): string {
  const m = /^D:(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})([+-Z])?(\d{2})?'?(\d{2})?/.exec(raw);
  if (!m) return raw;
  const tz = m[7] === 'Z' || !m[7] ? 'Z' : `${m[7]}${m[8] ?? '00'}:${m[9] ?? '00'}`;
  return `${m[1]}:${m[2]}:${m[3]} ${m[4]}:${m[5]}:${m[6]}${tz}`;
}

const PDF_KEYS: Record<string, string> = { Title: 'Title', Author: 'Author', Subject: 'Subject', Keywords: 'Keywords', Creator: 'Creator', Producer: 'Producer', CreationDate: 'Create Date', ModDate: 'Modify Date' };

export const exiftool: Command = (args, ctx) => {
  const tags = args.filter((a) => /^-[A-Z]\w*$/.test(a)).map((a) => a.slice(1).toLowerCase());
  let files = args.filter((a) => !a.startsWith('-'));
  if (!files.length) return fail('Syntax:  exiftool [OPTIONS] FILE\n\nexiftool -a -u FAYL — barcha teglar; exiftool -Author FAYL — bitta teg');
  // -r: every file under the given directories.
  if (args.includes('-r')) {
    files = files.flatMap((f) => {
      const { abs, node } = locate(ctx, f);
      if (node?.type !== 'dir') return [f];
      return walk(ctx.state.root, abs)
        .filter((e) => e.node.type === 'file')
        .map((e) => f.replace(/\/$/, '') + e.path.slice(abs.length));
    });
  }
  // -all= removes the metadata (the defence: clean documents before publishing). exiftool keeps FILE_original.
  if (args.includes('-all=')) {
    let updated = 0;
    for (const f of files) {
      const { abs, node } = locate(ctx, f);
      if (!node || node.type !== 'file') return fail(`Error: File not found - ${f}`);
      const cleaned = node.content
        .replace(/\n<\?ka-meta \{[\s\S]*?\} \?>\n?/, '\n')
        .replace(/\/(Author|Creator|Producer|Title|Subject|Keywords|CreationDate|ModDate)\s*\([^)]*\)\s*/g, '');
      const dirNode = getNode(ctx.state.root, dirname(abs));
      if (dirNode?.type === 'dir') dirNode.children[`${basename(abs)}_original`] = { ...node };
      node.content = cleaned;
      updated++;
    }
    return ok(`    ${updated} image files updated`);
  }
  const blocks: string[] = [];
  for (const f of files) {
    const { node } = locate(ctx, f);
    if (!node) {
      blocks.push(`Error: File not found - ${f}`);
      continue;
    }
    if (node.type === 'dir') {
      blocks.push(`Error: ${f} is a directory (exiftool -r PAPKA)`);
      continue;
    }
    const name = f.slice(f.lastIndexOf('/') + 1);
    const [type, mime] = fileType(node.content, name);
    const size = new TextEncoder().encode(node.content).length;
    const date = new Date(mtimeOf(node)).toISOString().replace(/-/g, ':').replace('T', ' ').replace(/\.\d+Z$/, '+00:00');
    const rows: [string, string][] = [
      ['ExifTool Version Number', '12.76'],
      ['File Name', name],
      ['Directory', f.includes('/') ? f.slice(0, f.lastIndexOf('/')) : '.'],
      ['File Size', size < 1000 ? `${size} bytes` : `${(size / 1000).toFixed(1)} kB`],
      ['File Modification Date/Time', date],
      ['File Type', type],
      ['MIME Type', mime],
    ];
    if (type === 'PDF') {
      for (const [key, label] of Object.entries(PDF_KEYS)) {
        const m = new RegExp(`/${key}\\s*\\(([^)]*)\\)`).exec(node.content);
        if (m) rows.push([label, key.endsWith('Date') ? pdfDate(m[1]!) : m[1]!]);
      }
    }
    const meta = /<\?ka-meta (\{[\s\S]*?\}) \?>/.exec(node.content);
    if (meta) {
      try {
        for (const [k, v] of Object.entries(JSON.parse(meta[1]!) as Record<string, string>)) rows.push([k, String(v)]);
      } catch {
        /* a broken block shows no extra tags */
      }
    }
    const shown = tags.length ? rows.filter(([k]) => tags.includes(k.replace(/[^A-Za-z]/g, '').toLowerCase())) : rows;
    const lines = shown.map(([k, v]) => `${k.padEnd(32)}: ${v}`);
    blocks.push(files.length > 1 ? `======== ${f}\n${lines.join('\n')}` : lines.join('\n'));
  }
  return ok(blocks.join('\n'));
};
