import { describe, expect, it } from 'vitest';
import { createShell, execLine, type ShellState } from './shell';
import { fileAt } from '../../content/labs/helpers';

function shell(): ShellState {
  return createShell({
    fs: { home: { talaba: { 'sir.txt': 'maxfiy hisobot\n', 'xabar.txt': 'salom Bob\n' } }, tmp: {} },
    net: {
      ip: '10.10.10.2/24',
      hosts: [
        {
          ip: '10.10.10.53',
          names: ['ns1.qaydnoma.lab'],
          ports: { 53: 'ISC BIND 9.18.28' },
          zone: { name: 'qaydnoma.lab', axfr: true, records: ['qaydnoma.lab.\t3600\tIN\tSOA\tns1.qaydnoma.lab. admin.qaydnoma.lab. 2026111801 3600 900 604800 300', 'dev.qaydnoma.lab.\t3600\tIN\tA\t10.10.10.77'] },
          recursion: false,
        },
        { ip: '10.10.10.60', names: ['qaydnoma.lab'], ports: { 80: 'nginx 1.24.0' }, aaaa: ['2001:db8::60'], soa: 'ns1.qaydnoma.lab. admin.qaydnoma.lab. 2026111801 3600 900 604800 300', ns: ['ns1.qaydnoma.lab.'] },
        { ip: '10.10.10.60', names: ['blog.qaydnoma.lab'], cname: 'qaydnoma.lab' },
        {
          ip: '10.10.10.21',
          names: ['ftp.lab'],
          ports: { 21: 'vsftpd 3.0.5', 445: 'Samba smbd 4.19.5' },
          filtered: [3306],
          udp: { 161: 'SNMPv2 server (public)' },
          ftp: { anonymous: true, files: { '/pub/readme.txt': 'Xush kelibsiz\n', '/pub/arxiv/eski.zip': 'PK' } },
          nse: { '21/ftp-anon': 'Anonymous FTP login allowed (FTP code 230)\ndrwxr-xr-x    2 0        0            4096 Nov 16 09:00 pub' },
          smb: { nullSession: true, signing: 'enabled but not required', shares: [{ name: 'umumiy', comment: 'Umumiy papka', anonymous: true, files: { 'parollar.txt': 'test\n' } }, { name: 'IPC$', type: 'IPC', comment: 'IPC Service' }] },
          snmp: { communities: ['public'], walk: [['SNMPv2-MIB::sysDescr.0', 'STRING: Linux ftp 6.1.0'], ['SNMPv2-MIB::sysName.0', 'STRING: ftp.lab']] },
        },
        {
          ip: '10.10.10.25',
          names: ['mail.lab'],
          ports: { 25: 'Postfix smtpd', 110: 'Dovecot pop3d', 143: 'Dovecot imapd', 389: 'OpenLDAP 2.6' },
          smtp: { domain: 'qaydnoma.lab', vrfy: true, openRelay: false, users: ['aziz'] },
          ldap: { base: 'dc=qaydnoma,dc=lab', anonymous: true, entries: [{ dn: 'uid=aziz,ou=Users,dc=qaydnoma,dc=lab', uid: 'aziz', cn: 'Aziz Karimov', objectClass: ['inetOrgPerson'] }] },
        },
        { ip: '10.10.10.5', names: ['bastion.lab'], ports: { 22: 'OpenSSH 9.6p1' }, proxy: { port: 3128, kind: 'http' } },
        { ip: '10.20.0.8', names: ['panel.ichki'], ports: { 80: 'nginx 1.24.0' }, via: ['bastion.lab'], web: { '/': (req) => ({ body: `Ichki panel; siz: ${req.client}` }) } },
      ],
    },
  });
}

const run = (s: ShellState, line: string) => execLine(s, line).output;

describe('dns', () => {
  it('follows CNAMEs, answers AAAA/SOA, refuses recursion and transfers a zone', () => {
    const s = shell();
    expect(run(s, 'dig blog.qaydnoma.lab')).toContain('blog.qaydnoma.lab.\t\t300\tIN\tCNAME\tqaydnoma.lab.');
    expect(run(s, 'dig +short blog.qaydnoma.lab')).toBe('qaydnoma.lab.\n10.10.10.60');
    expect(run(s, 'dig AAAA +short qaydnoma.lab')).toBe('2001:db8::60');
    expect(run(s, 'dig SOA qaydnoma.lab')).toContain('IN\tSOA\tns1.qaydnoma.lab.');
    expect(run(s, 'dig @ns1.qaydnoma.lab example.com')).toContain('status: REFUSED');
    expect(run(s, 'dig axfr @ns1.qaydnoma.lab qaydnoma.lab')).toContain('dev.qaydnoma.lab.');
    expect(run(s, 'dig +trace qaydnoma.lab')).toContain('a.root-servers.net.');
    expect(run(s, 'host -t AAAA qaydnoma.lab')).toBe('qaydnoma.lab has IPv6 address 2001:db8::60');
    expect(run(s, 'nslookup -type=MX qaydnoma.lab')).toContain("Can't find");
  });
});

describe('services', () => {
  it('nmap shows states, versions, NSE results and UDP', () => {
    const s = shell();
    const out = run(s, 'nmap -sV -sC ftp.lab');
    expect(out).toContain('21/tcp    open     ftp           vsftpd 3.0.5');
    expect(out).toContain('3306/tcp  filtered mysql');
    expect(out).toContain('| ftp-anon: Anonymous FTP login allowed (FTP code 230)');
    expect(out).toContain('|_drwxr-xr-x');
    expect(run(s, 'sudo nmap -sU -p 161 ftp.lab')).toContain('161/udp   open     snmp');
    expect(run(s, 'nmap panel.ichki')).toContain('Host seems down');
  });

  it('ipcalc computes the subnet', () => {
    const out = run(shell(), 'ipcalc 192.168.10.37/26');
    expect(out).toContain('Network:   192.168.10.0/26');
    expect(out).toContain('Broadcast: 192.168.10.63');
    expect(out).toContain('Hosts/Net: 62');
  });

  it('ftp, smb, snmp and ldap clients read the host data', () => {
    const s = shell();
    expect(run(s, 'curl ftp://ftp.lab/pub/')).toContain('readme.txt');
    expect(run(s, 'curl ftp://ftp.lab/pub/readme.txt')).toBe('Xush kelibsiz');
    expect(run(s, 'smbclient -L //ftp.lab -N')).toContain('umumiy');
    run(s, "smbclient //ftp.lab/umumiy -N -c 'get parollar.txt'");
    expect(fileAt(s, '/home/talaba/parollar.txt')).toBe('test\n');
    expect(run(s, 'snmpwalk -v2c -c public ftp.lab')).toContain('sysName.0 = STRING: ftp.lab');
    expect(run(s, 'snmpwalk -v2c -c private ftp.lab')).toContain('Timeout');
    expect(run(s, 'ldapsearch -x -H ldap://mail.lab -b dc=qaydnoma,dc=lab "(uid=aziz)" cn')).toContain('cn: Aziz Karimov');
  });

  it('nc speaks SMTP, POP3 and IMAP with piped lines', () => {
    const s = shell();
    const smtp = run(s, "printf 'EHLO test\\r\\nVRFY aziz\\r\\nRCPT TO:<x@example.com>\\r\\nQUIT\\r\\n' | nc mail.lab 25");
    expect(smtp).toContain('250-VRFY');
    expect(smtp).toContain('252 2.0.0 aziz');
    expect(smtp).toContain('Relay access denied');
    expect(run(s, "printf 'USER aziz\\r\\n' | nc mail.lab 110")).toContain('Plaintext authentication disallowed');
    expect(run(s, "printf 'a1 CAPABILITY\\r\\n' | nc mail.lab 143")).toContain('LOGINDISABLED');
  });
});

describe('proxies and tunnels', () => {
  it('reaches an internal host only through the bastion', () => {
    const s = shell();
    expect(execLine(s, 'curl http://panel.ichki/').code).not.toBe(0);
    expect(run(s, 'curl -x http://bastion.lab:3128 http://panel.ichki/')).toBe('Ichki panel; siz: 10.10.10.5');
    run(s, 'ssh -f -N -L 8080:panel.ichki:80 talaba@bastion.lab');
    expect(run(s, 'curl http://localhost:8080/')).toBe('Ichki panel; siz: 10.10.10.5');
    run(s, 'ssh -f -N -D 1080 talaba@bastion.lab');
    expect(run(s, 'curl --socks5 127.0.0.1:1080 http://panel.ichki/')).toContain('Ichki panel');
    expect(run(s, 'ss -tln')).toContain('127.0.0.1:1080');
  });
});

describe('openssl encryption', () => {
  it('symmetric needs the same password; asymmetric needs the private key', () => {
    const s = shell();
    run(s, 'openssl enc -aes-256-cbc -pbkdf2 -in sir.txt -out sir.enc -k Lab-2026');
    expect(execLine(s, 'openssl enc -d -aes-256-cbc -pbkdf2 -in sir.enc -k xato').output).toContain('bad decrypt');
    expect(run(s, 'openssl enc -d -aes-256-cbc -pbkdf2 -in sir.enc -k Lab-2026')).toBe('maxfiy hisobot');
    run(s, 'openssl genpkey -algorithm RSA -out bob.key');
    run(s, 'openssl pkey -in bob.key -pubout -out bob.pub');
    expect(fileAt(s, '/home/talaba/bob.pub')).toContain('BEGIN PUBLIC KEY');
    run(s, 'openssl pkeyutl -encrypt -pubin -inkey bob.pub -in xabar.txt -out xabar.enc');
    expect(execLine(s, 'openssl pkeyutl -decrypt -inkey bob.pub -in xabar.enc').output).toContain('MAXFIY');
    expect(run(s, 'openssl pkeyutl -decrypt -inkey bob.key -in xabar.enc')).toBe('salom Bob');
  });
});
