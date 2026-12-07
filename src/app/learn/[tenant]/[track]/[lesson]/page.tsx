import { notFound, redirect } from 'next/navigation'
import { getSessionEmail } from '@/lib/api-context'
import { lessonSignInHref } from '@/lib/one-login'
import { learnTenant, videoFor } from '@/lib/training/learn-read'
import { trackOf, course } from '@/lib/training/courses/index'
import { stepByKey } from '@/lib/training/courses/structure'
import { courseIsOpen } from '@/lib/training/courses/opening'
import { LessonShell } from '../../../_components/lesson-shell'

export default async function LessonPage({ params }: { params: Promise<{ tenant: string; track: string; lesson: string }> }) {
  const { tenant, track, lesson } = await params
  const t = await learnTenant(tenant)
  const tr = courseIsOpen(track) ? trackOf(track) : null
  const step = tr ? stepByKey(tr, lesson) : null
  if (!t || !tr || !step) notFound()
  // Lessons, projects and the completion page need sign-in (decision 168); the track's course page stays public.
  if (!(await getSessionEmail())) redirect(lessonSignInHref(t.slug, `/learn/${t.slug}/${tr.key}/${lesson}`))
  // A lesson, a chapter recap, a level project, a level wrap-up or the track's completion page.
  const video = step.kind === 'lesson' ? await videoFor(t.id, tr.key, lesson) : null
  return <LessonShell tenant={t.slug} firm={t.name} version={`Version: ${course().version}`} track={tr} lessonKey={lesson} video={video} />
}
