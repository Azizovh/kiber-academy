/*
 * md5sum, sha1sum and openssl (dgst, md5/sha1/sha256, enc -base64, base64, rand, version, x509, s_client).
 * Hashes are real (hashes.ts). "Random" bytes come from a counter in the shell state so a replayed lab run gives the
 * same output; certificates are simulated PEM blocks (makeCert) that x509 and s_client read.
 */

import { fail, ok, type CmdCtx, type CmdResult, type Command } from './shell';
import { readBytes, readInput, toLines } from './commands';
import { writeFile } from './files';
import { resolveHost } from './net';
import { md5Hex, sha1Hex } from './hashes';
import { sha256Hex } from './text';

/* ── md5sum / sha1sum ────────────────────────────────────────────── */

function checksum(name: string, hash: (t: string) => string, hexLen: number): Command {
  return (args, ctx) => {
    const check = args.includes('-c') || args.includes('--check');
    const files = args.filter((a) => !a.startsWith('-'));
    if (check) {
      const list = readInput(name, files, ctx);
      if ('err' in list) return fail(list.err);
      const out: string[] = [];
      let failed = 0;
      for (const line of toLines(list.text)) {
        const m = new RegExp(`^([0-9a-f]{${hexLen}})\\s+\\*?(.+)$`).exec(line.trim());
        if (!m) continue;
        const target = readInput(name, [m[2]!], ctx);
        const good = !('err' in target) && hash(target.text) === m[1];
        if (!good) failed++;
        out.push(`${m[2]}: ${'err' in target ? 'FAILED open or read' : good ? 'OK' : 'FAILED'}`);
      }
      if (failed) out.push(`${name}: WARNING: ${failed} computed checksum${failed > 1 ? 's' : ''} did NOT match`);
      return { out: out.join('\n'), code: failed ? 1 : 0 };
    }
    if (!files.length) {
      if (ctx.stdin === null) return fail(`Ishlatilishi: ${name} FAYL...   yoki   ${name} -c ROYXAT`);
      const bytes = readBytes(name, [], ctx);
      return ok(`${hash('err' in bytes ? ctx.stdin : bytes.text)}  -`);
    }
    const out: string[] = [];
    const errs: string[] = [];
    for (const f of files) {
      const input = readInput(name, [f], ctx);
      if ('err' in input) errs.push(input.err);
      else out.push(`${hash(input.text)}  ${f}`);
    }
    return { out: out.join('\n'), ...(errs.length ? { err: errs.join('\n') } : {}), code: errs.length ? 1 : 0 };
  };
}

export const md5sum = checksum('md5sum', md5Hex, 32);
export const sha1sum = checksum('sha1sum', sha1Hex, 40);

/* ── certificates ────────────────────────────────────────────────── */

export interface CertSpec {
  subject: string;
  issuer: string;
  notBefore: string;
  notAfter: string;
  san?: string[];
  serial?: string;
  key?: string;
}

function b64(text: string): string {
  let bin = '';
  for (const byte of new TextEncoder().encode(text)) bin += String.fromCharCode(byte);
  return btoa(bin);
}

function unb64(text: string): string {
  const bin = atob(text.replace(/\s+/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

/** A simulated certificate file (PEM armour around the fields x509 prints). */
export function makeCert(spec: CertSpec): string {
  return `-----BEGIN CERTIFICATE-----\n${b64(JSON.stringify(spec)).replace(/(.{64})/g, '$1\n')}\n-----END CERTIFICATE-----\n`;
}

function readCert(pem: string): CertSpec | null {
  const m = /-----BEGIN CERTIFICATE-----([\s\S]*?)-----END CERTIFICATE-----/.exec(pem);
  if (!m) return null;
  try {
    return JSON.parse(unb64(m[1]!)) as CertSpec;
  } catch {
    return null;
  }
}

const certDate = (iso: string) => {
  const d = new Date(iso);
  const mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
  const p = (n: number) => String(n).padStart(2, '0');
  return `${mon} ${String(d.getUTCDate()).padStart(2)} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}:${p(d.getUTCSeconds())} ${d.getUTCFullYear()} GMT`;
};
const dn = (s: string) => s.split(',').map((x) => x.trim().replace('=', ' = ')).join(', ');

function x509Text(c: CertSpec, pem: string): string {
  return [
    'Certificate:',
    '    Data:',
    '        Version: 3 (0x2)',
    '        Serial Number:',
    `            ${c.serial ?? sha256Hex(pem).slice(0, 32).replace(/(..)(?!$)/g, '$1:')}`,
    '        Signature Algorithm: sha256WithRSAEncryption',
    `        Issuer: ${dn(c.issuer)}`,
    '        Validity',
    `            Not Before: ${certDate(c.notBefore)}`,
    `            Not After : ${certDate(c.notAfter)}`,
    `        Subject: ${dn(c.subject)}`,
    '        Subject Public Key Info:',
    `            Public Key Algorithm: ${c.key ?? 'rsaEncryption'}`,
    ...(c.san?.length ? ['        X509v3 extensions:', '            X509v3 Subject Alternative Name:', `                ${c.san.map((s) => `DNS:${s}`).join(', ')}`] : []),
  ].join('\n');
}

function defaultCert(host: string, names: string[], tls: NonNullable<ReturnType<typeof hostTls>>): CertSpec {
  return {
    subject: tls.subject ?? `CN=${names[0] ?? host}`,
    issuer: tls.issuer ?? 'C=UZ, O=KiberAkademiya Lab, CN=KiberAkademiya Lab CA',
    notBefore: tls.notBefore ?? '2026-11-01T00:00:00Z',
    notAfter: tls.notAfter ?? '2027-11-01T00:00:00Z',
    san: tls.san ?? names,
  };
}

function hostTls(ctx: CmdCtx, host: string) {
  const h = resolveHost(ctx, host);
  if (!h || h === 'self') return null;
  return { ...(h.tls ?? {}), names: h.names, ports: h.ports ?? {}, ip: h.ip };
}

/* ── openssl ─────────────────────────────────────────────────────── */

/** Deterministic "random" bytes: the n-th call of a shell always gives the same bytes. */
function randomBytes(ctx: CmdCtx, n: number): number[] {
  const out: number[] = [];
  let block = 0;
  const seed = ctx.state.randCounter++;
  while (out.length < n) {
    const hex = sha256Hex(`openssl-rand:${seed}:${block++}`);
    for (let i = 0; i < hex.length && out.length < n; i += 2) out.push(parseInt(hex.slice(i, i + 2), 16));
  }
  return out;
}

const DIGESTS: Record<string, [string, (t: string) => string]> = {
  md5: ['MD5', md5Hex],
  sha1: ['SHA1', sha1Hex],
  sha256: ['SHA2-256', sha256Hex],
};

function digest(ctx: CmdCtx, algo: string, files: string[]): CmdResult {
  const d = DIGESTS[algo];
  if (!d) return fail(`dgst: Unknown option or message digest: ${algo}\n(simulyatorda: -md5, -sha1, -sha256)`);
  if (!files.length) {
    const bytes = readBytes('openssl', [], ctx);
    if ('err' in bytes) return fail(bytes.err);
    return ok(`${d[0]}(stdin)= ${d[1](bytes.text)}`);
  }
  const out: string[] = [];
  for (const f of files) {
    const input = readInput('openssl', [f], ctx);
    if ('err' in input) return fail(input.err.replace(/^openssl: /, ''));
    out.push(`${d[0]}(${f})= ${d[1](input.text)}`);
  }
  return ok(out.join('\n'));
}

function opt(args: string[], name: string): string | undefined {
  const i = args.indexOf(name);
  return i === -1 ? undefined : args[i + 1];
}

export const openssl: Command = (args, ctx) => {
  const [sub, ...rest] = args;
  switch (sub) {
    case undefined:
    case 'help':
      return ok('Standard commands\nbase64  dgst  enc  md5  rand  s_client  sha1  sha256  version  x509\n(Simulyatorda shu buyruqlar bor.)');
    case 'version':
      return ok('OpenSSL 3.0.15 3 Sep 2024 (Library: OpenSSL 3.0.15 3 Sep 2024)');
    case 'md5':
    case 'sha1':
    case 'sha256':
      return digest(ctx, sub, rest.filter((a) => !a.startsWith('-')));
    case 'dgst': {
      const algo = rest.find((a) => a.startsWith('-') && a !== '-r')?.slice(1) ?? 'sha256';
      return digest(ctx, algo, rest.filter((a) => !a.startsWith('-')));
    }
    case 'enc':
    case 'base64': {
      if (sub === 'enc' && !rest.includes('-base64') && !rest.includes('-a')) {
        return fail("enc: simulyatorda faqat -base64 bor (shifrlash — -aes-256-cbc va boshqalar — kalit va tuz talab qiladi; ularni o'z Kali'ngizda sinang)");
      }
      const inFile = opt(rest, '-in');
      const outFile = opt(rest, '-out');
      const input = readBytes('openssl', inFile ? [inFile] : [], ctx);
      if ('err' in input) return fail(input.err);
      let result: string;
      if (rest.includes('-d')) {
        try {
          result = unb64(input.text);
        } catch {
          return fail('bad decrypt\n(kirish Base64 emas)');
        }
      } else result = b64(input.text).replace(/(.{64})/g, '$1\n');
      if (outFile) {
        const problem = writeFile(ctx, outFile, result + (result.endsWith('\n') ? '' : '\n'), false);
        return problem ? fail(problem) : ok();
      }
      return ok(result.replace(/\n$/, ''));
    }
    case 'rand': {
      const n = Number(rest.find((a) => /^\d+$/.test(a)));
      if (!n) return fail('rand: Use -help for summary.\n(misol: openssl rand -hex 16)');
      const bytes = randomBytes(ctx, n);
      if (rest.includes('-hex')) return ok(bytes.map((b) => b.toString(16).padStart(2, '0')).join(''));
      if (rest.includes('-base64')) return ok(btoa(String.fromCharCode(...bytes)));
      return { out: String.fromCharCode(...bytes), code: 0 };
    }
    case 'x509': {
      const inFile = opt(rest, '-in');
      const input = readInput('openssl', inFile ? [inFile] : [], ctx);
      if ('err' in input) return fail(input.err);
      const cert = readCert(input.text);
      if (!cert) return fail('Could not read certificate from ' + (inFile ?? '<stdin>') + '\nUnable to load certificate');
      const out: string[] = [];
      if (rest.includes('-subject')) out.push(`subject=${dn(cert.subject)}`);
      if (rest.includes('-issuer')) out.push(`issuer=${dn(cert.issuer)}`);
      if (rest.includes('-dates')) out.push(`notBefore=${certDate(cert.notBefore)}`, `notAfter=${certDate(cert.notAfter)}`);
      if (rest.includes('-fingerprint')) {
        const algo = rest.includes('-sha1') ? 'sha1' : 'sha256';
        const hex = (algo === 'sha1' ? sha1Hex : sha256Hex)(input.text).toUpperCase().replace(/(..)(?!$)/g, '$1:');
        out.push(`${algo} Fingerprint=${hex}`);
      }
      if (rest.includes('-text')) out.push(x509Text(cert, input.text));
      if (!rest.includes('-noout')) out.push(makeCert(cert).trimEnd());
      return ok(out.join('\n'));
    }
    case 's_client': {
      const connect = opt(rest, '-connect');
      if (!connect) return fail('s_client: -connect HOST:PORT kerak\n(misol: openssl s_client -connect qaydnoma.example.com:443)');
      const [host = '', port = '443'] = connect.split(':');
      const info = hostTls(ctx, host);
      if (!info) return fail(`s_client: Could not resolve hostname or service "${host}"\nconnect:errno=2`);
      if (!info.ports[Number(port)]) return fail(`${'4007'}C1F0:error:8000006F:system library:BIO_connect:Connection refused\nconnect:errno=111`);
      const cert = defaultCert(host, info.names, info);
      const selfSigned = cert.issuer === cert.subject;
      return ok(
        [
          'CONNECTED(00000003)',
          `depth=0 ${dn(cert.subject)}`,
          selfSigned ? 'verify error:num=18:self-signed certificate' : 'verify return:1',
          '---',
          'Certificate chain',
          ` 0 s:${dn(cert.subject)}`,
          `   i:${dn(cert.issuer)}`,
          `   v:NotBefore: ${certDate(cert.notBefore)}; NotAfter: ${certDate(cert.notAfter)}`,
          '---',
          'Server certificate',
          makeCert(cert).trimEnd(),
          `subject=${dn(cert.subject)}`,
          `issuer=${dn(cert.issuer)}`,
          '---',
          `New, ${info.protocol ?? 'TLSv1.3'}, Cipher is TLS_AES_256_GCM_SHA384`,
          `Verify return code: ${selfSigned ? '18 (self-signed certificate)' : '0 (ok)'}`,
          '---',
          "(Haqiqiy s_client shu yerda ulanishni ochiq ushlab, kiritishni kutadi — chiqish: Ctrl+C. Sertifikatni saqlash: ... | openssl x509 -text -noout)",
        ].join('\n'),
      );
    }
    case 'passwd':
    case 'genrsa':
    case 'req':
    case 'genpkey':
      return fail(`${sub}: simulyatorda yo'q — kalit va sertifikat yaratishni o'z Kali'ngizda sinang (openssl ${sub} -help)`);
    default:
      return fail(`Invalid command '${sub}'; type "help" for a list.`);
  }
};
