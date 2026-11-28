import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, CheckCircle2, ChevronDown, ChevronRight, Circle, ExternalLink, Flag, Hourglass, Info, SquareTerminal, Star } from 'lucide-react';
import { Bar, pct } from '../components/ui';
import { COURSE_PLAN, PLAN_INTRO, type PlanLesson, type PlanModule } from '../content/coursePlan';
import { getTopicRef } from '../content/curriculum';
import { getLab } from '../content/labs';
import { CTF } from '../content/ctf';
import { lessonInfo } from '../content/lessons';
import { topicStatus } from '../engine/progress';
import { lessonCount, moduleCount, type PlanChecks } from '../engine/plan';
import { useProgress } from '../store/progress';

const ctfById = new Map(CTF.map((c) => [c.id, c]));

function useChecks(): PlanChecks {
  const topics = useProgress((s) => s.topics);
  const labs = useProgress((s) => s.labs);
  const ctf = useProgress((s) => s.ctf);
  const plan = useProgress((s) => s.plan);
  return useMemo(
    () => ({
      topicDone: (id) => {
        const ref = getTopicRef(id);
        return !!ref && topicStatus(ref.topic, topics[id], lessonInfo(id)) === 'done';
      },
      labDone: (id) => labs[id]?.done ?? false,
      ctfDone: (id) => ctf[id]?.solved ?? false,
      taskDone: (id) => plan[id]?.done ?? false,
    }),
    [topics, labs, ctf, plan],
  );
}

function Mark({ done }: { done: boolean }) {
  return done ? <CheckCircle2 aria-label="bajarilgan" className="plan-ok" /> : <Circle aria-label="bajarilmagan" className="plan-todo" />;
}

function LessonRow({ lesson, checks }: { lesson: PlanLesson; checks: PlanChecks }) {
  const [open, setOpen] = useState(false);
  const toggle = useProgress((s) => s.togglePlanTask);
  const count = lessonCount(lesson, checks);
  const complete = count.total > 0 && count.done === count.total;
  return (
    <li className={`plan-lesson ${complete ? 'complete' : ''}`}>
      <button className="plan-lesson-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
        <span className="plan-lesson-title">{lesson.title}</span>
        <span className={`chip ${complete ? 'ok' : ''}`}>
          {count.done}/{count.total}
        </span>
      </button>
      {open && (
        <div className="plan-lesson-body">
          <div className="plan-terms" aria-label="Mavzular va atamalar">
            {lesson.terms.map((t) => (
              <span key={t} className="plan-term">
                {t}
              </span>
            ))}
          </div>

          {(lesson.topics?.length || lesson.labs?.length || lesson.ctf?.length) && (
            <div className="plan-block">
              <h4 className="plan-block-title">KiberAkademiya'da</h4>
              <ul className="plan-links">
                {lesson.topics?.map((id) => {
                  const ref = getTopicRef(id)!;
                  return (
                    <li key={id}>
                      <Mark done={checks.topicDone(id)} />
                      <BookOpen aria-hidden className="plan-kind" />
                      <Link to={`/mavzu/${id}`}>{ref.topic.title}</Link>
                      <span className="small faint">dars</span>
                    </li>
                  );
                })}
                {lesson.labs?.map((id) => (
                  <li key={id}>
                    <Mark done={checks.labDone(id)} />
                    <SquareTerminal aria-hidden className="plan-kind" />
                    <Link to={`/lab/${id}`}>{getLab(id)!.title}</Link>
                    <span className="small faint">lab</span>
                  </li>
                ))}
                {lesson.ctf?.map((id) => (
                  <li key={id}>
                    <Mark done={checks.ctfDone(id)} />
                    <Flag aria-hidden className="plan-kind" />
                    <Link to={`/ctf/${id}`}>{ctfById.get(id)!.title}</Link>
                    <span className="small faint">CTF</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {lesson.tasks?.length ? (
            <div className="plan-block">
              <h4 className="plan-block-title">Platformalarda (bajarganingizni o'zingiz belgilang)</h4>
              <ul className="plan-links">
                {lesson.tasks.map((t) => (
                  <li key={t.id}>
                    <label className="plan-check">
                      <input type="checkbox" checked={checks.taskDone(t.id)} onChange={() => toggle(t.id)} />
                      <span className="sr-only">Bajarildi: {t.name}</span>
                    </label>
                    {t.star ? <Star aria-label="asosiy topshiriq" className="plan-star" /> : <span className="plan-kind" aria-hidden />}
                    <a href={t.url} target="_blank" rel="noreferrer">
                      {t.name} <ExternalLink aria-hidden className="plan-ext" />
                    </a>
                    <span className="chip">{t.platform}</span>
                    {t.note && <span className="small faint plan-note">{t.note}</span>}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {lesson.soon && (
            <p className="small plan-soon">
              <Hourglass aria-hidden /> {lesson.soon}
            </p>
          )}
        </div>
      )}
    </li>
  );
}

function ModuleCard({ module, checks }: { module: PlanModule; checks: PlanChecks }) {
  const [open, setOpen] = useState(false);
  const c = moduleCount(module, checks);
  return (
    <section className="card pad plan-module">
      <button className="plan-module-head" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <ChevronDown aria-hidden /> : <ChevronRight aria-hidden />}
        <span className="plan-module-title">{module.title}</span>
        <span className="small faint">
          {c.lessonsDone}/{c.lessons} dars · {pct(c.total ? c.done / c.total : 0)}
        </span>
      </button>
      <Bar value={c.total ? c.done / c.total : 0} />
      <p className="small muted plan-goal">{module.goal}</p>
      {open && (
        <>
          {module.weeks && <p className="small faint">Davomiylik: {module.weeks}</p>}
          {module.assessment && (
            <p className="small plan-assess">
              <b>Baholash:</b> {module.assessment}
            </p>
          )}
          {module.sections.map((s) => (
            <div key={s.id} className="plan-section">
              <h3 className="plan-section-title">{s.title}</h3>
              {s.goal && <p className="small faint">{s.goal}</p>}
              <ol className="plan-lessons">
                {s.lessons.map((l) => (
                  <LessonRow key={l.id} lesson={l} checks={checks} />
                ))}
              </ol>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

export function PlanPage() {
  const checks = useChecks();
  const totals = COURSE_PLAN.map((m) => moduleCount(m, checks));
  const done = totals.reduce((n, t) => n + t.done, 0);
  const total = totals.reduce((n, t) => n + t.total, 0);
  const lessons = totals.reduce((n, t) => n + t.lessons, 0);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1 className="page-title">Kurs rejasi</h1>
          <p className="page-sub">
            O'quv markazining "Cybersecurity plan" rejasi to'liq: {COURSE_PLAN.length} ta modul, {lessons} ta dars. Har darsda uning barcha
            mavzulari, ilovadagi mos dars, lab va CTF (avtomatik belgilanadi) hamda rejadagi platforma topshiriqlari (★ — asosiylari).
          </p>
        </div>
      </header>

      <div className="card pad plan-total">
        <div className="row between">
          <b>Umumiy bajarilish</b>
          <span className="small faint">
            {done}/{total} · {pct(total ? done / total : 0)}
          </span>
        </div>
        <Bar value={total ? done / total : 0} />
      </div>

      <details className="card pad plan-intro">
        <summary>
          <Info aria-hidden /> Kurs haqida, format va vositalar
        </summary>
        <p>{PLAN_INTRO.about}</p>
        <h3 className="plan-section-title">Format</h3>
        <ul>
          {PLAN_INTRO.format.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <h3 className="plan-section-title">Kurs oxirida o'quvchi</h3>
        <ul>
          {PLAN_INTRO.outcomes.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
        <p className="small">{PLAN_INTRO.environment}</p>
        <h3 className="plan-section-title">Amaliyot platformalari</h3>
        <div className="table-wrap">
          <table className="plan-table">
            <thead>
              <tr>
                <th>Platforma</th>
                <th>Nima uchun</th>
                <th>Modul</th>
              </tr>
            </thead>
            <tbody>
              {PLAN_INTRO.platforms.map(([p, why, m]) => (
                <tr key={p}>
                  <td>{p}</td>
                  <td>{why}</td>
                  <td>{m}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3 className="plan-section-title">Vositalar</h3>
        <ul>
          {PLAN_INTRO.tools.map(([k, v]) => (
            <li key={k}>
              <b>{k}:</b> {v}
            </li>
          ))}
        </ul>
        <p className="small">{PLAN_INTRO.rule}</p>
      </details>

      <div className="stack" style={{ gap: 16 }}>
        {COURSE_PLAN.map((m) => (
          <ModuleCard key={m.id} module={m} checks={checks} />
        ))}
      </div>
    </div>
  );
}
