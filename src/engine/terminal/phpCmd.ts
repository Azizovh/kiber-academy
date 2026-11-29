/* php — real PHP 8.3 (php-wasm) in the lab's file system: `php FILE [ARGS]`, `php -r CODE`, `php -l FILE`, `php -v`. */

import { phpReady, PHP_VERSION, runPhp } from '../runtime/php';
import { fail, ok, type AsyncCommand, type CmdResult } from './shell';
import { nodeAt } from './toolio';

const USAGE = 'Usage: php [options] [-f] <file> [--] [args...]\n   php [options] -r <code> [--] [args...]';

const result = (r: { out: string; err: string; code: number }): CmdResult => ({ out: r.out.replace(/\n$/, ''), ...(r.err ? { err: r.err.replace(/\n$/, '') } : {}), code: r.code });

export const php: AsyncCommand = (args, ctx) => {
  if (args[0] === '-v' || args[0] === '--version') {
    return ok(`PHP ${PHP_VERSION} (cli) (NTS)\nCopyright (c) The PHP Group\nZend Engine v4.3.36, Copyright (c) Zend Technologies`);
  }
  if (!phpReady()) return fail('php: PHP bu labda yuklanmagan — PHP lablarida ishlaydi (Kurs rejasi → PHP).');
  if (!args.length || args[0] === '-a') {
    return fail("php: bu simulyatorda interaktiv rejim yo'q. Kodni faylga yozing (Kod oynasida) va ishga tushiring:\n  php index.php\nyoki bir qatorli kod:  php -r 'echo 2 + 2;'");
  }
  if (args[0] === '-S') {
    return fail("php -S: o'rnatilgan veb-server bu simulyatorda ishga tushmaydi. Sahifa chiqishini terminalda ko'ring:\n  php index.php");
  }
  if (!ctx.allowAsync) return fail("php: sudo, find -exec, xargs orqali ishga tushmaydi — buyruqni terminalga to'g'ridan-to'g'ri yozing.");
  const known = new Set(['-r', '-l', '-f']);
  if (args[0]!.startsWith('-') && !known.has(args[0]!)) return fail(`Unknown option: ${args[0]}\n${USAGE}`);
  if (args[0] === '-r') {
    if (args[1] === undefined) return fail(`Error in argument 1, char 2: option not found r\n${USAGE}`);
    return runPhp(ctx.state, args).then(result);
  }
  const fileArg = args[0] === '-l' || args[0] === '-f' ? args[1] : args[0];
  if (fileArg === undefined) return fail(USAGE);
  const { node } = nodeAt(ctx, fileArg);
  if (!node || node.type === 'dir') return fail(`Could not open input file: ${fileArg}`);
  const rest = args[0] === '-l' || args[0] === '-f' ? [args[0], fileArg, ...args.slice(2)] : [fileArg, ...args.slice(1)];
  return runPhp(ctx.state, rest).then(result);
};
