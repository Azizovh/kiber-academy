/* Progress through the training centre's course plan: computed from what is done in the app plus manual ticks. */

import type { PlanLesson, PlanModule } from '../content/coursePlan';

export interface PlanChecks {
  topicDone: (id: string) => boolean;
  labDone: (id: string) => boolean;
  ctfDone: (id: string) => boolean;
  taskDone: (id: string) => boolean;
}

export interface PlanCount {
  done: number;
  total: number;
}

/** Every linked item counts once: app lessons, labs, CTF challenges and platform tasks. */
export function lessonCount(lesson: PlanLesson, c: PlanChecks): PlanCount {
  const items = [
    ...(lesson.topics ?? []).map((id) => c.topicDone(id)),
    ...(lesson.labs ?? []).map((id) => c.labDone(id)),
    ...(lesson.ctf ?? []).map((id) => c.ctfDone(id)),
    ...(lesson.tasks ?? []).map((t) => c.taskDone(t.id)),
  ];
  return { done: items.filter(Boolean).length, total: items.length };
}

export function moduleCount(module: PlanModule, c: PlanChecks): PlanCount & { lessonsDone: number; lessons: number } {
  const lessons = module.sections.flatMap((s) => s.lessons);
  const counts = lessons.map((l) => lessonCount(l, c));
  return {
    done: counts.reduce((n, x) => n + x.done, 0),
    total: counts.reduce((n, x) => n + x.total, 0),
    lessonsDone: counts.filter((x) => x.total > 0 && x.done === x.total).length,
    lessons: lessons.length,
  };
}
