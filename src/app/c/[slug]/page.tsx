import { notFound, permanentRedirect } from 'next/navigation'
import { portfolioOf, movedTo } from '@/lib/portfolio-data'
import { readableSkill } from '@/lib/consultant-portfolio'
import { resumeOf } from '@/lib/public-site/three-doors-db'
import { DoorArt, DoorMark, DoorProof, DoorSection, DoorShell, type Brand, type Fig } from '../../site/door-kit'
import { ShareLink } from './share-link'

/**
 * A worker's own page: the resume portal (decision 170).
 *
 * It is hers. Nothing here filters by which agency represents her, so
 * leaving one changes nothing on this page. It shows what she did, never
 * who for: work is by sector, and no client is named.
 *
 * It is off until she turns it on, and each section (skills, courses
 * completed, experience, education, certifications) shows only while she said yes to it. A course counts
 * only when every project in it was confirmed by a person (decision 168).
 * Nothing here carries a rate.
 *
 * Rendered on the server so it is fast, indexable and works with
 * JavaScript off.
 */

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const p = await portfolioOf(slug)
  if (!p) return { title: 'Not found' }
  return { title: `${p.name} — ${p.headline}`, description: `${p.intro} ${p.availability}`.trim() }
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
  const p = r.portfolio
  const brand: Brand = { name: p.name, logoUrl: r.photoUrl, coverUrl: null, primary: null, accent: null, headFont: null, bodyFont: null, fontHref: null }
  const show = (s: 'skills' | 'completions' | 'placements' | 'education' | 'certifications') => r.shown.includes(s)
  const free = p.availability.startsWith('Available now')
  const figs: Fig[] = [
    ...(show('placements') && p.totalYears !== null ? [{ label: 'Years of contract work', value: p.totalYears }] : []),
    ...(show('placements') && p.engagements.length > 0 ? [{ label: p.engagements.length === 1 ? 'Engagement' : 'Engagements', value: p.engagements.length }] : []),
    ...(show('completions') && r.completions.length > 0 ? [{ label: r.completions.length === 1 ? 'Course completed' : 'Courses completed', value: r.completions.length }] : []),
    ...(show('skills') && p.skills.length > 0 ? [{ label: 'Skills', value: p.skills.length }] : []),
  ]
  return (
    <DoorShell brand={brand} skin="resume" honesty="Everything counted on this page comes from work recorded on Etyme. It is not a recommendation from Etyme.">
      <div className="stage">
        <DoorArt brand={brand} className="stage-art" />
        <header className="nav over" data-public-section="site-bar">
          <div className="in">
            <a className="brand" href={`/c/${r.slug}`}><DoorMark brand={brand} size="sm" /><span>{p.name}</span></a>
            <ShareLink path={`/c/${r.slug}`} />
          </div>
        </header>
        <section className="hero-agency" data-public-section="portfolio-header">
          <div className="in">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {r.photoUrl && <img src={r.photoUrl} alt={`${p.name}`} className="portrait" data-portrait />}
            <p className="kicker">{p.location ?? 'Contract consultant'}</p>
            <h1 data-site-name>{p.name}</h1>
            <p className="lede">{p.headline}</p>
            <p className="lede" data-availability style={{ opacity: free ? 1 : 0.85 }}>{p.availability}</p>
          </div>
        </section>
        <div className="in"><DoorProof figs={figs} tone="on-hero" /></div>
      </div>
      <section className="intro in"><p>{p.intro}</p></section>
      <main>
        {show('skills') && p.skills.length > 0 && (
          <DoorSection id="skills" title="Skills">
            <p className="meta">Years counted from real engagements, not from a claim.</p>
            <div className="flex flex-wrap gap-2 mt-4" data-resume-skills>
              {p.skills.map((s) => (
                <span key={s.skill} className="kind">{readableSkill(s.skill)}{s.years !== null && <span className="tabular-nums"> · {s.years}y</span>}</span>
              ))}
            </div>
          </DoorSection>
        )}
        {show('placements') && (
          <DoorSection id="engagements" title="Experience" tone="soft">
            {p.engagements.length === 0 ? (
              <p className="meta">No engagements through Etyme yet. This fills in from real work as it happens.</p>
            ) : (
              <>
                <p className="meta">By sector. Clients are not named.</p>
                <div className="grid gap-3 mt-4 sm:grid-cols-2" data-resume-work>
                  {p.engagements.map((e, i) => (
                    <article key={i} className="card">
                      <div className="row-h"><b>{e.role}</b><span className="meta">{e.lasted}{e.current ? ' · now' : ''}</span></div>
                      <p className="meta">{[e.sector, e.location].filter(Boolean).join(' · ')}</p>
                      {e.skills.length > 0 && <p className="meta">{e.skills.slice(0, 6).map(readableSkill).join(' · ')}</p>}
                    </article>
                  ))}
                </div>
              </>
            )}
          </DoorSection>
        )}
        {show('education') && r.education.length > 0 && (
          <DoorSection id="education" title="Education">
            <ul className="grid gap-2 mt-4" data-resume-education>
              {r.education.map((e) => <li key={e} className="card">{e}</li>)}
            </ul>
          </DoorSection>
        )}
        {show('certifications') && r.certifications.length > 0 && (
          <DoorSection id="certifications" title="Certifications" tone="soft">
            <ul className="grid gap-2 mt-4" data-resume-certifications>
              {r.certifications.map((c) => (
                <li key={c.name} className="card flex items-center justify-between gap-3">
                  <b>{c.name}</b>
                  {/* Pax's ruling 2: Verified only after a person examined the paper. */}
                  <span className={`chip ${c.standing === 'Verified' ? 'chip--verified' : 'chip--passive'}`} data-cert-standing={c.standing}>{c.standing}</span>
                </li>
              ))}
            </ul>
          </DoorSection>
        )}
        {show('completions') && r.completions.length > 0 && (
          <DoorSection id="learning" title="Courses completed">
            <p className="meta">Every project graded and confirmed by a person.</p>
            <ul className="grid gap-2 mt-4" data-resume-completions>
              {r.completions.map((c) => <li key={c.title} className="card"><b>✓ {c.title}</b></li>)}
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
