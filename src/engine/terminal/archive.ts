/*
 * Archives: tar (-c -x -t -v -z -f -C), gzip/gunzip/zcat, zip/unzip and 7z. An archive file is the format's real magic
 * bytes plus Base64 JSON of its entries (the pcap approach), so `file` names the format and `cat` shows noise.
 * Nothing is really compressed; zip says "stored" for that reason.
 */

import { getNode, resolvePath, walk, type FsDir, type FsNode } from './fs';
import { fail, ok, type CmdCtx, type Command } from './shell';
import { locate } from './commands';
import { newDirMode, nowMs, writeFile } from './files';

export const TAR_MAGIC = 'ustar\u0000KA\n';
export const GZIP_MAGIC = '\u001f\u008b\u0008KA\n';
export const ZIP_MAGIC = 'PK\u0003\u0004KA\n';
export const SEVENZ_MAGIC = "7z¼¯'\u001cKA\n";

interface Entry {
  /** Path inside the archive, "dir/" for directories. */
  p: string;
  c?: string;
  m: number;
  o: string;
  mt?: number;
}

function encode(magic: string, payload: unknown): string {
  let bin = '';
  for (const byte of new TextEncoder().encode(JSON.stringify(payload))) bin += String.fromCharCode(byte);
  return magic + btoa(bin);
}

function decode<T>(magic: string, content: string): T | null {
  if (!content.startsWith(magic)) return null;
  try {
    const bin = atob(content.slice(magic.length).trim());
    return JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)))) as T;
  } catch {
    return null;
  }
}

/** Collects files and directories under the given paths (relative names as typed, like tar). */
function collect(ctx: CmdCtx, paths: string[], cmd: string): Entry[] | string {
  const out: Entry[] = [];
  for (const p of paths) {
    const { abs, node } = locate(ctx, p);
    if (!node) return `${cmd}: ${p}: Cannot stat: No such file or directory`;
    const base = p.replace(/\/+$/, '');
    for (const { path, node: n } of walk(ctx.state.root, abs)) {
      const rel = base + path.slice(abs.length);
      if (n.type === 'dir') out.push({ p: rel + '/', m: n.mode, o: n.owner, mt: n.mtime });
      else out.push({ p: rel, c: n.content, m: n.mode, o: n.owner, mt: n.mtime });
    }
  }
  return out;
}

/** Writes entries under `dest`; returns the extracted names or an error. */
function extract(ctx: CmdCtx, entries: Entry[], dest: string, overwrite = true): { names: string[]; skipped: string[] } | string {
  const root = resolvePath(ctx.state.cwd, dest || '.', ctx.state.home);
  const names: string[] = [];
  const skipped: string[] = [];
  for (const e of entries) {
    const rel = e.p.replace(/^\/+/, '');
    const abs = resolvePath(root, rel.replace(/\/$/, ''), ctx.state.home);
    const parts = abs.split('/').filter(Boolean);
    let dir: FsNode = ctx.state.root;
    for (let i = 0; i < parts.length - (e.p.endsWith('/') ? 0 : 1); i++) {
      if (dir.type !== 'dir') return `${rel}: Cannot open: Not a directory`;
      const next: FsNode | undefined = dir.children[parts[i]!];
      if (!next) {
        const created: FsDir = { type: 'dir', children: {}, mode: e.p.endsWith('/') && i === parts.length - 1 ? e.m : newDirMode(ctx), owner: ctx.user, mtime: nowMs(ctx) };
        dir.children[parts[i]!] = created;
        dir = created;
      } else dir = next;
    }
    if (e.p.endsWith('/')) {
      names.push(rel);
      continue;
    }
    if (!overwrite && getNode(ctx.state.root, abs)) {
      skipped.push(rel);
      continue;
    }
    const problem = writeFile(ctx, abs, e.c ?? '', false);
    if (problem) return `${rel}: Cannot open: ${problem.split(': ').pop()}`;
    const node = getNode(ctx.state.root, abs);
    if (node) {
      node.mode = e.m;
      if (e.mt) node.mtime = e.mt;
    }
    names.push(rel);
  }
  return { names, skipped };
}

function modeStr(e: Entry): string {
  const bits = 'rwxrwxrwx'.split('').map((ch, i) => (e.m & (1 << (8 - i)) ? ch : '-')).join('');
  return (e.p.endsWith('/') ? 'd' : '-') + bits;
}
function tarLong(e: Entry): string {
  const d = new Date(e.mt ?? Date.UTC(2026, 10, 16, 9));
  const p = (n: number) => String(n).padStart(2, '0');
  return `${modeStr(e)} ${e.o}/${e.o} ${String(e.c?.length ?? 0).padStart(8)} ${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())} ${e.p}`;
}

/* ── tar ─────────────────────────────────────────────────────────── */

export const tar: Command = (args, ctx) => {
  if (!args.length) return fail("tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options\nTry 'tar --help' or 'tar --usage' for more information.", 2);
  // The first argument may be bundled flags without a dash (tar czf a.tgz dir), as tar has always allowed.
  const words = [...args];
  if (!words[0]!.startsWith('-')) words[0] = '-' + words[0];
  let mode: 'c' | 'x' | 't' | null = null;
  let verbose = false;
  let gzip = false;
  let file: string | null = null;
  let dir = '';
  const paths: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!;
    if (w === '-C' || w === '--directory') {
      dir = words[++i] ?? '';
      continue;
    }
    if (w.startsWith('--')) {
      if (w === '--create') mode = 'c';
      else if (w === '--extract') mode = 'x';
      else if (w === '--list') mode = 't';
      else if (w === '--gzip') gzip = true;
      else if (w === '--verbose') verbose = true;
      else if (w.startsWith('--file=')) file = w.slice(7);
      continue;
    }
    if (w.startsWith('-') && w.length > 1) {
      const flags = w.slice(1);
      for (let j = 0; j < flags.length; j++) {
        const f = flags[j]!;
        if (f === 'c' || f === 'x' || f === 't') mode = f;
        else if (f === 'v') verbose = true;
        else if (f === 'z') gzip = true;
        else if (f === 'f') {
          file = flags.slice(j + 1) || words[++i] || null;
          break;
        } else if (f === 'C') {
          dir = words[++i] ?? '';
        }
      }
      continue;
    }
    paths.push(w);
  }
  if (!mode) return fail("tar: You must specify one of the '-Acdtrux', '--delete' or '--test-label' options", 2);
  if (!file) return fail('tar: Refusing to read archive contents from terminal (missing -f option?)\ntar: Error is not recoverable: exiting now', 2);

  if (mode === 'c') {
    if (!paths.length) return fail('tar: Cowardly refusing to create an empty archive\nTry \'tar --help\' or \'tar --usage\' for more information.', 2);
    const entries = collect(ctx, paths, 'tar');
    if (typeof entries === 'string') return fail(`${entries}\ntar: Exiting with failure status due to previous errors`, 2);
    // Leading slashes are dropped from names, as tar warns.
    const warn = paths.some((p) => p.startsWith('/')) ? 'tar: Removing leading `/\' from member names' : '';
    for (const e of entries) e.p = e.p.replace(/^\/+/, '');
    let content = encode(TAR_MAGIC, entries);
    if (gzip || /\.(tgz|tar\.gz)$/.test(file)) content = encode(GZIP_MAGIC, { n: file.replace(/\.gz$/, '').replace(/\.tgz$/, '.tar'), c: content });
    const problem = writeFile(ctx, file, content, false);
    if (problem) return fail(`tar: ${problem}\ntar: Error is not recoverable: exiting now`, 2);
    return { out: verbose ? entries.map((e) => e.p).join('\n') : '', ...(warn ? { err: warn } : {}), code: 0 };
  }

  const { node } = locate(ctx, file);
  if (!node || node.type !== 'file') return fail(`tar: ${file}: Cannot open: No such file or directory\ntar: Error is not recoverable: exiting now`, 2);
  let content = node.content;
  const gz = decode<{ n: string; c: string }>(GZIP_MAGIC, content);
  if (gz) content = gz.c;
  const entries = decode<Entry[]>(TAR_MAGIC, content);
  if (!entries) return fail('tar: This does not look like a tar archive\ntar: Exiting with failure status due to previous errors', 2);
  const wanted = paths.length ? entries.filter((e) => paths.some((p) => e.p === p || e.p.startsWith(p.replace(/\/?$/, '/')))) : entries;
  if (mode === 't') return ok(wanted.map((e) => (verbose ? tarLong(e) : e.p)).join('\n'));
  const res = extract(ctx, wanted, dir);
  if (typeof res === 'string') return fail(`tar: ${res}\ntar: Exiting with failure status due to previous errors`, 2);
  return ok(verbose ? res.names.join('\n') : '');
};

/* ── gzip / gunzip / zcat ────────────────────────────────────────── */

function gzipOne(ctx: CmdCtx, path: string, keep: boolean, toStdout: boolean): { out?: string; err?: string } {
  const { abs, node } = locate(ctx, path);
  if (!node) return { err: `gzip: ${path}: No such file or directory` };
  if (node.type === 'dir') return { err: `gzip: ${path} is a directory -- ignored` };
  if (path.endsWith('.gz')) return { err: `gzip: ${path} already has .gz suffix -- unchanged` };
  const content = encode(GZIP_MAGIC, { n: path.slice(path.lastIndexOf('/') + 1), c: node.content });
  if (toStdout) return { out: content };
  const problem = writeFile(ctx, `${abs}.gz`, content, false);
  if (problem) return { err: `gzip: ${problem}` };
  if (!keep) ctx.run(['rm', abs], ctx.user);
  return {};
}

function gunzipOne(ctx: CmdCtx, path: string, keep: boolean, toStdout: boolean): { out?: string; err?: string } {
  const { abs, node } = locate(ctx, path);
  if (!node) return { err: `gzip: ${path}: No such file or directory` };
  if (node.type === 'dir') return { err: `gzip: ${path} is a directory -- ignored` };
  const data = decode<{ n: string; c: string }>(GZIP_MAGIC, node.content);
  if (!data) return { err: `gzip: ${path}: not in gzip format` };
  if (toStdout) return { out: data.c };
  if (!/\.(gz|tgz)$/.test(path)) return { err: `gzip: ${path}: unknown suffix -- ignored` };
  const target = abs.replace(/\.tgz$/, '.tar').replace(/\.gz$/, '');
  const problem = writeFile(ctx, target, data.c, false);
  if (problem) return { err: `gzip: ${problem}` };
  if (!keep) ctx.run(['rm', abs], ctx.user);
  return {};
}

function gzipFront(name: 'gzip' | 'gunzip' | 'zcat'): Command {
  return (args, ctx) => {
    const flags = args.filter((a) => a.startsWith('-')).join('');
    const files = args.filter((a) => !a.startsWith('-'));
    const decompress = name !== 'gzip' || flags.includes('d');
    const toStdout = name === 'zcat' || flags.includes('c');
    const keep = flags.includes('k');
    if (flags.includes('l')) {
      return ok(
        ['         compressed        uncompressed  ratio uncompressed_name', ...files.map((f) => {
          const { node } = locate(ctx, f);
          const data = node?.type === 'file' ? decode<{ n: string; c: string }>(GZIP_MAGIC, node.content) : null;
          return data ? `${String(node!.type === 'file' ? node!.content.length : 0).padStart(19)} ${String(data.c.length).padStart(19)}   0.0% ${f.replace(/\.gz$/, '')}` : `gzip: ${f}: not in gzip format`;
        })].join('\n'),
      );
    }
    if (!files.length) {
      if (ctx.stdin === null) return fail(`${name}: compressed data not written to a terminal. Use -f to force compression.`);
      if (!decompress) return { out: encode(GZIP_MAGIC, { n: '', c: ctx.stdin }), code: 0 };
      const data = decode<{ n: string; c: string }>(GZIP_MAGIC, ctx.stdin);
      return data ? ok(data.c) : fail(`${name}: stdin: not in gzip format`);
    }
    const out: string[] = [];
    const err: string[] = [];
    for (const f of files) {
      const r = decompress ? gunzipOne(ctx, f, keep, toStdout) : gzipOne(ctx, f, keep, toStdout);
      if (r.out !== undefined) out.push(r.out.replace(/\n$/, ''));
      if (r.err) err.push(r.err);
    }
    return { out: out.join('\n'), ...(err.length ? { err: err.join('\n') } : {}), code: err.length ? 1 : 0 };
  };
}

export const gzip = gzipFront('gzip');
export const gunzip = gzipFront('gunzip');
export const zcat = gzipFront('zcat');

/* ── zip / unzip ─────────────────────────────────────────────────── */

export const zip: Command = (args, ctx) => {
  const recursive = args.includes('-r');
  const rest = args.filter((a) => !a.startsWith('-'));
  const [archive, ...paths] = rest;
  if (!archive || !paths.length) return fail('zip error: Nothing to do! (zip ARXIV.zip FAYL...   papka uchun: zip -r ARXIV.zip PAPKA)', 12);
  const name = archive.endsWith('.zip') ? archive : `${archive}.zip`;
  const lines: string[] = [];
  const entries: Entry[] = [];
  for (const p of paths) {
    const { node } = locate(ctx, p);
    if (!node) {
      lines.push(`\tzip warning: name not matched: ${p}`);
      continue;
    }
    if (node.type === 'dir' && !recursive) {
      entries.push({ p: p.replace(/\/?$/, '/'), m: node.mode, o: node.owner });
      lines.push(`  adding: ${p.replace(/\/?$/, '/')} (stored 0%)`);
      continue;
    }
    const got = collect(ctx, [p], 'zip');
    if (typeof got === 'string') return fail(got, 12);
    for (const e of got) {
      entries.push(e);
      lines.push(`  adding: ${e.p} (stored 0%)`);
    }
  }
  if (!entries.length) return fail(`${lines.join('\n')}\n\nzip error: Nothing to do! (${name})`, 12);
  const problem = writeFile(ctx, name, encode(ZIP_MAGIC, entries), false);
  if (problem) return fail(`zip I/O error: ${problem}`, 15);
  return ok(lines.join('\n'));
};

export const unzip: Command = (args, ctx) => {
  let dest = '';
  let list = false;
  let overwrite = false;
  const files: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-d') dest = args[++i] ?? '';
    else if (a === '-l') list = true;
    else if (a === '-o') overwrite = true;
    else if (a === '-q') continue;
    else files.push(a);
  }
  const [archive] = files;
  if (!archive) return fail('UnZip 6.00 of 20 April 2009.\nUsage: unzip [-Z] [-opts[modifiers]] file[.zip] [list] [-x xlist] [-d exdir]');
  const { node } = locate(ctx, archive);
  if (!node || node.type !== 'file') return fail(`unzip:  cannot find or open ${archive}, ${archive}.zip or ${archive}.ZIP.`, 9);
  const entries = decode<Entry[]>(ZIP_MAGIC, node.content);
  if (!entries) return fail(`  End-of-central-directory signature not found.  Either this file is not\n  a zipfile, or it constitutes one disk of a multi-part archive.\nunzip:  cannot find zipfile directory in ${archive}.`, 9);
  if (list) {
    const total = entries.reduce((s, e) => s + (e.c?.length ?? 0), 0);
    return ok(
      [
        `Archive:  ${archive}`,
        '  Length      Date    Time    Name',
        '---------  ---------- -----   ----',
        ...entries.map((e) => `${String(e.c?.length ?? 0).padStart(9)}  2026-11-16 09:00   ${e.p}`),
        '---------                     -------',
        `${String(total).padStart(9)}                     ${entries.length} file${entries.length === 1 ? '' : 's'}`,
      ].join('\n'),
    );
  }
  const res = extract(ctx, entries, dest, overwrite);
  if (typeof res === 'string') return fail(`error:  ${res}`, 50);
  return ok(
    [
      `Archive:  ${archive}`,
      ...res.names.map((n) => (n.endsWith('/') ? `   creating: ${dest ? dest.replace(/\/?$/, '/') : ''}${n}` : ` extracting: ${dest ? dest.replace(/\/?$/, '/') : ''}${n}`)),
      ...res.skipped.map((n) => `  skipping: ${n}  (fayl bor — ustiga yozish uchun unzip -o)`),
    ].join('\n'),
  );
};

/* ── 7z ──────────────────────────────────────────────────────────── */

export const sevenZip: Command = (args, ctx) => {
  const [cmd, archive, ...rest] = args;
  const header = '\n7-Zip 23.01 (x64) : Copyright (c) 1999-2023 Igor Pavlov : 2023-06-20\n';
  if (!cmd || !archive) return ok(`${header}\nUsage: 7z <command> [<switches>...] <archive_name> [<file_names>...]\n  a : Add files to archive\n  l : List contents of archive\n  x : eXtract files with full paths`);
  if (cmd === 'a') {
    const entries = collect(ctx, rest.filter((r) => !r.startsWith('-')), '7z');
    if (typeof entries === 'string') return fail(`${header}\nWARNING: ${entries.replace(/^7z: /, '')}`, 1);
    const problem = writeFile(ctx, archive, encode(SEVENZ_MAGIC, entries), false);
    if (problem) return fail(problem, 2);
    return ok(`${header}\nScanning the drive:\n${entries.length} files\n\nCreating archive: ${archive}\n\nEverything is Ok`);
  }
  const { node } = locate(ctx, archive);
  if (!node || node.type !== 'file') return fail(`${header}\nERROR: ${archive}\nThe system cannot find the file specified.`, 2);
  const entries = decode<Entry[]>(SEVENZ_MAGIC, node.content);
  if (!entries) return fail(`${header}\nERROR: ${archive}\nCannot open the file as archive`, 2);
  if (cmd === 'l') {
    return ok(
      [
        header,
        `Listing archive: ${archive}`,
        '',
        '   Date      Time    Attr         Size   Name',
        '------------------- ----- ------------  ------------------------',
        ...entries.map((e) => `2026-11-16 09:00:00 ${e.p.endsWith('/') ? 'D....' : '....A'} ${String(e.c?.length ?? 0).padStart(12)}  ${e.p.replace(/\/$/, '')}`),
      ].join('\n'),
    );
  }
  if (cmd === 'x' || cmd === 'e') {
    const outDir = rest.find((r) => r.startsWith('-o'))?.slice(2) ?? '';
    const res = extract(ctx, entries, outDir);
    if (typeof res === 'string') return fail(res, 2);
    return ok(`${header}\nExtracting archive: ${archive}\n\nEverything is Ok\n\nFiles: ${res.names.filter((n) => !n.endsWith('/')).length}`);
  }
  return fail(`${header}\nCommand Line Error:\nUnsupported command:\n${cmd}`, 7);
};
