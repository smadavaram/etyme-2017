import { notFound } from 'next/navigation'
import { publicSite, titleOf } from '@/lib/public-site'
import { readSiteLegal } from '@/lib/public-site/site-legal-read'
import { LEGAL_TITLES } from '@/lib/public-site/site-legal'
import { DoorLegalView } from '../door-view'

/**
 * The firm's own Privacy page (Sharath, 2026-12-15), in its door's look. Every
 * door has it from day one: the firm's own text where it saved one, the
 * platform's standard text, named as such, where it has not.
 */

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const site = await publicSite(slug)
  if (!site) return { title: 'Not found' }
  return { title: `${LEGAL_TITLES.PRIVACY} · ${titleOf(site)}` }
}

export default async function FirmPrivacy({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const site = await publicSite(slug)
  if (!site) notFound()
  const legal = await readSiteLegal(site.slug, site.name, 'PRIVACY')
  return <DoorLegalView site={site} legal={legal} />
}
