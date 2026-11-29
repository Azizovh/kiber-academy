import { beforeAll, describe, expect, it } from 'vitest';
import { loadPhp } from '../runtime/php';
import { createShell, execLineAsync } from './shell';
import { fileAt } from '../../content/labs/helpers';

beforeAll(async () => {
  await loadPhp();
}, 60_000);

const shell = () =>
  createShell({ fs: { home: { talaba: { 'a.php': '<?php\n$x = [3, 1, 2];\nsort($x);\necho implode(",", $x), "\\n";\necho $argv[1] ?? "yoq";\nfile_put_contents("chiqish.txt", "salom");\n' } } } });

describe('php', () => {
  it('runs a file with arguments and writes files back into the lab', async () => {
    const st = shell();
    const r = await execLineAsync(st, 'php a.php test');
    expect(r.output).toBe('1,2,3\ntest');
    expect(fileAt(st, '/home/talaba/chiqish.txt')).toBe('salom');
  });

  it('runs -r code and reports errors like php-cli', async () => {
    const st = shell();
    expect((await execLineAsync(st, `php -r 'echo strtoupper("abc");'`)).output).toBe('ABC');
    const bad = await execLineAsync(st, `php -r 'echo intdiv(1, 0);'`);
    expect(bad.output).toContain('Uncaught DivisionByZeroError');
    expect(bad.code).toBe(255);
    expect((await execLineAsync(st, 'php nope.php')).output).toBe('Could not open input file: nope.php');
  });

  it('lints files and shows the version', async () => {
    const st = shell();
    expect((await execLineAsync(st, 'php -l a.php')).output).toContain('No syntax errors detected in a.php');
    expect((await execLineAsync(st, 'php -v')).output).toMatch(/^PHP 8\.3\.\d+ \(cli\)/);
  });
}, 60_000);
