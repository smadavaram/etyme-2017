// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { course, lessonsOf } from '@/lib/training/courses/index'
import { exampleView, recapKey, stepsOf } from '@/lib/training/courses/structure'
import { choiceState, CHOICE_MARK, RUN_LABEL, TRY_IT_WAITING, sidebarOf, drawingLines } from '@/lib/training/courses/lesson-ui'
import { LessonShell } from '@/app/learn/_components/lesson-shell'
import { TrackProgress } from '@/app/learn/_components/track-progress'

/** Decision 158, items 4 to 8 (Sharath, 2026-12-05, relayed by Pax). */
const tracks = course().tracks
const render = (track: (typeof tracks)[number], key: string) =>
  renderToStaticMarkup(createElement(LessonShell, { tenant: 't', firm: 'Firm', version: 'v', track, lessonKey: key, video: null }))
const css = readFileSync(join(process.cwd(), 'src/app/learn/learn.css'), 'utf8')
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('item 4: every button and choice says what happened', () => {
  it('only the choice the learner picked changes, and it reads right or wrong', () => {
    expect(choiceState(null, 0, null)).toBe('idle')
    expect(choiceState(1, 0, false)).toBe('idle')
    expect(choiceState(1, 1, true)).toBe('right')
    expect(choiceState(1, 1, false)).toBe('wrong')
  })

  it('a right or wrong answer is shown with an icon and words, never by color alone', () => {
    expect(CHOICE_MARK.right.icon).toBe('✓')
    expect(CHOICE_MARK.wrong.icon).toBe('✗')
    expect(CHOICE_MARK.right.icon).not.toBe(CHOICE_MARK.wrong.icon)
    expect(CHOICE_MARK.right.word).toMatch(/right/)
    expect(CHOICE_MARK.wrong.word).toMatch(/not right/)
  })

  it('every exercise choice is a button that says whether it is pressed', () => {
    for (const t of tracks) {
      const { lesson } = lessonsOf(t)[0]
      const html = render(t, lesson.key)
      expect((html.match(/class="learn-choice"/g) ?? []).length).toBe(lesson.exercise.choices.length)
      expect(html).toContain('aria-pressed="false"')
      expect(html).toContain('type="button"')
    }
  })

  it('Run reads Run, then Checking while it checks, then Run again, each with its own icon', () => {
    expect(RUN_LABEL.idle.word).toBe('Run')
    expect(RUN_LABEL.busy.word).toBe('Checking')
    expect(RUN_LABEL.done.word).toBe('Run again')
    expect(new Set(Object.values(RUN_LABEL).map((r) => r.icon)).size).toBe(3)
  })

  it('a lesson page opens with Run ready and not busy', () => {
    const t = tracks[0]
    const html = render(t, lessonsOf(t)[0].lesson.key)
    expect(html).toContain('data-run="idle"')
    expect(html).toContain('aria-busy="false"')
  })

  it('each try-it line marks itself with a tick or a cross as well as its words', () => {
    const shell = src('src/app/learn/_components/lesson-shell.tsx')
    expect(shell).toContain("ln.ok ? '✓ ' : '✗ '")
    expect(shell).toContain("ex.right ? '✓ ' : '✗ '")
  })
})

describe('item 5: the sidebar folds by chapter', () => {
  it('the chapter being read starts open and every other chapter starts closed', () => {
    for (const t of tracks) {
      const lesson = t.levels[0].chapters[1].lessons[0]
      const open = sidebarOf(t, lesson.key).flatMap((lv) => lv.chapters).filter((c) => c.open)
      expect(open.map((c) => c.key)).toEqual([t.levels[0].chapters[1].key])
    }
  })

  it('a chapter recap page opens its own chapter', () => {
    const t = tracks[0]
    const ch = t.levels[1].chapters[0]
    expect(sidebarOf(t, recapKey(ch)).flatMap((lv) => lv.chapters).filter((c) => c.open).map((c) => c.key)).toEqual([ch.key])
  })

  it('"Chapter recap" appears exactly once per chapter on every page, at any width', () => {
    for (const t of tracks) {
      const chapters = t.levels.flatMap((lv) => lv.chapters).length
      for (const key of [lessonsOf(t)[0].lesson.key, 'complete']) {
        const html = render(t, key)
        expect((html.match(/>Chapter recap</g) ?? []).length, `${t.key} ${key}`).toBe(chapters)
      }
    }
  })

  it('each chapter heading is a button that says whether it is open, and a closed chapter hides its lessons', () => {
    const t = tracks[0]
    const html = render(t, lessonsOf(t)[0].lesson.key)
    expect(html).toContain('class="learn-chapter" aria-expanded="true"')
    expect(html).toContain('class="learn-chapter" aria-expanded="false"')
    expect(html).toMatch(/<ul id="ch-[^"]+" hidden=""/)
  })

  it('a long title is cut with an ellipsis and its full text is on the link for hover, focus and screen readers', () => {
    expect(css).toMatch(/\.learn-side-title \{[^}]*text-overflow: ellipsis/)
    expect(css).toMatch(/\.learn-side-link:focus-visible \.learn-side-title/)
    const t = tracks[0]
    const html = render(t, lessonsOf(t)[0].lesson.key)
    t.levels[0].chapters.forEach((ch, i) => expect(html).toContain(`title="${i + 1}. ${ch.title.replace(/&/g, '&amp;')}"`))
  })
})

describe('item 6: example boxes fit the screen', () => {
  it('a drawing keeps every word and each line keeps its indent', () => {
    const lines = drawingLines('Head\n  indented line\n\nTail')
    expect(lines).toEqual([{ indent: 0, text: 'Head' }, { indent: 2, text: 'indented line' }, { indent: 0, text: '' }, { indent: 0, text: 'Tail' }])
  })

  it('every drawing in every track loses no word when it is reflowed', () => {
    for (const t of tracks) for (const { lesson } of lessonsOf(t)) {
      const v = exampleView(lesson.example)
      if (v.kind !== 'drawing') continue
      const words = (s: string) => s.split(/\s+/).filter(Boolean)
      expect(drawingLines(v.text).flatMap((l) => words(l.text)), lesson.key).toEqual(words(v.text))
    }
  })

  it('no example box scrolls sideways: drawings wrap between words and never use a fixed-width line', () => {
    expect(css).not.toMatch(/\.learn-drawing \{[^}]*white-space: pre;/)
    expect(css).not.toMatch(/overflow-x: auto/)
    expect(css).toMatch(/\.learn-line \{[^}]*white-space: pre-wrap/)
  })
})

describe('item 7: the try-it box', () => {
  it('before Run the result area says what will appear, never an empty tinted box', () => {
    const t = tracks[0]
    const html = render(t, lessonsOf(t)[0].lesson.key)
    expect(html).toContain(TRY_IT_WAITING)
    expect(html).toContain('data-has-result="no"')
    expect(css).not.toMatch(/\.learn-try \{[^}]*green-wash/)
  })

  it('the text box is the same height on every lesson', () => {
    expect(css).toMatch(/\.learn-try textarea \{[^}]*height: 96px/)
  })
})

describe('item 8: the four track pages carry the same furniture', () => {
  it('every track page shows a progress bar read by the same reader as the lesson sidebar', () => {
    for (const t of tracks) {
      const keys = lessonsOf(t).map((l) => l.lesson.key)
      const html = renderToStaticMarkup(createElement(TrackProgress, { tenant: 't', track: t.key, lessonKeys: keys }))
      expect(html, t.key).toContain('role="progressbar"')
      expect(html).toContain(`0 of ${keys.length} lessons done`)
    }
    expect(src('src/app/learn/_components/track-progress.tsx')).toContain('percentDone')
  })

  it('the track page draws one set of furniture for every track and never branches on which track it is', () => {
    const page = src('src/app/learn/[tenant]/[track]/page.tsx')
    for (const f of ['version', 'good-at', 'higher', 'start']) expect(page).toContain(`data-furniture="${f}"`)
    expect(page).toContain('<TrackProgress')
    expect(page).not.toMatch(/t\.key === '(non-it|it-upgrade|entry)'/)
    expect(tracks.map((t) => t.key).sort()).toEqual(['entry', 'it-upgrade', 'kids', 'non-it'])
    for (const t of tracks) expect(stepsOf(t).length).toBeGreaterThan(0)
  })
})

describe('item 5, found in the browser: the phone drawer button', () => {
  it('the Chapters button shows only on a phone, because on a wide screen the chapters are always beside the page', () => {
    expect(css).toMatch(/@media \(min-width: 768px\) \{ \.learn-toggle \{ display: none; \} \}/)
  })
})
