import { describe, expect, it } from 'vitest';
import { createShell, execLine, execLineAsync, type ShellState } from './shell';
import { fileAt } from '../../content/labs/helpers';
import type { ScreenRequest } from './screens';

function shell(): ShellState {
  return createShell({
    fs: {
      home: { talaba: { 'sir.txt': 'FLAG{nc-transfer}\n', www: { 'index.html': '<h1>salom</h1>\n', 'skript.sh': 'echo hi\n' } } },
      etc: { hosts: '127.0.0.1 localhost\n' },
      tmp: {},
      var: { spool: { cron: { crontabs: {} } } },
    },
    net: {
      hosts: [
        {
          ip: '10.10.10.40',
          names: ['app.lab'],
          ports: { 80: 'nginx 1.24.0' },
          web: {
            '/login': (req) =>
              req.method === 'POST' && req.body === 'user=talaba&pass=lab123'
                ? { headers: { 'Set-Cookie': 'session=abc123; HttpOnly' }, body: 'Xush kelibsiz' }
                : { status: 401, body: 'Kirish rad etildi' },
            '/profil': (req) => (req.cookies.session === 'abc123' ? { body: 'Profil: talaba' } : { status: 302, headers: { Location: 'http://app.lab/login' }, body: '' }),
            '/api': (req) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ method: req.method, agent: req.headers['x-test'] ?? null }) }),
          },
        },
      ],
    },
  });
}

const run = (s: ShellState, line: string) => execLine(s, line).output;

describe('curl requests', () => {
  it('sends methods, data, headers and cookies', () => {
    const s = shell();
    expect(run(s, 'curl -X DELETE http://app.lab/api')).toContain('"method":"DELETE"');
    expect(run(s, "curl -H 'X-Test: 1' http://app.lab/api")).toContain('"agent":"1"');
    expect(run(s, 'curl -d user=talaba -d pass=lab123 http://app.lab/login')).toBe('Xush kelibsiz');
    expect(run(s, 'curl -i -d user=x http://app.lab/login')).toContain('401 Unauthorized');
    run(s, 'curl -c jar.txt -d user=talaba -d pass=lab123 http://app.lab/login');
    const jar = fileAt(s, '/home/talaba/jar.txt')!;
    expect(jar).toContain('#HttpOnly_app.lab\tFALSE\t/\tFALSE\t0\tsession\tabc123');
    expect(run(s, 'curl -b jar.txt http://app.lab/profil')).toBe('Profil: talaba');
    expect(run(s, "curl -b 'session=abc123' http://app.lab/profil")).toBe('Profil: talaba');
    expect(run(s, 'curl -I http://app.lab/profil')).toContain('302 Found');
    expect(run(s, 'curl -v http://app.lab/api 2>&1')).toContain('> GET /api HTTP/1.1');
  });
});

describe('local servers', () => {
  it('python3 -m http.server serves the directory in the background and logs requests', async () => {
    const s = shell();
    expect(run(s, 'python3 -m http.server 8000')).toContain('fonda ishga tushiring');
    run(s, 'cd www');
    expect(run(s, 'python3 -m http.server 8000 &')).toMatch(/^\[1\] \d+$/);
    expect(run(s, 'ss -tln')).toContain('0.0.0.0:8000');
    expect(run(s, 'curl http://localhost:8000/index.html')).toBe('<h1>salom</h1>');
    expect(run(s, 'curl -s http://127.0.0.1:8000/')).toContain('skript.sh');
    run(s, 'cd ~');
    run(s, 'wget -q http://127.0.0.1:8000/skript.sh');
    expect(fileAt(s, '/home/talaba/skript.sh')).toBe('echo hi\n');
    expect(run(s, 'fg')).toContain('"GET /skript.sh HTTP/1.1" 200');
    // fg ended the job, but the server process is still registered until killed in a real shell; here it is gone.
    const s2 = shell();
    run(s2, 'python3 -m http.server 9000 &');
    run(s2, 'kill %1');
    expect(execLine(s2, 'curl http://localhost:9000/').code).not.toBe(0);
    await Promise.resolve();
  });

  it('nc -l receives a file sent with nc < file', () => {
    const s = shell();
    run(s, 'nc -lvnp 4444 > qabul.txt &');
    expect(run(s, 'ss -tlnp')).toContain('0.0.0.0:4444');
    expect(fileAt(s, '/home/talaba/qabul.txt')).toBe('');
    run(s, 'nc 127.0.0.1 4444 < sir.txt');
    expect(fileAt(s, '/home/talaba/qabul.txt')).toBe('FLAG{nc-transfer}\n');
    expect(run(s, 'jobs')).toContain('Done');
    // One connection, then the listener is gone.
    expect(execLine(s, 'nc 127.0.0.1 4444 < sir.txt').code).not.toBe(0);
    // Without a redirect the data shows up in the job's output.
    run(s, 'nc -lvp 5555 &');
    run(s, 'echo salom | nc localhost 5555');
    expect(run(s, 'fg')).toContain('salom');
  });
});

describe('full-screen programs', () => {
  it('nano saves through the screen, falls back without one, and sudo nano writes as root', async () => {
    const s = shell();
    expect(execLine(s, 'nano yangi.txt').output).toContain("to'liq ekranli");
    const asked: ScreenRequest[] = [];
    s.requestScreen = async (req) => {
      asked.push(req);
      return req.kind === 'less' ? null : req.content + 'yangi qator\n';
    };
    await execLineAsync(s, 'nano yangi.txt');
    expect(fileAt(s, '/home/talaba/yangi.txt')).toBe('yangi qator\n');
    expect(asked[0]).toMatchObject({ kind: 'nano', exists: false, readOnly: false });
    await execLineAsync(s, 'vim /etc/hosts');
    expect(asked[1]!.readOnly).toBe(true);
    expect(fileAt(s, '/etc/hosts')).toBe('127.0.0.1 localhost\n');
    await execLineAsync(s, 'sudo nano /etc/hosts');
    expect(fileAt(s, '/etc/hosts')).toBe('127.0.0.1 localhost\nyangi qator\n');
    await execLineAsync(s, 'less sir.txt');
    expect(asked[3]).toMatchObject({ kind: 'less', content: 'FLAG{nc-transfer}\n' });
    expect((await execLineAsync(s, 'less sir.txt | wc -l')).output.trim()).toBe('1');
  });

  it('crontab -e installs what nano saved and reports it for the journal', async () => {
    const s = shell();
    const saved: string[] = [];
    s.onFileSaved = (path) => saved.push(path);
    s.requestScreen = async (req) => req.content + '*/5 * * * * /home/talaba/zaxira.sh\n';
    const res = await execLineAsync(s, 'crontab -e');
    expect(res.output).toContain('installing new crontab');
    expect(run(s, 'crontab -l')).toContain('*/5 * * * * /home/talaba/zaxira.sh');
    expect(saved).toEqual(['/var/spool/cron/crontabs/talaba']);
    s.requestScreen = async () => 'yomon qator\n';
    expect((await execLineAsync(s, 'crontab -e')).output).toContain('bad minute');
  });
});
