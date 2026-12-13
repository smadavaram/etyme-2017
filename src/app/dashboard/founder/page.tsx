'use client'

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { readJson } from '@/lib/read-response'
import { Panel, PageHead, Field, Input, Textarea, Check, SubmitButton, FormMessage, Chip, LoadingState, ErrorState } from '@/components/ui'
import { FOUNDER_COURSE, INSURANCE, SECTION_TITLE, type SectionKey } from '@/lib/training/founder-workbook'

/**
 * Decision 171: "Start Your AI Agency Tonight", the workbook. Seven sections,
 * each saved to her own record as she goes; the portal panel on the right
 * shows what her answers set up: lanes, the freedom-number target and the
 * five-step founder checklist. One yes applies it to her firm's page.
 * Finish or skip: setup is never blocked.
 */

type Json = Record<string, unknown>
interface View {
  branch: 'EMPLOYED' | 'OWNER'
  sections: Partial<Record<SectionKey, { answers: Json; result: Json; doneAt: string }>>
  approvedDepth: string | null
  appliedAt: string | null
  skippedAt: string | null
  config: { lanes: string[]; positioning: string; freedomTarget: number | null; checklist: { key: string; label: string; done: boolean }[] }
  depth: { next: string | null; says: string }
}

const money = (n: unknown) => (typeof n === 'number' ? `$${Math.round(n).toLocaleString('en-US')}` : '—')
const n = (v: FormDataEntryValue | null) => (v === null || v === '' ? null : Number(v))

function Section({ k, n: num, saved, children }: { k: SectionKey; n: number; saved: (k: SectionKey) => ReactNode; children: ReactNode }) {
  return (
    <Panel title={`${num}. ${SECTION_TITLE[k]}`} action={saved(k)}>
      <div data-section={k} className="space-y-3">{children}</div>
    </Panel>
  )
}

export default function FounderWorkbookPage() {
  const [view, setView] = useState<View | null>(null)
  const [fail, setFail] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ section: string; tone: 'ok' | 'error'; text: string } | null>(null)
  const [pending, setPending] = useState<string | null>(null)

  const load = useCallback(async () => {
    const r = await fetch('/api/founder', { cache: 'no-store' })
    const j = await readJson(r)
    if (!r.ok) return setFail(j?.error?.message ?? 'The workbook could not load.')
    setView(j.data)
  }, [])
  useEffect(() => { void load() }, [load])

  async function send(section: string, body: Json) {
    setPending(section)
    setMsg(null)
    let r: Response, j: Json & { data?: Json; error?: { message?: string } }
    try {
      r = await fetch('/api/founder', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      j = await readJson(r)
    } finally {
      setPending(null)
    }
    if (!r.ok) return setMsg({ section, tone: 'error', text: j?.error?.message ?? 'That did not save.' })
    setView(j.data as unknown as View)
    setMsg({ section, tone: 'ok', text: String(j.data?.message ?? 'Saved.') })
  }

  const save = (section: SectionKey, answers: Json, extra: Json = {}) => send(section, { act: 'section', section, answers, ...extra })

  if (fail) return <ErrorState says={fail} />
  if (!view) return <LoadingState />
  const res = (k: SectionKey) => (view.sections[k]?.result ?? null) as Json | null
  const ans = (k: SectionKey) => (view.sections[k]?.answers ?? {}) as Json
  const note = (k: string) => (msg?.section === k ? <FormMessage tone={msg.tone}>{msg.text}</FormMessage> : null)
  const done = (k: SectionKey) => (view.sections[k] ? <Chip tone="verified">Saved</Chip> : <Chip tone="passive">To do</Chip>)


  return (
    <div className="mx-auto max-w-6xl">
      <PageHead eyebrow="Founder course" title={FOUNDER_COURSE.title} subtitle={FOUNDER_COURSE.line}
        actions={<div className="flex flex-wrap gap-3 text-[13px]">
          <a className="underline" href="/learnai#founder-course" data-founder-lessons>Read the lessons</a>
          <a className="underline" href="/api/founder?export=1">Download my workbook</a>
          {!view.skippedAt && <button type="button" className="underline text-etyme-muted" onClick={() => send('skip', { act: 'skip' })}>Skip for now</button>}
        </div>} />
      {msg?.section === 'skip' && <FormMessage tone={msg.tone}>{msg.text}</FormMessage>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-6">
          <Section saved={(k) => done(k)} k="strengths" n={1}>
            <form aria-label="Strengths" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save('strengths', { strengths: String(f.get('strengths') ?? '') }) }} className="space-y-3">
              <Field label="Your strengths" help="Skills and trades you know well, separated by commas.">
                <Textarea name="strengths" rows={2} defaultValue={String(ans('strengths').strengths ?? '')} />
              </Field>
              <SubmitButton tone="secondary" pending={pending === 'strengths'}>Find my niche</SubmitButton>
              {note('strengths')}
            </form>
            {res('strengths') && <p data-result="niche" className="text-[14px]"><b>{String(res('strengths')!.positioning)}</b></p>}
          </Section>

          <Section saved={(k) => done(k)} k="market" n={2}>
            <form aria-label="Market" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save('market', { evidence: String(f.get('evidence') ?? '') }) }} className="space-y-3">
              <Field label="Your own evidence" help="One per line: a buyer you spoke to, a job you saw. Your record's open job requests are read for you.">
                <Textarea name="evidence" rows={3} defaultValue={String(ans('market').evidence ?? '')} />
              </Field>
              <SubmitButton tone="secondary" pending={pending === 'market'}>Check demand</SubmitButton>
              {note('market')}
            </form>
            {res('market') && (
              <div data-result="market" className="text-[14px]">
                <p><b>{String(res('market')!.says)}</b></p>
                <ul className="mt-1 list-disc pl-5 text-etyme-muted">{((res('market')!.evidence as { source: string; says: string }[]) ?? []).map((e, i) => <li key={i}>{e.source === 'RECORD' ? 'Record: ' : 'You: '}{e.says}</li>)}</ul>
              </div>
            )}
          </Section>

          <Section saved={(k) => done(k)} k="freedom" n={3}>
            <form aria-label="Freedom number" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); const branch = String(f.get('branch')); void save('freedom', { baseSalary: n(f.get('baseSalary')), monthlyCosts: n(f.get('monthlyCosts')), monthlyDraw: n(f.get('monthlyDraw')), savings: n(f.get('savings')), monthsToFirstRevenue: n(f.get('monthsToFirstRevenue')), monthlyProfitNow: n(f.get('monthlyProfitNow')) }, { branch }) }} className="grid gap-3 sm:grid-cols-2">
              <Field label="Where you start" className="sm:col-span-2">
                <select aria-label="Where you start" name="branch" defaultValue={view.branch} className="input">
                  <option value="EMPLOYED">I am employed and starting out</option>
                  <option value="OWNER">I already own a business</option>
                </select>
              </Field>
              <Field label="Base salary a year ($)" help="If you are employed."><Input name="baseSalary" type="number" min={0} defaultValue={String(ans('freedom').baseSalary ?? '')} /></Field>
              <Field label="Monthly costs ($)" help="If you own a business."><Input name="monthlyCosts" type="number" min={0} defaultValue={String(ans('freedom').monthlyCosts ?? '')} /></Field>
              <Field label="Monthly draw ($)" help="What you pay yourself, if you own a business."><Input name="monthlyDraw" type="number" min={0} defaultValue={String(ans('freedom').monthlyDraw ?? '')} /></Field>
              <Field label="Savings ($)"><Input name="savings" type="number" min={0} defaultValue={String(ans('freedom').savings ?? '')} /></Field>
              <Field label="Months to first revenue"><Input name="monthsToFirstRevenue" type="number" min={0} defaultValue={String(ans('freedom').monthsToFirstRevenue ?? '')} /></Field>
              <Field label="Monthly profit now ($)" help="Leave empty before your first client."><Input name="monthlyProfitNow" type="number" min={0} defaultValue={String(ans('freedom').monthlyProfitNow ?? '')} /></Field>
              <div className="sm:col-span-2"><SubmitButton tone="secondary" pending={pending === 'freedom'}>Work out my freedom number</SubmitButton>{note('freedom')}</div>
            </form>
            {res('freedom') && (
              <div data-result="freedom" className="text-[14px]">
                <ul className="space-y-1">{((res('freedom')!.says as string[]) ?? []).map((s) => <li key={s}>{s}</li>)}</ul>
                <p className="mt-2 text-[13px] text-etyme-muted">The ladder: ① freedom number → ② scale → ③ profitability.{res('freedom')!.stage ? ` You are at step ${String(res('freedom')!.stage)}.` : ''}</p>
              </div>
            )}
            <div data-depth className="rounded-box border border-etyme-rule p-3 text-[13.5px]">
              <p><b>Agent recommends:</b> {view.depth.says} {view.approvedDepth && <Chip tone="verified">Approved: {view.approvedDepth}</Chip>}</p>
              <p className="text-etyme-muted">Staffing → pods → managed services → training → products.</p>
              {view.depth.next && view.approvedDepth !== view.depth.next && (
                <button type="button" className="mt-2 underline" onClick={() => send('depth', { act: 'depth' })}>Approve {view.depth.next} as my next step</button>
              )}
              {note('depth')}
            </div>
          </Section>

          <Section saved={(k) => done(k)} k="signals" n={4}>
            <form aria-label="Buy signals" onSubmit={(e) => { e.preventDefault(); void save('signals', {}) }} className="space-y-3">
              <p className="text-[13.5px] text-etyme-muted">Read from your record: job requests sent to you, leads and questions.</p>
              <SubmitButton tone="secondary" pending={pending === 'signals'}>Read my buy signals</SubmitButton>
              {note('signals')}
            </form>
            {res('signals') && (
              <div data-result="signals" className="text-[14px]">
                <p><b>{res('signals')!.verdict === 'SIGNALS' ? 'Signals seen.' : 'No evidence yet.'}</b></p>
                <ul className="list-disc pl-5 text-etyme-muted">{((res('signals')!.evidence as string[]) ?? []).map((s) => <li key={s}>{s}</li>)}</ul>
                <p className="mt-1 text-[13px] text-etyme-muted">{String(res('signals')!.agent)}</p>
              </div>
            )}
          </Section>

          <Section saved={(k) => done(k)} k="profit" n={5}>
            <form aria-label="Profit" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save('profit', { billRate: n(f.get('billRate')), payRate: n(f.get('payRate')), hoursPerMonth: n(f.get('hoursPerMonth')), contractors: n(f.get('contractors')), teamSeats: n(f.get('teamSeats')), creditsPerMonth: n(f.get('creditsPerMonth')), paidThroughEtyme: f.get('paidThroughEtyme') === 'on' }) }} className="grid gap-3 sm:grid-cols-3">
              <Field label="Bill rate ($/hr)"><Input name="billRate" type="number" min={0} step="0.01" defaultValue={String(ans('profit').billRate ?? '')} /></Field>
              <Field label="Pay rate ($/hr)"><Input name="payRate" type="number" min={0} step="0.01" defaultValue={String(ans('profit').payRate ?? '')} /></Field>
              <Field label="Hours a month"><Input name="hoursPerMonth" type="number" min={0} defaultValue={String(ans('profit').hoursPerMonth ?? '')} /></Field>
              <Field label="Contractors"><Input name="contractors" type="number" min={0} defaultValue={String(ans('profit').contractors ?? '')} /></Field>
              <Field label="Team seats"><Input name="teamSeats" type="number" min={0} defaultValue={String(ans('profit').teamSeats ?? '')} /></Field>
              <Field label="Credits a month ($)"><Input name="creditsPerMonth" type="number" min={0} defaultValue={String(ans('profit').creditsPerMonth ?? '')} /></Field>
              <div className="sm:col-span-3"><Check name="paidThroughEtyme" label="Clients pay through Etyme (2% applies)" defaultChecked={ans('profit').paidThroughEtyme !== false} /></div>
              <div className="sm:col-span-3"><SubmitButton tone="secondary" pending={pending === 'profit'}>Show how I profit</SubmitButton>{note('profit')}</div>
            </form>
            {res('profit') && (
              <div data-result="profit" className="overflow-x-auto text-[14px]">
                <table className="w-full tabular-nums"><tbody>
                  {((res('profit')!.lines as { label: string; monthly: number; kind: string }[]) ?? []).map((l) => (
                    <tr key={l.label} className="border-b border-etyme-rule"><td className="py-1">{l.label}</td><td className="py-1 text-right">{l.kind === 'OUT' ? '−' : ''}{money(l.monthly)}</td></tr>
                  ))}
                </tbody></table>
                <p className="mt-2"><b>{String(res('profit')!.says)}</b></p>
              </div>
            )}
          </Section>

          <Section saved={(k) => done(k)} k="insurance" n={6}>
            <form aria-label="Insurance" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save('insurance', { have: INSURANCE.filter((c) => f.get(c.key) === 'on').map((c) => c.key) }) }} className="space-y-2">
              {INSURANCE.map((c) => <div key={c.key}><Check name={c.key} label={c.label} defaultChecked={Array.isArray(ans('insurance').have) && (ans('insurance').have as string[]).includes(c.key)} /></div>)}
              <SubmitButton tone="secondary" pending={pending === 'insurance'}>Save my cover</SubmitButton>
              {note('insurance')}
            </form>
            {res('insurance') && <p data-result="insurance" className="text-[14px]"><b>{String(res('insurance')!.done)} of {String(res('insurance')!.total)} covered.</b></p>}
          </Section>

          <Section saved={(k) => done(k)} k="partners" n={7}>
            <form aria-label="Partners" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void save('partners', { ownershipMultiplies: f.get('ownershipMultiplies') === 'on' }) }} className="space-y-3">
              <Check name="ownershipMultiplies" label="A partner's ownership would multiply what I can do" defaultChecked={ans('partners').ownershipMultiplies === true} />
              <div><SubmitButton tone="secondary" pending={pending === 'partners'}>Decide</SubmitButton></div>
              {note('partners')}
            </form>
            {res('partners') && <p data-result="partners" className="text-[14px]"><b>{String(res('partners')!.says)}</b></p>}
          </Section>
        </div>

        <aside className="space-y-4 lg:sticky lg:top-6 lg:self-start" data-portal>
          <Panel title="Your portal">
            <div className="space-y-3 text-[14px]">
              <div>
                <p className="eyebrow">Freedom number</p>
                <p data-target className="headline-serif text-[28px] tabular-nums">{view.config.freedomTarget === null ? 'Not set' : `${money(view.config.freedomTarget)}/mo`}</p>
              </div>
              <div>
                <p className="eyebrow">Your lanes</p>
                <ul data-lanes className="mt-1 flex flex-wrap gap-1.5">{view.config.lanes.length ? view.config.lanes.map((l) => <li key={l}><Chip tone="action">{l}</Chip></li>) : <li className="text-etyme-muted">Not chosen yet</li>}</ul>
              </div>
              <div>
                <p className="eyebrow">Founder checklist</p>
                <ol data-checklist className="mt-1 space-y-1">{view.config.checklist.map((c, i) => (
                  <li key={c.key} data-done={c.done ? 'yes' : 'no'} className="flex items-center gap-2"><span aria-hidden>{c.done ? '✓' : `${i + 1}`}</span><span className={c.done ? 'text-etyme-verified' : ''}>{c.label}</span></li>
                ))}</ol>
              </div>
              <SubmitButton tone="primary" pending={pending === 'apply'} disabled={!view.config.lanes.length} whyDisabled="Finish your strengths first." onClick={() => send('apply', { act: 'apply' })}>
                {view.appliedAt ? 'Update my portal' : 'Set up my portal'}
              </SubmitButton>
              {note('apply')}
              {view.appliedAt && <p className="text-[13px]"><a className="underline" href="/dashboard/settings">See your site in Settings</a></p>}
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  )
}
