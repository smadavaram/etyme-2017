import { prisma } from '@/lib/db'
import { SITE_BRANDING_SELECT } from '@/lib/site-settings'
import { logAccess, recordRefusal } from '@/lib/access-log'
import { lookFor, type SiteLook } from '@/lib/public-site/site-look'
import { trackOf } from './courses/index'
import { learnOpen } from './learn-gate'
import { readVideo, type LessonVideoView } from './video'
import { completionIssuer, credentialCourseTitle, mayShowCredential, type CredentialRefusal } from './credential'

export interface LearnTenant { id: string; name: string; slug: string; look: SiteLook }

/**
 * The firm a learning address belongs to, with its own saved branding (as
 * the Owner approved it, never corrected). Null where the firm does not
 * exist or its plugin is off: the two read the same.
 */
export async function learnTenant(slug: string): Promise<LearnTenant | null> {
  const c = await prisma.company.findFirst({
    // A firm's own verified domain reads the same site (record 137 correction).
    where: { OR: [{ slug }, { subdomainAliases: { some: { subdomain: slug } } }, { customDomains: { some: { domain: slug, state: 'VERIFIED' } } }] },
    select: {
      id: true, name: true, slug: true, pluginsOn: true,
      siteTemplate: true, ...SITE_BRANDING_SELECT,
      sitePages: true, siteBrandingApprovedAt: true, siteBrandingApprovedHash: true,
    },
  })
  if (!c || !learnOpen(c)) return null
  return { id: c.id, name: c.name, slug: c.slug, look: lookFor(c) }
}

/** The video a firm anchored to one lesson, or null. Read by the lesson page; nothing is fetched from the link. */
export async function videoFor(tenantId: string, trackKey: string, lessonKey: string): Promise<LessonVideoView | null> {
  const row = await prisma.lessonVideo.findFirst({
    where: { companyId: tenantId, lessonKey, course: { trackKey } },
    select: { sourceUrl: true, startSec: true, endSec: true, steps: true, frames: true },
  })
  return readVideo(row)
}

/** The typed course content was written by Tapin, and its title says so; another firm's page must not. */
const COURSE_CONTENT_AUTHOR = 'Tapin'

export interface CredentialView { courseTitle: string; trackTitle: string | null; issuer: string; learnerName: string; completedAt: Date; code: string
  /** The track's "What you are now good at" lines, the only other thing the page shows. */
  skills: string[] }

/**
 * The public credential page's one reader. It checks the code against the
 * record each time: the plugin, the code, the firm, a COMPLETED enrollment,
 * her yes and no revoke. Any refusal is returned with its reason; the page
 * shows all of them as no page.
 */
export async function readCredential(slug: string, code: string): Promise<{ ok: true; view: CredentialView; tenantSlug: string } | { ok: false; reason: CredentialRefusal }> {
  const r = await readCredentialWithSubject(slug, code)
  return r.ok ? { ok: true, view: r.view, tenantSlug: r.tenantSlug } : { ok: false, reason: r.reason }
}

/**
 * The public page's own read: the same answer, and every look written to
 * the access log under her as the subject. A shown page is a read made by
 * whoever holds the link (no actor), fire-and-forget; a refused one is
 * written and waited for before the plain "not shown" page goes out. A code
 * that matches no row is logged against the firm whose address was asked.
 */
export async function viewCredential(slug: string, code: string): Promise<{ ok: true; view: CredentialView; tenantSlug: string } | { ok: false; reason: CredentialRefusal }> {
  const r = await readCredentialWithSubject(slug, code)
  if (r.ok) {
    logAccess({ subjectId: r.personId, action: 'PROFILE_VIEW', reason: `Somebody with the link opened ${r.view.learnerName}'s course completion page for ${r.view.courseTitle} (issued by ${r.view.issuer}). She chose to show it.` })
    return { ok: true, view: r.view, tenantSlug: r.tenantSlug }
  }
  const subject = r.personId ? { personId: r.personId } : r.companyId ? { companyId: r.companyId } : null
  if (subject) await recordRefusal([subject], { action: 'PROFILE_VIEW', reason: `Somebody opened a course completion link that is not shown (${r.reason}). The page said "not shown" and showed nothing of her.` })
  return { ok: false, reason: r.reason }
}

async function readCredentialWithSubject(slug: string, code: string): Promise<{ ok: true; view: CredentialView; tenantSlug: string; personId: string } | { ok: false; reason: CredentialRefusal; personId: string | null; companyId: string | null }> {
  const c = await prisma.company.findFirst({ where: { OR: [{ slug }, { subdomainAliases: { some: { subdomain: slug } } }] }, select: { id: true, name: true, slug: true, pluginsOn: true } })
  if (!c) return { ok: false, reason: 'PLUGIN_OFF', personId: null, companyId: null }
  const row = code ? await prisma.learnCredential.findUnique({
    where: { verificationCode: code },
    select: { companyId: true, shownAt: true, revokedAt: true, verificationCode: true, enrollment: { select: { status: true, completedAt: true, course: { select: { title: true, trackKey: true, sourceCompanyId: true, company: { select: { name: true } } } }, person: { select: { id: true, name: true } } } } },
  }) : null
  const may = mayShowCredential({ pluginOn: learnOpen(c), row, tenantId: c.id, enrollmentStatus: row?.enrollment.status })
  // A row at another firm names nobody here: the refusal is the asked firm's, never her name across firms.
  if (!may.ok || !row) return { ok: false, reason: may.ok ? 'NO_SUCH_CODE' : may.reason, personId: row && row.companyId === c.id ? row.enrollment.person.id : null, companyId: c.id }
  const course = row.enrollment.course
  const source = course.sourceCompanyId ? await prisma.company.findUnique({ where: { id: course.sourceCompanyId }, select: { name: true } }) : null
  return {
    ok: true, tenantSlug: c.slug, personId: row.enrollment.person.id,
    view: { courseTitle: credentialCourseTitle(course.title, [course.company.name, source?.name, COURSE_CONTENT_AUTHOR], c.name), trackTitle: (course.trackKey && trackOf(course.trackKey)?.title) || null, issuer: completionIssuer({ trackKey: course.trackKey, publisherName: course.company.name }), learnerName: row.enrollment.person.name, completedAt: row.enrollment.completedAt ?? row.shownAt!, code: row.verificationCode,
      skills: [...((course.trackKey && trackOf(course.trackKey)?.goodAt) || [])] },
  }
}
