import { describe, expect, it } from 'vitest';
import { createShell, execLineAsync, type ShellState } from './shell';
import { fileAt } from '../../content/labs/helpers';
import { guardLoops, inspect } from './nodeCmd';

function shell(): ShellState {
  return createShell({
    fs: {
      home: {
        talaba: {
          'salom.js': "const ism = process.argv[2] ?? 'dunyo';\nconsole.log(`Salom, ${ism}!`);\n",
          'lib.js': 'function kv(x) { return x * x; }\nmodule.exports = { kv };\n',
          'main.js': "const { kv } = require('./lib');\nconsole.log(kv(7));\n",
          'fayl.js': "const fs = require('fs');\nconst n = fs.readFileSync('data.txt', 'utf8').trim().split('\\n').length;\nfs.writeFileSync('soni.txt', String(n));\nconsole.log({ n, ok: true });\n",
          'data.txt': 'a\nb\nc\n',
          'api.js': "fetch('http://api.lab/holat').then(r => r.json()).then(d => console.log(d.holat));\n",
          'sikl.js': 'let i = 0;\nwhile (true) { i++; }\n',
          'xato.js': 'console.log(yoq);\n',
        },
      },
      tmp: {},
    },
    net: { hosts: [{ ip: '10.10.10.70', names: ['api.lab'], ports: { 80: 'nginx' }, web: { '/holat': { headers: { 'Content-Type': 'application/json' }, body: '{"holat":"ishlayapti"}' } } }] },
  });
}

const run = async (s: ShellState, line: string) => (await execLineAsync(s, line)).output;

describe('node', () => {
  it('runs files with argv, require, fs and fetch', async () => {
    const s = shell();
    expect(await run(s, 'node salom.js Aziz')).toBe('Salom, Aziz!');
    expect(await run(s, 'node main.js')).toBe('49');
    expect(await run(s, 'node fayl.js')).toBe('{ n: 3, ok: true }');
    expect(fileAt(s, '/home/talaba/soni.txt')).toBe('3');
    expect(await run(s, 'node api.js')).toBe('ishlayapti');
    expect(await run(s, 'node -p "[1, 2, 3].map(x => x * 2)"')).toBe('[ 2, 4, 6 ]');
    expect(await run(s, 'node --version')).toBe('v20.18.0');
  });

  it('stops endless loops and prints uncaught errors like Node', async () => {
    const s = shell();
    expect(await run(s, 'node sikl.js')).toContain('cheksiz sikl');
    const out = await run(s, 'node xato.js');
    expect(out).toContain('ReferenceError: yoq is not defined');
    expect(out).toContain('Node.js v20.18.0');
    expect(await run(s, 'node -e "console.log(typeof window, typeof document)"')).toBe('undefined undefined');
  });

  it('inspects like util.inspect and guards loops', () => {
    expect(inspect({ a: 1, b: 'x', c: [1, 2] })).toBe("{ a: 1, b: 'x', c: [ 1, 2 ] }");
    expect(guardLoops('for (let i = 0; i < f(2); i++) { x(); }')).toBe('for (let i = 0; i < f(2); i++) {__guard(); x(); }');
  });
});
