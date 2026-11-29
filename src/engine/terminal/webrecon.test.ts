import { describe, expect, it } from 'vitest';
import { createShell, execLine, type ShellState } from './shell';
import { fileAt } from '../../content/labs/helpers';
import { withMeta } from './recon';

function shell(user?: string): ShellState {
  return createShell({
    user,
    fs: {
      home: {
        talaba: {
          'common.txt': 'admin\nbackup\nlogin\nrobots.txt\n.git\napi\n',
          'subs.txt': 'www\ndev\nstaging\nmail\n',
          'hisobot.pdf': '%PDF-1.7\n<< /Author (a.karimov) /Creator (Microsoft Word 2019) >>\n',
          docs: { 'rasm.jpg': withMeta('ÿØÿàJFIF', { Model: 'Pixel 7', 'GPS Position': "41 deg 18' N, 69 deg 16' E" }) },
        },
      },
      tmp: {},
    },
    net: {
      ip: '10.10.40.5/24',
      hosts: [
        {
          ip: '10.10.40.20',
          names: ['qaydnoma.example', 'www.qaydnoma.example'],
          ports: { 22: 'OpenSSH 9.6p1', 80: 'nginx 1.24.0' },
          web: {
            '/': { headers: { 'X-Powered-By': 'PHP/8.1.2' }, body: '<html><head><title>Qaydnoma</title><meta name="generator" content="WordPress 6.4.2"></head><body>Bosh sahifa</body></html>' },
            '/admin': { status: 301, headers: { Location: 'http://qaydnoma.example/admin/' }, body: '' },
            '/admin/login': '<form>admin</form>',
            '/robots.txt': 'User-agent: *\nDisallow: /backup/\nDisallow: /admin/\n',
            '/backup.zip': 'PK',
            '/.git/HEAD': 'ref: refs/heads/main\n',
          },
        },
        { ip: '10.10.40.20', names: ['dev.qaydnoma.example'], ports: { 80: 'nginx 1.24.0' }, web: { '/': '<h1>DEV — ichki test sayti</h1>' } },
        { ip: '10.10.40.30', names: ['db.qaydnoma.example'], ports: { 3306: 'MySQL 8.0.36' }, ping: false },
      ],
    },
  });
}

const run = (s: ShellState, line: string) => execLine(s, line).output;

describe('web recon', () => {
  it('whatweb and nikto read headers, HTML and known paths', () => {
    const s = shell();
    const ww = run(s, 'whatweb http://qaydnoma.example');
    expect(ww).toContain('X-Powered-By[PHP/8.1.2]');
    expect(ww).toContain('MetaGenerator[WordPress 6.4.2]');
    const nk = run(s, 'nikto -h http://qaydnoma.example');
    expect(nk).toContain('/robots.txt: contains 2 entries');
    expect(nk).toContain('/.git/HEAD: Git HEAD file found');
    expect(nk).toContain('/backup.zip');
    expect(nk).not.toContain('/.env');
  });

  it('ffuf and gobuster find paths, extensions, vhosts and subdomains', () => {
    const s = shell();
    const f = run(s, 'ffuf -u http://qaydnoma.example/FUZZ -w common.txt -s');
    expect(f.split('\n')).toEqual(['admin', 'robots.txt']);
    expect(run(s, 'ffuf -u http://qaydnoma.example/FUZZ -w common.txt -e .zip -s')).toContain('backup.zip');
    expect(run(s, 'ffuf -u http://qaydnoma.example/FUZZ -w common.txt -recursion -s')).toContain('admin/login');
    const base = run(s, 'curl -s http://10.10.40.20/').length;
    expect(run(s, `ffuf -u http://10.10.40.20/ -H "Host: FUZZ.qaydnoma.example" -w subs.txt -fs ${base} -s`).split('\n')).toEqual(['dev']);
    expect(run(s, 'gobuster dir -u http://qaydnoma.example -w common.txt -q')).toContain('/admin                (Status: 301)');
    expect(run(s, 'gobuster dns -d qaydnoma.example -w subs.txt -q').split('\n').sort()).toEqual(['Found: dev.qaydnoma.example', 'Found: www.qaydnoma.example']);
    expect(run(s, 'gobuster vhost -u http://qaydnoma.example -w subs.txt --append-domain -q')).toBe('Found: dev.qaydnoma.example Status: 200 [Size: 31]');
  });

  it('fping and nmap output formats', () => {
    const s = shell();
    expect(run(s, 'fping -a -g 10.10.40.0/24')).toBe('10.10.40.5\n10.10.40.20');
    expect(execLine(s, 'nmap -sS qaydnoma.example').output).toContain('requires root privileges');
    run(s, 'nmap -sV -oG skan.gnmap qaydnoma.example');
    expect(fileAt(s, '/home/talaba/skan.gnmap')).toContain('Ports: 22/open/tcp//ssh//OpenSSH 9.6p1/, 80/open/tcp//http//nginx 1.24.0/');
    run(s, 'nmap -sV -oA hammasi qaydnoma.example');
    expect(fileAt(s, '/home/talaba/hammasi.xml')).toContain('<port protocol="tcp" portid="80">');
  });

  it('exiftool walks folders and strips metadata', () => {
    const s = shell();
    expect(run(s, 'exiftool -r -Model docs')).toContain('Pixel 7');
    expect(run(s, 'exiftool -all= hisobot.pdf')).toContain('1 image files updated');
    expect(run(s, 'exiftool -Author hisobot.pdf')).toBe('');
    expect(run(s, 'exiftool -Author hisobot.pdf_original')).toContain('a.karimov');
  });
});
