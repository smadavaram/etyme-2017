import { notFound } from 'next/navigation'
import { doorsHeld } from '@/lib/public-site/three-doors-db'
import { publicSite } from '@/lib/public-site'
import { PortalDoorView } from '../../site/[slug]/door-view'
import { Ask } from '../../site/ask'
import { PortalBookView } from './book-view'
import { getSessionIdentity } from '@/lib/api-context'

/**
 * A client's vendor portal (decision 170): the client-branded door for its
 * suppliers, and the sixth door of the Websites module (2026-12-12). It wears
 * the same three layers as the agency door (template, skin, the client's own
 * branding) and opens the same way: the supplier's problem in line one, the
 * record's proof, one action ("Become a supplier"). Never Etyme's look.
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
  const name = site.look.displayName ?? site.name
  // A visitor (a supplier, most often) reads the jobs and the ask first; the
  // team's own book is drawn up top only for someone signed in (UI defect R5,
  // "portal 401 and empty Your book", 2026-12-13).
  const signedIn = Boolean(await getSessionIdentity().catch(() => null))
  const open = site.openPositions.length === 0 ? (
    <div className="empty-state flex items-start gap-4 rounded-[12px] border border-dashed p-5" data-empty="jobs">
      <div><b>No job is open to any supplier today</b><p className="d-line">{name} invites its suppliers to each job directly.</p></div>
    </div>
  ) : (
    <ul className="d-lanes" data-open-jobs>
      {site.openPositions.map((p) => (
        <li key={p.id} data-open-job={p.id}>
          <h3>{p.title}</h3>
          <p>{[p.location, p.heads > 1 ? `${p.heads} people` : null, `open ${p.openFor}`].filter(Boolean).join(' · ')}</p>
          {p.skills.length > 0 && <p>{p.skills.slice(0, 6).join(' · ')}</p>}
        </li>
      ))}
    </ul>
  )
  return (
    <PortalDoorView
      site={site}
      parts={{
        book: signedIn ? <PortalBookView slug={slug} firm={name} signedIn /> : null,
        open,
        become: <><h2>Become a supplier</h2><Ask source="GENERATED_SITE" firm={{ slug, name: site.name }} asSupplier />{!signedIn && <PortalBookView slug={slug} firm={name} signedIn={false} />}</>,
      }}
    />
  )
}
