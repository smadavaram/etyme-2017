'use client'
import { useState } from 'react'
import type { Track } from '@/lib/training/courses/types'
import { evaluateTryIt, checkExercise, type TryResult } from '@/lib/training/courses/try-it'
import type { LessonVideoView } from '@/lib/training/video'
import { percentDone, lessonDone, lessonsDone, partsOf, DONE_RULE, type LessonPart } from '@/lib/training/learn-progress'
import { useProgress } from './use-progress'
import { lessonSignInHref } from '@/lib/one-login'
import { useSubmissions } from './use-submissions'
import { ProjectForm } from './project-form'
import { trackFinished, projectPassed, PASS_MARK } from '@/lib/training/grading'
import { JoinPanel } from './join-panel'
import { VideoSlot } from './video-slot'
import { CredentialPanel } from './credential-panel'
import { ReviewPanel } from './review-panel'
import { stepsOf, recapOf, termsBuiltIn, exampleView, recapKey, type Step } from '@/lib/training/courses/structure'
import { VISUALS } from '@/lib/training/courses/visuals'
import { HIGHER_LEVELS_HEADING, HIGHER_GOOD_AT } from '@/lib/training/courses/outcomes'
import { Flowchart } from './flowchart'
import { StartHere } from './start-here'
import { START_HERE, AI_TIMELINE } from '@/lib/training/courses/start-here'
import { sidebarOf, choiceState, CHOICE_MARK, RUN_LABEL, TRY_IT_WAITING, TRY_CHECKS, drawingLines, lookOf, chapterDone, finishesChapter, chapterDoneSays, projectBrief, chapterLabel, lessonNumber, PROJECT_HONEST, type RunState } from '@/lib/training/courses/lesson-ui'
import type { LearnProgress } from '@/lib/training/learn-progress'

type Props = { tenant: string; firm: string; version: string; track: Track; lessonKey: string; video?: LessonVideoView | null }

/** One page per screen (a lesson, a chapter recap, a level project, a level wrap-up or the track's end), with its track's chapters beside it (a drawer on a phone). */
/** The slim bar a signed-out learner reads on a free course. */
export const NOT_SAVED = { line: "You're not signed in, so your progress isn't saved.", link: 'Sign in to keep it.' } as const

export function LessonShell({ tenant, firm, version, track, lessonKey, video = null }: Props) {
  const flat = track.levels.flatMap((lv) => lv.chapters.flatMap((ch) => ch.lessons.map((l) => ({ l, level: lv.title, chapter: ch.title }))))
  const keys = flat.map((f) => f.l.key)
  const steps = stepsOf(track)
  const si = steps.findIndex((s) => s.key === lessonKey)
  const step = steps[si]
  const cur = flat[keys.indexOf(lessonKey)]
  const { progress, signedIn, ready, pass, finish, kept, offer, keep, drop } = useProgress(tenant, track.key, keys)
  const submissions = useSubmissions(tenant, track.key)
  // A project counts once a person confirmed a passing grade (decision 168); an agent's draft never does.
  const passed = new Set(submissions.subs.filter((x) => projectPassed(x)).map((x) => x.projectKey))
  const pct = percentDone(progress, keys)
  const prev = si > 0 ? steps[si - 1].key : null
  const next = si < steps.length - 1 ? steps[si + 1].key : null
  const href = (k: string) => `/learn/${tenant}/${track.key}/${k}`
  const complete = trackFinished(track, progress, passed)
  const [drawer, setDrawer] = useState(false)
  // The chapter a right answer just finished (item 13): said once, calmly, on the lesson that finished it.
  const [finished, setFinished] = useState<string | null>(null)
  const chapters = track.levels.flatMap((lv) => lv.chapters)
  // One half passed, or the lesson marked done: the chapter moment fires only when the lesson itself just became done (item 14).
  const onMove = (key: string, part: LessonPart | 'mark') => {
    const ch = chapters.find((c) => c.lessons.some((l) => l.key === key))
    const after = part === 'mark' ? finish(key) : pass(key, part)
    if (ch && lessonDone(after, key) && !lessonDone(progress, key) && finishesChapter(progress.done, key, ch)) setFinished(ch.key)
  }
  const moment = (() => {
    const i = chapters.findIndex((c) => c.key === finished)
    return i < 0 ? null : { says: chapterDoneSays(i + 1, chapters[i]), recap: href(recapKey(chapters[i])) }
  })()

  const Nav = ({ pos }: { pos: string }) => (
    <div className="flex justify-between my-4" data-pos={pos}>
      {prev ? <a className="underline" href={href(prev)}>Previous</a> : <span />}
      {next ? <a className="underline" href={href(next)}>Next</a> : <span />}
    </div>
  )

  const side = <Sidebar track={track} lessonKey={lessonKey} pct={pct} version={version} progress={progress} complete={complete} href={href} passed={passed} />

  return (
    <div className="learn-lesson grid md:grid-cols-[240px_minmax(0,1fr)] lg:grid-cols-[260px_minmax(0,1fr)] gap-x-10 gap-y-4" data-look={lookOf(track)}>
      {/* On a phone: one row under the site header, the Chapters drawer and the bar together (item 0), so no empty band sits above the lesson. */}
      <div className="learn-phone-bar md:hidden">
        <button type="button" className="learn-toggle" aria-expanded={drawer} aria-controls="learn-side" onClick={() => setDrawer(!drawer)}>
          <span aria-hidden="true">{drawer ? '▾' : '▸'}</span> Chapters
        </button>
        <div className="learn-bar flex-1" role="progressbar" aria-label="Progress" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
        <span className="text-sm tabular-nums text-etyme-muted">{pct}%</span>
      </div>
      <aside className="text-sm min-w-0">
        <nav id="learn-side" aria-label="Chapters" className={drawer ? 'block pb-4' : 'hidden md:block'}>{side}</nav>
      </aside>
      <article className="min-w-0">
        {/* A free course is open signed out; nothing is saved until she signs in (Sharath, 2026-12-07). */}
        {ready && !signedIn && <p className="learn-prose mb-3 text-etyme-muted" role="status" data-not-saved="">{NOT_SAVED.line} <a className="underline font-semibold" href={lessonSignInHref(tenant, href(lessonKey))}>{NOT_SAVED.link}</a></p>}
        {offer !== null && (
          <div className="learn-prose mb-3" role="status" data-keep-offer="">
            <p>Keep the {offer} {offer === 1 ? 'lesson' : 'lessons'} you just did?</p>
            <p className="flex gap-3"><button type="button" className="underline font-semibold" onClick={keep} data-keep-yes="">Keep them</button><button type="button" className="underline" onClick={drop} data-keep-no="">No, thanks</button></p>
          </div>
        )}
        {kept !== null && <p className="learn-ok learn-prose mb-3" role="status" data-kept="">We kept {kept} {kept === 1 ? 'lesson' : 'lessons'} you finished before you signed in. They are on your record now.</p>}
        {cur && step?.kind === 'lesson' && <Lesson key={cur.l.key} video={video} lesson={cur.l} label={positionOf(track, step)} Nav={Nav} onMove={(part) => onMove(cur.l.key, part)} done={lessonDone(progress, cur.l.key)} parts={partsOf(progress, cur.l.key)} moment={moment} workbook={track.key === 'founder' ? '/dashboard/founder' : null} bar={barOf(track, step, progress, prev && href(prev), next && href(next))} start={cur.l.key === keys[0] && track.key !== 'founder' ? <StartHere view={START_HERE[track.key]} projects={track.levels.map((lv) => ({ level: lv.title, title: lv.project.title }))} timeline={AI_TIMELINE} /> : null} />}
        {step && step.kind !== 'lesson' && <StepPage step={step} track={track} progress={progress} complete={complete} href={href} Nav={Nav} tenant={tenant} firm={firm} signedIn={signedIn} passed={passed} submissions={submissions} />}
      </article>
    </div>
  )
}

/** The bar at the foot of a lesson (Sharath, 2026-12-07): Previous, the chapter's lessons as dots, and Next, which turns to the filled button once the lesson is done. */
type LessonBarView = { prev: string | null; next: string | null; dots: boolean[]; at: number; where: string }

function LessonBar({ bar, done }: { bar: LessonBarView; done: boolean }) {
  return (
    <nav className="learn-lessonbar" aria-label="Lessons" data-lesson-bar="">
      {bar.prev ? <a href={bar.prev} aria-label="Previous lesson"><span aria-hidden="true">←</span> <span className="learn-bar-word">Previous</span></a> : <span />}
      <div className="learn-lessonbar-mid">
        <div className="learn-dots" aria-hidden="true">{bar.dots.map((d, n) => <i key={n} className={n === bar.at ? 'is-here' : d ? 'is-done' : ''} />)}</div>
        <small>{bar.where}</small>
      </div>
      {bar.next ? <a href={bar.next} aria-label="Next lesson" className={`learn-next${done ? ' is-go' : ''}`}><span className="learn-bar-word">{done ? 'Next lesson' : 'Next'}</span> <span aria-hidden="true">→</span></a> : <span />}
    </nav>
  )
}

const TICK = <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" fill="none" stroke="currentColor" strokeWidth="2.4" /></svg>

function Lesson({ lesson: l, label, Nav, onMove, done, parts, video, moment, bar, start, workbook }: { start: JSX.Element | null; workbook?: string | null; video: LessonVideoView | null; lesson: Track['levels'][0]['chapters'][0]['lessons'][0]; label: string; Nav: (p: { pos: string }) => JSX.Element; onMove: (part: LessonPart | 'mark') => void; done: boolean; parts: LessonPart[]; moment: { says: string; recap: string } | null; bar: LessonBarView }) {
  const [input, setInput] = useState(l.tryIt.starter)
  const [result, setResult] = useState<TryResult | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [run, setRun] = useState<RunState>('idle')
  const ex = picked == null ? null : checkExercise(l, picked)
  const tried = done || parts.includes('try')
  const answered = done || parts.includes('exercise')
  return (
    <div>
      {start}
      <p className="text-sm text-etyme-muted">{label}</p>
      <Nav pos="top" />
      <h1 className="text-2xl mb-2 font-serif">{l.title}</h1>
      {l.introduces.length > 0 && <p className="learn-chips" data-new-words="">{l.introduces.map((w) => <span key={w} className="learn-chip">New word: {w}</span>)}</p>}
      {VISUALS[l.key] && <Flowchart chart={VISUALS[l.key]} />}
      <h2 className="learn-h2"><span className="learn-num" aria-hidden="true">1</span>Read</h2>
      <p className="learn-prose mt-3">{l.intro}</p>
      {workbook && <p className="learn-prose mt-2" data-workbook-link><a className="underline" href={workbook}>Open your workbook</a>: this chapter&rsquo;s work is written there.</p>}
      <VideoSlot video={video} />
      <h2 className="learn-h2"><span className="learn-num" aria-hidden="true">2</span>Example</h2>
      <Example example={l.example} />
      <section className="learn-turn" aria-labelledby={`turn-${l.key}`} data-your-turn="">
        <div className="learn-turn-head"><h2 id={`turn-${l.key}`}>Your turn</h2><span data-turn-count="">{(tried ? 1 : 0) + (answered ? 1 : 0)} of 2 done</span></div>
        <div className="learn-task" data-task-done={tried ? 'yes' : 'no'}>
          <span className="learn-tick">{tried && TICK}</span>
          <div className="min-w-0">
            <h3 className="font-semibold mb-1">Try it yourself</h3>
            <div className="learn-try">
              <p className="mb-2">{l.tryIt.prompt}</p>
              <textarea aria-label="Your text" value={input} onChange={(e) => { setInput(e.target.value); if (run === 'done') setRun('idle') }} />
              <button type="button" className="learn-run mt-2" data-run={run} aria-busy={run === 'busy'} disabled={run === 'busy'}
                onClick={() => { setRun('busy'); setResult(null); window.setTimeout(() => { const r = evaluateTryIt(l, input); setResult(r); setRun('done'); if (r.passed && !done) onMove('try') }, 250) }}>
                <span aria-hidden="true">{RUN_LABEL[run].icon}</span> {RUN_LABEL[run].word}
              </button>
              <div className="learn-out mt-3" aria-live="polite" data-has-result={result ? 'yes' : 'no'}>
                {result ? (
                  <div className="learn-fade">
                    <p className={`font-semibold ${result.passed ? 'learn-said-yes' : 'learn-said-no'}`}>{result.output}</p>
                    <p className="mt-2 text-sm text-etyme-muted">{TRY_CHECKS}</p>
                    <ul className="mt-1 space-y-1">{result.lines.map((ln) => <li key={ln.text} className={ln.ok ? 'learn-ok' : 'learn-no'}><span aria-hidden="true">{ln.ok ? '✓ ' : '✗ '}</span><span className="sr-only">{ln.ok ? 'Done: ' : 'Missing: '}</span>{ln.text}{ln.mine && <span className="block text-etyme-ink" data-mine>{ln.mine}</span>}</li>)}</ul>
                  </div>
                ) : <p className="text-etyme-muted">{run === 'busy' ? 'Checking your text.' : TRY_IT_WAITING}</p>}
              </div>
            </div>
          </div>
        </div>
        <div className="learn-task" data-task-done={answered ? 'yes' : 'no'}>
          <span className="learn-tick">{answered && TICK}</span>
          <div className="min-w-0">
            <h3 className="font-semibold mb-1">Exercise</h3>
            <p id={`q-${l.key}`}>{l.exercise.question}</p>
            <div role="group" aria-labelledby={`q-${l.key}`}>
              {l.exercise.choices.map((c, n) => {
                const st = choiceState(picked, n, ex ? ex.right : null)
                return (
                  <button type="button" key={c} className="learn-choice" data-state={st} aria-pressed={picked === n}
                    onClick={() => { setPicked(n); if (checkExercise(l, n).right && !done) onMove('exercise') }}>
                    <span aria-hidden="true" className="learn-choice-icon">{CHOICE_MARK[st].icon}</span>
                    <span>{c}</span>
                    {st !== 'idle' && <span className="sr-only"> ({CHOICE_MARK[st].word})</span>}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 min-h-[44px]" aria-live="polite">
              {ex && <p className={`learn-fade ${ex.right ? 'learn-ok' : 'learn-no'}`}><span aria-hidden="true">{ex.right ? '✓ ' : '✗ '}</span>{ex.says}</p>}
            </div>
          </div>
        </div>
        <div className="learn-done-rule" data-lesson-done={done ? 'yes' : 'no'}>
          {done
            ? <p className="learn-ok"><span aria-hidden="true">✓ </span>Lesson done.</p>
            : <>
                <p className="text-etyme-muted">{DONE_RULE}</p>
                <ul className="mt-1 tabular-nums">
                  <li data-part="try">{parts.includes('try') ? '✓' : '○'} Try it yourself: {parts.includes('try') ? 'passed' : 'not passed yet'}</li>
                  <li data-part="exercise">{parts.includes('exercise') ? '✓' : '○'} Exercise: {parts.includes('exercise') ? 'answered right' : 'not answered right yet'}</li>
                </ul>
                <button type="button" className="underline mt-1" data-mark-done onClick={() => onMove('mark')}>Mark this lesson done</button>
              </>}
        </div>
      </section>
      {moment && (
        <div className="learn-moment learn-fade" role="status" data-chapter-done="">
          <span aria-hidden="true" className="learn-moment-mark">✓</span>
          <div><p className="font-semibold">{moment.says}</p><p className="mt-1"><a className="underline" href={moment.recap}>Read the chapter recap</a></p></div>
        </div>
      )}
      <LessonBar bar={bar} done={done} />
    </div>
  )
}

/** An example read top to bottom: two columns become a table; a drawing reflows line by line, each line keeping its indent, wrapping between words. */
function Example({ example }: { example: { text: string; mono?: boolean } }) {
  const v = exampleView(example)
  if (v.kind === 'text') return <div className="learn-example" data-example-box><p>{v.text}</p></div>
  if (v.kind === 'drawing') return <div className="learn-example" data-example-box><div className="learn-mono learn-drawing" role="group" aria-label="Example">{drawingLines(v.text).map((ln, n) => ln.text ? <div key={n} className="learn-line" style={{ paddingLeft: `${ln.indent}ch` }}>{ln.text}</div> : <div key={n} className="learn-gap" />)}</div></div>
  return (
    <div className="learn-example" data-example-box>
      <table className="learn-pairs" data-example-table>
        <thead><tr><th>{v.head[0]}</th><th>{v.head[1]}</th></tr></thead>
        <tbody>{v.rows.map(([a, b], n) => <tr key={n}><td>{a}</td><td>{b}</td></tr>)}</tbody>
      </table>
    </div>
  )
}

type StepProps = { step: Exclude<Step, { kind: 'lesson' }>; track: Track; progress: LearnProgress; complete: boolean; href: (k: string) => string; Nav: (p: { pos: string }) => JSX.Element; tenant: string; firm: string; signedIn: boolean; passed: ReadonlySet<string>; submissions: ReturnType<typeof useSubmissions> }

/** A chapter recap, a level project, a level wrap-up or the track's completion page. */
function StepPage({ step, track, progress, complete, href, Nav, tenant, firm, signedIn, passed, submissions }: StepProps) {
  if (step.kind === 'recap') return (
    <div data-step="recap">
      <p className="text-sm text-etyme-muted">{step.level.title} · {step.chapter.title}</p>
      <Nav pos="top" />
      <h1 className="text-2xl mb-2 font-serif">Chapter recap: {step.chapter.title}</h1>
      {chapterDone(progress.done, step.chapter) && <p className="learn-ok mb-3 learn-prose" data-chapter-done=""><span aria-hidden="true">✓ </span>Chapter done. You finished every lesson in it.</p>}
      <ul className="space-y-2 learn-prose">{recapOf(step.chapter).map((r) => <li key={r.title}><strong>{r.title}.</strong> {r.point}</li>)}</ul>
      <Nav pos="bottom" />
    </div>
  )
  if (step.kind === 'project') {
    const lv = step.level
    const b = projectBrief(track, lv)
    return (
      <div data-step="project">
        <p className="text-sm text-etyme-muted">{lv.title} · Project</p>
        <Nav pos="top" />
        <h1 className="text-2xl mb-2 font-serif">Project: {b.title}</h1>
        <p className="learn-prose text-etyme-muted" data-project="place">{b.place}</p>
        <h2 className="text-lg font-semibold mt-6 mb-2">What you build</h2>
        <p className="learn-prose" data-project="builds">{b.builds}</p>
        <h2 className="text-lg font-semibold mt-6 mb-2">Steps</h2>
        <p className="learn-prose mb-2" data-project="honest">{signedIn ? PROJECT_HONEST.signedIn : PROJECT_HONEST.visitor}</p>
        {/* Signed out, the steps still show; submitting needs sign-in (Sharath, 2026-12-07), and the link returns here. */}
        {!signedIn && <p className="learn-prose" data-project="sign-in"><a className="underline font-semibold" href={lessonSignInHref(tenant, href(step.key))}>Sign in to submit your project</a></p>}
        {submissions.loaded || !signedIn
          ? <ProjectForm key={submissions.of(lv.project.key)?.status ?? 'none'} tenant={tenant} track={track} level={lv} done={progress.done} sub={submissions.of(lv.project.key)} onSaved={submissions.reload} />
          : <p className="text-etyme-muted">Loading your project…</p>}
        <h2 className="text-lg font-semibold mt-6 mb-2">What done looks like</h2>
        <p className="learn-prose" data-project="done">{b.done}</p>
        <p className="mt-6" data-project="next"><a className="underline font-semibold" href={href(b.next.key)}>{b.next.label}</a></p>
        <Nav pos="bottom" />
      </div>
    )
  }
  if (step.kind === 'wrap') {
    const lv = step.level
    const lessonKeys = lv.chapters.flatMap((c) => c.lessons.map((l) => l.key))
    const done = lessonsDone(progress, lessonKeys)
    return (
      <div data-step="wrap">
        <p className="text-sm text-etyme-muted">{lv.title} · Wrap-up</p>
        <Nav pos="top" />
        <h1 className="text-2xl mb-2 font-serif">{lv.title} level: wrap-up</h1>
        {(() => { const nx = track.levels[track.levels.indexOf(lv) + 1]; return <p className="mb-2" data-bridge>{nx ? `You finished the ${lv.title} level. Next comes the ${nx.title} level, which builds on these words.` : 'You finished the last level. Next is the end of the track.'}</p> })()}
        <p className="tabular-nums">{done} of {lessonKeys.length} lessons done. Project {passed.has(lv.project.key) ? 'passed' : 'not passed yet'}.</p>
        <h2 className="text-lg font-semibold mt-4 mb-1">The chapters</h2>
        <ul className="list-disc pl-5">{lv.chapters.map((c) => <li key={c.key}><a className="underline" href={href(`${c.key}-recap`)}>{c.title}</a></li>)}</ul>
        <h2 className="text-lg font-semibold mt-4 mb-1">Words you can now use</h2>
        <p>{termsBuiltIn(lv).join(', ')}</p>
        {!passed.has(lv.project.key) && <p className="mt-3"><a className="underline" href={href(lv.project.key)}>Submit the project</a></p>}
        <Nav pos="bottom" />
      </div>
    )
  }
  return (
    <div data-step="complete">
      <Nav pos="top" />
      <h1 className="text-2xl mb-2 font-serif">{complete ? `You finished ${track.title}` : `${track.title}: the end of the track`}</h1>
      {!complete && <p className="mb-2">Finish every lesson and pass every project (a person confirms the grade, pass mark {PASS_MARK}) to tick these off.</p>}
      <h2 className="text-lg font-semibold mt-4">What you are now good at</h2>
      <ul className="mt-1 space-y-1">{track.goodAt.map((g) => <li key={g}>{complete ? '✓ ' : '○ '}{g}</li>)}</ul>
      {track.key !== 'founder' && <><p className="mt-3" data-higher-levels>{HIGHER_LEVELS_HEADING}</p>
      <ul className="mt-1 space-y-1">{HIGHER_GOOD_AT.map((o) => <li key={o.line}>{complete ? '✓ ' : '○ '}{o.line}</li>)}</ul></>}
      {complete && track.recap && <div className="mt-4"><h2 className="text-lg font-semibold">What you did</h2><ul className="list-disc pl-5">{track.recap.map((r) => <li key={r.goodAt}><strong>{r.goodAt}.</strong> {r.youDid}</li>)}</ul></div>}
      {complete && (signedIn
        ? <p className="mt-4 font-semibold" data-on-record="yes">Your completion is written on your own record. It names the course, the track and the month you finished. Below, you choose whether its page is shown, and you get a link you can share.</p>
        : <div className="mt-4" data-on-record="no"><p className="font-semibold">Sign in to finish the track.</p><p className="mt-1">Lessons, projects and your completion are kept on your own record. Lessons you finished in this browser are kept when you sign in. <a className="underline" href="/login">Sign in</a>.</p></div>)}
      {complete && signedIn && <CredentialPanel tenant={tenant} track={track.key} />}
      {complete && signedIn && <ReviewPanel tenant={tenant} track={track.key} />}
      {complete && <JoinPanel tenant={tenant} firm={firm} signedIn={signedIn} />}
    </div>
  )
}

/** The lesson bar's facts (Sharath, 2026-12-07): the chapter's lessons as done or not, where this one sits, and the short place line. */
export function barOf(track: Track, step: Extract<Step, { kind: 'lesson' }>, progress: LearnProgress, prev: string | null, next: string | null): LessonBarView {
  const chapters = track.levels.flatMap((lv) => lv.chapters)
  const n = lessonNumber(step.chapter, step.lesson.key)
  const where = `Chapter ${chapters.indexOf(step.chapter) + 1} · ${n ? `Lesson ${n.n} of ${n.of}` : 'Bridge'}`
  return { prev, next, dots: step.chapter.lessons.map((x) => lessonDone(progress, x.key)), at: step.chapter.lessons.findIndex((x) => x.key === step.lesson.key), where }
}

/** Where a lesson sits: "Simple · Chapter 3 of 9 · Lesson 6 of 7 · <chapter>". */
export function positionOf(track: Track, step: Extract<Step, { kind: 'lesson' }>): string {
  const chapters = track.levels.flatMap((lv) => lv.chapters)
  const c = chapters.indexOf(step.chapter)
  const n = lessonNumber(step.chapter, step.lesson.key)
  const where = n ? `Lesson ${n.n} of ${n.of}` : 'Bridge into this chapter'
  return `${step.level.title} · Chapter ${c + 1} of ${chapters.length} · ${where} · ${step.chapter.title}`
}

type SidebarProps = { track: Track; lessonKey: string; pct: number; version: string; progress: LearnProgress; complete: boolean; href: (k: string) => string; passed: ReadonlySet<string> }

/** The chapters beside a page: drawn once; each chapter folds, the one being read starts open; a long title is cut with its full text on hover and focus. */
function Sidebar({ track, lessonKey, pct, version, progress, complete, href, passed }: SidebarProps) {
  const levels = sidebarOf(track, lessonKey)
  const [open, setOpen] = useState<Set<string>>(() => new Set(levels.flatMap((lv) => lv.chapters.filter((c) => c.open).map((c) => c.key))))
  const flip = (k: string) => setOpen((o) => { const n = new Set(o); if (n.has(k)) n.delete(k); else n.add(k); return n })
  const all = track.levels.flatMap((x) => x.chapters)
  const chapterOf = (key: string) => all.find((c) => c.key === key)!
  const chapterNo = (key: string) => all.findIndex((c) => c.key === key) + 1
  const mark = (k: string) => (lessonDone(progress, k) ? '✓' : k === lessonKey ? '●' : '○')
  const Item = ({ k, label, icon }: { k: string; label: string; icon: string }) => (
    <a href={href(k)} title={label} aria-current={k === lessonKey ? 'page' : undefined} className={`learn-side-link${k === lessonKey ? ' is-current' : ''}`}>
      <span aria-hidden="true" className="learn-side-icon">{icon}</span><span className="learn-side-title">{label}</span>
    </a>
  )
  return (
    <>
      <p className="tabular-nums text-etyme-muted">{version}</p>
      <p className="font-semibold mt-1">{track.title}</p>
      <div className="learn-bar my-2 hidden md:block"><span style={{ width: `${pct}%` }} /></div>
      <p className="tabular-nums mb-2 text-etyme-muted">{pct}% done</p>
      {levels.map((lv) => (
        <div key={lv.key} className="mt-3">
          <p className="font-semibold">{lv.title}</p>
          {lv.chapters.map((ch) => {
            const isOpen = open.has(ch.key)
            const label = chapterLabel(chapterNo(ch.key), ch.title)
            return (
              <div key={ch.key} className="mt-1" data-chapter={ch.key}>
                <button type="button" className="learn-chapter" aria-expanded={isOpen} aria-controls={`ch-${ch.key}`} title={label} onClick={() => flip(ch.key)}>
                  <span aria-hidden="true" className="learn-side-icon">{isOpen ? '▾' : '▸'}</span><span className="learn-side-title">{label}</span>
                </button>
                <ul id={`ch-${ch.key}`} hidden={!isOpen} className="pl-4">
                  {ch.lessons.map((l) => <li key={l.key}><Item k={l.key} label={l.title} icon={mark(l.key)} /></li>)}
                  <li data-recap-done={chapterDone(progress.done, chapterOf(ch.key)) ? 'yes' : 'no'}><Item k={ch.recap} label="Chapter recap" icon={chapterDone(progress.done, chapterOf(ch.key)) ? '✓' : ch.recap === lessonKey ? '●' : '○'} /></li>
                </ul>
              </div>
            )
          })}
          <p className="mt-1"><Item k={lv.project.key} label={`Project: ${lv.project.title}`} icon={passed.has(lv.project.key) ? '✓' : '○'} /></p>
        </div>
      ))}
      <p className="mt-3"><Item k="complete" label="Track complete" icon={complete ? '✓' : '○'} /></p>
    </>
  )
}
