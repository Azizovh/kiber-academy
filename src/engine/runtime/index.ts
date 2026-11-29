/* WebAssembly runtimes a lab may need before its shell is created. Each is downloaded once, on first use. */

import { loadPython, pythonReady } from './python';
import { getSql, loadSql } from './sql';
import { loadPhp, phpReady } from './php';

export type Runtime = 'sql' | 'python' | 'php';

const LOADERS: Record<Runtime, { ready: () => boolean; load: () => Promise<unknown> }> = {
  sql: { ready: () => !!getSql(), load: loadSql },
  python: { ready: pythonReady, load: loadPython },
  php: { ready: phpReady, load: loadPhp },
};

export function runtimesReady(list: Runtime[] = []): boolean {
  return list.every((r) => LOADERS[r].ready());
}

export async function loadRuntimes(list: Runtime[] = []): Promise<void> {
  await Promise.all(list.map((r) => LOADERS[r].load()));
}

export const RUNTIME_NAMES: Record<Runtime, string> = { sql: 'SQLite', python: 'Python (~13 MB)', php: 'PHP 8.3 (~23 MB)' };
