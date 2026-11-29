/*
 * The code next to the PHP runtime (php-wasm, PHP 8.3 compiled to WebAssembly), shared by the worker and the inline
 * mode. A PHP instance runs `php` once (its CLI entry point cannot be called twice), so each run builds a fresh one
 * from the compiled loader module, mirrors the lab's files in, runs and reports what changed.
 */

import { loadPHPRuntime, PHP } from '@php-wasm/universal';
import type { FsChanges, FsSnapshot } from './pyCore';

/** Seconds a PHP program may run before the page terminates its worker. */
export const PHP_TIME_LIMIT = 10;

export interface PhpRequest {
  snap: FsSnapshot;
  /** Arguments after `php`, e.g. ['index.php', 'x'] or ['-r', 'echo 1;']. */
  args: string[];
  cwd: string;
}

export interface PhpDone {
  out: string;
  err: string;
  code: number;
  changes: FsChanges;
}

const MAX_OUT = 200_000;

const parentOf = (p: string) => p.slice(0, p.lastIndexOf('/')) || '/';

function walkPhp(php: PHP, dir: string, dirs: string[], files: string[]) {
  for (const name of php.listFiles(dir)) {
    const path = `${dir === '/' ? '' : dir}/${name}`;
    if (php.isDir(path)) {
      dirs.push(path);
      walkPhp(php, path, dirs, files);
    } else files.push(path);
  }
}

export async function runPhpIn(loader: unknown, req: PhpRequest): Promise<PhpDone> {
  const php = new PHP(await loadPHPRuntime(loader as Parameters<typeof loadPHPRuntime>[0], {}));
  try {
    for (const d of req.snap.dirs) php.mkdir(d);
    for (const [path, text] of req.snap.files) {
      php.mkdir(parentOf(path));
      php.writeFile(path, text);
    }
    php.mkdir(req.cwd);
    php.chdir(req.cwd);
    // Errors once, on stdout, without HTML markup — what a learner sees from php-cli with display_errors on.
    const res = await php.cli(['php', '-d', 'log_errors=0', '-d', 'html_errors=0', '-d', 'display_errors=1', ...req.args]);
    let [out, err, code] = await Promise.all([res.stdoutText, res.stderrText, res.exitCode]);
    if (out.length > MAX_OUT) out = `${out.slice(0, MAX_OUT)}\n... chiqish juda uzun, qolgani ko'rsatilmadi`;
    if (code < 0) code = 255;

    const before = new Map(req.snap.files);
    const known = new Set(req.snap.dirs);
    const changes: FsChanges = { dirs: [], files: [], deleted: [] };
    const seen = new Set<string>();
    for (const root of req.snap.roots) {
      if (!php.fileExists(root)) continue;
      const dirs: string[] = [];
      const files: string[] = [];
      walkPhp(php, root, dirs, files);
      for (const d of dirs) if (!known.has(d)) changes.dirs.push(d);
      for (const f of files) {
        seen.add(f);
        const text = php.readFileAsText(f);
        if (before.get(f) !== text) changes.files.push([f, text]);
      }
    }
    for (const f of before.keys()) if (!seen.has(f)) changes.deleted.push(f);
    return { out, err, code, changes };
  } finally {
    try {
      php.exit();
    } catch {
      /* already gone */
    }
  }
}
