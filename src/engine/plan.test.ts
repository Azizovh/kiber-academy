import { describe, expect, it } from 'vitest';
import { lessonCount, moduleCount, type PlanChecks } from './plan';
import type { PlanModule } from '../content/coursePlan';

const lesson = { id: 'l1', title: 'L', terms: ['a'], topics: ['t1', 't2'], labs: ['lab1'], tasks: [{ id: 'l1:x', platform: 'TryHackMe' as const, name: 'X', url: 'https://example.com' }] };
const checks = (done: string[]): PlanChecks => {
  const has = (id: string) => done.includes(id);
  return { topicDone: has, labDone: has, ctfDone: has, taskDone: has };
};

describe('course plan progress', () => {
  it('counts app items and ticked tasks once each', () => {
    expect(lessonCount(lesson, checks([]))).toEqual({ done: 0, total: 4 });
    expect(lessonCount(lesson, checks(['t1', 'lab1', 'l1:x']))).toEqual({ done: 3, total: 4 });
  });

  it('counts a module lesson as done only when all its items are', () => {
    const module: PlanModule = { id: 'm', title: 'M', goal: 'g', sections: [{ id: 's', title: 'S', lessons: [lesson, { ...lesson, id: 'l2', tasks: [] }] }] };
    const c = moduleCount(module, checks(['t1', 't2', 'lab1']));
    expect(c.lessonsDone).toBe(1);
    expect(c.lessons).toBe(2);
    expect(c.total).toBe(7);
  });
});
