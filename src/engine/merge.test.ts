import { describe, expect, it } from 'vitest';
import { isEmptyData, mergeCard, mergeData, mergeLab, mergeSettings, mergeTopic, type SyncData, type SyncSettings } from './merge';

const settings = (patch: Partial<SyncSettings> = {}): SyncSettings => ({
  name: '',
  dailyMinutes: 60,
  daysPerWeek: 6,
  theme: 'dark',
  speciality: null,
  onboarded: false,
  startedAt: null,
  ...patch,
});

const empty = (patch: Partial<SyncData> = {}): SyncData => ({
  settings: settings(),
  topics: {},
  labs: {},
  ctf: {},
  days: {},
  cards: {},
  notes: {},
  exams: {},
  ...patch,
});

describe('mergeTopic', () => {
  it('keeps the furthest progress from both sides', () => {
    expect(mergeTopic({ lessonDone: true, quizBest: 0.6, goals: [0, 2] }, { quizBest: 0.9, quizTries: 3, goals: [1, 2] })).toEqual({
      lessonDone: true,
      quizBest: 0.9,
      quizTries: 3,
      goals: [0, 1, 2],
    });
  });

  it('does not invent fields neither side had', () => {
    expect(mergeTopic({ goals: [1] }, {})).toEqual({ goals: [1] });
  });
});

describe('mergeCard', () => {
  it('prefers the card reviewed more often', () => {
    const a = { box: 3, due: '2026-11-20', reps: 5, lapses: 0 };
    const b = { box: 1, due: '2026-11-30', reps: 2, lapses: 1 };
    expect(mergeCard(a, b)).toBe(a);
    expect(mergeCard(b, a)).toBe(a);
  });
});

describe('mergeSettings', () => {
  it('lets a finished onboarding win over a fresh device', () => {
    const cloud = settings({ onboarded: true, speciality: 'soc', dailyMinutes: 120, name: 'Ali' });
    expect(mergeSettings(settings(), cloud)).toMatchObject({ onboarded: true, speciality: 'soc', dailyMinutes: 120, name: 'Ali' });
  });

  it('keeps the earliest start date and fills a missing name', () => {
    const merged = mergeSettings(
      settings({ onboarded: true, startedAt: '2026-11-10' }),
      settings({ onboarded: true, startedAt: '2026-10-01', name: 'Ali' }),
    );
    expect(merged.startedAt).toBe('2026-10-01');
    expect(merged.name).toBe('Ali');
  });
});

describe('mergeLab', () => {
  const run = (step: number, at: string) => ({ step, journal: Array.from({ length: step }, (_, i) => `cmd${i}`), at });

  it('keeps the newer run, so a finished or restarted lab does not get an old run back', () => {
    const old = { done: false, runs: 0, run: run(10, '2026-11-26T10:00:00Z') };
    const finished = { done: true, runs: 1, run: run(0, '2026-11-27T09:00:00Z') };
    expect(mergeLab(old, finished)).toEqual({ done: true, runs: 1, run: finished.run });
    expect(mergeLab(finished, old)).toEqual({ done: true, runs: 1, run: finished.run });
  });

  it('takes the run from whichever side has one, and is idempotent', () => {
    const a = { done: false, runs: 0 };
    const b = { done: false, runs: 0, run: run(3, '2026-11-27T09:00:00Z') };
    expect(mergeLab(a, b).run).toEqual(b.run);
    expect(mergeLab(mergeLab(a, b), b)).toEqual(mergeLab(a, b));
  });
});

describe('plan ticks', () => {
  it('keep the newer change, so un-ticking on one device wins over an older tick', () => {
    const cloud = empty({ plan: { t1: { done: true, at: '2026-11-27T10:00:00Z' } } });
    const local = empty({ plan: { t1: { done: false, at: '2026-11-28T09:00:00Z' }, t2: { done: true, at: '2026-11-28T09:00:00Z' } } });
    const m = mergeData(cloud, local);
    expect(m.plan?.t1?.done).toBe(false);
    expect(m.plan?.t2?.done).toBe(true);
    expect(mergeData(m, local)).toEqual(m);
  });
});

describe('mergeData', () => {
  const cloud = empty({
    settings: settings({ onboarded: true }),
    topics: { a: { lessonDone: true } },
    days: { '2026-11-16': { seconds: 600, events: 2 } },
    notes: { a: { text: 'old', updatedAt: '2026-11-01T00:00:00Z' } },
    labs: { l1: { done: true, runs: 1 } },
  });
  const local = empty({
    topics: { b: { quizBest: 1 } },
    days: { '2026-11-16': { seconds: 300, events: 5 }, '2026-11-17': { seconds: 60, events: 1 } },
    notes: { a: { text: 'new', updatedAt: '2026-11-17T00:00:00Z' } },
    ctf: { c1: { solved: true, hints: 1 } },
  });

  it('combines both copies without losing anything', () => {
    const m = mergeData(cloud, local);
    expect(Object.keys(m.topics).sort()).toEqual(['a', 'b']);
    expect(m.days['2026-11-16']).toEqual({ seconds: 600, events: 5 });
    expect(m.days['2026-11-17']).toEqual({ seconds: 60, events: 1 });
    expect(m.notes.a?.text).toBe('new');
    expect(m.labs.l1?.done).toBe(true);
    expect(m.ctf.c1?.solved).toBe(true);
    expect(m.settings.onboarded).toBe(true);
  });

  it('is idempotent, so repeated syncs do not inflate numbers', () => {
    const once = mergeData(cloud, local);
    expect(mergeData(once, local)).toEqual(once);
    expect(mergeData(once, once)).toEqual(once);
  });
});

describe('isEmptyData', () => {
  it('recognises a fresh copy', () => {
    expect(isEmptyData(empty())).toBe(true);
    expect(isEmptyData(empty({ topics: { a: { lessonDone: true } } }))).toBe(false);
    expect(isEmptyData(empty({ settings: settings({ onboarded: true }) }))).toBe(false);
  });
});

describe('exam attempts', () => {
  it('keeps every attempt from both copies once, oldest first', () => {
    const attempt = (id: string, startedAt: number) => ({ id, exam: 'soc' as const, startedAt, finishedAt: startedAt + 1, questions: [], answers: {}, practicals: [], score: { theory: 0, practical: 0, total: 0, passed: false, topics: {}, correct: 0, asked: 0 } });
    const cloud = empty({ exams: { soc: [attempt('a', 1), attempt('b', 3)] } });
    const local = empty({ exams: { soc: [attempt('b', 3), attempt('c', 2)] } });
    const merged = mergeData(cloud, local);
    expect(merged.exams.soc!.map((a) => a.id)).toEqual(['a', 'c', 'b']);
    expect(mergeData(merged, local)).toEqual(merged);
    expect(isEmptyData(empty({ exams: { soc: [attempt('a', 1)] } }))).toBe(false);
  });
});
