import { notFound } from 'next/navigation'
import { GuidePageView, guideMetadata } from '@/lib/public-site/docs-page'
import { GUIDES } from '@/lib/public-site/docs/guides'

export function generateStaticParams() {
  return GUIDES.map((g) => ({ slug: g.slug }))
}

export const dynamicParams = false

export function generateMetadata({ params }: { params: { slug: string } }) {
  return guideMetadata(params.slug)
}

export default function Page({ params }: { params: { slug: string } }) {
  if (!GUIDES.some((g) => g.slug === params.slug)) notFound()
  return <GuidePageView slug={params.slug} />
}
