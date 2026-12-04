'use client'
import { useState } from 'react'
import type { Track } from '@/lib/training/courses/types'
import { evaluateTryIt, checkExercise, type TryResult } from '@/lib/training/courses/try-it'
import type { LessonVideoView } from '@/lib/training/video'
import { percentDone } from '@/lib/training/learn-progress'
import { useProgress } from './use-progress'
import { JoinPanel } from './join-panel'
import { VideoSlot } from './video-slot'
import { CredentialPanel } from './credential-panel'
import { ReviewPanel } from './review-panel'
import { stepsOf, recapOf, termsBuiltIn, projectDone, exampleView, type Step } from '@/lib/training/courses/structure'
import { VISUALS } from '@/lib/training/courses/visuals'
import { HIGHER_LEVELS_HEADING, HIGHER_GOOD_AT } from '@/lib/training/courses/outcomes'
import { Flowchart } from './flowchart'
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
  const { progress, signedIn, finish, tick } = useProgress(tenant, track.key, keys)
  const pct = percentDone(progress, keys)
  const prev = si > 0 ? steps[si - 1].key : null
  const next = si < steps.length - 1 ? steps[si + 1].key : null
  const href = (k: string) => `/learn/${tenant}/${track.key}/${k}`
  const complete = keys.length > 0 && keys.every((k) => progress.done.includes(k))

  const Nav = ({ pos }: { pos: string }) => (
    <div className="flex justify-between my-4" data-pos={pos}>
      {prev ? <a className="underline" href={href(prev)}>Previous</a> : <span />}
      {next ? <a className="underline" href={href(next)}>Next</a> : <span />}
    </div>
  )

  const side = (
    <>
          <p className="tabular-nums text-etyme-muted">{version}</p>
          <p className="font-semibold mt-1">{track.title}</p>
          <div className="learn-bar my-2 hidden md:block"><span style={{ width: `${pct}%` }} /></div>
          <p className="tabular-nums mb-2 text-etyme-muted">{pct}% done</p>
          {track.levels.map((lv) => (
            <div key={lv.key} className="mt-3">
              <p className="font-semibold">{lv.title}</p>
              {lv.chapters.map((ch) => (
                <div key={ch.key} className="mt-1">
                  <p className="text-etyme-muted">{ch.title}</p>
                  <ul>
                    {ch.lessons.map((l) => (
                      <li key={l.key}>
                        <a href={href(l.key)} aria-current={l.key === lessonKey ? 'page' : undefined} className={l.key === lessonKey ? 'font-semibold' : ''} style={l.key === lessonKey ? { color: 'var(--learn-accent)' } : undefined}>
                          {progress.done.includes(l.key) ? '✓ ' : l.key === lessonKey ? '● ' : '○ '}{l.title}
                        </a>
                      </li>
                    ))}
                    <li><a href={href(`${ch.key}-recap`)} className={lessonKey === `${ch.key}-recap` ? 'font-semibold' : 'text-etyme-muted'}>Chapter recap</a></li>
                  </ul>
                </div>
              ))}
              <p className="mt-1"><a href={href(lv.project.key)} className={lessonKey === lv.project.key ? 'font-semibold' : ''}>{projectDone(progress, lv) ? '✓ ' : '○ '}Project: {lv.project.title}</a></p>
            </div>
          ))}
          <p className="mt-3"><a href={href('complete')} className={lessonKey === 'complete' ? 'font-semibold' : ''}>{complete ? '✓ ' : '○ '}Track complete</a></p>
    </>
  )

  return (
    <div className="grid gap-6 md:grid-cols-[260px_1fr]">
      <div className="md:hidden sticky top-0 z-10 bg-etyme-canvas py-2" aria-label="Progress">
        <div className="learn-bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${pct}%` }} /></div>
      </div>
      <aside className="text-sm">
        <details className="md:hidden">
          <summary className="cursor-pointer font-semibold py-2">Chapters</summary>
          {side}
        </details>
        <div className="hidden md:block">{side}</div>
      </aside>
      <article className="min-w-0">
        {cur && step?.kind === 'lesson' && <Lesson key={cur.l.key} video={video} lesson={cur.l} label={positionOf(track, step)} Nav={Nav} onRight={() => finish(cur.l.key)} done={progress.done.includes(cur.l.key)} />}
        {step && step.kind !== 'lesson' && <StepPage step={step} track={track} progress={progress} complete={complete} href={href} tick={tick} Nav={Nav} tenant={tenant} firm={firm} signedIn={signedIn} />}
      </article>
    </div>
  )
}

function Lesson({ lesson: l, label, Nav, onRight, done, video }: { video: LessonVideoView | null; lesson: Track['levels'][0]['chapters'][0]['lessons'][0]; label: string; Nav: (p: { pos: string }) => JSX.Element; onRight: () => void; done: boolean }) {
  const [input, setInput] = useState(l.tryIt.starter)
  const [result, setResult] = useState<TryResult | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const ex = picked == null ? null : checkExercise(l, picked)
  return (
    <div>
      <p className="text-sm text-etyme-muted">{label}</p>
      <Nav pos="top" />
      <h1 className="text-2xl mb-2 font-serif">{l.title}</h1>
      {VISUALS[l.key] && <Flowchart chart={VISUALS[l.key]} />}
      <p className="max-w-prose mt-3">{l.intro}</p>
      <VideoSlot video={video} />
      <h2 className="text-lg font-semibold mt-6 mb-2">Example</h2>
      <Example example={l.example} />
      <h2 className="text-lg font-semibold mt-6 mb-2">Try it Yourself</h2>
      <div className="learn-try">
        <p className="mb-2">{l.tryIt.prompt}</p>
        <textarea aria-label="Your text" value={input} onChange={(e) => setInput(e.target.value)} />
        <button className="learn-run mt-2" onClick={() => setResult(evaluateTryIt(l, input))}>Run</button>
        <div className="learn-out mt-3" aria-live="polite">
          {result && (
            <div className="learn-fade">
              <p className="font-semibold">{result.output}</p>
              <ul className="mt-1 space-y-1">{result.lines.map((ln) => <li key={ln.text} className={ln.ok ? 'learn-ok' : 'learn-no'}>{ln.ok ? 'Yes: ' : 'Not yet: '}{ln.text}</li>)}</ul>
            </div>
          )}
        </div>
      </div>
      <h2 className="text-lg font-semibold mt-6 mb-2">Exercise</h2>
      <p>{l.exercise.question}</p>
      {l.exercise.choices.map((c, n) => (
        <button key={c} className="learn-choice" onClick={() => { setPicked(n); if (checkExercise(l, n).right && !done) onRight() }}>{c}</button>
      ))}
      <div className="mt-3 min-h-[44px]" aria-live="polite">
        {ex && <p className={`learn-fade ${ex.right ? 'learn-ok' : 'learn-no'}`}>{ex.right ? 'Right. ' : 'Not quite. '}{ex.reason}</p>}
      </div>
      <Nav pos="bottom" />
    </div>
  )
}

/** An example read top to bottom: two columns become a table, a drawing keeps its shape and scrolls rather than wraps. */
function Example({ example }: { example: { text: string; mono?: boolean } }) {
  const v = exampleView(example)
  if (v.kind === 'text') return <div className="learn-example"><p>{v.text}</p></div>
  if (v.kind === 'drawing') return <div className="learn-example"><pre className="learn-mono learn-drawing">{v.text}</pre></div>
  return (
    <div className="learn-example">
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
      <ul className="space-y-2 max-w-prose">{recapOf(step.chapter).map((r) => <li key={r.title}><strong>{r.title}.</strong> {r.point}</li>)}</ul>
      <Nav pos="bottom" />
    </div>
  )
  if (step.kind === 'project') {
    const lv = step.level
    const on = progress.ticks[lv.project.key] ?? []
    return (
      <div data-step="project">
        <p className="text-sm text-etyme-muted">{lv.title} · Project</p>
        <Nav pos="top" />
        <h1 className="text-2xl mb-2 font-serif">Project: {lv.project.title}</h1>
        <p className="max-w-prose mb-3">Tick each item as you finish it. The project is done when every item is ticked.</p>
        <ul className="space-y-1">{lv.project.checklist.map((item) => <li key={item}><label><input type="checkbox" checked={on.includes(item)} onChange={(e) => tick(lv.project.key, item, e.target.checked)} /> {item}</label></li>)}</ul>
        <p className="mt-3 tabular-nums" aria-live="polite">{projectDone(progress, lv) ? 'Project done.' : `${lv.project.checklist.filter((i) => on.includes(i)).length} of ${lv.project.checklist.length} done.`}</p>
        <Nav pos="bottom" />
      </div>
    )
  }
  if (step.kind === 'wrap') {
    const lv = step.level
    const lessonKeys = lv.chapters.flatMap((c) => c.lessons.map((l) => l.key))
    const done = lessonKeys.filter((k) => progress.done.includes(k)).length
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
      {complete && <p className="mt-4 font-semibold" data-on-record>{signedIn ? 'Course complete — on your record: badge earned, credential page live.' : 'Course complete. Sign in to keep it on your record: a badge and a credential page.'}</p>}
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
  const n = step.chapter.lessons.indexOf(step.lesson)
  return `${step.level.title} · Chapter ${c + 1} of ${chapters.length} · Lesson ${n + 1} of ${step.chapter.lessons.length} · ${step.chapter.title}`
}
