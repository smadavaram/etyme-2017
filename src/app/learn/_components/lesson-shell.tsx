'use client'
import { useState } from 'react'
import type { Track } from '@/lib/training/courses/types'
import { evaluateTryIt, checkExercise, type TryResult } from '@/lib/training/courses/try-it'
import type { LessonVideoView } from '@/lib/training/video'
import { percentDone, isComplete, lessonDone, lessonsDone, partsOf, DONE_RULE, type LessonPart } from '@/lib/training/learn-progress'
import { useProgress } from './use-progress'
import { JoinPanel } from './join-panel'
import { VideoSlot } from './video-slot'
import { CredentialPanel } from './credential-panel'
import { ReviewPanel } from './review-panel'
import { stepsOf, recapOf, termsBuiltIn, projectDone, exampleView, recapKey, type Step } from '@/lib/training/courses/structure'
import { VISUALS } from '@/lib/training/courses/visuals'
import { HIGHER_LEVELS_HEADING, HIGHER_GOOD_AT } from '@/lib/training/courses/outcomes'
import { Flowchart } from './flowchart'
import { sidebarOf, choiceState, CHOICE_MARK, RUN_LABEL, TRY_IT_WAITING, drawingLines, lookOf, chapterDone, finishesChapter, chapterDoneSays, projectBrief, chapterLabel, lessonNumber, PROJECT_HONEST, projectStepLock, type RunState } from '@/lib/training/courses/lesson-ui'
import type { LearnProgress } from '@/lib/training/learn-progress'

type Props = { tenant: string; firm: string; version: string; track: Track; lessonKey: string; video?: LessonVideoView | null }

/** One page per screen (a lesson, a chapter recap, a level project, a level wrap-up or the track's end), with its track's chapters beside it (a drawer on a phone). */
export function LessonShell({ tenant, firm, version, track, lessonKey, video = null }: Props) {
  const flat = track.levels.flatMap((lv) => lv.chapters.flatMap((ch) => ch.lessons.map((l) => ({ l, level: lv.title, chapter: ch.title }))))
  const keys = flat.map((f) => f.l.key)
  const steps = stepsOf(track)
  const si = steps.findIndex((s) => s.key === lessonKey)
  const step = steps[si]
  const cur = flat[keys.indexOf(lessonKey)]
  const { progress, signedIn, pass, finish, tick } = useProgress(tenant, track.key, keys)
  const pct = percentDone(progress, keys)
  const prev = si > 0 ? steps[si - 1].key : null
  const next = si < steps.length - 1 ? steps[si + 1].key : null
  const href = (k: string) => `/learn/${tenant}/${track.key}/${k}`
  const complete = isComplete(progress, keys)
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

  const side = <Sidebar track={track} lessonKey={lessonKey} pct={pct} version={version} progress={progress} complete={complete} href={href} />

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
        {cur && step?.kind === 'lesson' && <Lesson key={cur.l.key} video={video} lesson={cur.l} label={positionOf(track, step)} Nav={Nav} onMove={(part) => onMove(cur.l.key, part)} done={lessonDone(progress, cur.l.key)} parts={partsOf(progress, cur.l.key)} moment={moment} />}
        {step && step.kind !== 'lesson' && <StepPage step={step} track={track} progress={progress} complete={complete} href={href} tick={tick} Nav={Nav} tenant={tenant} firm={firm} signedIn={signedIn} />}
      </article>
    </div>
  )
}

function Lesson({ lesson: l, label, Nav, onMove, done, parts, video, moment }: { video: LessonVideoView | null; lesson: Track['levels'][0]['chapters'][0]['lessons'][0]; label: string; Nav: (p: { pos: string }) => JSX.Element; onMove: (part: LessonPart | 'mark') => void; done: boolean; parts: LessonPart[]; moment: { says: string; recap: string } | null }) {
  const [input, setInput] = useState(l.tryIt.starter)
  const [result, setResult] = useState<TryResult | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [run, setRun] = useState<RunState>('idle')
  const ex = picked == null ? null : checkExercise(l, picked)
  return (
    <div>
      <p className="text-sm text-etyme-muted">{label}</p>
      <Nav pos="top" />
      <h1 className="text-2xl mb-2 font-serif">{l.title}</h1>
      {VISUALS[l.key] && <Flowchart chart={VISUALS[l.key]} />}
      <p className="learn-prose mt-3">{l.intro}</p>
      <VideoSlot video={video} />
      <h2 className="text-lg font-semibold mt-6 mb-2">Example</h2>
      <Example example={l.example} />
      <h2 className="text-lg font-semibold mt-6 mb-2">Try it Yourself</h2>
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
              <p className="font-semibold">{result.output}</p>
              <ul className="mt-1 space-y-1">{result.lines.map((ln) => <li key={ln.text} className={ln.ok ? 'learn-ok' : 'learn-no'}><span aria-hidden="true">{ln.ok ? '✓ ' : '✗ '}</span>{ln.ok ? 'Yes: ' : 'Not yet: '}{ln.text}{ln.mine && <span className="block text-etyme-ink" data-mine>{ln.mine}</span>}</li>)}</ul>
            </div>
          ) : <p className="text-etyme-muted">{run === 'busy' ? 'Checking your text.' : TRY_IT_WAITING}</p>}
        </div>
      </div>
      <h2 className="text-lg font-semibold mt-6 mb-2">Exercise</h2>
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
      <div className="learn-done-rule mt-4" data-lesson-done={done ? 'yes' : 'no'}>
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
      {moment && (
        <div className="learn-moment learn-fade" role="status" data-chapter-done="">
          <span aria-hidden="true" className="learn-moment-mark">✓</span>
          <div><p className="font-semibold">{moment.says}</p><p className="mt-1"><a className="underline" href={moment.recap}>Read the chapter recap</a></p></div>
        </div>
      )}
      <Nav pos="bottom" />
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

type StepProps = { step: Exclude<Step, { kind: 'lesson' }>; track: Track; progress: LearnProgress; complete: boolean; href: (k: string) => string; tick: (p: string, i: string, on: boolean) => void; Nav: (p: { pos: string }) => JSX.Element; tenant: string; firm: string; signedIn: boolean }

/** A chapter recap, a level project, a level wrap-up or the track's completion page. */
function StepPage({ step, track, progress, complete, href, tick, Nav, tenant, firm, signedIn }: StepProps) {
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
    const on = progress.ticks[lv.project.key] ?? []
    const b = projectBrief(track, lv)
    const count = b.steps.filter((i) => on.includes(i)).length
    return (
      <div data-step="project">
        <p className="text-sm text-etyme-muted">{lv.title} · Project</p>
        <Nav pos="top" />
        <h1 className="text-2xl mb-2 font-serif">Project: {b.title}</h1>
        <p className="learn-prose text-etyme-muted" data-project="place">{b.place}</p>
        <h2 className="text-lg font-semibold mt-6 mb-2">What you build</h2>
        <p className="learn-prose" data-project="builds">{b.builds}</p>
        <h2 className="text-lg font-semibold mt-6 mb-2">Steps</h2>
        <p className="learn-prose mb-2" data-project="honest">Tick each step as you finish it. {signedIn ? PROJECT_HONEST.signedIn : PROJECT_HONEST.visitor}</p>
        <ol className="learn-project-steps" data-project="steps">{b.steps.map((item, i) => (
          <li key={item}>{(() => {
            const lock = projectStepLock(track, lv, i, progress.done)
            if (!lock.open) return <span className="learn-check" data-step-locked={lock.chapter}><svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" className="mt-1 shrink-0"><rect x="3" y="7" width="10" height="8" rx="1.5" fill="currentColor" /><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg><span><span className="tabular-nums text-etyme-muted">{i + 1}. </span>{item} <span className="learn-badge text-etyme-muted" data-lock-says="">{lock.says}</span></span></span>
            return <label className="learn-check"><input type="checkbox" checked={on.includes(item)} onChange={(e) => tick(lv.project.key, item, e.target.checked)} /><span><span className="tabular-nums text-etyme-muted">{i + 1}. </span>{item}</span></label>
          })()}</li>
        ))}</ol>
        <p className="mt-3 tabular-nums" aria-live="polite">{projectDone(progress, lv) ? '✓ Project done.' : `${count} of ${b.steps.length} done.`}</p>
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
        <p className="tabular-nums">{done} of {lessonKeys.length} lessons done. Project {projectDone(progress, lv) ? 'done' : 'not done yet'}.</p>
        <h2 className="text-lg font-semibold mt-4 mb-1">The chapters</h2>
        <ul className="list-disc pl-5">{lv.chapters.map((c) => <li key={c.key}><a className="underline" href={href(`${c.key}-recap`)}>{c.title}</a></li>)}</ul>
        <h2 className="text-lg font-semibold mt-4 mb-1">Words you can now use</h2>
        <p>{termsBuiltIn(lv).join(', ')}</p>
        {!projectDone(progress, lv) && <p className="mt-3"><a className="underline" href={href(lv.project.key)}>Finish the project</a></p>}
        <Nav pos="bottom" />
      </div>
    )
  }
  return (
    <div data-step="complete">
      <Nav pos="top" />
      <h1 className="text-2xl mb-2 font-serif">{complete ? `You finished ${track.title}` : `${track.title}: the end of the track`}</h1>
      {!complete && <p className="mb-2">Finish every lesson to tick these off.</p>}
      <h2 className="text-lg font-semibold mt-4">What you are now good at</h2>
      <ul className="mt-1 space-y-1">{track.goodAt.map((g) => <li key={g}>{complete ? '✓ ' : '○ '}{g}</li>)}</ul>
      <p className="mt-3" data-higher-levels>{HIGHER_LEVELS_HEADING}</p>
      <ul className="mt-1 space-y-1">{HIGHER_GOOD_AT.map((o) => <li key={o.line}>{complete ? '✓ ' : '○ '}{o.line}</li>)}</ul>
      {complete && track.recap && <div className="mt-4"><h2 className="text-lg font-semibold">What you did</h2><ul className="list-disc pl-5">{track.recap.map((r) => <li key={r.goodAt}><strong>{r.goodAt}.</strong> {r.youDid}</li>)}</ul></div>}
      {complete && (signedIn
        ? <p className="mt-4 font-semibold" data-on-record="yes">Your completion is written on your own record. It names the course, the track and the month you finished. Below, you choose whether its page is shown, and you get a link you can share.</p>
        : <div className="mt-4" data-on-record="no"><p className="font-semibold">You finished every lesson. Nothing is on a record yet.</p><p className="mt-1">You took the track without signing in, so your progress lives in this browser only and is not moved anywhere. A completion on your own record, with a page and a link you can share, is written for a signed-in learner who finishes the track. <a className="underline" href="/login">Sign in</a>, then finish the lessons there.</p></div>)}
      {complete && signedIn && <CredentialPanel tenant={tenant} track={track.key} />}
      {complete && signedIn && <ReviewPanel tenant={tenant} track={track.key} />}
      {complete && <JoinPanel tenant={tenant} firm={firm} signedIn={signedIn} />}
    </div>
  )
}

/** Where a lesson sits: "Simple · Chapter 3 of 9 · Lesson 6 of 7 · <chapter>". */
export function positionOf(track: Track, step: Extract<Step, { kind: 'lesson' }>): string {
  const chapters = track.levels.flatMap((lv) => lv.chapters)
  const c = chapters.indexOf(step.chapter)
  const n = lessonNumber(step.chapter, step.lesson.key)
  const where = n ? `Lesson ${n.n} of ${n.of}` : 'Bridge into this chapter'
  return `${step.level.title} · Chapter ${c + 1} of ${chapters.length} · ${where} · ${step.chapter.title}`
}

type SidebarProps = { track: Track; lessonKey: string; pct: number; version: string; progress: LearnProgress; complete: boolean; href: (k: string) => string }

/** The chapters beside a page: drawn once; each chapter folds, the one being read starts open; a long title is cut with its full text on hover and focus. */
function Sidebar({ track, lessonKey, pct, version, progress, complete, href }: SidebarProps) {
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
          <p className="mt-1"><Item k={lv.project.key} label={`Project: ${lv.project.title}`} icon={projectDone(progress, track.levels.find((x) => x.key === lv.key)!) ? '✓' : '○'} /></p>
        </div>
      ))}
      <p className="mt-3"><Item k="complete" label="Track complete" icon={complete ? '✓' : '○'} /></p>
    </>
  )
}
