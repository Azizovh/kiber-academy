/*
 * nano, vim/vi and less as commands. In the terminal (async, a screen attached) they open TerminalScreen and write
 * what the learner saved; in a pipe, a script check or a test they fall back: less prints like cat, the editors explain
 * themselves (and a lab's sample solution edits the file with an `edit>` line instead).
 */

import { canAccess, getNode, resolvePath, dirname } from './fs';
import { fail, ok, type AsyncCommand, type CmdCtx, type CmdResult } from './shell';
import { locate, readInput, trimEnd } from './commands';
import { writeFile } from './files';

export interface ScreenRequest {
  kind: 'nano' | 'vim' | 'less';
  /** As typed (shown in the title bar). */
  name: string;
  content: string;
  exists: boolean;
  /** The file cannot be written by this user: saving reports Permission denied. */
  readOnly: boolean;
}

const NO_SCREEN = (name: string) =>
  `${name}: bu yerda to'liq ekranli dastur ochilmaydi (quvur yoki skript ichida). Terminalda to'g'ridan-to'g'ri yozing: ${name} FAYL\n(Faylga matn qo'shishning boshqa yo'li: echo 'matn' >> FAYL)`;

function editor(kind: 'nano' | 'vim'): AsyncCommand {
  return (args, ctx) => {
    const files = args.filter((a) => !a.startsWith('-') && !a.startsWith('+'));
    const name = files[0];
    if (!ctx.allowAsync || ctx.piped || !ctx.state.requestScreen) return fail(NO_SCREEN(kind === 'vim' ? 'vim' : 'nano'));
    if (!name) return fail(`${kind}: fayl nomini bering: ${kind} FAYL`);
    const abs = resolvePath(ctx.state.cwd, name, ctx.state.home);
    const { node } = locate(ctx, name);
    if (node?.type === 'dir') return fail(`${kind === 'vim' ? '"' + name + '" is a directory' : `Error reading ${name}: Is a directory`}`);
    if (node && !canAccess(node, ctx.user, 'r')) return fail(kind === 'vim' ? `"${name}" [Permission Denied]` : `[ Error reading ${name}: Permission denied ]`);
    const parent = getNode(ctx.state.root, dirname(abs));
    const readOnly = node ? !canAccess(node, ctx.user, 'w') : !(parent?.type === 'dir' && canAccess(parent, ctx.user, 'w'));
    return ctx.state.requestScreen({ kind, name, content: node?.type === 'file' ? node.content : '', exists: !!node, readOnly }).then((saved) => {
      if (saved === null) return ok();
      const problem = writeFile(ctx, abs, saved, false);
      if (problem) return fail(`${kind}: ${problem}`);
      ctx.state.onFileSaved?.(abs, saved);
      return ok();
    });
  };
}

export const nano = editor('nano');
export const vim = editor('vim');

export const less: AsyncCommand = (args, ctx) => {
  const files = args.filter((a) => !a.startsWith('-'));
  const input = readInput('less', files, ctx);
  if ('err' in input) return fail(input.err);
  // Piped onwards, or no screen: behaves like cat, as less does when its output is not a terminal.
  if (!ctx.allowAsync || ctx.piped || !ctx.state.requestScreen) return ok(trimEnd(input.text));
  return ctx.state.requestScreen({ kind: 'less', name: files[0] ?? '(standart kirish)', content: input.text, exists: true, readOnly: true }).then(() => ok());
};

export type { CmdCtx };

/**
 * crontab -e: opens nano on the user's crontab and installs what was saved, with crontab's own checks. The installed
 * file is journalled (onFileSaved) so a restored lab run gets it back without an editor.
 */
export function crontabEdit(base: (args: string[], ctx: CmdCtx) => CmdResult): AsyncCommand {
  return (args, ctx) => {
    if (!args.includes('-e') || !ctx.allowAsync || ctx.piped || !ctx.state.requestScreen) return base(args, ctx);
    const ui = args.indexOf('-u');
    const user = ui >= 0 ? args[ui + 1]! : ctx.user;
    if (user !== ctx.user && ctx.user !== 'root') return fail('crontab: must be privileged to use -u');
    const spool = `/var/spool/cron/crontabs/${user}`;
    const current = getNode(ctx.state.root, spool);
    const content = current?.type === 'file' ? current.content : '# m h  dom mon dow   command\n';
    return ctx.state.requestScreen({ kind: 'nano', name: '/tmp/crontab.Kx3a9Q/crontab', content, exists: true, readOnly: false }).then((saved) => {
      if (saved === null || saved === content) return { out: '', err: 'crontab: no changes made to crontab', code: 0 };
      const tmpDir = getNode(ctx.state.root, '/tmp')?.type === 'dir' ? '/tmp' : ctx.state.home;
      const tmp = `${tmpDir}/.crontab-edit`;
      const problem = writeFile({ ...ctx, user: 'root' }, tmp, saved, false);
      if (problem) return fail(`crontab: ${problem}`);
      const res = base(ui >= 0 ? ['-u', user, tmp] : [tmp], ctx);
      const dir = getNode(ctx.state.root, tmpDir);
      if (dir?.type === 'dir') delete dir.children['.crontab-edit'];
      if (res.code !== 0) return { ...res, err: (res.err ?? res.out).replace(/"[^"]*\.crontab-edit"/, '"/tmp/crontab.Kx3a9Q/crontab"') };
      ctx.state.onFileSaved?.(spool, saved);
      return { out: '', err: 'crontab: installing new crontab', code: 0 };
    });
  };
}
