'use client'

import { usePageSection } from '@/components/page-section'
import { PageHead } from '@/components/ui'
import { PluginsPanel } from '@/components/settings/plugins-panel'

/**
 * Settings → Plugins (Sharath, 2026-12-07, record 182): the plugins live
 * under Settings beside Integrations, as their own tab. Owners and Admins
 * read them; only an Owner switches one (GET/PATCH /api/settings/plugins).
 */
export default function PluginsPage() {
  const eyebrow = usePageSection('/dashboard/settings')
  return (
    <div className="space-y-6">
      <PageHead eyebrow={eyebrow} title="Plugins" />
      <PluginsPanel />
    </div>
  )
}
