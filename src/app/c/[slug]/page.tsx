import { notFound, permanentRedirect } from 'next/navigation'
import { movedTo } from '@/lib/portfolio-data'
import { readableSkill } from '@/lib/consultant-portfolio'
import { resumeOf } from '@/lib/public-site/three-doors-db'
import { publicPageOf } from '@/lib/public-profile-link'
import { DoorArt, DoorMark, DoorProof, DoorSection, DoorShell, type Brand, type Fig } from '../../site/door-kit'
import { ShareLink } from './share-link'

/**
 * A worker's own page: the resume portal (decision 170), and the public
 * profile link a firm shares (decision 211 addition 3).
 *
 * It is hers. Nothing here filters by which agency represents her, so
 * leaving one changes nothing on this page. It shows what she did, never
 * who for: work is by sector, and no client is named.
 *
 * It is off until she turns it on, and answers "not found" the moment she
 * turns it off. It carries the six safe fields only (`publicPageOf`):
 * name, title, skills, experience, education and certifications, each
 * section only while she shows it. Nothing on the forbidden list
 * (`PUBLIC_PROFILE_FORBIDDEN`), and not her free-text intro, location,
 * availability or photo (Pax, 2026-12-13).
 *
 * Rendered on the server for every request, so a withdrawn yes is never
 * served from a cache.
 */

export const dynamic = 'force-dynamic'

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const r = await resumeOf(slug)
  if (!r) return { title: 'Not found', robots: { index: false } }
  const page = publicPageOf(r)
  return { title: page.title ? `${page.name} — ${page.title}` : page.name }
}

export default async function ConsultantPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const r = await resumeOf(slug)
  if (!r) {
    // An address she used before still finds her. A portfolio link that
    // has been sitting on a CV for two years should never be dead.
    const now = await movedTo(slug)
    if (now) permanentRedirect(`/c/${now}`)
    notFound()
  }
  const page = publicPageOf(r)
  const brand: Brand = { name: page.name, logoUrl: null, coverUrl: null, primary: null, accent: null, headFont: null, bodyFont: null, fontHref: null }
  const exp = page.experience
  const figs: Fig[] = [
    ...(exp && exp.totalYears !== null ? [{ label: 'Years of contract work', value: exp.totalYears }] : []),
    ...(exp && exp.engagements.length > 0 ? [{ label: exp.engagements.length === 1 ? 'Engagement' : 'Engagements', value: exp.engagements.length }] : []),
    ...(page.skills && page.skills.length > 0 ? [{ label: 'Skills', value: page.skills.length }] : []),
  ]
  return (
    <DoorShell brand={brand} skin="resume" honesty="Everything counted on this page comes from work recorded on Etyme. It is not a recommendation from Etyme.">
      <div className="stage">
        <DoorArt brand={brand} className="stage-art" />
        <header className="nav over" data-public-section="site-bar">
          <div className="in">
            <a className="brand" href={`/c/${r.slug}`}><DoorMark brand={brand} size="sm" /><span>{page.name}</span></a>
            <ShareLink path={`/c/${r.slug}`} />
          </div>
        </header>
        <section className="hero-agency" data-public-section="portfolio-header">
          <div className="in">
            <h1 data-site-name>{page.name}</h1>
            {page.title && <p className="lede" data-public-title>{page.title}</p>}
          </div>
        </section>
        <div className="in"><DoorProof figs={figs} tone="on-hero" /></div>
      </div>
      <main>
        {page.skills && page.skills.length > 0 && (
          <DoorSection id="skills" title="Skills">
            <p className="meta">Years counted from real engagements, not from a claim.</p>
            <div className="flex flex-wrap gap-2 mt-4" data-resume-skills>
              {page.skills.map((s) => (
                <span key={s.skill} className="kind">{readableSkill(s.skill)}{s.years !== null && <span className="tabular-nums"> · {s.years}y</span>}</span>
              ))}
            </div>
          </DoorSection>
        )}
        {exp && (
          <DoorSection id="engagements" title="Experience" tone="soft">
            {exp.engagements.length === 0 ? (
              <p className="meta">No engagements through Etyme yet. This fills in from real work as it happens.</p>
            ) : (
              <>
                <p className="meta">By sector. Clients are not named.</p>
                <div className="grid gap-3 mt-4 sm:grid-cols-2" data-resume-work>
                  {exp.engagements.map((e, i) => (
                    <article key={i} className="card">
                      <div className="row-h"><b>{e.role}</b><span className="meta">{e.lasted}{e.current ? ' · now' : ''}</span></div>
                      {e.sector && <p className="meta">{e.sector}</p>}
                      {e.skills.length > 0 && <p className="meta">{e.skills.slice(0, 6).map(readableSkill).join(' · ')}</p>}
                    </article>
                  ))}
                </div>
              </>
            )}
          </DoorSection>
        )}
        {page.education && page.education.length > 0 && (
          <DoorSection id="education" title="Education">
            <ul className="grid gap-2 mt-4" data-resume-education>
              {page.education.map((e) => <li key={e} className="card">{e}</li>)}
            </ul>
          </DoorSection>
        )}
        {page.certifications && page.certifications.length > 0 && (
          <DoorSection id="certifications" title="Certifications" tone="soft">
            <ul className="grid gap-2 mt-4" data-resume-certifications>
              {page.certifications.map((c) => (
                <li key={c.name} className="card flex items-center justify-between gap-3">
                  <b>{c.name}</b>
                  {/* Pax, 2026-12-15: Proven (Etyme issued it, or a person examined her paper), Evidenced (paper sent, not yet examined), Claimed (no paper). */}
                  <span className={`chip ${c.standing === 'Proven' ? 'chip--verified' : 'chip--passive'}`} data-cert-standing={c.standing}>{c.standing}</span>
                </li>
              ))}
            </ul>
          </DoorSection>
        )}
        <section className="sec soft" data-section="claim">
          <div className="in">
            <p style={{ color: 'var(--k-muted)' }}>Is this your page? <a href="/login?next=/dashboard/my-page" data-claim style={{ textDecoration: 'underline' }}>Sign in to manage what it shows.</a></p>
          </div>
        </section>
      </main>
    </DoorShell>
  )
}
