import { notFound } from 'next/navigation'
import { doorsHeld } from '@/lib/public-site/three-doors-db'
import { publicSite } from '@/lib/public-site'
import { brandOf, DoorHero, DoorSection, DoorShell, type Fig } from '../../site/door-kit'
import { Ask } from '../../site/ask'
import { PortalBookView } from './book-view'
import { getSessionIdentity } from '@/lib/api-context'

/**
 * A client's vendor portal (decision 170): the client-branded door for its
 * suppliers. In its own colors and type, never Etyme's.
 *
 * A visitor reads only what the client publishes: the jobs it opened to any
 * supplier, and a door to ask to become one. The client's own team, signed
 * in, also reads its book (`PortalBookView`): the free compliance check over
 * its suppliers first, then its approved suppliers, its open jobs, and who
 * was put forward as counts. No rate anywhere, and no firm below one of its
 * suppliers, by construction of the reader.
 *
 * A firm that both sells and buys holds this door beside its agency page:
 * one tenant, one record, one sign-in.
 */

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const site = await publicSite(slug)
  if (!site) return { title: 'Not found' }
  return { title: `${site.look.displayName ?? site.name} · Supplier portal`, ...(site.look.faviconUrl ? { icons: { icon: site.look.faviconUrl } } : {}) }
}

export default async function VendorPortal({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const [site, held] = await Promise.all([publicSite(slug), doorsHeld(slug)])
  if (!site || !held?.doors.includes('vendorPortal')) notFound()
  const brand = brandOf(site)
  // A visitor (a supplier, most often) reads the jobs and the ask first; the
  // team's own book is drawn up top only for someone signed in (UI defect R5,
  // "portal 401 and empty Your book", 2026-12-13).
  const signedIn = Boolean(await getSessionIdentity().catch(() => null))
  const suppliers = site.reputation?.suppliers ?? 0
  const figs: Fig[] = [
    ...(site.openPositions.length > 0 ? [{ label: site.openPositions.length === 1 ? 'Job open to suppliers' : 'Jobs open to suppliers', value: site.openPositions.length }] : []),
    ...(suppliers > 0 ? [{ label: suppliers === 1 ? 'Supplier with people here' : 'Suppliers with people here', value: suppliers }] : []),
  ]
  return (
    <DoorShell
      brand={brand}
      skin="vendor-portal"
      honesty={`Counts on this page come from work recorded on Etyme. Rates are agreed with each supplier and are not published here.`}
    >
      <DoorHero
        brand={brand}
        home={`/portal/${slug}`}
        kicker="Supplier portal"
        title={`Work with ${brand.name}`}
        lede={site.tagline}
        act={{ href: '#become', label: 'Become a supplier' }}
        second={site.openPositions.length > 0 ? { href: '#open', label: 'See open jobs' } : null}
        figs={figs}
        menu={signedIn ? [{ href: '#book', label: 'Your book' }, { href: '#open', label: 'Open jobs' }] : [{ href: '#open', label: 'Open jobs' }]}
      />
      <main>
        {signedIn && <PortalBookView slug={slug} firm={brand.name} signedIn />}
        <DoorSection id="open" title="Open to any supplier">
          {site.openPositions.length === 0 ? (
            <div className="empty-state flex items-start gap-4 rounded-[12px] border border-dashed p-5" data-empty="jobs">
              <div><b>No job is open to any supplier today</b><p className="meta">{brand.name} invites its suppliers to each job directly.</p></div>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2" data-open-jobs>
              {site.openPositions.map((p) => (
                <article key={p.id} className="card" data-open-job={p.id}>
                  <div className="row-h"><b>{p.title}</b><span className="meta">open {p.openFor}</span></div>
                  <p className="meta">{[p.location, p.heads > 1 ? `${p.heads} people` : null].filter(Boolean).join(' · ')}</p>
                  {p.skills.length > 0 && <p className="meta">{p.skills.slice(0, 6).join(' · ')}</p>}
                </article>
              ))}
            </div>
          )}
        </DoorSection>
        <DoorSection id="become" title="Become a supplier" tone="soft">
          <Ask source="GENERATED_SITE" firm={{ slug, name: site.name }} asSupplier />
        </DoorSection>
        {!signedIn && <PortalBookView slug={slug} firm={brand.name} signedIn={false} />}
      </main>
    </DoorShell>
  )
}
