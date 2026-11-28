/*
 * Job control for the simulator: `cmd &`, jobs, fg, bg, kill %n, nohup, plus sleep and watch.
 *
 * Nothing runs in parallel here. A background command runs at once with its output kept; a command that would run
 * until stopped (sleep 60, ping without -c, nc -l, watch, tail -f, a server) stays "Running" in `jobs` until fg, kill
 * or the learner's next look at a finished job — enough to learn the commands and what their output means.
 */

import { fail, ok, type CmdCtx, type Command } from './shell';
import { nowMs, writeFile } from './files';
import { stopServer } from './serve';

const LONG = new Set(['nc', 'ncat', 'watch', 'yes', 'top', 'htop', 'tcpdump', 'tail']);

/** Would this command keep running on a real machine until stopped? */
export function runsUntilStopped(argv: string[]): boolean {
  const [name, ...args] = argv;
  if (!name) return false;
  if (name === 'sleep') return Number.parseFloat(args[0] ?? '0') >= 5;
  if (name === 'ping') return !args.includes('-c');
  if (name === 'tail') return args.includes('-f') || args.includes('-F');
  if (name === 'nc' || name === 'ncat') return args.some((a) => /^-[a-z]*l/.test(a));
  if (name === 'python3') return args.includes('http.server');
  return LONG.has(name);
}

/** Registers a background job and returns the "[1] 4243" line bash prints. */
export function addJob(ctx: { state: CmdCtx['state'] }, cmd: string, out: string, running: boolean): string {
  const jobs = ctx.state.jobs;
  const id = (jobs.reduce((m, j) => Math.max(m, j.id), 0) || 0) + 1;
  const pid = ctx.state.system.nextPid++;
  jobs.push({ id, pid, cmd, out, running });
  return `[${id}] ${pid}`;
}

function pickJob(ctx: CmdCtx, spec: string | undefined) {
  const jobs = ctx.state.jobs;
  if (!jobs.length) return null;
  if (!spec || spec === '%' || spec === '%%' || spec === '%+') return jobs[jobs.length - 1]!;
  const n = Number(spec.replace(/^%/, ''));
  return jobs.find((j) => j.id === n) ?? null;
}

const mark = (ctx: CmdCtx, id: number) => {
  const jobs = ctx.state.jobs;
  return jobs[jobs.length - 1]?.id === id ? '+' : jobs[jobs.length - 2]?.id === id ? '-' : ' ';
};

export const jobs: Command = (args, ctx) => {
  const list = ctx.state.jobs;
  const withPid = args.includes('-l');
  const lines = list.map((j) => {
    const state = (j.running ? 'Running' : 'Done').padEnd(24);
    return `[${j.id}]${mark(ctx, j.id)}  ${withPid ? `${j.pid} ` : ''}${state}${j.cmd}${j.running ? ' &' : ''}`;
  });
  // bash reports a finished job once, then forgets it.
  ctx.state.jobs = list.filter((j) => j.running);
  return ok(lines.join('\n'));
};

export const fg: Command = (args, ctx) => {
  const job = pickJob(ctx, args[0]);
  if (!job) return fail(`bash: fg: ${args[0] ?? 'current'}: no such job`);
  ctx.state.jobs = ctx.state.jobs.filter((j) => j !== job);
  const lines = [job.cmd];
  if (job.out) lines.push(job.out);
  if (job.running) lines.push("(Haqiqiy tizimda dastur endi oldingi planda ishlaydi — to'xtatish uchun Ctrl+C. Simulyatorda u shu yerda tugaydi.)");
  return ok(lines.join('\n'));
};

export const bg: Command = (args, ctx) => {
  const job = pickJob(ctx, args[0]);
  if (!job) return fail(`bash: bg: ${args[0] ?? 'current'}: no such job`);
  if (job.running) return fail(`bash: bg: job ${job.id} already in background`);
  return fail(`bash: bg: job has terminated\n[${job.id}]${mark(ctx, job.id)}  Done                    ${job.cmd}`);
};

/** kill %n (system.ts hands job specs here). */
export function killJob(ctx: CmdCtx, spec: string) {
  const job = pickJob(ctx, spec);
  if (!job) return fail(`bash: kill: ${spec}: no such job`);
  const sign = mark(ctx, job.id);
  ctx.state.jobs = ctx.state.jobs.filter((j) => j !== job);
  stopServer(ctx.state, job.pid);
  return ok(job.running ? `[${job.id}]${sign}  Terminated              ${job.cmd}` : '');
}

export const nohup: Command = (args, ctx) => {
  if (!args.length) return fail("nohup: missing operand\nTry 'nohup --help' for more information.", 125);
  const res = ctx.run(args, ctx.user);
  const text = [res.err, res.out].filter(Boolean).join('\n');
  // The output goes to nohup.out in the current directory, appended, so it survives a closed terminal.
  const problem = writeFile(ctx, 'nohup.out', text ? text + '\n' : '', true);
  if (problem) return fail(`nohup: failed to open 'nohup.out': ${problem.split(': ').pop()}`, 125);
  return { out: '', err: "nohup: ignoring input and appending output to 'nohup.out'", code: res.code };
};

export const sleep: Command = (args) => {
  const n = Number.parseFloat((args[0] ?? '').replace(/[smhd]$/, ''));
  if (!args.length || Number.isNaN(n)) return fail("sleep: missing operand\nTry 'sleep --help' for more information.");
  // A real sleep waits; here time does not pass (the learner would only wait), so it returns at once.
  return ok();
};

export const watch: Command = (args, ctx) => {
  let interval = 2;
  let i = 0;
  for (; i < args.length; i++) {
    const a = args[i]!;
    if (a === '-n') interval = Number(args[++i]);
    else if (/^-n\d/.test(a)) interval = Number(a.slice(2));
    else if (a === '-d' || a === '-t') continue;
    else break;
  }
  const cmd = args.slice(i);
  if (!cmd.length) return fail('Usage:\n watch [options] command');
  const res = cmd.length === 1 && cmd[0]!.includes(' ') ? ctx.run(['bash', '-c', cmd[0]!], ctx.user) : ctx.run(cmd, ctx.user);
  const when = new Date(nowMs(ctx)).toUTCString().replace(' GMT', '');
  const header = `Every ${interval.toFixed(1)}s: ${cmd.join(' ')}`;
  const right = `${ctx.state.host}: ${when}`;
  return ok([`${header}${' '.repeat(Math.max(2, 80 - header.length - right.length))}${right}`, '', [res.err, res.out].filter(Boolean).join('\n')].join('\n'));
};
