import { GuidesHomeView } from '@/lib/public-site/docs-page'
import { GUIDES_HOME } from '@/lib/public-site/docs/guides'

export const metadata = { title: 'Guides — documentation', description: GUIDES_HOME.lede }

export default function Page() {
  return <GuidesHomeView />
}
