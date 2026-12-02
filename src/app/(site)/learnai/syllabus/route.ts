import { course } from '@/lib/training/courses/index'
import { syllabusOf, syllabusText, SYLLABUS_FILE } from '@/lib/public-site/syllabus'

/**
 * GET /learnai/syllabus — the free course's whole syllabus as a Markdown
 * file, the same list the /learnai page shows (one reader, `syllabusOf`).
 * Public, read only, no sign-in, nothing about the visitor is kept.
 */
export function GET() {
  return new Response(syllabusText(syllabusOf(course())), {
    headers: {
      'content-type': 'text/markdown; charset=utf-8',
      'content-disposition': `attachment; filename="${SYLLABUS_FILE}"`,
      'cache-control': 'public, max-age=300',
    },
  })
}
