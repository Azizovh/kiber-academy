import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { file } from './fs';
import { createShell, execLine, type ShellState } from './shell';
import { makeCert } from './crypto';
import { withMeta } from './recon';
import { fileAt } from '../../content/labs/helpers';

function shell(): ShellState {
  return createShell({
    fs: {
      home: {
        talaba: {
          'salom.txt': 'salom\n',
          'hostlar.txt': '10.10.10.5\n10.10.10.7\n',
          hujjatlar: { 'reja.txt': 'reja\n', 'eslatma.md': '# eslatma\n' },
          'hisobot.pdf': '%PDF-1.7\n1 0 obj\n<< /Author (d.karimova) /Creator (Microsoft Word 2019) /CreationDate (D:20261116090000+05\'00\') >>\nendobj\n',
          'rasm.jpg': withMeta('\u00ff\u00d8\u00ff\u00e0JFIF', { Make: 'Canon', Model: 'EOS 2000D', 'GPS Position': '41 deg 18\' N, 69 deg 16\' E' }),
          'cert.pem': makeCert({ subject: 'CN=qaydnoma.example.com', issuer: 'C=UZ, O=KiberAkademiya Lab, CN=KiberAkademiya Lab CA', notBefore: '2026-11-01T00:00:00Z', notAfter: '2027-02-01T00:00:00Z', san: ['qaydnoma.example.com', 'www.qaydnoma.example.com'] }),
        },
      },
      usr: { bin: { ping: file('ELF', 0o755), python3: file('ELF', 0o755) } },
      etc: { 'os-release': 'PRETTY_NAME="Kali GNU/Linux Rolling"\n' },
      tmp: {},
    },
    system: {
      procs: [
        { pid: 1, ppid: 0, user: 'root', cmd: '/sbin/init' },
        { pid: 812, ppid: 1, user: 'root', cmd: '/usr/sbin/sshd -D' },
        { pid: 2231, ppid: 1, user: 'talaba', cmd: '/tmp/.x/kworkerds -o pool.example.net:3333', cpu: 98.7 },
        { pid: 2240, ppid: 1, user: 'talaba', cmd: '/tmp/.x/kworkerds --background', cpu: 1.2 },
      ],
      services: [{ name: 'ssh', description: 'OpenBSD Secure Shell server', active: 'active', enabled: true, pid: 812, exec: '/usr/sbin/sshd -D' }],
      sockets: [{ proto: 'tcp', local: '0.0.0.0:22', pid: 812 }],
    },
    net: { hosts: [{ ip: '10.10.10.5', names: ['srv.lab'], ports: { 22: 'OpenSSH 9.6p1', 443: 'nginx' }, files: { '/var/log/app.log': 'boshlandi\n' } }] },
    whois: { 'mybank.uz': 'Domain Name: mybank.uz\nRegistrar: UZINFOCOM (o\'quv ma\'lumoti)\n' },
  });
}
const run = (s: ShellState, line: string) => execLine(s, line).output;

describe('text and files', () => {
  it('printf formats, pads and repeats the format', () => {
    const s = shell();
    expect(run(s, "printf '%s:%d\\n' root 0 talaba 1000")).toBe('root:0\ntalaba:1000');
    expect(run(s, "printf '%-6s|%5.2f\\n' ali 3.14159")).toBe('ali   | 3.14');
    expect(run(s, "printf 'a'; printf 'b\\n'")).toBe('ab');
  });

  it('locate and whereis find files and commands', () => {
    const s = shell();
    expect(run(s, 'locate reja')).toBe('/home/talaba/hujjatlar/reja.txt');
    expect(run(s, 'locate -c .txt')).toBe('3');
    expect(run(s, 'whereis ls')).toBe('ls: /usr/bin/ls /usr/share/man/man1/ls.1.gz');
  });

  it('cat reports a missing file and still prints the others', () => {
    const s = shell();
    const r = execLine(s, 'cat yoq.txt salom.txt');
    expect(r.output).toBe('cat: yoq.txt: No such file or directory\nsalom');
    expect(r.code).toBe(1);
  });

  it('identifies the new formats with file', () => {
    const s = shell();
    run(s, 'tar -czf h.tar.gz hujjatlar; zip -r h.zip hujjatlar; tar -cf h.tar hujjatlar');
    expect(run(s, 'file h.tar.gz h.zip h.tar cert.pem rasm.jpg')).toBe(
      'h.tar.gz: gzip compressed data, from Unix\nh.zip: Zip archive data, at least v2.0 to extract, compression method=store\nh.tar: POSIX tar archive (GNU)\ncert.pem: PEM certificate\nrasm.jpg: JPEG image data, JFIF standard 1.01',
    );
  });
});

describe('permissions', () => {
  it('umask shapes new files and directories', () => {
    const s = shell();
    expect(run(s, 'umask')).toBe('0022');
    run(s, 'umask 077; touch maxfiy.txt; mkdir maxfiy');
    expect(run(s, 'ls -l maxfiy.txt')).toMatch(/^-rw------- /);
    expect(run(s, 'ls -ld maxfiy')).toMatch(/^drwx------ /);
    expect(run(s, 'umask -S')).toBe('u=rwx,g=,o=');
  });

  it('chgrp and chown user:group change the group column', () => {
    const s = shell();
    run(s, 'chgrp www-data salom.txt');
    expect(run(s, 'ls -l salom.txt')).toMatch(/^-\S+ 1 talaba\s+www-data /);
    run(s, 'sudo chown root:adm hostlar.txt');
    expect(run(s, 'ls -l hostlar.txt')).toMatch(/ root\s+adm /);
  });

  it('setcap needs root; getcap -r finds capabilities', () => {
    const s = shell();
    expect(run(s, 'setcap cap_net_raw+ep /usr/bin/ping')).toMatch(/Operation not permitted/);
    run(s, 'sudo setcap cap_net_raw+ep /usr/bin/ping');
    run(s, 'sudo setcap cap_setuid+ep /usr/bin/python3');
    expect(run(s, 'getcap -r /usr')).toBe('/usr/bin/ping cap_net_raw=ep\n/usr/bin/python3 cap_setuid=ep');
    run(s, 'sudo setcap -r /usr/bin/python3');
    expect(run(s, 'getcap /usr/bin/python3')).toBe('');
  });
});

describe('processes and jobs', () => {
  it('top lists the busiest process first; killall and pkill stop by name', () => {
    const s = shell();
    const top = run(s, 'top -b -n 1');
    expect(top.split('\n').find((l) => /^\s+\d+ /.test(l))).toContain('kworkerds');
    expect(run(s, 'killall nosuch')).toBe('nosuch: no process found');
    expect(run(s, 'killall sshd')).toMatch(/Operation not permitted/);
    run(s, "pkill -f 'pool.example.net'");
    expect(run(s, 'pgrep -f kworkerds')).toBe('2240');
    run(s, 'killall kworkerds');
    expect(run(s, 'pgrep kworkerds')).toBe('');
  });

  it('service hands over to systemctl', () => {
    const s = shell();
    expect(run(s, 'service ssh status')).toContain('ssh.service - OpenBSD Secure Shell server');
    expect(run(s, 'service --status-all')).toBe(' [ + ]  ssh');
  });

  it('runs background jobs: &, jobs, fg, kill %', () => {
    const s = shell();
    expect(run(s, 'sleep 100 &')).toMatch(/^\[1\] \d+$/);
    expect(run(s, 'echo salom &')).toMatch(/^\[2\] \d+$/);
    expect(run(s, 'jobs')).toBe('[1]-  Running                 sleep 100 &\n[2]+  Done                    echo salom');
    expect(run(s, 'jobs')).toBe('[1]+  Running                 sleep 100 &');
    expect(run(s, 'kill %1')).toBe('[1]+  Terminated              sleep 100');
    expect(run(s, 'jobs')).toBe('');
  });

  it('nohup writes to nohup.out; watch runs once with its header', () => {
    const s = shell();
    const r = execLine(s, 'nohup echo ishlayapti');
    expect(r.output).toBe("nohup: ignoring input and appending output to 'nohup.out'");
    expect(fileAt(s, '/home/talaba/nohup.out')).toBe('ishlayapti\n');
    expect(run(s, 'watch -n 5 whoami')).toMatch(/^Every 5\.0s: whoami\s+kali: .*\n\ntalaba$/);
  });
});

describe('system information', () => {
  it('hostnamectl, printenv, lsblk and mount describe the machine', () => {
    const s = shell();
    expect(run(s, 'hostnamectl')).toContain('Operating System: Kali GNU/Linux Rolling');
    run(s, 'export API_TOKEN=abc');
    expect(run(s, 'printenv API_TOKEN HOME')).toBe('abc\n/home/talaba');
    expect(run(s, 'lsblk')).toContain('└─sda5   8:5    0  975M  0 part [SWAP]');
    expect(run(s, 'mount')).toContain('/dev/sda1 on / type ext4');
  });

  it('at queues a command from stdin; atq lists it and atrm removes it', () => {
    const s = shell();
    expect(run(s, 'at now + 5 minutes')).toMatch(/\| bilan bering/);
    expect(run(s, "echo 'touch /tmp/x' | at now + 5 minutes")).toMatch(/^warning: commands will be executed using \/bin\/sh\njob 1 at \w{3} \w{3} \d+ \d\d:\d\d:00 2026$/);
    expect(run(s, 'atq')).toMatch(/^1\t.* a talaba$/);
    run(s, 'atrm 1');
    expect(run(s, 'atq')).toBe('');
  });

  it('dpkg lists, shows and installs packages', () => {
    const s = shell();
    expect(run(s, 'dpkg -l curl')).toContain('ii  curl ');
    expect(run(s, 'dpkg -i x.deb')).toMatch(/requires superuser privilege/);
    run(s, 'touch nmap_7.94_amd64.deb');
    expect(run(s, 'sudo dpkg -i nmap_7.94_amd64.deb')).toContain('Setting up nmap (1.0) ...');
    expect(run(s, 'dpkg -s nmap')).toContain('Status: install ok installed');
  });
});

describe('archives', () => {
  it('tar creates, lists and extracts, with gzip and -C', () => {
    const s = shell();
    expect(run(s, 'tar -czvf zaxira.tar.gz hujjatlar')).toBe('hujjatlar/\nhujjatlar/eslatma.md\nhujjatlar/reja.txt');
    expect(run(s, 'tar -tzf zaxira.tar.gz')).toBe('hujjatlar/\nhujjatlar/eslatma.md\nhujjatlar/reja.txt');
    run(s, 'mkdir /tmp/tiklash; tar -xzf zaxira.tar.gz -C /tmp/tiklash');
    expect(fileAt(s, '/tmp/tiklash/hujjatlar/reja.txt')).toBe('reja\n');
    expect(run(s, 'tar xf yoq.tar')).toMatch(/Cannot open: No such file or directory/);
    expect(run(s, 'tar -cf bosh.tar')).toMatch(/Cowardly refusing/);
  });

  it('gzip replaces the file, gunzip brings it back, zcat reads without unpacking', () => {
    const s = shell();
    run(s, 'gzip salom.txt');
    expect(fileAt(s, '/home/talaba/salom.txt')).toBeNull();
    expect(run(s, 'zcat salom.txt.gz')).toBe('salom');
    run(s, 'gunzip salom.txt.gz');
    expect(fileAt(s, '/home/talaba/salom.txt')).toBe('salom\n');
    run(s, 'gzip -k salom.txt');
    expect(fileAt(s, '/home/talaba/salom.txt')).toBe('salom\n');
  });

  it('zip and unzip, 7z a/l/x', () => {
    const s = shell();
    expect(run(s, 'zip -r h.zip hujjatlar')).toBe('  adding: hujjatlar/ (stored 0%)\n  adding: hujjatlar/eslatma.md (stored 0%)\n  adding: hujjatlar/reja.txt (stored 0%)');
    expect(run(s, 'unzip -l h.zip')).toContain('hujjatlar/reja.txt');
    run(s, 'mkdir /tmp/z; unzip h.zip -d /tmp/z');
    expect(fileAt(s, '/tmp/z/hujjatlar/eslatma.md')).toBe('# eslatma\n');
    run(s, '7z a h.7z hujjatlar');
    expect(run(s, '7z l h.7z')).toContain('hujjatlar/reja.txt');
    run(s, '7z x h.7z -o/tmp/s');
    expect(fileAt(s, '/tmp/s/hujjatlar/reja.txt')).toBe('reja\n');
  });
});

describe('network', () => {
  it('netstat shows listening sockets and the routing table', () => {
    const s = shell();
    expect(run(s, 'sudo netstat -tulpn')).toContain('tcp        0      0 0.0.0.0:22              0.0.0.0:*               LISTEN      812/sshd');
    expect(run(s, 'netstat -rn')).toContain('0.0.0.0         10.10.10.1');
  });

  it('scp copies to and from a lab host; ssh explains what it would do', () => {
    const s = shell();
    expect(run(s, 'scp admin@10.10.10.5:/var/log/app.log .')).toMatch(/^app\.log\s+100%/);
    expect(fileAt(s, '/home/talaba/app.log')).toBe('boshlandi\n');
    run(s, 'scp salom.txt admin@srv.lab:/tmp/');
    expect(run(s, 'scp admin@srv.lab:/tmp/salom.txt /tmp/qaytdi.txt')).toMatch(/100%/);
    expect(fileAt(s, '/tmp/qaytdi.txt')).toBe('salom\n');
    expect(run(s, 'ssh admin@nowhere.lab')).toBe('ssh: Could not resolve hostname nowhere.lab: Name or service not known');
    expect(run(s, 'ssh -L 8080:127.0.0.1:80 admin@srv.lab')).toContain('Local forwarding');
  });

  it('ssh-keygen writes a private key (600) and a .pub', () => {
    const s = shell();
    run(s, "ssh-keygen -t ed25519 -C 'talaba@kali'");
    expect(run(s, 'ls -l .ssh/id_ed25519')).toMatch(/^-rw------- /);
    expect(fileAt(s, '/home/talaba/.ssh/id_ed25519.pub')).toMatch(/^ssh-ed25519 \S+ talaba@kali\n$/);
  });

  it('whois answers from lab data and the reserved ranges, never inventing a registrant', () => {
    const s = shell();
    expect(run(s, 'whois mybank.uz')).toContain('UZINFOCOM');
    expect(run(s, 'whois 203.0.113.45')).toContain('NetName:        TEST-NET-3');
    expect(run(s, 'whois example.com')).toContain('RFC 2606');
    expect(run(s, 'whois boshqa-sayt.uz')).toBe('No match for "BOSHQA-SAYT.UZ".');
  });
});

describe('forensics and crypto', () => {
  it('exiftool reads PDF info and the metadata block', () => {
    const s = shell();
    const pdf = run(s, 'exiftool hisobot.pdf');
    expect(pdf).toContain('Author                          : d.karimova');
    expect(pdf).toContain('Create Date                     : 2026:11:16 09:00:00+05:00');
    expect(run(s, 'exiftool -Model rasm.jpg')).toBe('Model                           : EOS 2000D');
  });

  it('md5sum and sha1sum agree with Node crypto', () => {
    const s = shell();
    expect(run(s, 'md5sum salom.txt')).toBe(`${createHash('md5').update('salom\n').digest('hex')}  salom.txt`);
    expect(run(s, 'sha1sum salom.txt')).toBe(`${createHash('sha1').update('salom\n').digest('hex')}  salom.txt`);
    run(s, 'md5sum salom.txt > x.md5');
    expect(run(s, 'md5sum -c x.md5')).toBe('salom.txt: OK');
  });

  it('openssl hashes, encodes, reads certificates and gives replayable random bytes', () => {
    const s = shell();
    expect(run(s, 'openssl dgst -sha256 salom.txt')).toBe(`SHA2-256(salom.txt)= ${createHash('sha256').update('salom\n').digest('hex')}`);
    expect(run(s, 'echo -n salom | openssl base64')).toBe('c2Fsb20=');
    expect(run(s, 'echo c2Fsb20= | openssl base64 -d')).toBe('salom');
    expect(run(s, 'openssl x509 -in cert.pem -noout -subject -dates')).toBe(
      'subject=CN = qaydnoma.example.com\nnotBefore=Nov  1 00:00:00 2026 GMT\nnotAfter=Feb  1 00:00:00 2027 GMT',
    );
    expect(run(s, 'openssl s_client -connect srv.lab:443')).toContain('Verify return code: 0 (ok)');
    const a = run(shell(), 'openssl rand -hex 16');
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(run(shell(), 'openssl rand -hex 16')).toBe(a);
  });
});
