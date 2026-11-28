import { describe, expect, it } from 'vitest';
import { dir, file } from './fs';
import { createShell, execLine, execLineAsync, type ShellState } from './shell';
import { parse } from './bash';

function shell(): ShellState {
  return createShell({
    fs: {
      home: {
        talaba: {
          'hostlar.txt': '10.10.10.5\n10.10.10.7\n10.10.10.9\n',
          'bosh.txt': file(''),
          loglar: { 'a.log': 'ok\n', 'b.log': 'xato\n' },
        },
      },
      etc: { passwd: 'root:x:0:0:root:/root:/bin/bash\ntalaba:x:1000:1000::/home/talaba:/bin/bash\n' },
      tmp: dir({}, 0o777),
      dev: {},
    },
  });
}
const run = (s: ShellState, line: string) => execLine(s, line).output;
const code = (s: ShellState, line: string) => execLine(s, line).code;

describe('bash: lists and redirections', () => {
  it('handles || and && with exit codes and $?', () => {
    const s = shell();
    expect(run(s, 'false || echo zaxira')).toBe('zaxira');
    expect(run(s, 'true || echo yoq')).toBe('');
    expect(run(s, 'cat yoq.txt; echo $?')).toBe('cat: yoq.txt: No such file or directory\n1');
    expect(run(s, 'ls yoq && echo ha || echo yoq')).toContain('yoq');
  });

  it('redirects stderr, merges it, discards it, and reads stdin from a file', () => {
    const s = shell();
    expect(run(s, 'cat yoq.txt 2> xato.txt')).toBe('');
    expect(run(s, 'cat xato.txt')).toBe('cat: yoq.txt: No such file or directory');
    expect(run(s, 'cat yoq.txt 2>/dev/null')).toBe('');
    expect(run(s, '{ cat yoq.txt; cat hostlar.txt; } 2>&1 | wc -l')).toBe('4');
    expect(run(s, 'cat yoq.txt &> hammasi.txt; cat hammasi.txt')).toBe('cat: yoq.txt: No such file or directory');
    expect(run(s, 'wc -l < hostlar.txt')).toBe('3');
    expect(run(s, 'echo test > /dev/null; echo ok')).toBe('ok');
  });
});

describe('bash: expansion', () => {
  it('expands $(...), backticks, $((...)), ${x:-default} and ${#x}', () => {
    const s = shell();
    expect(run(s, 'echo "Fayllar: $(ls | wc -l)"')).toBe('Fayllar: 3');
    expect(run(s, 'echo `whoami`')).toBe('talaba');
    expect(run(s, 'echo $((2 + 3 * 4)) $(( (2+3) * 4 )) $((7 / 2)) $((7 % 3)) $((2 ** 10))')).toBe('14 20 3 1 1024');
    expect(run(s, 'echo ${YOQ:-standart} ${#HOME}')).toBe('standart 12');
    run(s, 'ISM=Ali');
    expect(run(s, 'echo "Salom, ${ISM}!"')).toBe('Salom, Ali!');
  });

  it('keeps single quotes literal and splits unquoted expansions only', () => {
    const s = shell();
    run(s, 'X="a  b"');
    expect(run(s, "echo '$X' \"$X\" $X")).toBe('$X a  b a b');
    expect(run(s, 'for w in $X; do echo "[$w]"; done')).toBe('[a]\n[b]');
    expect(run(s, 'for w in "$X"; do echo "[$w]"; done')).toBe('[a  b]');
  });
});

describe('bash: control flow', () => {
  it('runs if / elif / else with test, [ ] and [[ ]]', () => {
    const s = shell();
    expect(run(s, 'if [ -f hostlar.txt ]; then echo fayl; else echo yoq; fi')).toBe('fayl');
    expect(run(s, 'if [ -d hostlar.txt ]; then echo papka; elif [ -s bosh.txt ]; then echo tola; else echo boshqa; fi')).toBe('boshqa');
    expect(run(s, 'N=7; if [ $N -gt 5 ] && [ $N -lt 10 ]; then echo orada; fi')).toBe('orada');
    expect(run(s, 'if [[ $HOME == /home/* && -n $USER ]]; then echo mos; fi')).toBe('mos');
    expect(run(s, 'if test -z "$BOSH"; then echo bosh; fi')).toBe('bosh');
    expect(run(s, '[ "abc" = "abc" ] && echo teng')).toBe('teng');
    expect(run(s, '[ 5 -eq olti ]')).toContain('integer expression expected');
  });

  it('runs for over words, globs and C-style ranges', () => {
    const s = shell();
    expect(run(s, 'for ip in 10.0.0.1 10.0.0.2; do echo "ping $ip"; done')).toBe('ping 10.0.0.1\nping 10.0.0.2');
    expect(run(s, 'for f in loglar/*.log; do echo $f; done')).toBe('loglar/a.log\nloglar/b.log');
    expect(run(s, 'for ((i=1; i<=3; i++)); do echo -n "$i "; done; echo')).toBe('1 2 3 ');
  });

  it('runs while and until loops with break and continue', () => {
    const s = shell();
    expect(run(s, 'i=0; while [ $i -lt 3 ]; do i=$((i+1)); echo $i; done')).toBe('1\n2\n3');
    expect(run(s, 'i=0; until [ $i -ge 2 ]; do i=$((i+1)); done; echo $i')).toBe('2');
    expect(run(s, 'for n in 1 2 3 4 5; do [ $n -eq 2 ] && continue; [ $n -eq 4 ] && break; echo $n; done')).toBe('1\n3');
  });

  it('reads a file line by line, from a pipe or with < file', () => {
    const s = shell();
    expect(run(s, 'while read ip; do echo "nishon: $ip"; done < hostlar.txt')).toBe('nishon: 10.10.10.5\nnishon: 10.10.10.7\nnishon: 10.10.10.9');
    expect(run(s, 'cat /etc/passwd | while read line; do echo "${line%%:*}"; done')).toBe('root\ntalaba');
    expect(run(s, 'f=loglar/a.log; echo ${f%.log} ${f#*/} ${f##*.} ${f/a/A} ${f//a/A}')).toBe('loglar/a a.log log loglAr/a.log loglAr/A.log');
    expect(run(s, 'echo "Ali Valiyev" | read ism fam; echo $fam')).toBe('Valiyev');
  });

  it('stops an endless loop instead of freezing', () => {
    const s = shell();
    const out = run(s, 'while true; do :; done');
    expect(out).toMatch(/to'xtatildi/);
  });
});

describe('bash: functions and scripts', () => {
  it('defines functions with arguments, local variables and return codes', () => {
    const s = shell();
    run(s, 'salom() { local ism=$1; echo "Salom, $ism"; return 3; }');
    expect(run(s, 'salom Ali')).toBe('Salom, Ali');
    expect(run(s, 'salom Ali > /dev/null; echo $?')).toBe('3');
    expect(run(s, 'echo "[$ism]"')).toBe('[]');
    run(s, 'function kvadrat { echo $(( $1 * $1 )); }');
    expect(run(s, 'kvadrat 9')).toBe('81');
  });

  it('runs a multi-line script with a shebang, arguments, $#, "$@" and shift', () => {
    const s = shell();
    const script = [
      '#!/bin/bash',
      '# recon: har bir host uchun yozuv',
      'echo "Argumentlar: $#"',
      'for a in "$@"; do',
      '  echo "- $a"',
      'done',
      'shift',
      'echo "Qoldi: $@"',
      'if [ $# -eq 0 ]; then',
      '  echo "bo\'sh"',
      'fi',
    ].join('\n');
    const home = s.root.children.home;
    if (home?.type !== 'dir') throw new Error('no home');
    const t = home.children.talaba;
    if (t?.type !== 'dir') throw new Error('no talaba');
    t.children['skript.sh'] = { type: 'file', content: script, mode: 0o755, owner: 'talaba' };
    expect(run(s, './skript.sh "bir ikki" uch')).toBe('Argumentlar: 2\n- bir ikki\n- uch\nQoldi: uch');
  });

  it('stops a script at the first failure under set -e, and exit sets the code', () => {
    const s = shell();
    run(s, "printf 'set -e\\ncat yoq.txt\\necho chiqmasligi kerak\\n' > x.sh");
    expect(run(s, 'bash x.sh')).not.toContain('chiqmasligi');
    run(s, "echo 'exit 4' > e.sh");
    expect(code(s, 'bash e.sh')).toBe(4);
  });

  it('keeps a subshell change to itself', () => {
    const s = shell();
    expect(run(s, '(cd /tmp; pwd); pwd')).toBe('/tmp\n/home/talaba');
  });
});

describe('bash: read asks the terminal', () => {
  it('waits for a typed line when a terminal is attached', async () => {
    const s = shell();
    const asked: string[] = [];
    s.requestInput = async (prompt) => {
      asked.push(prompt);
      return 'Ali';
    };
    const res = await execLineAsync(s, 'read -p "Ismingiz: " ism; echo "Salom, $ism"');
    expect(asked).toEqual(['Ismingiz: ']);
    expect(res.output).toBe('Ismingiz: Ali\nSalom, Ali');
  });

  it('reads nothing (EOF) when no terminal can be asked', () => {
    const s = shell();
    expect(run(s, 'read x || echo eof')).toBe('eof');
  });
});

describe('bash: syntax errors', () => {
  it('reports them like bash', () => {
    expect(parse('if true; then echo x')).toMatch(/syntax error/);
    expect(parse('for i in 1 2; echo $i; done')).toMatch(/syntax error/);
    expect(parse('echo "yopilmagan')).toBe("yopilmagan qo'shtirnoq");
    expect(run(shell(), 'case $x in a) echo a;; esac')).toMatch(/case/);
  });
});
