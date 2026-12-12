import { PartyPageView, partyMetadata } from '@/lib/public-site/party-page'
// The clients door (decision 213, item 5): no tabs and no map yet, so no query and no live figures.
export const metadata = partyMetadata('clients')
export default function Page() { return <PartyPageView slug="clients" /> }
