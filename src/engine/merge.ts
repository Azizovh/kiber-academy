import type { CardState } from './srs';
import type { DayActivity } from './dates';
import type { ProgressMap, TopicProgress } from './progress';
import type { ExamAttempt } from '../store/exams';

/**
 * Merging two copies of the learner's data (this device and the cloud).
 *
 * Every rule is "keep the furthest progress", so merging is safe to repeat:
 * merge(a, merge(a, b)) equals merge(a, b), and the order of the two sides
 * only matters for settings. Nothing a learner achieved on either device is
 * lost. The price: a deletion on one device (a cleared note) can come back
 * from the other copy; a full reset is written to the cloud separately.
 */

export interface SyncSettings {
  name: string;
  dailyMinutes: number;
  daysPerWeek: number;
  theme: string;
  speciality: string | null;
  onboarded: boolean;
  startedAt: string | null;
}

/**
 * A lab in progress: how many tasks are solved and every line that changed the machine (shell commands, SIEM
 * searches, editor saves as "edit> {json}"). The simulator is deterministic, so replaying the journal rebuilds the
 * machine exactly. `at` decides between devices: a finished or restarted lab leaves an empty run with a newer `at`,
 * so an older half-done run from another device does not come back.
 */
export interface LabRun {
  step: number;
  journal: string[];
  at: string;
}

export interface LabRecord {
  done: boolean;
  runs: number;
  run?: LabRun;
}

/** The newer run wins; without `at` order (equal stamps) the further one. */
export function mergeLab(a: LabRecord, b: LabRecord): LabRecord {
  const run = !a.run ? b.run : !b.run ? a.run : a.run.at !== b.run.at ? (a.run.at > b.run.at ? a.run : b.run) : a.run.step >= b.run.step ? a.run : b.run;
  return { done: a.done || b.done, runs: Math.max(a.runs, b.runs), ...(run ? { run } : {}) };
}

/** A manual tick on a course-plan platform task; the newer change wins, so un-ticking travels too. */
export interface PlanTick {
  done: boolean;
  at: string;
}

export interface SyncData {
  settings: SyncSettings;
  topics: ProgressMap;
  labs: Record<string, LabRecord | undefined>;
  /** Course-plan platform tasks ticked by hand (optional: rows from before v1.24 have none). */
  plan?: Record<string, PlanTick | undefined>;
  ctf: Record<string, { solved: boolean; hints: number } | undefined>;
  days: Record<string, DayActivity>;
  cards: Record<string, CardState | undefined>;
  notes: Record<string, { text: string; updatedAt: string } | undefined>;
  /** Finished exam attempts per exam. */
  exams: Record<string, ExamAttempt[] | undefined>;
}

/** Attempts never change once finished, so both copies' attempts are kept, each once. */
export function mergeAttempts(a: ExamAttempt[], b: ExamAttempt[]): ExamAttempt[] {
  const byId = new Map<string, ExamAttempt>();
  for (const x of [...a, ...b]) byId.set(x.id, x);
  return [...byId.values()].sort((x, y) => x.startedAt - y.startedAt);
}

function mergeRecords<T>(a: Record<string, T | undefined>, b: Record<string, T | undefined>, pick: (x: T, y: T) => T) {
  const out: Record<string, T | undefined> = { ...a };
  for (const [key, value] of Object.entries(b)) {
    if (value === undefined) continue;
    const mine = out[key];
    out[key] = mine === undefined ? value : pick(mine, value);
  }
  return out;
}

export function mergeTopic(a: TopicProgress, b: TopicProgress): TopicProgress {
  const out: TopicProgress = {};
  if (a.lessonDone || b.lessonDone) out.lessonDone = true;
  if (a.quizBest !== undefined || b.quizBest !== undefined) out.quizBest = Math.max(a.quizBest ?? 0, b.quizBest ?? 0);
  if (a.quizTries !== undefined || b.quizTries !== undefined) out.quizTries = Math.max(a.quizTries ?? 0, b.quizTries ?? 0);
  if (a.goals || b.goals) out.goals = [...new Set([...(a.goals ?? []), ...(b.goals ?? [])])].sort((x, y) => x - y);
  return out;
}

/** The card that has been reviewed more is the one the learner actually used. */
export function mergeCard(a: CardState, b: CardState): CardState {
  if (a.reps !== b.reps) return a.reps > b.reps ? a : b;
  return a.due >= b.due ? a : b;
}

/**
 * Settings follow the copy that finished onboarding; when both did, `primary`
 * (the cloud) wins, so a new device adopts the learner's own pace and speciality.
 */
export function mergeSettings(primary: SyncSettings, secondary: SyncSettings): SyncSettings {
  if (!primary.onboarded && secondary.onboarded) return mergeSettings(secondary, primary);
  const startedAt =
    primary.startedAt && secondary.startedAt
      ? primary.startedAt < secondary.startedAt
        ? primary.startedAt
        : secondary.startedAt
      : primary.startedAt ?? secondary.startedAt;
  return {
    ...primary,
    name: primary.name || secondary.name,
    speciality: primary.speciality ?? secondary.speciality,
    startedAt,
  };
}

export function mergeData(cloud: SyncData, local: SyncData): SyncData {
  return {
    settings: mergeSettings(cloud.settings, local.settings),
    topics: mergeRecords(cloud.topics, local.topics, mergeTopic),
    labs: mergeRecords(cloud.labs, local.labs, mergeLab),
    ctf: mergeRecords(cloud.ctf, local.ctf, (a, b) => ({ solved: a.solved || b.solved, hints: Math.max(a.hints, b.hints) })),
    // Max, not sum: the same day may already be in both copies after an earlier merge.
    days: mergeRecords(cloud.days, local.days, (a, b) => ({
      seconds: Math.max(a.seconds, b.seconds),
      events: Math.max(a.events, b.events),
    })) as Record<string, DayActivity>,
    cards: mergeRecords(cloud.cards, local.cards, mergeCard),
    notes: mergeRecords(cloud.notes, local.notes, (a, b) => (a.updatedAt >= b.updatedAt ? a : b)),
    exams: mergeRecords(cloud.exams ?? {}, local.exams ?? {}, mergeAttempts),
    plan: mergeRecords(cloud.plan ?? {}, local.plan ?? {}, (a, b) => (a.at >= b.at ? a : b)),
  };
}

/** True when the copy holds nothing a learner did (a fresh install or a new account). */
export function isEmptyData(d: SyncData): boolean {
  return (
    !d.settings.onboarded &&
    [d.topics, d.labs, d.ctf, d.days, d.cards, d.notes, d.exams ?? {}, d.plan ?? {}].every((r) => Object.keys(r).length === 0)
  );
}
