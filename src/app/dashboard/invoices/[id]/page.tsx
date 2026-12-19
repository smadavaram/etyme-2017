'use client'

import { readJson } from '@/lib/read-response'

import { useEffect, useState, useCallback } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import { amount } from '@/lib/money-display'
import { CHECK_NAME, type MatchCode } from '@/lib/three-way-match'
import { plainDate, daySpan } from '@/lib/plain-date'
import { InvoiceMoney } from '../invoice-money'
import { BillLineStates } from '../bill-line-states'
import { SaidField, SaidYes, refusalFrom } from '../said-field'
import { askSupplierBody } from '../ask-body'
import { Chip, DetailHead, EmptyState, ErrorState, Lbl, LoadingState, RefusedState } from '@/components/ui'
import { useSession } from '@/components/session-provider'
import { refusalOf, refusedRead } from '@/lib/money/refused-read'
import { sidebarPropsFrom } from '@/components/shell/sidebar-props'
import { payDesk, payDeskPermissions, waiveDesk } from '@/lib/money/pay-desk'
import { booksFrom, booksHref, withBooks, BOOKS_PARAM } from '@/lib/money/books-view'
import { mayPrintBill } from '@/lib/money/bill-print'
import { offersSendAgain } from '@/lib/money/bill-resend'
import { offersSend, offersSubmit, sentInPlace } from '@/lib/money/bill-sent-view'
import { sendWaitsSays } from '@/lib/money/send-waits'
import { billStateWord } from '@/lib/money/bill-state'
import { VoidBill } from '../void-bill'
import { hasPermission } from '@/lib/permissions'

/** This endpoint returns whole currency units, not minor ones. */
const amountFromUnits = (n: number) => amount(Math.round(n * 100))

/**
 * One invoice, as accounts payable sees it.
 *
 * The three-way match has existed for a while and could only be read
 * through curl. A control nobody can see is a control that gets worked
 * around: the clerk pays it outside the system, and the ledger stops being
 * true.
 *
 * So what fails comes first, with the remedy attached. A refusal that only
 * says no teaches people to route around you, and every check here says
 * either how to fix it or why nobody may wave it through.
 */

interface Check {
  code: string
  /** The engine's own reader's name for this check. */
  name?: string
  outcome: 'PASS' | 'FAIL' | 'OVERRIDDEN'
  reason: string
  overridable: boolean
  overriddenBy?: { name: string; reason: string; at: string }
}

/** An exception recorded on this bill, as the route returns it (whole currency). */
interface Override {
  code: string
  reason: string
  by: { id: string; name: string }
  at: string
  totalAtOverride: number
  /** Whether it still covers the bill at its total now. */
  stillCovers: boolean
  /** M4: it bills more than stands behind the bill and waits for a second person. */
  awaitsSecond?: boolean
  /** The reader recorded it, so the reader is never the second person. */
  recordedByYou?: boolean
}
interface Band {
  kind: 'REGULAR' | 'LEAVE' | 'OVERTIME'
  hours: number
  rate: number
  amount: number
  says: string
}

interface Line {
  id: string
  person: { id: string; name: string }
  hours: number
  rate: number
  amount: number
  description: string | null
  /** How the amount is made up, where hours × rate is not the whole story. */
  bands: Band[]
  receipt: { id: string; status: string; approvedHours: number; period: string } | null
}

/**
 * The working under the amount.
 *
 * An invoice line exists to be checked by the person paying it, so the
 * numbers printed here always come out: either the bands, which add up
 * to the amount, or the plain multiplication where that is what the line
 * is. Where neither can be shown honestly — an old line whose premium
 * cannot be recovered — the hours are stated and no false sum is
 * offered, because a multiplication that does not work is worse than
 * none.
 */
function Working({ l }: { l: Line }) {
  if (l.bands.length > 0) {
    return (
      <div className="text-xs text-etyme-muted">
        {l.bands.map((b, i) => (
          <div key={b.kind + i}>
            {b.hours}h {b.says} — {amountFromUnits(b.rate)}/hr — {amountFromUnits(b.amount)}
          </div>
        ))}
      </div>
    )
  }

  const multipliesOut = Math.abs(Math.round(l.hours * l.rate * 100) - Math.round(l.amount * 100)) <= 1

  return (
    <div className="text-xs text-etyme-muted">
      {multipliesOut
        ? <>{l.hours}h × {amountFromUnits(l.rate)}</>
        : <>{l.hours}h</>}
    </div>
  )
}


/**
 * What this row is called.
 *
 * The engine names every check it returns (`CHECK_NAME` in
 * lib/three-way-match). This screen used to keep its own list beside
 * the codes, and two codes were missing from it — so an AP clerk
 * opening a failed match on a client's invoice read `CONTRACT_PERIOD`
 * as the heading, and another row was headed `PERIOD`. One list, owned
 * by the engine, cannot go out of step with the checks.
 *
 * The code is still what the waive and withdraw buttons post; it is
 * for the machine and appears nowhere on the screen.
 */
function checkTitle(c: Check): string {
  return c.name ?? CHECK_NAME[c.code as MatchCode] ?? c.code
}

function CheckRow({ c, voided, waiting, mayWaive, onWaive, onWithdraw, onAgree }: {
  c: Check
  /** M4: an exception recorded on this check that counts only once a second person agrees. */
  waiting?: Override | null
  /** The second person's yes; null on success, else the route's sentence. */
  onAgree: (code: string) => Promise<string | null>
  /**
   * An exception recorded on this check for another total. It no longer
   * covers the bill, so the row says so rather than reading as never
   * waived, or as still waived.
   */
  voided?: Override | null
  /** Only the desk that pays waives a check, or withdraws an exception (lib/money/pay-desk). */
  mayWaive: boolean
  /** Records the exception with its reason; null on success, else the route's sentence. */
  onWaive: (code: string, reason: string) => Promise<string | null>
  onWithdraw: (code: string) => Promise<string | null>
}) {
  const failed = c.outcome === 'FAIL'
  const waived = c.outcome === 'OVERRIDDEN'
  // Asked on the page, never in a browser prompt (the screen walk, 2026-11-02).
  const [asking, setAsking] = useState<'WAIVE' | 'WITHDRAW' | 'AGREE' | null>(null)
  return (
    <div className={`px-4 py-3 border-l-2 ${
      failed ? 'border-etyme-attention' : waived ? 'border-etyme-action' : 'border-transparent'
    }`}>
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className={`text-sm ${failed ? 'text-etyme-attention' : 'text-etyme-ink'}`}>
              {checkTitle(c)}
            </span>
            {waived && <Chip tone="action">exception</Chip>}
          </div>
          <p className="text-sm text-etyme-muted mt-0.5">{c.reason}</p>
          {waived && c.overriddenBy && (
            <p className="text-xs text-etyme-muted mt-1">
              Waived by {c.overriddenBy.name}: {c.overriddenBy.reason}
            </p>
          )}
          {failed && voided && (
            <p className="text-xs text-etyme-attention mt-1 tabular-nums">
              Voided: waived by {voided.by.name} at {amountFromUnits(voided.totalAtOverride)} ({voided.reason}).
              The total has changed since, so this waiver no longer covers it.
            </p>
          )}
          {failed && waiting && (
            <p className="text-xs text-etyme-attention mt-1">
              Waived by {waiting.by.name}: {waiting.reason} It counts once a second person, not {waiting.by.name}, agrees to it.
            </p>
          )}
          {failed && !c.overridable && (
            <p className="text-xs text-etyme-faint mt-1">
              This one cannot be waived — it has to be corrected.
            </p>
          )}
        </div>
        <div className="shrink-0">
          {failed && waiting && mayWaive && !asking && (
            <span className="flex items-center gap-2">
              {!waiting.recordedByYou && (
                <button onClick={() => setAsking('AGREE')}
                  className="px-3 py-1 border border-etyme-rule text-etyme-muted rounded text-xs hover:text-etyme-ink">
                  Agree to this exception
                </button>
              )}
              <button onClick={() => setAsking('WITHDRAW')}
                className="px-3 py-1 text-xs text-etyme-muted hover:text-etyme-attention">
                Withdraw
              </button>
            </span>
          )}
          {failed && c.overridable && mayWaive && !waiting && !asking && (
            <button onClick={() => setAsking('WAIVE')}
              className="px-3 py-1 border border-etyme-rule text-etyme-muted rounded text-xs hover:text-etyme-ink">
              Record an exception
            </button>
          )}
          {waived && mayWaive && !asking && (
            <button onClick={() => setAsking('WITHDRAW')}
              className="px-3 py-1 text-xs text-etyme-muted hover:text-etyme-attention">
              Withdraw
            </button>
          )}
          {c.outcome === 'PASS' && <span className="text-etyme-verified text-sm">✓</span>}
        </div>
      </div>
      {asking === 'WAIVE' && (
        <div className="mt-2 max-w-[520px]">
          <SaidField
            id={`waive-${c.code}`}
            label="Why this is waived. It travels with the invoice receipt, and the next person to read it will be an auditor."
            placeholder="The client agreed the extra hours by email on Oct 30."
            submit="Record the exception"
            onSend={(reason) => onWaive(c.code, reason)}
            onCancel={() => setAsking(null)}
          />
        </div>
      )}
      {asking === 'AGREE' && waiting && (
        <div className="mt-2 max-w-[520px]">
          <SaidYes
            says={`Agree to ${waiting.by.name}’s exception? The invoice receipt can then be paid with it.`}
            yes="Agree to this exception"
            no="Not now"
            onYes={() => onAgree(c.code)}
            onNo={() => setAsking(null)}
          />
        </div>
      )}
      {asking === 'WITHDRAW' && (
        <div className="mt-2 max-w-[520px]">
          <SaidYes
            says="Withdraw this exception? The invoice receipt may stop matching."
            yes="Withdraw it"
            no="Keep it"
            onYes={() => onWithdraw(c.code)}
            onNo={() => setAsking(null)}
          />
        </div>
      )}
    </div>
  )
}

export default function InvoiceDetail() {
  const params = useParams()
  const session = useSession()
  // Which book this invoice is opened in, from the list's link. A program
  // office reading its own books opened its own invoice under the seat's
  // scope — the client's — and read "Invoice not found". Every call this
  // page makes to a route that reads the book carries it.
  const books = booksFrom(useSearchParams().get(BOOKS_PARAM))
  const readingInASeat = !!session.seat && books !== 'own'
  const id = String(params?.id ?? '')
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  /** What the route said when it refused the read; null where it did not. */
  const [refusedSaid, setRefusedSaid] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null)
  // Asked on the page: the supplier's question and a draft's withdrawal
  // reason in a field, the send's refusal beside its button.
  const [askingSupplier, setAskingSupplier] = useState(false)
  const [withdrawingDraft, setWithdrawingDraft] = useState(false)
  const [sendRefused, setSendRefused] = useState<{ says: string; checks: string[] } | null>(null)
  /** True while Send is with the route: the button is not drawn twice. */
  const [sending, setSending] = useState(false)
  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type })
    setTimeout(() => setToast(null), 4000)
  }, [])

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true)
    setError(null); setRefusedSaid(null)
    try {
      // Never a cached read: after a Send the page must not be handed the
      // bill as it stood before (the founder's tester, 2026-11-08, P6).
      const res = await fetch(withBooks(`/api/invoices/${id}`, books), { cache: 'no-store' })
      // Refused is not "could not read": no Try again, no figure.
      if (res.status === 403) {
        setRefusedSaid(refusalOf(res.status, await res.json().catch(() => null)))
        return
      }
      // A bill its supplier has not sent yet: the route's own sentence, and
      // no Try again, because trying again changes nothing until it is sent.
      if (res.status === 404) {
        const body = await res.json().catch(() => null)
        if (body?.error?.code === 'NOT_SENT_YET' && typeof body.error.message === 'string') {
          setRefusedSaid(body.error.message)
          return
        }
        throw new Error(body?.error?.message ?? 'That bill or invoice receipt was not found.')
      }
      const j = await readJson(res)
      setData(j.data)
    } catch (e: any) { setError(e.message) } finally { setLoading(false) }
  }, [id, books])

  useEffect(() => { if (id) load() }, [id, load])

  /** Records an exception on a check, with its reason; the route's sentence where it refuses. */
  async function waive(code: string, reason: string): Promise<string | null> {
    const res = await fetch(withBooks(`/api/invoices/${id}/match/override`, books), {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, reason }),
    })
    if (!res.ok) return refusalFrom(await res.json().catch(() => null), 'The exception was not recorded. Your reason is still here.')
    await load()
    return null
  }

  /** M4: the second person's yes on an over-bill exception somebody else recorded. */
  async function agree(code: string): Promise<string | null> {
    const res = await fetch(withBooks(`/api/invoices/${id}/match/override`, books), {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    })
    if (!res.ok) return refusalFrom(await res.json().catch(() => null), 'Your yes was not recorded.')
    await load()
    return null
  }

  async function withdraw(code: string): Promise<string | null> {
    const res = await fetch(withBooks(`/api/invoices/${id}/match/override?code=${code}`, books), { method: 'DELETE' })
    if (!res.ok) return refusalFrom(await res.json().catch(() => null), 'The exception was not withdrawn.')
    await load()
    return null
  }

  /** A question about this invoice receipt, on the thread about the job with the supplier. */
  async function askSupplier(question: string): Promise<string | null> {
    const r = data?.receipt
    if (!r?.requirementId || !r.supplierId) return 'This invoice receipt names no job to ask about.'
    const res = await fetch('/api/conversations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(askSupplierBody({ requirementId: r.requirementId, supplierId: r.supplierId, number: data.invoice.number, question })),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) return refusalFrom(body, `The question was not sent to ${data.invoice.vendor?.name ?? 'the supplier'}. Your words are still here.`)
    window.location.href = `/dashboard/conversations?open=${body.data.conversation.id}`
    return null
  }

  async function submit() {
    // One press: the button goes while the route answers, so a second
    // press cannot reach it. The route refuses a second sending anyway.
    if (sending) return
    setSending(true)
    let res: Response
    try {
      res = await fetch(`/api/invoices/${id}/submit`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
      })
    } catch {
      setSending(false)
      setSendRefused({ says: 'The bill was not sent: the network did not answer. Nothing was sent.', checks: [] })
      return
    }
    // A safe parse rather than readJson: this branch needs the
    // error object itself (lists the failed checks), and readJson throws an
    // Error, which would lose it. An empty body must still
    // not produce a parser error on screen.
    const j = await res.json().catch(() => ({}) as any)
    if (!res.ok) {
      setSending(false)
      // Said on the page beside the button, with the checks that failed,
      // never in a browser alert (the screen walk, 2026-11-02).
      setSendRefused({
        says: refusalFrom(j, 'The bill was not sent.'),
        checks: ((j.error?.checks ?? []) as { reason?: unknown }[]).map((c) => String(c.reason ?? '')).filter(Boolean),
      })
      return
    }
    setSendRefused(null)
    // The route's own reply, applied at once: the status it wrote, the
    // day, and whom it reached ("Sent to Northbend Athletic on Nov 9,
    // 2026."). No Draft, no "Nothing has been sent", no second Send.
    setData((prev: any) => prev ? { ...prev, invoice: sentInPlace(prev.invoice, j.data ?? {}, prev.invoice?.client?.name) } : prev)
    if (j.data?.message) showToast(j.data.delivery ? `${j.data.message}. ${j.data.delivery}.` : j.data.message)
    setSending(false)
    await load(true)
  }

  /** Send a sent bill to the customer again: a person's own act, refused within five minutes of the last. */
  async function sendAgain() {
    const res = await fetch(`/api/invoices/${id}/resend`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}',
    })
    const j = await res.json().catch(() => ({}) as any)
    if (!res.ok) { showToast(j.error?.message ?? 'The bill was not sent again.', 'error'); return }
    showToast(j.data?.message ?? 'Sent again.', j.data?.sent ? 'success' : 'error')
    await load()
  }

  /** Withdraw a draft nobody has sent, with a reason; its weeks can be billed again. */
  async function withdrawDraft(reason: string): Promise<string | null> {
    const res = await fetch(`/api/invoices/${id}/withdraw`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }),
    })
    const j = await res.json().catch(() => ({}) as any)
    if (!res.ok) return refusalFrom(j, 'The draft could not be withdrawn. Your reason is still here.')
    window.location.href = booksHref('/dashboard/invoices', books)
    return null
  }

  // Money pages wait (sign-up walk, round three, #17): until the session
  // says whose company this is, no direction word, no tab, no figure.
  if (!session.company) {
    return session.loading ? <LoadingState /> : <RefusedState says="These are a company’s books, and you are not signed in at a company." />
  }
  if (loading) return <LoadingState says="Opening the bill…" />
  const refused = refusedRead(refusedSaid, { what: 'This bill', kind: session.company.kind, company: session.company.name })
  if (refused) return <RefusedState says={refused} />
  if (error) return (
    <div className="max-w-3xl">
      <ErrorState says={error} action={{ label: 'Try again', onClick: load }} />
    </div>
  )
  if (!data) return null

  const inv = data.invoice
  const m = data.match
  // Who may record an exception or withdraw one: the firm being asked to
  // pay, at a desk that pays, judged by the seat the route will judge by.
  const waiveVerdict = waiveDesk({
    permissions: session.loading
      ? null
      : payDeskPermissions({
          own: session.permissions,
          seat: session.seat ? { permissions: sidebarPropsFrom(session).permissions ?? [] } : null,
          readingInASeat,
        }),
    direction: inv.direction,
    companyKind: session.company?.kind ?? null,
    companyName: session.company?.name ?? null,
    seat: readingInASeat ? session.seat : null,
  })
  // What is wrong comes first. A clerk opening a held invoice is looking
  // for the thing to fix, not for reassurance about the eight that passed.
  const checks: Check[] = m
    ? [...m.checks].sort((a, b) => {
        const rank = (c: Check) => (c.outcome === 'FAIL' ? 0 : c.outcome === 'OVERRIDDEN' ? 1 : 2)
        return rank(a) - rank(b)
      })
    : []
  // Why Send is not on the page, in words, where it is not (walk D3).
  const sendWaits = sendWaitsSays({
    status: inv.status,
    direction: inv.direction,
    lineCount: data.lines.length,
    matched: m ? Boolean(m.matched) : null,
    permissions: session.loading ? null : session.permissions,
    readingInASeat,
  })

  return (
    <div className="max-w-3xl">
      <DetailHead
        from="/dashboard/invoices"
        back={{
          href: booksHref('/dashboard/invoices', books),
          label: inv.direction === 'PAYABLE' ? 'Invoice receipts' : inv.direction === 'RECEIVABLE' ? 'Bills' : 'Back to the list',
        }}
        title={inv.number}
        subtitle={<>
          {inv.vendor?.name ?? 'Vendor'} → {inv.client?.name ?? 'Client'}
          <span className="block">
            {daySpan(inv.periodStart, inv.periodEnd)} ·{' '}
            {inv.terms?.clockStarted === false
              ? 'not payable yet'
              : <>due {plainDate(inv.dueAt)}</>} · {billStateWord(inv.status, inv.direction === 'PAYABLE' ? 'PAYER' : 'SENDER')}
          </span>
        </>}
        actions={
          <div className="text-right">
            <Lbl>Total</Lbl>
            <div className="font-serif text-3xl text-etyme-ink tabular-nums">{amountFromUnits(inv.total)}</div>
            {inv.paid > 0 && <div className="text-xs text-etyme-muted tabular-nums">{amountFromUnits(inv.paid)} paid</div>}
            {/* The bill as a PDF (item 150), for a client not on Etyme: the firm that
                issued it always, the firm that pays it once it was sent, as the route allows. */}
            {mayPrintBill(inv.direction, inv.status) && (
              <a
                data-bill-pdf
                href={withBooks(`/api/invoices/${id}/pdf`, books)}
                download
                className="mt-2 inline-flex min-h-11 items-center text-sm font-semibold text-etyme-ink underline underline-offset-4"
              >
                Download PDF
              </a>
            )}
          </div>
        }
      >
        {/* What the date counts from, said rather than assumed. "Due
            the 9th" answers nothing when a client thinks the clock
            started somewhere else. */}
        {inv.terms?.says && (
          <div className="text-xs text-etyme-muted mt-1">{inv.terms.says}</div>
        )}
        {/* Where it is paid: the firm's checked details, four digits only. */}
        {inv.payToSays && <div className="text-xs text-etyme-muted mt-1">{inv.payToSays}</div>}
        {/* And what settles it sooner, where anybody agreed a rung. */}
        {inv.earlyPayment?.discount > 0 && (
          <div className="text-xs text-etyme-verified mt-1">
            {inv.earlyPayment.says}
            {inv.earlyPayment.by ? ` Offer stands to ${plainDate(inv.earlyPayment.by)}.` : ''}
          </div>
        )}
      </DetailHead>
      {toast && (
        <div role={toast.type === 'error' ? 'alert' : 'status'} className={`mb-6 rounded-lg px-4 py-2 text-sm ${
          toast.type === 'error' ? 'bg-etyme-attention/10 text-etyme-attention' : 'bg-etyme-verified/10 text-etyme-verified'
        }`}>
          {toast.message}
        </div>
      )}

      {sendWaits && (
        <p role="status" data-send-waits className="mb-4 text-sm text-etyme-attention">{sendWaits}</p>
      )}

      {/* A draft is the firm's working paper: nothing has gone to the
          customer. Whoever sends bills may send it or withdraw it here —
          the Owner Ask Etyme acts for included (release walk,
          2026-10-18). Send is offered unless the check already says no;
          the route runs the check again either way. */}
      {inv.status === 'DRAFT' && inv.direction === 'RECEIVABLE' && (
        <div className="mb-6 rounded-lg border border-etyme-rule bg-etyme-surface p-4 flex items-start justify-between gap-4">
          <div>
            <Lbl>Draft</Lbl>
            <p className="text-sm text-etyme-ink mt-1">
              Nothing has been sent to {inv.client?.name ?? 'the customer'}. Send it, or withdraw it so its weeks can be billed again.
            </p>
            {inv.beforeSend && <p className="text-xs text-etyme-muted mt-1">{inv.beforeSend}</p>}
          </div>
          <div className="flex gap-2 shrink-0">
            <button onClick={() => setWithdrawingDraft(true)} disabled={withdrawingDraft}
              className="px-4 py-2 border border-etyme-rule text-etyme-ink rounded text-sm font-medium hover:bg-etyme-sunk disabled:opacity-50">
              Withdraw
            </button>
            {(!m || m.matched) && offersSubmit({
              status: inv.status, direction: inv.direction, readingInASeat,
              permissions: session.loading ? null : session.permissions,
            }) && (
              <button onClick={submit} disabled={sending}
                className="px-4 py-2 bg-etyme-action text-white rounded text-sm font-medium hover:opacity-90 disabled:opacity-50">
                {sending ? 'Sending…' : 'Send'}
              </button>
            )}
          </div>
        </div>
      )}
      {inv.status === 'DRAFT' && inv.direction === 'RECEIVABLE' && withdrawingDraft && (
        <div className="-mt-4 mb-6 max-w-[560px]">
          <SaidField
            id="withdraw-draft"
            label={`Why draft bill ${inv.number} is withdrawn. This goes on the trail with your name.`}
            placeholder="The hours were billed on the wrong order."
            submit="Withdraw the draft"
            onSend={withdrawDraft}
            onCancel={() => setWithdrawingDraft(false)}
          />
        </div>
      )}
      {/* A raised or sent bill nobody has paid is voided, never deleted:
          one credit note for the whole total, its weeks billable again. */}
      {inv.direction === 'RECEIVABLE' && !readingInASeat && !session.loading && hasPermission(session.permissions, 'invoices.issue') && (
        <VoidBill invoiceId={id} number={inv.number} status={inv.status}
          onVoided={(says) => { showToast(says); void load() }} />
      )}
      {sendRefused && (inv.status === 'DRAFT' || inv.status === 'ISSUED') && (
        <div className="mb-6 rounded-lg border border-etyme-attention/30 bg-etyme-attention/5 p-4" role="alert">
          <p className="text-sm text-etyme-attention">{sendRefused.says}</p>
          {sendRefused.checks.length > 0 && (
            <ul className="mt-1 list-disc pl-5 text-xs text-etyme-muted">
              {sendRefused.checks.map((c) => <li key={c}>{c}</li>)}
            </ul>
          )}
        </div>
      )}

      {/* Whom our bill reached, and when — "Sent to dana@acme.com on Oct
          19" — or why it did not, read from what the sending recorded.
          Send again for whoever sends bills; the route refuses a second
          press within five minutes and says so. */}
      {inv.direction === 'RECEIVABLE' && inv.status !== 'DRAFT' && (inv.deliverySays || offersSendAgain({
        status: inv.status, direction: inv.direction, readingInASeat,
        permissions: session.loading ? null : session.permissions,
      })) && (
        <div className="mb-6 rounded-lg border border-etyme-rule bg-etyme-surface p-4 flex items-start justify-between gap-4">
          <div>
            <Lbl>Sent to the customer</Lbl>
            <p className={`text-sm mt-1 ${/\bNot (sent|emailed)\b/.test(inv.deliverySays ?? '') ? 'text-etyme-attention' : 'text-etyme-ink'}`}>
              {inv.deliverySays ?? `Etyme has no record of sending this bill to ${inv.client?.name ?? 'the customer'}.`}
            </p>
          </div>
          {offersSendAgain({
            status: inv.status, direction: inv.direction, readingInASeat,
            permissions: session.loading ? null : session.permissions,
          }) && (
            <button onClick={sendAgain}
              className="px-4 py-2 border border-etyme-rule text-etyme-ink rounded text-sm font-medium hover:bg-etyme-sunk shrink-0">
              Send again
            </button>
          )}
        </div>
      )}

      {/* What the customer's own system said about each line: drawn only for the
          firm that sent the bill, at its own books, where the state route answers. */}
      {inv.direction === 'RECEIVABLE' && inv.status !== 'DRAFT' && !readingInASeat && <BillLineStates invoiceId={id} />}

      {/* Who worked, on what, and whether it matches — one line, before the checks. */}
      {data.receipt && (
        <div className="mb-4">
          <p className="text-[15px] text-etyme-ink">
            {data.receipt.people.join(', ') || 'Nobody named on it'}
            {data.receipt.jobs.length > 0 && <span className="text-etyme-muted"> · {data.receipt.jobs.join(', ')}</span>}
          </p>
          <p className="text-[13px] text-etyme-muted tabular-nums">
            {data.receipt.row} · {data.receipt.hoursSigned ?? 'none'} h signed, {data.receipt.hoursBilled} h billed
          </p>
          {inv.direction === 'PAYABLE' && data.receipt.requirementId && data.receipt.supplierId && !askingSupplier && (
            <button onClick={() => setAskingSupplier(true)} className="mt-1 text-[13px] text-etyme-action hover:underline">
              Ask {inv.vendor?.name ?? 'the supplier'} about this invoice receipt
            </button>
          )}
          {inv.direction === 'PAYABLE' && askingSupplier && (
            <div className="mt-2 max-w-[520px]">
              <SaidField
                id="ask-supplier"
                label={`Your question to ${inv.vendor?.name ?? 'the supplier'} about invoice receipt ${inv.number}`}
                placeholder="Which week are the 41.5 hours from?"
                submit="Send"
                rows={3}
                onSend={askSupplier}
                onCancel={() => setAskingSupplier(false)}
              />
            </div>
          )}
        </div>
      )}

      {/* The verdict, before anything else */}
      {m && (
        <div className={`border rounded-lg mb-8 ${
          m.matched
            ? m.cleanMatch
              ? 'border-etyme-verified/30 bg-etyme-verified/5'
              : 'border-etyme-action/30 bg-etyme-action/5'
            : 'border-etyme-attention/30 bg-etyme-attention/5'
        }`}>
          <div className="p-4 flex items-start justify-between gap-4">
            <div>
              <Lbl>{m.matched ? (m.cleanMatch ? 'Matched' : 'Matched with exceptions') : 'Does not match'}</Lbl>
              <p className="font-serif text-lg text-etyme-ink mt-1 text-balance">{m.summary}</p>
              {m.voidedWaiver && (
                <p className="text-sm text-etyme-attention mt-1">{m.voidedWaiver}</p>
              )}
              {m.awaitingSecond && (
                <p className="text-sm text-etyme-attention mt-1">{m.awaitingSecond}</p>
              )}
              {/* Said beside the bill, never a reason it is held: its work
                  runs outside the window of the order it is on. */}
              {((m.notes ?? []) as string[]).map((n) => (
                <p key={n} className="text-sm text-etyme-muted mt-1">{n}</p>
              ))}
              {/* Before Send: where the bill goes, and whether an email can leave. */}
              {m.matched && inv.status === 'ISSUED' && inv.direction === 'RECEIVABLE' && inv.beforeSend && (
                <p className="text-sm text-etyme-muted mt-1">{inv.beforeSend}</p>
              )}
              {/* What is left on the order is said once, under Purchase
                  order in the money section, from the one reader. */}
            </div>
            {m.matched && inv.status === 'ISSUED' && offersSubmit({
              status: inv.status, direction: inv.direction, readingInASeat,
              permissions: session.loading ? null : session.permissions,
            }) && (
              <button onClick={submit}
                className="px-4 py-2 bg-etyme-action text-white rounded text-sm font-medium hover:opacity-90 shrink-0">
                {sending ? 'Sending…' : 'Send'}
              </button>
            )}
          </div>
          {!waiveVerdict.mayWaive && waiveVerdict.says &&
            checks.some((c) => c.outcome === 'FAIL' && c.overridable) && (
              <p className="px-4 pb-3 text-xs text-etyme-muted">{waiveVerdict.says}</p>
            )}
          <div className="border-t border-etyme-rule divide-y divide-etyme-rule">
            {checks.map(c => (
              <CheckRow key={c.code} c={c}
                voided={((m.overrides ?? []) as Override[]).find((o) => o.code === c.code && !o.stillCovers) ?? null}
                waiting={((m.overrides ?? []) as Override[]).find((o) => o.code === c.code && o.awaitsSecond) ?? null}
                mayWaive={waiveVerdict.mayWaive} onWaive={waive} onWithdraw={withdraw} onAgree={agree} />
            ))}
          </div>
        </div>
      )}

      {/* The money: who it is paid to, what has been paid, and the one
          place to pay it — under the check, so nobody pays without
          seeing it. There used to be a second door, a side panel on the
          list with Pay and no check. */}
      {inv.direction !== 'NEITHER' && typeof inv.totalMinor === 'number' && (
        <div className="mb-8">
          <InvoiceMoney
            invoice={{
              id: inv.id,
              number: inv.number,
              currency: inv.currency,
              direction: inv.direction,
              status: inv.status,
              totalMinor: inv.totalMinor,
              paidMinor: inv.paidMinor,
              outstandingMinor: inv.outstandingMinor,
              dueAt: inv.dueAt,
              payments: inv.payments ?? [],
            }}
            // Whether this desk pays, judged the way the payment route
            // judges it: the client's book whenever the session holds a
            // seat and the list was not reading our own — through the
            // sidebar's reading of the seat.
            desk={payDesk({
              permissions: session.loading
                ? null
                : payDeskPermissions({
                    own: session.permissions,
                    seat: session.seat ? { permissions: sidebarPropsFrom(session).permissions ?? [] } : null,
                    readingInASeat,
                  }),
              companyKind: session.company?.kind ?? null,
              companyName: session.company?.name ?? null,
              seat: readingInASeat ? session.seat : null,
              side: inv.direction === 'RECEIVABLE' ? 'RECEIVABLE' : 'PAYABLE',
            })}
            payPanel={data.payPanel}
            books={books}
            onPaid={() => load()}
            onToast={showToast}
          />
        </div>
      )}

      {/* Lines, each with the receipt that justifies it */}
      <section>
        <div className="flex items-baseline gap-3 mb-3">
          <h2 className="font-serif text-lg text-etyme-ink">Lines</h2>
          <span className="text-xs text-etyme-faint tabular-nums">{data.lines.length}</span>
        </div>
        <div className="bg-etyme-surface border border-etyme-rule rounded-lg divide-y divide-etyme-rule">
          {data.lines.length === 0 && (
            <EmptyState compact says="No line is on it, so there is nothing to match against." />
          )}
          {data.lines.map((l: Line) => (
            <div key={l.id} className="p-4 flex items-center gap-4">
              <div className="flex-1 min-w-0">
                <div className="text-etyme-ink">{l.person.name}</div>
                {/* This person-week against what was signed and the contract's rate, in words. */}
                {(() => {
                  const r = data.receipt?.lines?.find((x: any) => x.lineId === l.id)
                  return r ? (
                    <div className={`text-xs ${r.matches ? 'text-etyme-verified' : 'text-etyme-attention'}`}>{r.says}</div>
                  ) : null
                })()}
                <div className="text-xs text-etyme-muted">
                  {l.receipt
                    ? <>hours for {l.receipt.period} · {l.receipt.approvedHours}h approved</>
                    : <span className="text-etyme-attention">no timesheet behind this line</span>}
                </div>
              </div>
              <div className="text-right shrink-0 tabular-nums">
                <div className="text-sm text-etyme-ink">{amountFromUnits(l.amount)}</div>
                <Working l={l} />
              </div>
              <div className="w-24 text-right shrink-0">
                {l.receipt
                  ? <Chip tone={l.receipt.status === 'APPROVED' ? 'verified' : 'attention'}>
                      {l.receipt.status === 'APPROVED' ? 'approved' : l.receipt.status === 'SUBMITTED' ? 'waiting to be signed' : l.receipt.status.toLowerCase()}
                    </Chip>
                  : <Chip tone="attention">no receipt</Chip>}
              </div>
            </div>
          ))}
        </div>
      </section>

      {data.workOrder && (
        <p className="text-xs text-etyme-faint mt-8 pt-6 border-t border-etyme-rule">
          Raised against purchase order {data.workOrder.number} — {amountFromUnits(data.workOrder.amount)} authorized,
          {data.workOrder.endDate ? ` running to ${plainDate(data.workOrder.endDate)}` : ' open ended'}.
          An approved timesheet is the receipt: no receipt, no payment.
        </p>
      )}
    </div>
  )
}
