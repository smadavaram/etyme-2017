import { course } from '@/lib/training/courses/index'
import { syllabusOf, SYLLABUS_PATH, SYLLABUS_FILE } from './syllabus'
import { LearnSection } from './learn-section'
import { PublicSection } from './public-section'
import { DOOR_ANSWERS, COURSE_DOOR_PATH, WHAT_ARE_YOU_HREF, NEXT_STEP_WORDS, courseTrackHref } from './course-door-page'
import { HOME_LEARNAI_ID, HOME_LEARNAI_WORDS as W, CITATIONS, homeCourseCounts } from './home-learnai-words'

/**
 * Where the course can be entered: the learning site's base and the tracks
 * open today, or null while the course site is off. Then every answer goes
 * to the door's own "What are you?", never into a dead end.
 */
export interface CourseEntry { base: string; live: string[] }

const LINK = 'font-semibold text-etyme-action-press underline underline-offset-4'

/**
 * The home page's one LearnAI section: the shared Learn section (locked
 * headline and the ten tiles), then the counts, the syllabus, the door's
 * four answers and the two cited reports, all inside one <section>.
 * Every word is in `./home-learnai-words`; every figure is counted.
 */
export function HomeLearnAI({ entry }: { entry: CourseEntry | null }) {
  const syl = syllabusOf(course())
  const answerHref = (a: (typeof DOOR_ANSWERS)[number]) =>
    entry && entry.live.includes(a.trackKey) ? courseTrackHref(entry.base, a.label, false) : `${COURSE_DOOR_PATH}${WHAT_ARE_YOU_HREF}`
  return (
    <PublicSection bare tone="surface">
      <LearnSection onGrid wide plainCta id={HOME_LEARNAI_ID} eyebrowStrong={W.eyebrowStrong} cta={{ label: W.cta, href: COURSE_DOOR_PATH }}>
        <div className="mt-8">
          <p data-firm-owner="" className="mb-4 max-w-[720px] text-[16.5px] text-etyme-ink/85"><strong className="font-semibold text-etyme-ink">{W.firmLead}</strong> {NEXT_STEP_WORDS.owner.line}</p>
          <p className="text-[15.5px] text-etyme-ink/85">{W.countsLead} <span className="font-mono tabular-nums">{homeCourseCounts(syl)}</span></p>
          <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[15.5px]">
            <a className={LINK} href={`${COURSE_DOOR_PATH}#syllabus`}>{W.syllabusLink}</a>
            <a className={LINK} href={SYLLABUS_PATH} download={SYLLABUS_FILE}>{W.syllabusDownload}</a>
          </p>

          <h3 className="mt-8 text-[21px] font-semibold" style={{ fontFamily: 'var(--serif)' /* decision 213: the brand kit's one headline stack */ }}>{W.askHeading}</h3>
          <p className="mt-1 text-[15px] text-etyme-muted">{W.askHint}</p>
          <ul className="mt-3 grid gap-3 min-[640px]:grid-cols-2">
            {DOOR_ANSWERS.map((a) => (
              <li key={a.label}>
                <a href={answerHref(a)} data-answer={a.label} className="block min-h-11 rounded-xl border border-etyme-rule bg-etyme-raised px-4 py-3 hover:border-etyme-ink">
                  <strong className="block text-[16px] text-etyme-ink">{a.label}</strong>
                  <span className="block text-[14.5px] text-etyme-muted">{a.line}</span>
                </a>
              </li>
            ))}
          </ul>

          <h3 className="mt-8 text-[21px] font-semibold" style={{ fontFamily: 'var(--serif)' /* decision 213: the brand kit's one headline stack */ }}>{W.whyHeading}</h3>
          <p className="mt-1 text-[15px] text-etyme-muted">{W.whyLead}</p>
          <ul className="mt-3 grid gap-3">
            {CITATIONS.map((c) => (
              <li key={c.figure} className="rounded-xl border border-etyme-rule bg-etyme-raised px-4 py-3 text-[15px]">
                <p>According to <cite className="not-italic font-semibold">{c.source}</cite>, {c.figure}.</p>
                <a className={`${LINK} mt-1 inline-block py-1 text-[14px]`} href={c.href} rel="noopener noreferrer" target="_blank">{W.readReport}</a>
              </li>
            ))}
          </ul>
        </div>
      </LearnSection>
    </PublicSection>
  )
}
