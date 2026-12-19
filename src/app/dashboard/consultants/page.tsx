'use client'

import { HelpTip } from '@/components/help-tip'
import { formatDay, formatMonth } from '@/lib/format-date'
import { readBench } from '@/lib/bench-filter'
import type { Proof } from '@/lib/training/proof'
import { educationEmptySays, type EducationShown } from '@/lib/consultant-portfolio/education'
import { useEffect, useState, useCallback } from 'react'
import { compact } from '@/lib/money-display'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { READING_BADGE, cardLines, confirmedFrom, type ReadProposal } from '@/lib/candidate-onboarding/resume-reading'
import { ListSurface, type Column } from '@/components/list-surface'
import { hasPermission } from '@/lib/permissions'
import { useSession } from '@/components/session-provider'
import { ProfileEditor } from './profile-editor'
import { SignInLink } from '@/app/dashboard/conversations/sign-in-link'
import { addConsultantBody } from '@/lib/consultant-portfolio/forms'
import { ownEmployeeOffered, OWN_EMPLOYEE_LABEL, OWN_EMPLOYEE_HELP, ownEmployeeSavingSays } from '@/lib/consultant-portfolio/own-employee'
import { mayAddConsultant, whoAddsSays } from '@/lib/consultant-portfolio/who-adds'
import { consultantsPageUrl, pagesAfterFirst } from '@/lib/consultant-portfolio/list-pages'
import { wordFor, listingRates, ADD_TIER_OPTION, savingSays, addSkillTags, payShown, STANDING_WORD, rateBoxLabel, tierShown, TIER_BEFORE_YES, offersSend, sampleRowSays, type BenchStanding } from '@/lib/bench-filter'
import { usePageSection } from '@/components/page-section'
import { pageFraming } from '@/lib/page-framing'
import { sidebarPropsFrom } from '@/components/shell/sidebar-props'
import { ENGAGEMENT_WORDS } from '@/lib/award/hire-terms'
import { RefusedState, LoadingState } from '@/components/ui'
import { useFirmCurrency } from './firm-currency'
import { InviteCandidatesDialog } from './invite-candidates'
import { openFromAddress } from '@/lib/consultant-portfolio/open-from-link'
import { resendListingId } from '@/lib/consultant-portfolio/bench-invites'
import { nudgeBody } from '@/lib/consultant-portfolio/forms'
import { readJson } from '@/lib/read-response'
import { alreadyKept } from '@/lib/consultant-portfolio/already-kept'
import { recordFacts, currentResume, resumeUploadForm, NOT_SET } from '@/lib/consultant-portfolio/record-facts'
import { InternalStaffSwitch } from '@/components/bench/internal-staff-switch'
import { internalStaffSwitchShown } from '@/lib/consultant-portfolio/internal-staff-row'
import { useCandidateGroups, GroupFilter, GroupBulkButtons, AddToGroupDialog, ManageGroupsDialog, removeFromGroup } from './groups'
import { rowsOfGroup } from '@/lib/candidate-groups'

/**
 * Consultants working surface — the company's talent pool.
 *
 * CLAUDE.md design system:
 *   Working surfaces: "Tables, search, filters, bulk, density"
 *   "Tabular figures, tight rows"
 *   "User finds and acts fast"
 *
 * Consultants live on the sell side — retained and marketing bench.
 * The page surfaces availability, skills, work auth, and tier at a glance.
 * Row click opens a detail drawer (right-side slide).
 */

// ── Types ──────────────────────────────────────────────────

interface Consultant {
  id: string
  personId: string
  name: string
  email: string
  headline: string | null
  skills: string[]
  location: string | null
  workAuth: string | null
  /** Her phone (decision 211); null where nobody wrote one, or before her yes on her own record. */
  phone?: string | null
  /** Decision 211 addition 3: the public link's badge, and its address once she said yes. */
  publicLink?: { state: 'PUBLIC' | 'ASKED' | 'PRIVATE'; badge: string; url: string | null; canAsk?: boolean }
  onboarding?: { state: 'NOT_ASKED' | 'ASKED' | 'ACCEPTED'; badge: string }
  /** Decision 211: her I-9 Section 1 and background consent, after her yes to our onboarding. */
  documents?: { i9: string; i9Done: boolean; consent: string; consentDone: boolean; papers?: { id: string; name: string; examined: boolean; url: string }[] } | null
  availableFrom: string | null
  visibility: string
  tier: string | null
  rateMin: number | null
  rateMax: number | null
  /** Cents an hour, where this seat reads pay. */
  rateFloor?: number | null
  /** What the firm stated it would pay them, cents an hour, where this seat reads pay. Never a bill rate. */
  payRateCents?: number | null
  /** This firm's own note, from its bench listing. */
  notes?: string | null
  /** The person's own words, under the firm's view above; the profile editor starts from these. */
  own?: { headline: string | null; skills: string[]; location: string | null }
  /** Where they stand against the one bench list Today and Ask Etyme read; null where this seat does not read the bench. */
  standing?: BenchStanding | null
  /** What they said to this firm's listing: INVITED · GRANTED · DECLINED, or null with no listing. */
  consent?: string | null
  /** Whose record this is to change: this firm's to keep, or theirs (`recordKeptBy`). */
  keptBy?: 'FIRM' | 'THEM'
  /** Whether this firm has a listing for them, where its own words are kept. */
  listed?: boolean
  /** The résumé's education lines, read only; null where the résumé was never read for them. */
  education?: EducationShown[] | null
  /** This firm's live listing for them, where there is one: the one Resend sends again. */
  listings?: { id: string; consent?: string | null }[]
  /** An address no email can reach (a sample person): no Resend is offered (`offersSend`). */
  sample?: boolean
}

/** The firm's bench as Today and Ask Etyme count it (`benchAt`), and who was asked and has not answered. */
interface BenchCount {
  count: number
  invited: number
}

// ── Add Consultant Modal ───────────────────────────────────

/** The currencies a firm most often pays people in, offered beside the pay; the firm's own is always offered. */
const PAY_CURRENCIES = ['USD', 'INR', 'GBP', 'EUR', 'CAD', 'AUD', 'MXN', 'BRL', 'VND', 'PHP']

function AddConsultantModal({
  onClose,
  onCreated,
  mailOn = false,
  offerOwnEmployee = false,
  kept = [],
  onOpen,
  onResend,
}: {
  onClose: () => void
  onCreated: (says: string, copyText?: string | null) => void
  mailOn?: boolean
  /** Whether "Our own W-2 employee" is offered: never at a client (`ownEmployeeOffered`). */
  offerOwnEmployee?: boolean
  /** The firm's own list, as the page loaded it: the only rows the early check reads. */
  kept?: Consultant[]
  /** Opens a person's record on this page. */
  onOpen?: (row: Consultant) => void
  /** Sends a waiting invitation again, by the row's own Resend door. */
  onResend?: (row: Consultant, listingId: string) => void
}) {
  // Rates typed here are in the firm’s own currency, by its own exponent.
  const currency = useFirmCurrency()
  const [form, setForm] = useState({
    name: '',
    email: '',
    headline: '',
    // Tags, not comma text: a skill is ended by Enter or a comma and
    // removed with its ×. The draft is what is typed and not yet a tag.
    skills: [] as string[],
    skillDraft: '',
    location: '',
    workAuth: '',
    // Decision 211: her phone, on every record.
    phone: '',
    // Adding somebody also asks them to join your bench — said on the
    // form, with the choice of who sees them and at what rate, rather
    // than done in silence (bench tester, 2026-10-01).
    tier: 'MARKETING' as 'MARKETING' | 'RETAINED',
    rateMin: '',
    rateMax: '',
    // What the firm would pay them when it places them, if it knows
    // already (2026-10-06). Optional; they read it beside their yes.
    termsEngagementType: '' as '' | 'W2' | 'IND_1099',
    termsPay: '',
    // The currency of that pay. Blank reads as the firm's own; a US firm
    // paying somebody in India picks INR here.
    termsPayCurrency: '',
    // The firm's own note, kept on its listing and read by nobody else.
    notes: '',
    ownEmployee: false,
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  // Somebody this firm already keeps, said beside Email as soon as the
  // address is whole, from the firm's own list and nothing else (A4).
  const match = alreadyKept(form.email, kept, true)

  /**
   * Checked here rather than left to the browser.
   *
   * `type="email" required` looks like free validation and is not: the
   * browser refuses to submit, `handleSubmit` never runs, and the error
   * banner below never fires. Inside a modal on a phone the native bubble
   * has nowhere to appear, so the button simply does nothing and says
   * nothing — which is what a real person hit.
   */
  function problems(): Record<string, string> {
    const p: Record<string, string> = {}

    if (form.name.trim().length < 2) {
      p.name = 'A name, so somebody can be told who this is about.'
    }

    const email = form.email.trim()
    if (!email) {
      p.email = 'An email — this is how they are invited and how they sign in.'
    } else if (!email.includes('@') || !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(email)) {
      // Names it, because "invalid email" leaves somebody staring at a
      // field they have already read twice.
      p.email = `"${email}" is not an email address. It needs an @ and a domain, like name@company.example.`
    } else if (match?.blocks) {
      // The route would ask nobody: said before the press, not after.
      p.email = match.says
    }

    return p
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const found = problems()
    setFieldErrors(found)
    if (Object.keys(found).length > 0) {
      setError(Object.values(found)[0])
      return
    }

    const rates = listingRates({ min: form.rateMin, max: form.rateMax }, null, currency)
    if (!rates.ok) {
      setError(rates.says)
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      const res = await fetch('/api/consultants', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        // What the form posts is built in one place the route's own
        // reader is tested against (`addConsultantBody`, lib/consultant-portfolio/forms).
        body: JSON.stringify(addConsultantBody({ ...form, ownEmployee: offerOwnEmployee && form.ownEmployee }, rates, currency)),
      })

      if (!res.ok) {
        // Parsed inside the failure branch, so an empty body threw
        // from the error handler itself and the message below never
        // ran.
        const body = await res.json().catch(() => ({}) as any)
        setError(body.error?.message ?? 'Failed to create consultant')
        // The API says which field it refused. Showing it beside the
        // field beats a banner the eye has already skipped.
        if (body.error?.field) {
          setFieldErrors({ [body.error.field]: body.error.message })
        }
        return
      }

      const body = await res.json().catch(() => ({}) as any)
      onCreated(body.data?.message ?? `${form.name.trim()} is added.`, body.data?.copyText ?? null)
      onClose()
    } catch {
      setError('Network error. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30" onClick={onClose}>
      <div className="card w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto animate-slide-up" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-lg font-semibold">Add consultant</h2>
          <button onClick={onClose} className="text-etyme-muted hover:text-etyme-ink p-1">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M15 5l-10 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {error && (
          <div className="mb-4 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          {/* One column at every width, name then email, both first.
              Side by side, "Full name" and "Email" read as first name and
              last name to anybody moving fast — which is exactly what
              happened: a surname typed into the email field, and a button
              that then did nothing. The email is the identifier, so it is
              asked before anything else about them (fix list A4). */}
          <div className="space-y-4">
            <div>
              <label htmlFor="add-name" className="block text-xs font-semibold text-etyme-muted mb-1">Full name *</label>
              {/* required says so to a screen reader; noValidate on the
                  form keeps the browser from refusing silently, so
                  problems() still runs and says the sentence. */}
              <input
                id="add-name"
                type="text"
                required
                aria-required="true"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                aria-invalid={!!fieldErrors.name}
                className={`w-full px-3 py-2 text-sm border rounded-lg
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action
                           ${fieldErrors.name ? 'border-etyme-attention' : 'border-etyme-rule'}`}
                placeholder="First and last name"
              />
              {fieldErrors.name && (
                <p className="mt-1 text-[12px] text-etyme-attention">{fieldErrors.name}</p>
              )}
            </div>
            <div>
              <label htmlFor="add-email" className="block text-xs font-semibold text-etyme-muted mb-1">Email *</label>
              {/* type=email for the phone keyboard. The checking is
                  ours — see problems() — because the browser's version
                  refuses silently inside a modal. */}
              <input
                id="add-email"
                type="email"
                required
                aria-required="true"
                inputMode="email"
                autoComplete="off"
                value={form.email}
                onChange={(e) => { setForm({ ...form, email: e.target.value }); if (fieldErrors.email) setFieldErrors({ ...fieldErrors, email: '' }) }}
                aria-invalid={!!fieldErrors.email || !!match?.blocks}
                aria-describedby={match ? 'add-email-kept' : undefined}
                className={`w-full px-3 py-2 text-sm border rounded-lg
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action
                           ${fieldErrors.email || match?.blocks ? 'border-etyme-attention' : 'border-etyme-rule'}`}
                placeholder="name@company.example"
              />
              {fieldErrors.email && fieldErrors.email !== match?.says && (
                <p className="mt-1 text-[12px] text-etyme-attention">{fieldErrors.email}</p>
              )}
              {/* Somebody already on this firm's own list: said here, with
                  the one act that moves it on, before the rest is typed. */}
              {match && (
                <div id="add-email-kept" className={`mt-1 text-[12px] ${match.blocks ? 'text-etyme-attention' : 'text-etyme-muted'}`}>
                  <p>{match.says}</p>
                  {match.act === 'RESEND' && match.listingId && onResend ? (
                    <button type="button" onClick={() => { onResend(match.row, match.listingId!); onClose() }}
                      className="mt-1 text-etyme-action-press hover:underline">
                      {match.actWords}
                    </button>
                  ) : onOpen ? (
                    <button type="button" onClick={() => { onOpen(match.row); onClose() }}
                      className="mt-1 text-etyme-action-press hover:underline">
                      {match.actWords}
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-etyme-muted mb-1">Headline</label>
            <input aria-label="Headline"
              type="text"
              value={form.headline}
              onChange={(e) => setForm({ ...form, headline: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                         focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
              placeholder="ICU travel nurse, or validation engineer"
            />
          </div>

          <div>
            <label htmlFor="add-skills" className="block text-xs font-semibold text-etyme-muted mb-1">Skills</label>
            <div className="w-full px-2 py-1.5 border border-etyme-rule rounded-lg bg-white flex flex-wrap gap-1.5
                            focus-within:ring-2 focus-within:ring-etyme-action/20 focus-within:border-etyme-action">
              {form.skills.map((skill) => (
                <span key={skill} className="chip chip--passive inline-flex items-center gap-1">
                  {skill}
                  <button
                    type="button"
                    aria-label={`Remove ${skill}`}
                    onClick={() => setForm({ ...form, skills: form.skills.filter((s) => s !== skill) })}
                    className="text-etyme-muted hover:text-etyme-ink"
                  >
                    ×
                  </button>
                </span>
              ))}
              <input
                id="add-skills"
                type="text"
                value={form.skillDraft}
                onChange={(e) => {
                  const typed = e.target.value
                  // A comma ends a skill, typed or pasted.
                  if (typed.includes(',')) {
                    setForm({ ...form, skills: addSkillTags(form.skills, typed), skillDraft: '' })
                  } else {
                    setForm({ ...form, skillDraft: typed })
                  }
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    // Enter ends a skill here; it does not save the form.
                    e.preventDefault()
                    setForm({ ...form, skills: addSkillTags(form.skills, form.skillDraft), skillDraft: '' })
                  } else if (e.key === 'Backspace' && !form.skillDraft && form.skills.length > 0) {
                    setForm({ ...form, skills: form.skills.slice(0, -1) })
                  }
                }}
                onBlur={() => {
                  if (form.skillDraft.trim()) {
                    setForm({ ...form, skills: addSkillTags(form.skills, form.skillDraft), skillDraft: '' })
                  }
                }}
                className="flex-1 min-w-[8rem] px-1 py-0.5 text-sm focus:outline-none"
                placeholder={form.skills.length === 0 ? 'Type a skill, then Enter — ICU nursing, GMP validation' : ''}
              />
            </div>
            <p className="mt-1 text-[12px] text-etyme-muted">Press Enter or a comma after each skill.</p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-etyme-muted mb-1">Location</label>
              <input aria-label="Location"
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
                placeholder="City, and state or country"
              />
            </div>
            <div>
              <label htmlFor="add-work-auth" className="block text-xs font-semibold text-etyme-muted mb-1">Work authorization</label>
              <select
                id="add-work-auth"
                value={form.workAuth}
                onChange={(e) => setForm({ ...form, workAuth: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg bg-white
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
              >
                <option value="">Select…</option>
                <option value="US_CITIZEN">US citizen</option>
                <option value="GC">Green Card</option>
                <option value="H1B">H-1B</option>
                <option value="OPT">OPT</option>
                <option value="EAD">EAD</option>
                <option value="TN">TN</option>
                <option value="L1">L-1</option>
                <option value="GBP_SW">UK Skilled Worker</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="add-phone" className="block text-xs font-semibold text-etyme-muted mb-1">Phone</label>
            <input
              id="add-phone"
              type="tel"
              inputMode="tel"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              aria-invalid={!!fieldErrors.phone}
              className={`w-full px-3 py-2 text-sm border rounded-lg
                         focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action
                         ${fieldErrors.phone ? 'border-etyme-attention' : 'border-etyme-rule'}`}
              placeholder="+1 555 0100"
            />
            {fieldErrors.phone && (
              <p className="mt-1 text-[12px] text-etyme-attention">{fieldErrors.phone}</p>
            )}
          </div>

          <div>
            <label htmlFor="add-notes" className="block text-xs font-semibold text-etyme-muted mb-1">Notes</label>
            <textarea
              id="add-notes"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              rows={2}
              className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg
                         focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
              placeholder="Your own note. Kept on your bench listing; nobody else reads it."
            />
          </div>

          {offerOwnEmployee && (
            <label className="flex items-start gap-2 text-sm text-etyme-ink">
              <input type="checkbox" checked={form.ownEmployee}
                onChange={(e) => setForm({ ...form, ownEmployee: e.target.checked })} className="mt-1" />
              <span><span className="font-semibold">{OWN_EMPLOYEE_LABEL}</span><br /><span className="text-xs text-etyme-muted">{OWN_EMPLOYEE_HELP}</span></span>
            </label>
          )}

          {!form.ownEmployee && (<>
          {/* Their bench listing: who sees them once they say yes, and at what rate. */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="add-tier" className="block text-xs font-semibold text-etyme-muted mb-1">Who sees them</label>
              <select
                id="add-tier"
                value={form.tier}
                onChange={(e) => setForm({ ...form, tier: e.target.value as 'MARKETING' | 'RETAINED' })}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg bg-white
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
              >
                <option value="MARKETING">{ADD_TIER_OPTION.MARKETING}</option>
                <option value="RETAINED">{ADD_TIER_OPTION.RETAINED}</option>
              </select>
            </div>
            <div>
              <label htmlFor="add-rate-min" className="block text-xs font-semibold text-etyme-muted mb-1">{rateBoxLabel('LOW', currency)}</label>
              <input id="add-rate-min" type="number" min="0" step="0.01" value={form.rateMin}
                onChange={(e) => setForm({ ...form, rateMin: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg tabular-nums" />
            </div>
            <div>
              <label htmlFor="add-rate-max" className="block text-xs font-semibold text-etyme-muted mb-1">{rateBoxLabel('HIGH', currency)}</label>
              <input id="add-rate-max" type="number" min="0" step="0.01" value={form.rateMax}
                onChange={(e) => setForm({ ...form, rateMax: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg tabular-nums" />
            </div>
          </div>
          {/* Pay terms, optional and last, under the one line that says so
              (fix list A4). Only the two a person added here can have:
              "through their own company" needs their company on record
              first, and "employed by another firm" is that firm's to put
              forward. */}
          <div className="pt-2 border-t border-etyme-rule">
            <p className="text-xs font-semibold text-etyme-ink">Pay terms (optional)</p>
            <p className="text-xs text-etyme-muted mt-0.5">
              If you fill these in, they see them when they are asked and agree them by saying yes.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="add-terms-type" className="block text-xs font-semibold text-etyme-muted mb-1">How you would pay them</label>
              <select
                id="add-terms-type"
                value={form.termsEngagementType}
                onChange={(e) => setForm({ ...form, termsEngagementType: e.target.value as '' | 'W2' | 'IND_1099' })}
                className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg bg-white
                           focus:outline-none focus:ring-2 focus:ring-etyme-action/20 focus:border-etyme-action"
              >
                <option value="">Not decided yet</option>
                <option value="W2">{ENGAGEMENT_WORDS.W2}</option>
                <option value="IND_1099">{ENGAGEMENT_WORDS.IND_1099}</option>
              </select>
            </div>
            <div>
              <label htmlFor="add-terms-pay" className="block text-xs font-semibold text-etyme-muted mb-1">Their pay an hour</label>
              <div className="flex gap-2">
                <input id="add-terms-pay" type="number" min="0" step="0.01" value={form.termsPay}
                  onChange={(e) => setForm({ ...form, termsPay: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-etyme-rule rounded-lg tabular-nums" />
                {/* The currency they are paid in: your firm's own unless you pick another. */}
                <select
                  id="add-terms-currency"
                  aria-label="Currency of their pay"
                  value={form.termsPayCurrency || currency}
                  onChange={(e) => setForm({ ...form, termsPayCurrency: e.target.value })}
                  className="px-2 py-2 text-sm border border-etyme-rule rounded-lg bg-white"
                >
                  {PAY_CURRENCIES.includes(currency) ? null : <option value={currency}>{currency}</option>}
                  {PAY_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              {fieldErrors.termsPayRateCents && <p className="text-xs text-etyme-attention mt-1">{fieldErrors.termsPayRateCents}</p>}
              {fieldErrors.termsPayCurrency && <p className="text-xs text-etyme-attention mt-1">{fieldErrors.termsPayCurrency}</p>}
            </div>
          </div>
          </>)}
          {/* Said plainly, right above the one button, because saving
              sends an email (outside review, 2026-10-05), or, where none
              can leave, keeps the link for staff (walk l2a, 2026-11-15). */}
          {/* Somebody the firm already keeps is not added twice: the button
              is greyed and the reason is said right above it, where it was
              a press that did nothing (press walk l3a, 2026-11-15). */}
          {match?.blocks
            ? <p id="add-blocked-says" className="text-sm text-etyme-attention pt-2">{match.says}</p>
            : <p className="text-sm text-etyme-ink pt-2">{form.ownEmployee ? ownEmployeeSavingSays(form.name, mailOn) : savingSays(form.name, mailOn)}</p>}

          <div className="flex justify-end gap-3">
            <button type="button" onClick={onClose} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting || !!match?.blocks} aria-describedby={match?.blocks ? 'add-blocked-says' : undefined}
              className="btn-primary disabled:opacity-50">
              {submitting ? 'Adding…' : form.ownEmployee ? 'Add employee' : 'Add and ask them'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

// ── Consultant Detail Drawer ───────────────────────────────

interface DrawerContract {
  id: string
  side: string
  state: string
  clientName: string | null
  rate: number
  startDate: string
  endDate: string | null
}

interface DrawerSubmission {
  id: string
  requirementTitle: string
  clientName: string
  state: string
  rate: number
  submittedAt: string
}

interface RateProgressionData {
  progression: Array<{
    date: string
    payRate: number | null
    billRate: number | null
    margin: number | null
    marginPercent: number | null
    contractType: string
    state: string
    client: string | null
    vendor: string | null
    currency: string
  }>
  /** Said when the pay on these points was withheld from this reader. */
  payWithheldSays?: string | null
  summary: {
    totalPlacements: number
    firstRate: number | null
    currentRate: number | null
    rateGrowth: number | null
    currency: string
  }
}

/** Decision 211: the record's five lines, read the same on every record. */
function RecordFacts({ consultant }: { consultant: Consultant }) {
  const [resume, setResume] = useState<{ label: string; url: string } | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)

  const load = useCallback(() => {
    fetch(`/api/me/resumes?personId=${encodeURIComponent(consultant.personId)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => setResume(currentResume(body)))
      .catch(() => setResume(null))
  }, [consultant.personId])
  useEffect(() => { load() }, [load])

  async function upload(file: File) {
    setBusy(true)
    setSaid(null)
    try {
      const out = await readJson(await fetch('/api/me/resumes', { method: 'POST', body: resumeUploadForm(consultant.personId, file) }))
      setSaid({ text: (out as { data?: { message?: string } } | null)?.data?.message ?? 'Résumé saved.', ok: true })
      load()
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  const facts = recordFacts(consultant)
  return (
    <div>
      <p className="eyebrow mb-2">Profile</p>
      <dl className="space-y-2">
        {facts.map((f) => (
          <div key={f.label} className="flex items-start justify-between gap-3">
            <dt className="text-[12px] text-etyme-muted shrink-0">{f.label}</dt>
            <dd className="text-sm text-right min-w-0 break-words">
              {f.value ? f.value : <span className="chip chip--passive">{NOT_SET}</span>}
            </dd>
          </div>
        ))}
        <div className="flex items-start justify-between gap-3">
          <dt className="text-[12px] text-etyme-muted shrink-0">Résumé</dt>
          <dd className="text-sm text-right">
            {resume === undefined ? (
              <span className="text-etyme-faint">…</span>
            ) : resume ? (
              <a href={resume.url} className="text-etyme-action-text underline">{resume.label}</a>
            ) : (
              <span className="chip chip--passive">{NOT_SET}</span>
            )}
            <label className="block mt-1 text-[12px] text-etyme-action-text cursor-pointer">
              {busy ? 'Uploading…' : resume ? 'Upload a newer résumé' : 'Upload résumé'}
              <input type="file" aria-label="Upload résumé" accept=".pdf,.doc,.docx,.txt" className="sr-only" disabled={busy}
                onChange={(e) => { const f = e.target.files?.[0]; if (f) void upload(f); e.target.value = '' }} />
            </label>
          </dd>
        </div>
      </dl>
      {said && <p className={`mt-1 text-[12px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p>}
      {resume && <ResumeReadingCard consultant={consultant} />}
    </div>
  )
}

/**
 * Decision 211 addition 2 item 2: read her résumé with AI, on her yes and
 * the company's model switch. What was read is shown on a card; only the
 * lines a person ticks are written to her profile.
 */
function ResumeReadingCard({ consultant }: { consultant: Consultant }) {
  const [busy, setBusy] = useState(false)
  const [reading, setReading] = useState<{ state: string; says: string; proposal: ReadProposal } | null>(null)
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)

  async function read() {
    setBusy(true)
    setSaid(null)
    try {
      const out = (await readJson(await fetch(`/api/consultants/${consultant.id}/resume-reading`, { method: 'POST' }))) as { data: { state: string; says: string; proposal: ReadProposal } }
      setReading(out.data)
      // Every line starts ticked except a NAICS code: a person ticks each code (decision 212).
      setTicked(new Set(cardLines(out.data.proposal).filter((l) => l.field !== 'naicsCodes').map((l) => l.key)))
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  async function save() {
    if (!reading) return
    setBusy(true)
    try {
      const confirmed: ReadProposal = confirmedFrom(reading.proposal, ticked)
      const out = (await readJson(await fetch(`/api/consultants/${consultant.id}/resume-reading`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ confirmed }),
      }))) as { data: { message: string } }
      setSaid({ text: out.data.message, ok: true })
      setReading(null)
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  const fields = reading ? cardLines(reading.proposal) : []
  return (
    <div className="mt-2" data-resume-reading>
      {!reading && (
        <button type="button" className="text-[12px] text-etyme-action-text underline disabled:opacity-40" disabled={busy} onClick={read}>
          {busy ? 'Reading…' : 'Read résumé with AI'}
        </button>
      )}
      {reading && (
        <div className="mt-1 rounded border border-etyme-rule bg-etyme-raised p-3" data-resume-reading-state={reading.state}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-medium">What was read</p>
            <span className={`chip ${reading.state === 'READ' ? 'chip--verified' : 'chip--attention'}`}>{READING_BADGE[reading.state] ?? 'Not read'}</span>
          </div>
          <p className="mt-1 text-[12px] text-etyme-muted">{reading.says}</p>
          {fields.map((l) => (
            <label key={l.key} className="mt-2 flex items-start gap-2 text-[13px]">
              <input type="checkbox" aria-label={`${l.label}: ${l.text}`} checked={ticked.has(l.key)}
                onChange={(e) => { const n = new Set(ticked); if (e.target.checked) n.add(l.key); else n.delete(l.key); setTicked(n) }} />
              <span><span className="text-etyme-muted">{l.label}:</span> {l.text}</span>
            </label>
          ))}
          <div className="mt-2 flex gap-3">
            {fields.length > 0 && (
              <button type="button" className="px-3 py-1 rounded text-[12px] font-medium bg-etyme-action text-white disabled:opacity-40" disabled={busy || ticked.size === 0} onClick={save}>
                Save to profile
              </button>
            )}
            <button type="button" className="text-[12px] text-etyme-action-text underline" onClick={() => setReading(null)}>Close</button>
          </div>
        </div>
      )}
      {said && <p className={`mt-1 text-[12px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p>}
    </div>
  )
}

/** Decision 211 addition 3: the public link on the record. The firm asks; only her yes turns it on. */
function PublicLinkRow({ consultant, mayAsk }: { consultant: Consultant; mayAsk: boolean }) {
  const [link, setLink] = useState<NonNullable<Consultant['publicLink']>>(consultant.publicLink ?? { state: 'PRIVATE', badge: 'Private', url: null })
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)
  useEffect(() => { if (consultant.publicLink) setLink(consultant.publicLink) }, [consultant.publicLink])

  async function ask() {
    setBusy(true)
    setSaid(null)
    try {
      const out = (await readJson(await fetch(`/api/consultants/${consultant.id}/public-link`, { method: 'POST' }))) as { data: { state: 'ASKED'; badge: string; url: null; message: string } }
      setLink({ state: out.data.state, badge: out.data.badge, url: null })
      setSaid({ text: out.data.message, ok: true })
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  async function copy() {
    if (!link.url) return
    const full = `${window.location.origin}${link.url}`
    try { await navigator.clipboard.writeText(full); setSaid({ text: 'Link copied.', ok: true }) }
    catch { setSaid({ text: full, ok: true }) }
  }

  const chip = link.state === 'PUBLIC' ? 'chip--verified' : link.state === 'ASKED' ? 'chip--attention' : 'chip--passive'
  return (
    <div data-public-link>
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow">Public profile link</p>
        <span className={`chip ${chip}`} data-public-link-state={link.state}>{link.badge}</span>
      </div>
      {link.state === 'PUBLIC' && link.url && (
        <div className="mt-2 flex items-center justify-between gap-3">
          <a href={link.url} target="_blank" rel="noreferrer" className="text-sm text-etyme-action-text underline break-all">{link.url}</a>
          <button type="button" className="text-[12px] text-etyme-action-text underline shrink-0" onClick={copy}>Copy link</button>
        </div>
      )}
      {link.state === 'PRIVATE' && mayAsk && link.canAsk !== false && (
        <button type="button" className="mt-2 text-[13px] text-etyme-action-text underline" disabled={busy} onClick={ask}>
          {busy ? 'Asking…' : 'Ask to make public'}
        </button>
      )}
      {said && <p role="status" className={`mt-1 text-[12px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p>}
    </div>
  )
}

/** Decision 211 addition 2 item 1: the firm requests her onboarding; only her Accept starts her part. */
function OnboardingRow({ consultant, mayAsk }: { consultant: Consultant; mayAsk: boolean }) {
  const [ob, setOb] = useState(consultant.onboarding ?? { state: 'NOT_ASKED' as const, badge: 'Not started' })
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<{ text: string; ok: boolean } | null>(null)
  useEffect(() => { if (consultant.onboarding) setOb(consultant.onboarding) }, [consultant.onboarding])

  async function request() {
    setBusy(true)
    setSaid(null)
    try {
      const out = (await readJson(await fetch(`/api/consultants/${consultant.id}/onboarding`, { method: 'POST' }))) as { data: { state: 'ASKED'; badge: string; message: string } }
      setOb({ state: out.data.state, badge: out.data.badge })
      setSaid({ text: out.data.message, ok: true })
    } catch (err: any) {
      setSaid({ text: err.message, ok: false })
    } finally {
      setBusy(false)
    }
  }

  const chip = ob.state === 'ACCEPTED' ? 'chip--verified' : ob.state === 'ASKED' ? 'chip--attention' : 'chip--passive'
  return (
    <div data-onboarding>
      <div className="flex items-center justify-between gap-3">
        <p className="eyebrow">Onboarding</p>
        <span className={`chip ${chip}`} data-onboarding-state={ob.state}>{ob.badge}</span>
      </div>
      {ob.state === 'NOT_ASKED' && mayAsk && (
        <button type="button" className="mt-2 text-[13px] text-etyme-action-text underline" disabled={busy} onClick={request}>
          {busy ? 'Requesting…' : 'Request onboarding'}
        </button>
      )}
      {consultant.documents && (
        <div className="mt-2 flex flex-wrap gap-2" data-her-documents>
          <span className={`chip ${consultant.documents.i9Done ? 'chip--verified' : 'chip--attention'}`} data-doc="i9">{consultant.documents.i9}</span>
          <span className={`chip ${consultant.documents.consentDone ? 'chip--verified' : 'chip--attention'}`} data-doc="consent">{consultant.documents.consent}</span>
          {(consultant.documents.papers ?? []).map((p) => (
            <a key={p.id} href={p.url} target="_blank" rel="noopener noreferrer" className={`chip ${p.examined ? 'chip--verified' : 'chip--attention'}`} data-doc="paper">
              {p.name}{p.examined ? '' : ', not examined'}
            </a>
          ))}
        </div>
      )}
      {said && <p role="status" className={`mt-1 text-[12px] ${said.ok ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{said.text}</p>}
    </div>
  )
}

function ConsultantDrawer({ consultant, onClose, mayEdit, mayRate, onSaved }: {
  consultant: Consultant
  onClose: () => void
  /** The seat may change the person's record (`consultants.write`). */
  mayEdit: boolean
  /** The seat reads pay, so may set the lowest rate they take. */
  mayRate: boolean
  onSaved: () => void
}) {
  const [contracts, setContracts] = useState<DrawerContract[]>([])
  const [submissions, setSubmissions] = useState<DrawerSubmission[]>([])
  const [rateProgression, setRateProgression] = useState<RateProgressionData | null>(null)
  const [loadingActivity, setLoadingActivity] = useState(true)
  // The firm's own listing for her carries the Training proof, only while the plugin is on.
  const [trainingProof, setTrainingProof] = useState<Proof | null>(null)

  // Escape closes the drawer, as it closes the Companies drawer and every
  // dialog (batch five walk, 2026-11-16).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    let live = true
    fetch('/api/bench?scope=company')
      .then((r) => (r.ok ? r.json() : null))
      .then((body) => {
        const mine = readBench(body)
        const row = [...mine.rows, ...mine.asked].find((x) => x.consultantId === consultant.id)
        if (live) setTrainingProof(row?.proof ?? null)
      })
      .catch(() => { /* supplementary */ })
    return () => { live = false }
  }, [consultant.id])

  useEffect(() => {
    async function fetchActivity() {
      setLoadingActivity(true)
      try {
        // Fetch sell + buy contracts, submissions, and rate progression in parallel
        const [sellRes, buyRes, submissionsRes, rateRes] = await Promise.all([
          fetch(`/api/contracts?side=sell&personId=${consultant.personId}`).catch(() => null),
          fetch(`/api/contracts?side=buy&personId=${consultant.personId}`).catch(() => null),
          fetch(`/api/submissions?personId=${consultant.personId}`).catch(() => null),
          fetch(`/api/consultants/${consultant.id}/rate-progression`).catch(() => null),
        ])

        const allContracts: DrawerContract[] = []

        // Show sell contracts (client engagements) — these are the meaningful ones
        if (sellRes?.ok) {
          const body = await sellRes.json()
          for (const c of body.data?.contracts ?? []) {
            allContracts.push({
              id: c.id,
              side: 'sell',
              state: c.state,
              clientName: c.clientCompany?.name ?? null,
              rate: c.billRate,
              startDate: c.startDate,
              endDate: c.endDate ?? null,
            })
          }
        }

        // Also add buy contracts that have a different context (bench/internal)
        if (buyRes?.ok) {
          const body = await buyRes.json()
          for (const c of body.data?.contracts ?? []) {
            // Only show bench/internal buy contracts — active buy contracts
            // paired with a sell contract are redundant in the drawer
            if (['BENCH_PAID', 'INTERNAL', 'TRAINING'].includes(c.state)) {
              allContracts.push({
                id: c.id,
                side: 'buy',
                state: c.state,
                clientName: c.state === 'BENCH_PAID' ? 'Bench' : c.state === 'TRAINING' ? 'Training' : 'Internal',
                rate: c.payRate,
                startDate: c.startDate,
                endDate: c.endDate ?? null,
              })
            }
          }
        }

        setContracts(allContracts)

        if (submissionsRes?.ok) {
          const body = await submissionsRes.json()
          const raw = body.data?.submissions ?? []
          setSubmissions(raw.slice(0, 5).map((s: any) => ({
            id: s.id,
            requirementTitle: s.requirement?.title ?? 'Unknown',
            clientName: s.toCompany?.name ?? s.fromCompany?.name ?? 'Unknown',
            state: s.status ?? s.state,
            rate: s.billRate,
            submittedAt: s.submittedAt ?? s.createdAt,
          })))
        }

        // Rate progression — Addendum D §D.3.3
        if (rateRes?.ok) {
          const body = await rateRes.json()
          if (body.data) {
            setRateProgression(body.data)
          }
        }
      } catch {
        // Silently fail — activity section is supplementary
      } finally {
        setLoadingActivity(false)
      }
    }
    fetchActivity()
  }, [consultant.personId])

  const activeContracts = contracts.filter(c =>
    ['IN_PROGRESS', 'VERIFIED', 'PENDING_VERIFICATION'].includes(c.state)
  )
  const pastContracts = contracts.filter(c =>
    ['ENDED', 'CANCELLED'].includes(c.state)
  )

  function contractStateLabel(state: string): string {
    const labels: Record<string, string> = {
      IN_PROGRESS: 'Active',
      VERIFIED: 'Verified',
      PENDING_VERIFICATION: 'Pending',
      DRAFT: 'Draft',
      ENDED: 'Ended',
      CANCELLED: 'Cancelled',
      BENCH_PAID: 'Bench',
      PAUSED: 'Paused',
    }
    return labels[state] ?? state
  }

  function submissionStateChip(state: string): { label: string; cls: string } {
    switch (state) {
      case 'PLACED': return { label: 'Placed', cls: 'chip--verified' }
      case 'SHORTLISTED': return { label: 'Shortlisted', cls: 'chip--action' }
      case 'INTERVIEW': return { label: 'Interview', cls: 'chip--action' }
      case 'SUBMITTED': return { label: 'Submitted', cls: 'chip--attention' }
      case 'REJECTED': return { label: 'Rejected', cls: 'chip--passive' }
      case 'OFFERED': return { label: 'Offered', cls: 'chip--verified' }
      default: return { label: state, cls: 'chip--passive' }
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20" onClick={onClose}>
      <div
        className="w-full max-w-md bg-white h-full shadow-xl overflow-y-auto animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="p-6 border-b border-etyme-rule flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold">{consultant.name}</h2>
            {consultant.headline && (
              <p className="text-[13px] text-etyme-muted mt-0.5">{consultant.headline}</p>
            )}
          </div>
          <button onClick={onClose} className="text-etyme-muted hover:text-etyme-ink p-1">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
              <path d="M5 5l10 10M15 5l-10 10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Skills, free date and rate floor, editable where the seat may
              (bench tester, 2026-09-30: there was no screen for it). */}
          {mayEdit && (
            <ProfileEditor
              consultantId={consultant.id}
              name={consultant.name}
              phone={consultant.phone ?? null}
              keptBy={consultant.keptBy ?? 'THEM'}
              listed={consultant.listed ?? false}
              skills={consultant.own?.skills ?? consultant.skills}
              availableFrom={consultant.availableFrom}
              rateFloor={consultant.rateFloor ?? null}
              firmView={{ headline: consultant.headline, skills: consultant.skills, location: consultant.location, notes: consultant.notes ?? null }}
              mayRate={mayRate}
              onSaved={onSaved}
            />
          )}

          {/* Decision 211: the same five lines on every record, each with its value or "Not set". */}
          <RecordFacts consultant={consultant} />

          <PublicLinkRow consultant={consultant} mayAsk={mayEdit} />
          <OnboardingRow consultant={consultant} mayAsk={mayEdit} />

          {/* Contact */}
          <div>
            <p className="eyebrow mb-2">Contact</p>
            <p className="text-sm">{consultant.email}</p>
            <SignInLink personId={consultant.personId} className="mt-2" />
          </div>

          {/* Skills */}
          <div>
            <p className="eyebrow mb-2">Skills</p>
            {consultant.skills.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {consultant.skills.map((skill) => (
                  <span key={skill} className="chip chip--action">{skill}</span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-etyme-muted">No skills listed</p>
            )}
          </div>

          {trainingProof && <p className="text-sm"><a href={`/dashboard/training?person=${consultant.personId}`} className="text-etyme-action-text underline">Training record</a></p>}

          {/* Education, from the résumé: what the person's own résumé says,
              each line with the line it came from. Read only here; the
              person corrects it on their own page. Never a verdict. */}
          <div>
            <p className="eyebrow mb-2">Education, from the résumé</p>
            {consultant.education && consultant.education.length > 0 ? (
              <ul className="space-y-1.5">
                {consultant.education.map((e, i) => (
                  <li key={i} className="text-sm">
                    <details>
                      <summary className="cursor-pointer">
                        {e.says}
                        <span className="text-[12px] text-etyme-faint ml-1.5">{e.from}</span>
                      </summary>
                      <p className="text-[12px] text-etyme-muted mt-1 whitespace-pre-line">“{e.quote}”</p>
                    </details>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-etyme-muted">{educationEmptySays(consultant.education ?? null, 'FIRM')}</p>
            )}
          </div>

          {/* Details grid */}
          <div className="grid grid-cols-1 sm:grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <p className="eyebrow mb-1">Location</p>
              <p className="text-sm">{consultant.location ?? 'Not specified'}</p>
            </div>
            <div>
              <p className="eyebrow mb-1">Tier</p>
              {/* Before her yes the tier markets nobody, so it is not shown (the table's own rule, `tierShown`). */}
              <p className="text-sm">{tierShown(consultant.consent) ? wordFor(consultant.tier) : TIER_BEFORE_YES}</p>
            </div>
            <div>
              <p className="eyebrow mb-1">Visibility</p>
              <span className={`chip ${
                consultant.visibility === 'VERIFIED' ? 'chip--verified' :
                consultant.visibility === 'FEED' ? 'chip--action' :
                'chip--passive'
              }`}>
                {consultant.visibility === 'INTERNAL' ? wordFor('INTERNAL_ONLY') : wordFor(consultant.visibility)}
              </span>
            </div>
          </div>

          {/* Availability + Rate row */}
          <div className="grid grid-cols-1 sm:grid-cols-1 sm:grid-cols-2 gap-4">
            {consultant.availableFrom && (
              <div>
                <p className="eyebrow mb-1">Available from</p>
                <p className="text-sm">
                  {new Date(consultant.availableFrom) <= new Date() ? (
                    <span className="flex items-center gap-1.5">
                      <span className="evidence-dot" />
                      <span className="text-etyme-verified font-medium">Now</span>
                    </span>
                  ) : (
                    <span className="tabular-nums">{formatDay(consultant.availableFrom)}</span>
                  )}
                </p>
              </div>
            )}
            {consultant.rateMin != null && (
              <div>
                <p className="eyebrow mb-1">Rate range</p>
                <p className="text-sm tabular-nums">
                  {/* Minor units, through the one formatter: "$5000/hr" was cents printed as dollars. */}
                  {compact(consultant.rateMin)}/hr
                  {consultant.rateMax != null && ` – ${compact(consultant.rateMax)}/hr`}
                </p>
              </div>
            )}
          </div>

          {/* Divider */}
          <hr className="border-etyme-rule" />

          {/* Active Contracts */}
          <div>
            <p className="eyebrow mb-2">
              Active contracts
              {!loadingActivity && <span className="text-etyme-faint"> ({activeContracts.length})</span>}
            </p>
            {loadingActivity ? (
              <LoadingState says="Reading their contracts…" compact />
            ) : activeContracts.length === 0 ? (
              <p className="text-sm text-etyme-muted">No active contracts</p>
            ) : (
              <div className="space-y-2">
                {activeContracts.map(c => (
                  <div key={c.id} className="bg-etyme-canvas rounded-lg px-3 py-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-etyme-ink">
                        {c.clientName ?? 'Unknown'}
                      </span>
                      <span className="text-sm tabular-nums text-etyme-ink">
                        {compact(c.rate)}/hr
                      </span>
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="chip chip--verified text-[12px]">
                        {contractStateLabel(c.state)}
                      </span>
                      <span className="text-[12px] tabular-nums text-etyme-faint">
                        {formatMonth(c.startDate)}
                        {c.endDate && ` – ${formatMonth(c.endDate)}`}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Past contracts */}
          {!loadingActivity && pastContracts.length > 0 && (
            <div>
              <p className="eyebrow mb-2">
                Past contracts <span className="text-etyme-faint">({pastContracts.length})</span>
              </p>
              <div className="space-y-1.5">
                {pastContracts.map(c => (
                  <div key={c.id} className="flex items-center justify-between text-sm text-etyme-muted">
                    <span>{c.clientName ?? 'Unknown'}</span>
                    <span className="tabular-nums text-[12px]">
                      {formatMonth(c.startDate)}
                      {c.endDate && ` – ${formatMonth(c.endDate)}`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Rate Progression — Addendum D §D.3.3 */}
          {!loadingActivity && rateProgression && rateProgression.progression.length > 0 && (
            <>
              <hr className="border-etyme-rule" />
              <div>
                <p className="eyebrow mb-2">
                  Rate progression
                  {rateProgression.summary.rateGrowth != null && (
                    <span className={`ml-2 text-[12px] font-medium ${
                      rateProgression.summary.rateGrowth > 0 ? 'text-etyme-verified' :
                      rateProgression.summary.rateGrowth < 0 ? 'text-etyme-attention' :
                      'text-etyme-muted'
                    }`}>
                      {rateProgression.summary.rateGrowth > 0 ? '+' : ''}
                      {rateProgression.summary.rateGrowth}%
                    </span>
                  )}
                </p>
                {rateProgression.payWithheldSays && (
                  <p className="text-[12px] text-etyme-muted mb-2">{rateProgression.payWithheldSays}</p>
                )}
                {/* Summary stat row */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
                  {rateProgression.summary.firstRate != null && (
                    <div>
                      <p className="text-[12px] uppercase tracking-wider text-etyme-faint">First</p>
                      <p className="text-sm font-serif tabular-nums">{compact(rateProgression.summary.firstRate)}/hr</p>
                    </div>
                  )}
                  {rateProgression.summary.currentRate != null && (
                    <div>
                      <p className="text-[12px] uppercase tracking-wider text-etyme-faint">Current</p>
                      <p className="text-sm font-serif tabular-nums font-medium">{compact(rateProgression.summary.currentRate)}/hr</p>
                    </div>
                  )}
                  <div>
                    <p className="text-[12px] uppercase tracking-wider text-etyme-faint">Placements</p>
                    <p className="text-sm font-serif tabular-nums">{rateProgression.summary.totalPlacements}</p>
                  </div>
                </div>
                {/* Timeline */}
                <div className="space-y-1.5">
                  {rateProgression.progression.map((p, i) => (
                    <div key={i} className="flex items-center gap-2 text-[12px]">
                      <span className="tabular-nums text-etyme-faint w-[70px] shrink-0">
                        {formatMonth(p.date)}
                      </span>
                      <span className={`chip ${
                        p.state === 'IN_PROGRESS' ? 'chip--verified' :
                        p.state === 'ENDED' ? 'chip--passive' :
                        'chip--attention'
                      } text-[12px]`}>
                        {p.state === 'IN_PROGRESS' ? 'Active' : p.state === 'ENDED' ? 'Ended' : p.state}
                      </span>
                      {p.payRate != null && (
                        <span className="tabular-nums text-etyme-ink font-medium">
                          {compact(p.payRate)}/hr
                        </span>
                      )}
                      {p.billRate != null && (
                        <span className="tabular-nums text-etyme-faint">
                          (bill: {compact(p.billRate)})
                        </span>
                      )}
                      {p.client && (
                        <span className="text-etyme-muted truncate">{p.client}</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}

          {/* Recent submissions */}
          {!loadingActivity && submissions.length > 0 && (
            <>
              <hr className="border-etyme-rule" />
              <div>
                <p className="eyebrow mb-2">
                  Recent submissions <span className="text-etyme-faint">({submissions.length})</span>
                </p>
                <div className="space-y-2">
                  {submissions.map(s => {
                    const chip = submissionStateChip(s.state)
                    return (
                      <div key={s.id} className="bg-etyme-canvas rounded-lg px-3 py-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-sm font-medium text-etyme-ink truncate mr-2">
                            {s.requirementTitle}
                          </span>
                          <span className={`chip ${chip.cls} text-[12px] shrink-0`}>
                            {chip.label}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span className="text-[12px] text-etyme-muted">
                            {s.clientName}
                          </span>
                          {s.rate != null && s.rate > 0 && (
                            <span className="text-[12px] tabular-nums text-etyme-faint">
                              {compact(s.rate)}/hr
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </>
          )}

          {/* Empty state for no activity */}
          {!loadingActivity && activeContracts.length === 0 && pastContracts.length === 0 && submissions.length === 0 && (
            <p className="text-sm text-etyme-faint text-center py-2">
              No contract or submission history yet.
            </p>
          )}
        </div>
      </div>
    </div>
  )
}

// ── Helpers ────────────────────────────────────────────────

function formatWorkAuth(auth: string | null): string {
  if (!auth) return 'Not specified'
  const labels: Record<string, string> = {
    US_CITIZEN: 'US Citizen',
    GC: 'Green Card',
    H1B: 'H-1B',
    OPT: 'OPT',
    EAD: 'EAD',
    TN: 'TN',
    L1: 'L-1',
    GBP_SW: 'UK Skilled Worker',
  }
  return labels[auth] ?? auth
}

// ── Page ───────────────────────────────────────────────────

export default function ConsultantsPage() {
  const router = useRouter()
  const session = useSession()
  const firmCurrency = useFirmCurrency()
  const readerKind = session.company?.kind ?? null
  // The section on the reader's own menu (round seven).
  const section = usePageSection('/dashboard/consultants')
  // The heading is the menu's own word, read where the menu reads it:
  // a supplier reaches this page from Network's Candidates group, so it
  // reads "Network · Candidates", never a typed "Consultants" (the fifth
  // screen walk saw "NETWORK / Consultants"). Null until the session
  // says who is reading, so no guessed kind heads the page.
  const framing = readerKind != null ? pageFraming(readerKind, 'consultants', null, sidebarPropsFrom(session)) : null
  const searchParams = useSearchParams()
  const [consultants, setConsultants] = useState<Consultant[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [showAdd, setShowAdd] = useState(false)
  /** Invite candidates: several addresses, one press. */
  const [showInvite, setShowInvite] = useState(false)
  /** The row whose Resend is out, and what the send said, under the table. */
  const [resending, setResending] = useState<string | null>(null)
  /** What adding somebody did, said once it is done. */
  const [added, setAdded] = useState<string | null>(null)
  // The invitation to hand over where no email left (Copy invitation).
  const [addedCopy, setAddedCopy] = useState<string | null>(null)
  const [selected, setSelected] = useState<Consultant | null>(null)
  const [hasCostPermission, setHasCostPermission] = useState(false)
  /**
   * How many people this firm employs who are not consultant records.
   *
   * `/api/consultants` reads `ConsultantProfile`, which exists only once
   * somebody has been onboarded as a consultant. An integrator's own W2
   * has no such row and needs none — the employment is the consent to
   * staff them — so Tellisford Solutions read "TOTAL 0 consultants" while
   * holding five live employee seats.
   *
   * Their home is the payroll tab on Bench, which is where the roster is
   * computed. What this page owes them is to stop reporting a confident
   * nought over five real people, and to say where they are.
   */
  const [onPayroll, setOnPayroll] = useState<number | null>(null)
  /**
   * Who is on the bench, read from the one list Today and Ask Etyme read
   * (`benchAt`), never counted here (the second Tapin walk: three screens
   * read three numbers). Null where this seat does not read the bench.
   */
  const [bench, setBench] = useState<BenchCount | null>(null)
  // Whether an email can leave, from the list's own answer (`mailLeaves`).
  const [mailOn, setMailOn] = useState(false)
  /** Every consultant record, from the route's own count rather than the rows on this page. */
  const [total, setTotal] = useState<number | null>(null)
  /**
   * Whether the list has answered. The counters read "Total 0" while the
   * read was out and above a refusal, a nought nobody had counted (sign-up
   * walk round four, 21). They wait for an answer and go on a refusal.
   */
  const [counted, setCounted] = useState(false)
  /**
   * The door's own sentence when it refused this seat. A refusal is the
   * whole answer: no "Add consultant", no Feed/Table/Export toolbar and no
   * empty table under it (sign-up walk round five, 11).
   */
  const [refused, setRefused] = useState<string | null>(null)
  // Candidate groups (parity B14): the firm's own lists, a chip each, and add many at once from the table's selection.
  const cg = useCandidateGroups()
  const [groupAdd, setGroupAdd] = useState<{ ids: string[]; clear: () => void } | null>(null)
  const [groupManage, setGroupManage] = useState(false)
  const [groupSaid, setGroupSaid] = useState<{ text: string; tone: 'ok' | 'error' } | null>(null)
  /**
   * Whether the door has answered at least once. Until it has, the page is
   * a loading line and nothing else: "Add consultant" and the Feed/Table/
   * Export toolbar drawn before the first read are furniture a refused seat
   * sees and then loses (sign-up walk round six, 14). A later reload, after
   * somebody is added, keeps the page standing.
   */
  const [firstRead, setFirstRead] = useState(false)

  // Whether the route would take this seat's Add consultant: the button is
  // drawn only where it would, read off the route's own gate (second screen
  // walk, 2026-11-03: a delivery manager was offered it and refused).
  const mayAdd = mayAddConsultant(session.permissions)
  /** Who may add, said where somebody without the role followed a link to the form. */
  const [addRefused, setAddRefused] = useState<string | null>(null)

  // Open the add modal when navigated with ?new=1, Invite candidates with
  // ?invite=1, or say who adds: both ask what Add consultant asks.
  //
  // It waits for the seat to load. Opened as a fresh page (a new tab, a
  // pasted link), the seat's permissions are not read yet, and it used to
  // tell an Owner who may add that only a Recruiter adds, beside a working
  // Add consultant button, then drop ?new=1 so a reload did not help
  // (found on a screen, 2026-11-15).
  useEffect(() => {
    if (session.loading) return
    const asked = searchParams.get('new') === '1' ? 'add' : searchParams.get('invite') === '1' ? 'invite' : null
    if (asked) {
      if (mayAdd) (asked === 'add' ? setShowAdd : setShowInvite)(true)
      else setAddRefused(whoAddsSays({ kind: session.company?.kind ?? null, companyName: session.company?.name ?? null }))
      router.replace('/dashboard/consultants', { scroll: false })
    }
  }, [searchParams, router, mayAdd, session.loading, session.company?.kind, session.company?.name])

  // ?open=<consultant id> opens that person's drawer: the Bench card of
  // somebody asked and not answered leads here (fix list C4, 2026-11-15).
  // It waits for the seat and the list, and opens only a row the list
  // route already returned, so it reads nothing new: before her yes the
  // drawer holds only what the firm typed (`firmReadsAt`). Any other id
  // reads one sentence naming nobody (`openFromAddress`). A refusal is
  // already the whole page, and a failed read keeps the address for a
  // reload.
  const openPerson = searchParams.get('person')
  const openId = searchParams.get('open') ?? (openPerson ? (consultants.find((c) => c.personId === openPerson)?.id ?? openPerson) : null)
  const [openSays, setOpenSays] = useState<string | null>(null)
  useEffect(() => {
    if (session.loading || !firstRead || !openId) return
    if (!counted && !refused) return
    if (counted) {
      const opened = openFromAddress(consultants, openId)
      if (opened && 'open' in opened) setSelected(opened.open)
      else if (opened) setOpenSays(opened.says)
    }
    router.replace('/dashboard/consultants', { scroll: false })
  }, [session.loading, firstRead, counted, refused, openId, consultants, router])

  // Resend, on a row that reads "Asked, not answered": the one door the
  // Bench tab's Resend uses (POST /api/bench/listings/:id/nudge). Only
  // the route's sentence is shown, never the link it carries.
  async function resend(row: Consultant, listingId: string) {
    setResending(listingId)
    try {
      const body = await readJson<{ data: { says?: string } }>(await fetch(`/api/bench/listings/${listingId}/nudge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(nudgeBody(false)),
      }))
      setAdded(body.data?.says ?? `Sent to ${row.name}.`)
    } catch (e: any) {
      setAdded(e?.message ?? 'The invitation was not sent again. Try again.')
    } finally {
      setResending(null)
    }
  }

  const fetchConsultants = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // Every page of the list, not the route's first 25 (third screen walk,
      // S1): the count, the search and the paging stand on the same rows.
      const res = await fetch(consultantsPageUrl(1))
      if (res.status === 403) {
        const body = await res.json().catch(() => ({}))
        setRefused(body.error?.message ?? 'Consultants are not part of your seat. Ask your company\'s owner if you need them.')
        setConsultants([])
        setCounted(false)
        return
      }
      setRefused(null)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error?.message ?? `HTTP ${res.status}`)
      }

      const body = await res.json()
      const rest = await Promise.all(pagesAfterFirst(body.data?.pagination?.pages).map(async (p) => {
        const r = await fetch(consultantsPageUrl(p))
        const b = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(b.error?.message ?? `HTTP ${r.status}`)
        return (b.data?.consultants ?? []) as any[]
      }))
      // A record on two pages (the list moved between two reads) is one row.
      const seen = new Set<string>()
      const every = [...(body.data?.consultants ?? []), ...rest.flat()].filter((c: any) => !seen.has(c.id) && Boolean(seen.add(c.id)))
      // API returns nested person object; flatten for the table
      const mapped = every.map((c: any) => ({
        ...c,
        name: c.person?.name ?? c.name ?? 'Unknown',
        email: c.person?.email ?? c.email ?? '',
        tier: c.listings?.[0]?.tier ?? c.tier ?? null,
        consent: c.listings?.[0]?.consent ?? null,
        rateMin: c.listings?.[0]?.rateMin ?? c.rateMin ?? null,
        rateMax: c.listings?.[0]?.rateMax ?? c.rateMax ?? null,
        // Pay is the pay the firm stated, never the listing's rate range,
        // which is what a client is billed (second onboarding walk).
        payRateCents: payShown(c.listings?.[0]),
      }))
      setConsultants(mapped)
      setBench(body.data?.bench ?? null)
      setMailOn(body.data?.mailLeaves === true)
      setTotal(typeof body.data?.pagination?.total === 'number' ? body.data.pagination.total : null)
      setCounted(true)
      // The seat's own permissions: the list answer does not carry them, so
      // an owner holding everything read "Restricted" over their own people.
      setHasCostPermission(hasPermission(session.permissions, 'consultants.cost'))

      // Asked separately and never merged into the table above: a roster
      // is not a set of listings and must not be read as one.
      const payroll = await fetch('/api/bench?scope=payroll')
        .then((r) => (r.ok ? r.json() : null))
        .catch(() => null)
      const total = payroll?.data?.summary?.total
      setOnPayroll(typeof total === 'number' ? total : null)
    } catch (err: any) {
      setError(err.message)
      setConsultants([])
      setCounted(false)
    } finally {
      setLoading(false)
      setFirstRead(true)
    }
  }, [session.permissions])

  useEffect(() => {
    fetchConsultants()
  }, [fetchConsultants])

  // ── Stats ──────────────────────────────────────────
  // Nothing about the bench is counted on this page: the bench is the
  // route's `bench`, read from `benchAt`, the list Today and Ask Etyme read.
  const recordCount = total ?? consultants.length

  // ── Column definitions ─────────────────────────────
  const columns: Column<Consultant>[] = [
    {
      key: 'name',
      label: 'Name',
      render: (row) => (
        <div>
          <p className="font-medium text-etyme-ink">{row.name}</p>
          <p className="text-[12px] text-etyme-faint">{row.email}</p>
        </div>
      ),
      sortValue: (row) => row.name,
      width: 'min-w-[180px]',
    },
    {
      key: 'skills',
      label: 'Skills',
      render: (row) => (
        <div className="flex flex-wrap gap-1 max-w-[200px]">
          {row.skills.slice(0, 3).map((skill) => (
            <span key={skill} className="chip chip--action">{skill}</span>
          ))}
          {row.skills.length > 3 && (
            <span className="chip chip--passive">+{row.skills.length - 3}</span>
          )}
        </div>
      ),
      sortable: false,
      hideOnMobile: true,
    },
    {
      key: 'location',
      label: 'Location',
      render: (row) => (
        <span className="text-etyme-muted">{row.location ?? '—'}</span>
      ),
      sortValue: (row) => row.location ?? '',
      hideOnMobile: true,
    },
    {
      key: 'workAuth',
      label: 'Work auth',
      render: (row) => (
        row.workAuth ? (
          <span className="chip chip--passive">{formatWorkAuth(row.workAuth)}</span>
        ) : (
          <span className="text-etyme-faint">—</span>
        )
      ),
      sortValue: (row) => row.workAuth ?? '',
      hideOnMobile: true,
    },
    {
      key: 'rate',
      label: 'Pay rate',
      render: (row) => (
        hasCostPermission ? (
          row.payRateCents != null ? (
            <span className="tabular-nums">
              {compact(row.payRateCents, firmCurrency)}<span className="text-etyme-faint">/hr</span>
            </span>
          ) : (
            <span className="text-etyme-faint">—</span>
          )
        ) : (
          <span className="text-etyme-faint text-[12px]">Read by payroll and finance</span>
        )
      ),
      sortValue: (row) => row.payRateCents ?? 0,
      align: 'right' as const,
    },
    {
      key: 'availability',
      label: 'Availability',
      render: (row) => (
        row.availableFrom ? (
          new Date(row.availableFrom) <= new Date() ? (
            <span className="flex items-center gap-1.5">
              <span className="evidence-dot" />
              <span className="text-[12px] text-etyme-verified font-medium">Now</span>
            </span>
          ) : (
            <span className="text-[12px] tabular-nums text-etyme-muted">
              {formatDay(row.availableFrom)}
            </span>
          )
        ) : (
          <span className="text-etyme-faint">—</span>
        )
      ),
      sortValue: (row) =>
        row.availableFrom ? new Date(row.availableFrom).getTime() : Infinity,
    },
    {
      key: 'standing',
      label: 'Bench',
      render: (row) => (
        row.standing ? (
          <span className={`chip ${
            row.standing === 'ON_BENCH' ? 'chip--verified'
              : row.standing === 'ASKED' ? 'chip--attention'
              : row.standing === 'ON_A_PROJECT' ? 'chip--action'
              : 'chip--passive'
          }`}>
            {STANDING_WORD[row.standing]}
          </span>
        ) : (
          <span className="text-etyme-faint">—</span>
        )
      ),
      sortValue: (row) => (row.standing ? STANDING_WORD[row.standing] : ''),
    },
    {
      // Decision 211 addition 3: whether her profile has a public link.
      key: 'publicLink',
      label: 'Public link',
      render: (row) => {
        const l = row.publicLink
        if (!l) return <span className="text-etyme-faint">—</span>
        // Public: the chip is the link and opens her page, without opening the row (Pax, 2026-12-13).
        if (l.state === 'PUBLIC' && l.url) {
          return (
            <a href={l.url} target="_blank" rel="noreferrer" data-public-link-open="" onClick={(e) => e.stopPropagation()}
              aria-label={`Open ${row.name}’s public page`}
              className="chip chip--verified inline-flex min-h-[24px] items-center underline-offset-2 hover:underline">
              {l.badge}
            </a>
          )
        }
        return <span className={`chip ${l.state === 'ASKED' ? 'chip--attention' : 'chip--passive'}`}>{l.badge}</span>
      },
      sortValue: (row) => row.publicLink?.badge ?? '',
    },
    {
      // The Owner's internal staff switch (D-004): drawn for the Owner only.
      key: 'internalStaff',
      label: '',
      render: (row) =>
        internalStaffSwitchShown({ roleName: session.roleName, standing: row.standing }) ? (
          <span onClick={(e) => e.stopPropagation()}>
            <InternalStaffSwitch
              personId={row.personId}
              internal={row.standing === 'INTERNAL_STAFF'}
              onChanged={(said) => { setAdded(said.text); setAddedCopy(null); if (said.ok) fetchConsultants() }}
            />
          </span>
        ) : null,
      sortable: false,
    },
    {
      // Asked, not answered: send the invitation again, from the row.
      key: 'resend',
      label: '',
      render: (row) => {
        const listingId = resendListingId(row, mayAdd)
        // A sample person asked and not answered: nothing to send, said in
        // the words Bench's row uses (`sampleRowSays`).
        if (!listingId && mayAdd && row.standing === 'ASKED' && !offersSend(row)) {
          return <span className="text-[12px] text-etyme-muted">{sampleRowSays(row.name)}</span>
        }
        return listingId ? (
          <button onClick={(e) => { e.stopPropagation(); void resend(row, listingId) }} disabled={resending === listingId}
            className="text-[12px] text-etyme-action hover:underline disabled:opacity-40 whitespace-nowrap">
            {resending === listingId ? 'Sending…' : 'Resend'}
          </button>
        ) : null
      },
      sortable: false,
    },
    {
      key: 'tier',
      label: 'Tier',
      // A tier markets nobody until the person says yes, so it is shown
      // only on a yes (or where there is no listing to answer).
      render: (row) => (
        row.tier && tierShown(row.consent) ? (
          <span className={`chip ${
            row.tier === 'RETAINED' ? 'chip--verified' : 'chip--attention'
          }`}>
            {wordFor(row.tier)}
          </span>
        ) : (
          <span className="text-etyme-faint">—</span>
        )
      ),
      sortValue: (row) => row.tier ?? '',
    },
  ]

  // A refused seat reads the sentence and nothing else — the same shape
  // as Past contractors and Supplier scorecards (round four, 21).
  if (refused) {
    return <RefusedState says={refused} />
  }

  // Nothing until the first read: the door may yet refuse this seat.
  if (!firstRead) {
    return <LoadingState says="Opening your consultants…" />
  }

  // ── Search filter ──────────────────────────────────
  const searchFilter = (row: Consultant, q: string) =>
    row.name.toLowerCase().includes(q) ||
    row.email.toLowerCase().includes(q) ||
    row.skills.some((s) => s.toLowerCase().includes(q)) ||
    (row.location ?? '').toLowerCase().includes(q) ||
    (row.headline ?? '').toLowerCase().includes(q) ||
    (row.workAuth ?? '').toLowerCase().includes(q)

  return (
    <>
      {/* Head — prototype pattern: eyebrow + serif h1 + prose subtitle + actions */}
      <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between mb-6">
        <div className="page-head">
          {/* The section this page sits under on the reader's own menu —
              drawn only once the session says who is reading. A guessed
              kind is a supplier's eyebrow on a client's page while the
              session loads (sign-up walk round three, 16). */}
          {readerKind != null && (
            <p className="eyebrow">{framing?.eyebrow || section || ''}</p>
          )}
          <div className="flex items-center gap-2">
            <h1>{framing?.title ?? ''}</h1>
            {/* Decision 213: the explainer is behind the "?". */}
            {readerKind != null && (
              <HelpTip label="About Candidates">The people on your bench, kept to you or shown to your partners: skills, availability and work authorization.</HelpTip>
            )}
          </div>
        </div>
        {mayAdd && (
          <div className="flex gap-2 self-start md:mt-3 md:shrink-0">
            <button onClick={() => setShowInvite(true)} className="btn-secondary">
              Invite candidates
            </button>
            <button onClick={() => setShowAdd(true)} className="btn-primary">
              Add consultant
            </button>
          </div>
        )}
      </div>

      {addRefused && (
        <p role="status" className="panel text-body-sm text-etyme-ink mb-6">
          {addRefused}{' '}
          <button className="text-etyme-action hover:underline" onClick={() => setAddRefused(null)}>Close</button>
        </p>
      )}

      {openSays && (
        <p role="status" className="panel text-body-sm text-etyme-ink mb-6">
          {openSays}{' '}
          <button className="text-etyme-action hover:underline" onClick={() => setOpenSays(null)}>Close</button>
        </p>
      )}

      {added && (
        <p role="status" className="panel text-body-sm text-etyme-ink mb-6">
          {added}{' '}
          {addedCopy && (
            <button className="text-etyme-action hover:underline mr-2"
              onClick={() => { void navigator.clipboard?.writeText(addedCopy); setAddedCopy(null) }}>Copy invitation</button>
          )}
          <button className="text-etyme-action hover:underline" onClick={() => { setAdded(null); setAddedCopy(null) }}>Close</button>
        </p>
      )}

      {/* Stats row — only once the list has answered */}
      {counted && !error && (
      <div className="flex gap-3 mb-6 flex-wrap">
        <div className="panel flex-1 min-w-[140px]">
          <p className="stat-label">Total</p>
          <p className="stat-value text-etyme-ink">{recordCount}</p>
          <p className="text-[12px] text-etyme-faint mt-0.5">consultant records</p>
        </div>
        {/* The bench as Today and Ask Etyme count it: one list, read by the route. */}
        {bench && (
          <div className="panel flex-1 min-w-[140px]">
            <p className="stat-label">On the bench</p>
            <p className={`stat-value ${bench.count > 0 ? 'text-etyme-verified' : 'text-etyme-ink'}`}>{bench.count}</p>
            <p className="text-[12px] text-etyme-faint mt-0.5">said yes or employed here, and not on a project today</p>
          </div>
        )}
        {bench && (
          <div className="panel flex-1 min-w-[140px]">
            <p className="stat-label">Invited, waiting</p>
            <p className={`stat-value ${bench.invited > 0 ? 'text-etyme-attention' : 'text-etyme-ink'}`}>{bench.invited}</p>
            <p className="text-[12px] text-etyme-faint mt-0.5">not on your bench until they say yes</p>
          </div>
        )}
        {/* The people this page cannot see, said as a tile rather than left
            as a zero, and never as a notice above the table (decision 213). */}
        {onPayroll != null && onPayroll > 0 && (
          <Link href="/dashboard/bench" data-payroll-tile="" className="panel flex-1 min-w-[140px] block hover:border-etyme-ink">
            <p className="stat-label">On your payroll</p>
            <p className="stat-value text-etyme-ink">{onPayroll}</p>
            <p className="text-[12px] text-etyme-faint mt-0.5">your own employees, listed on the bench, not here</p>
          </Link>
        )}
      </div>
      )}

      {/* Data table */}
      <ListSurface<Consultant>
        columns={columns}
        data={rowsOfGroup(consultants, cg.groups, cg.chosen)}
        filters={<GroupFilter groups={cg.groups} rowIds={consultants.map((c) => c.id)} chosen={cg.chosen}
          onChoose={(key) => { cg.setChosen(key); setGroupSaid(null) }} mayChange={cg.mayChange} onManage={() => setGroupManage(true)} />}
        selectable={cg.mayChange}
        bulkActions={(picked, clear) => (
          <GroupBulkButtons selected={picked.size} inGroup={cg.groups.find((g) => g.id === cg.chosen) ?? null}
            onAdd={() => setGroupAdd({ ids: [...picked], clear })}
            onRemove={() => { void removeFromGroup(cg.chosen, [...picked]).then((said) => { setGroupSaid(said); clear(); void cg.reload() }) }} />
        )}
        rowKey={(row) => row.id}
        loading={loading}
        error={error}
        searchFilter={searchFilter}
        searchPlaceholder="Search by name, email, skill, location, or work auth…"
        emptyMessage="No consultant records."
        emptyDetail="A consultant record exists once somebody grants you a bench listing. People you employ need none — they are on your payroll, under Bench."
        onRowClick={(row) => setSelected(row)}
        exportName="consultants"
        defaultPageSize={20}
      />

      {/* Footer count */}
      {!loading && consultants.length > 0 && (
        <p className="text-xs text-etyme-faint mt-3 tabular-nums">
          {consultants.length < recordCount
            ? `${consultants.length} of ${recordCount} consultant records shown`
            : `${consultants.length} consultant${consultants.length !== 1 ? 's' : ''}`}
        </p>
      )}

      {groupSaid && <p role="status" data-group-said className={`text-xs mt-2 ${groupSaid.tone === 'ok' ? 'text-etyme-muted' : 'text-etyme-attention'}`}>{groupSaid.text}</p>}

      {/* Modals */}
      {groupAdd && <AddToGroupDialog groups={cg.groups} candidateIds={groupAdd.ids}
          onClose={() => { groupAdd.clear(); setGroupAdd(null) }} onDone={() => { void cg.reload() }} />}
      {groupManage && <ManageGroupsDialog groups={cg.groups} onClose={() => setGroupManage(false)} onChanged={() => { void cg.reload() }} />}
      {showInvite && mayAdd && <InviteCandidatesDialog onClose={() => setShowInvite(false)} onDone={() => { void fetchConsultants() }} />}
      {showAdd && mayAdd && <AddConsultantModal mailOn={mailOn} offerOwnEmployee={ownEmployeeOffered(readerKind)}
          kept={consultants}
          onOpen={(row) => setSelected(row)}
          onResend={(row, listingId) => { void resend(row, listingId) }}
          onClose={() => setShowAdd(false)}
          onCreated={(says, copy) => { setAdded(says); setAddedCopy(copy ?? null); fetchConsultants() }}
        />}
      {selected && (
        <ConsultantDrawer
          consultant={selected}
          onClose={() => setSelected(null)}
          mayEdit={hasPermission(session.permissions, 'consultants.write')}
          mayRate={hasPermission(session.permissions, 'consultants.cost')}
          onSaved={() => { void fetchConsultants() }}
        />
      )}
    </>
  )
}
