import type { CmdCtx } from '../../engine/terminal/shell';
import { runJs } from '../../engine/terminal/nodeCmd';
import type { LabCheckCtx } from '../types';

/*
 * Hidden tests for JavaScript tasks (the node twin of pyCases): the learner's file exports functions with
 * module.exports; each case calls one with arguments and compares the JSON of the result with the expected value,
 * which the lab computes from its own data.
 */

const ranNode = (c: LabCheckCtx, file: string) => c.lines.some((l) => /^node\s/.test(l) && l.includes(file.split('/').pop()!));

interface Outcome {
  ok: boolean;
  call: string;
  exp: string;
  got: string;
}

async function results(c: LabCheckCtx, file: string, fn: string, cases: [unknown[], unknown][]): Promise<Outcome[] | string> {
  const harness = `const m = require(${JSON.stringify(file)});\nconst out = [];\nfor (const a of ${JSON.stringify(cases.map(([a]) => a))}) {\n  try { out.push({ v: typeof m.${fn} === 'function' ? await m.${fn}(...a) : '__nofn' }); } catch (e) { out.push({ e: String(e) }); }\n}\nconsole.log(JSON.stringify(out));`;
  const ctx = { state: c.state, user: c.state.user, stdin: null, allowAsync: true } as unknown as CmdCtx;
  const res = await runJs({ ctx, file: `${c.state.cwd}/[test]`, source: harness, argv: [] });
  if (res.code !== 0) return (res.err ?? '').split('\n').find((l) => /Error/.test(l)) ?? 'fayl ishga tushmadi';
  let got: ({ v: unknown } | { e: string })[];
  try {
    got = JSON.parse(res.out.split('\n').pop()!);
  } catch {
    return "test natijasini o'qib bo'lmadi";
  }
  return cases.map(([args, exp], i) => {
    const r = got[i]!;
    const call = `${fn}(${args.map((a) => JSON.stringify(a)).join(', ')})`;
    if ('e' in r) return { ok: false, call, exp: JSON.stringify(exp), got: r.e };
    if (r.v === '__nofn') return { ok: false, call, exp: JSON.stringify(exp), got: `${fn} eksport qilinmagan (module.exports = { ${fn} })` };
    return { ok: JSON.stringify(r.v) === JSON.stringify(exp), call, exp: JSON.stringify(exp), got: JSON.stringify(r.v) };
  });
}

export function jsCases(file: string, fn: string, cases: [unknown[], unknown][]) {
  return {
    check: async (c: LabCheckCtx) => {
      if (!ranNode(c, file)) return false;
      const r = await results(c, file, fn, cases);
      return typeof r !== 'string' && r.every((x) => x.ok);
    },
    feedback: async (c: LabCheckCtx) => {
      if (!ranNode(c, file)) return null;
      const r = await results(c, file, fn, cases);
      if (typeof r === 'string') return `✗ Yashirin test: ${r}`;
      const bad = r.find((x) => !x.ok);
      if (!bad) return null;
      return `✗ Yashirin testlar: ${r.filter((x) => x.ok).length}/${r.length} o'tdi. Birinchi xato: ${bad.call}\n  kutilgan: ${bad.exp}\n  sizniki:  ${bad.got}`;
    },
  };
}
