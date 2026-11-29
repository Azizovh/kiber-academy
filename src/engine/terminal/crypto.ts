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
      const cipher = sub === 'enc' ? rest.find((a) => /^-(aes|chacha|des|camellia)/i.test(a)) : undefined;
      if (cipher) return symmetric(ctx, cipher.slice(1), rest);
      if (sub === 'enc' && !rest.includes('-base64') && !rest.includes('-a')) {
        return fail('enc: shifr nomini bering, masalan: openssl enc -aes-256-cbc -pbkdf2 -in fayl.txt -out fayl.enc   (yoki -base64)');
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
      // -tls1 / -tls1_1 / -tls1_2 / -tls1_3 ask for one protocol version; the server either speaks it or alerts.
      const VERSIONS: Record<string, string> = { '-tls1': 'TLSv1', '-tls1_1': 'TLSv1.1', '-tls1_2': 'TLSv1.2', '-tls1_3': 'TLSv1.3' };
      const asked = rest.map((a) => VERSIONS[a]).find(Boolean);
      const accepted = info.versions ?? ['TLSv1.2', 'TLSv1.3'];
      if (asked && !accepted.includes(asked)) {
        return fail(
          [
            'CONNECTED(00000003)',
            `40B7F2B1C27F0000:error:0A00042E:SSL routines:ssl3_read_bytes:tlsv1 alert protocol version:../ssl/record/rec_layer_s3.c:1593:SSL alert number 70`,
            '---',
            'no peer certificate available',
            '---',
            'New, (NONE), Cipher is (NONE)',
            `(Server ${asked} ni qabul qilmadi — bu yaxshi: eski versiyalar zaif.)`,
          ].join('\n'),
        );
      }
      const protocol = asked ?? info.protocol ?? accepted[accepted.length - 1]!;
      const cipherName = protocol === 'TLSv1.3' ? 'TLS_AES_256_GCM_SHA384' : protocol === 'TLSv1.2' ? 'ECDHE-RSA-AES256-GCM-SHA384' : 'ECDHE-RSA-AES256-SHA';
      const chain = info.chain ?? [];
      const showcerts = rest.includes('-showcerts');
      const issuers = [cert, ...chain.map((c) => ({ ...c, notBefore: '2024-03-13T00:00:00Z', notAfter: '2027-03-12T23:59:59Z' }))];
      const starttls = opt(rest, '-starttls');
      return ok(
        [
          'CONNECTED(00000003)',
          ...(starttls ? [`(STARTTLS: avval ${starttls.toUpperCase()} ochiq matnda boshlandi, keyin shifrlashga o'tildi)`] : []),
          ...[...issuers].reverse().map((c, i) => `depth=${issuers.length - 1 - i} ${dn(c.subject)}`),
          selfSigned ? 'verify error:num=18:self-signed certificate' : 'verify return:1',
          '---',
          'Certificate chain',
          ...issuers.flatMap((c, i) => [
            ` ${i} s:${dn(c.subject)}`,
            `   i:${dn(c.issuer)}`,
            `   v:NotBefore: ${certDate(c.notBefore)}; NotAfter: ${certDate(c.notAfter)}`,
            ...(showcerts ? [makeCert({ subject: c.subject, issuer: c.issuer, notBefore: c.notBefore, notAfter: c.notAfter, ...(i === 0 ? { san: cert.san } : {}) }).trimEnd()] : []),
          ]),
          '---',
          'Server certificate',
          makeCert(cert).trimEnd(),
          `subject=${dn(cert.subject)}`,
          `issuer=${dn(cert.issuer)}`,
          '---',
          `New, ${protocol}, Cipher is ${cipherName}`,
          `Verify return code: ${selfSigned ? '18 (self-signed certificate)' : '0 (ok)'}`,
          '---',
          "(Haqiqiy s_client shu yerda ulanishni ochiq ushlab, kiritishni kutadi — chiqish: Ctrl+C. Sertifikatni saqlash: ... | openssl x509 -text -noout)",
        ].join('\n'),
      );
    }
    case 'genpkey':
    case 'genrsa':
      return genKey(ctx, sub, rest);
    case 'pkey':
    case 'rsa':
      return pkey(ctx, rest);
    case 'pkeyutl':
      return pkeyutl(ctx, rest);
    case 'passwd':
    case 'req':
      return fail(`${sub}: simulyatorda yo'q — o'z Kali'ngizda sinang (openssl ${sub} -help)`);
    default:
      return fail(`Invalid command '${sub}'; type "help" for a list.`);
  }
};

/*
 * Encryption for the TLS lesson: symmetric (enc -aes-256-cbc) and asymmetric (genpkey, pkey -pubout, pkeyutl). The
 * file formats are simulated — the plaintext travels Base64-wrapped next to a fingerprint of the password or key — but
 * the behaviour is real: the right password or the matching private key opens the file, anything else fails with
 * openssl's own error. The lesson says so; real AES and RSA are practised on the learner's own Kali.
 */

const SALTED = 'Salted__';
const KEY_BEGIN = (kind: string) => `-----BEGIN ${kind}-----`;
const KEY_END = (kind: string) => `-----END ${kind}-----`;

function readFileArg(ctx: CmdCtx, file: string | undefined): { text: string } | { err: string } {
  const r = readBytes('openssl', file ? [file] : [], ctx);
  return 'err' in r ? { err: r.err } : { text: r.text };
}

function emit(ctx: CmdCtx, outFile: string | undefined, text: string): CmdResult {
  if (!outFile) return ok(text.replace(/\n$/, ''));
  const problem = writeFile(ctx, outFile, text, false);
  return problem ? fail(problem) : ok();
}

function symmetric(ctx: CmdCtx, cipher: string, rest: string[]): CmdResult {
  const pass = opt(rest, '-k') ?? opt(rest, '-pass')?.replace(/^pass:/, '');
  if (pass === undefined) return fail("enc: parolni bering: -k PAROL yoki -pass pass:PAROL\n(Haqiqiy openssl parolni klaviaturadan so'raydi — ekranda ko'rinmaydi.)");
  const input = readFileArg(ctx, opt(rest, '-in'));
  if ('err' in input) return fail(input.err);
  const armour = rest.includes('-a') || rest.includes('-base64');
  const warn = rest.includes('-pbkdf2') || rest.includes('-iter') ? '' : '*** WARNING : deprecated key derivation used.\nUsing -iter or -pbkdf2 would be better.';
  const keyId = sha256Hex(`enc:${cipher}:${pass}`).slice(0, 16);
  if (rest.includes('-d')) {
    let raw = input.text;
    if (armour) {
      try {
        raw = atob(raw.replace(/\s+/g, ''));
      } catch {
        return fail('error reading input file');
      }
    }
    if (!raw.startsWith(SALTED)) return fail('bad magic number');
    try {
      const body = JSON.parse(unb64(raw.slice(SALTED.length))) as { k: string; d: string };
      if (body.k !== keyId) return fail(`bad decrypt\n4087F2B1C27F0000:error:1C800064:Provider routines:ossl_cipher_unpadblock:bad decrypt:../providers/implementations/ciphers/ciphercommon_block.c:124:`);
      const res = emit(ctx, opt(rest, '-out'), unb64(body.d));
      return warn ? { ...res, err: warn } : res;
    } catch {
      return fail('bad magic number');
    }
  }
  const body = SALTED + b64(JSON.stringify({ k: keyId, d: b64(input.text) }));
  const res = emit(ctx, opt(rest, '-out'), armour ? b64(body).replace(/(.{64})/g, '$1\n') + '\n' : body);
  return warn ? { ...res, err: warn } : res;
}

function genKey(ctx: CmdCtx, sub: string, rest: string[]): CmdResult {
  const algo = (opt(rest, '-algorithm') ?? 'RSA').toUpperCase();
  const bitsOpt = opt(rest, '-pkeyopt')?.match(/bits:(\d+)/)?.[1] ?? rest.find((a) => /^\d{3,5}$/.test(a));
  const bits = algo === 'RSA' ? Number(bitsOpt ?? 2048) : algo === 'ED25519' ? 256 : 256;
  const id = randomBytes(ctx, 8).map((b) => b.toString(16).padStart(2, '0')).join('');
  const pem = `${KEY_BEGIN('PRIVATE KEY')}\n${b64(JSON.stringify({ t: 'priv', algo, bits, id })).replace(/(.{64})/g, '$1\n')}\n${KEY_END('PRIVATE KEY')}\n`;
  const out = opt(rest, '-out');
  const res = emit(ctx, out, pem);
  // openssl prints progress dots to stderr while it searches for RSA primes.
  return (sub === 'genrsa' || algo === 'RSA') && out && res.code === 0 ? { ...res, err: '.....+++++\n...+++++' } : res;
}

function readKey(text: string): { t: string; algo: string; bits: number; id: string } | null {
  const m = /-----BEGIN (PRIVATE|PUBLIC) KEY-----([\s\S]*?)-----END/.exec(text);
  if (!m) return null;
  try {
    return JSON.parse(unb64(m[2]!));
  } catch {
    return null;
  }
}

function pkey(ctx: CmdCtx, rest: string[]): CmdResult {
  const input = readFileArg(ctx, opt(rest, '-in'));
  if ('err' in input) return fail(input.err);
  const key = readKey(input.text);
  if (!key) return fail('Could not read key from ' + (opt(rest, '-in') ?? 'stdin') + '\nUnable to load key');
  if (rest.includes('-text')) {
    const kind = key.t === 'priv' ? 'Private-Key' : 'Public-Key';
    return ok(`${kind}: (${key.bits} bit${key.algo === 'RSA' ? ', 2 primes' : ''})\n(algoritm: ${key.algo}; simulyatsiya — haqiqiy son qiymatlari ko'rsatilmaydi)`);
  }
  if (rest.includes('-pubout')) {
    const pub = `${KEY_BEGIN('PUBLIC KEY')}\n${b64(JSON.stringify({ ...key, t: 'pub' })).replace(/(.{64})/g, '$1\n')}\n${KEY_END('PUBLIC KEY')}\n`;
    return emit(ctx, opt(rest, '-out'), pub);
  }
  return emit(ctx, opt(rest, '-out'), input.text);
}

function pkeyutl(ctx: CmdCtx, rest: string[]): CmdResult {
  const keyFile = opt(rest, '-inkey');
  if (!keyFile) return fail('pkeyutl: kalitni bering: -inkey FAYL');
  const keyText = readFileArg(ctx, keyFile);
  if ('err' in keyText) return fail(keyText.err);
  const key = readKey(keyText.text);
  if (!key) return fail(`Could not read key from ${keyFile}`);
  const input = readFileArg(ctx, opt(rest, '-in'));
  if ('err' in input) return fail(input.err);
  if (rest.includes('-encrypt')) {
    if (key.t === 'priv' && !rest.includes('-pubin')) {
      // openssl derives the public half from a private key here too.
    } else if (key.t === 'priv' && rest.includes('-pubin')) return fail(`Could not read public key from ${keyFile}`);
    if (key.t === 'pub' && !rest.includes('-pubin')) return fail(`Could not read private key from ${keyFile}`);
    return emit(ctx, opt(rest, '-out'), `RSAENC${b64(JSON.stringify({ id: key.id, d: b64(input.text) }))}`);
  }
  if (rest.includes('-decrypt')) {
    if (key.t !== 'priv') return fail(`Could not read private key from ${keyFile}\n(Shifrni faqat MAXFIY kalit ochadi — ochiq kalit bilan ochib bo'lmaydi.)`);
    if (!input.text.startsWith('RSAENC')) return fail('pkeyutl: Public Key operation error');
    const body = JSON.parse(unb64(input.text.slice(6))) as { id: string; d: string };
    if (body.id !== key.id) return fail('pkeyutl: Public Key operation error\n40F7E2B1C27F0000:error:02000079:rsa routines:RSA_padding_check_PKCS1_OAEP_mgf1:oaep decoding error');
    return emit(ctx, opt(rest, '-out'), unb64(body.d));
  }
  return fail('pkeyutl: -encrypt yoki -decrypt bering');
}
