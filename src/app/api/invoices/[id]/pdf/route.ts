import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext } from '@/lib/api-context'
import { accessActor, recordAccess, recordRefusal, type AccessSubject } from '@/lib/access-log'
import { booksFor, noteMoneyRead } from '@/lib/money/seated-books'
import { readBillToPrint } from '@/lib/notify/bill-delivery'
import { billPdf, billPdfFileName } from '@/lib/notify/bill-pdf'
import { reportError } from '@/lib/alerts'
import { UNSENT_TO_PAYER } from '@/lib/money/bill-print'

/** Not sent yet: the payer has never been handed it, so it is not the payer's to print (one set with the screen's button). */
const UNSENT = UNSENT_TO_PAYER

/**
 * GET /api/invoices/:id/pdf
 *
 * The bill as a PDF, for a client not on Etyme (Duet package 1,
 * docs/plans/duet-brief-2026-12-12.md). Printed from the same page view as
 * the bill's own link page (`readBillToPrint`, lib/notify/bill-delivery),
 * so the figures and the pay-to line are the ones that page shows.
 *
 * Two firms may print it: the firm that issued it, and the firm that pays
 * it (the bill-to, else the client). The payer only once the bill was
 * sent. Anybody else gets what a bill that does not exist gets. Every
 * print is on the access log before the file is handed over, and every
 * refusal before the refusal is sent.
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { caller, error } = await getCallerContext(request)
  if (error) return error

  const { id } = await params
  const notFound = () =>
    NextResponse.json({ error: { code: 'NOT_FOUND', message: 'Invoice not found' } }, { status: 404 })
  if (!caller.company) return notFound()
  const whose = await booksFor(caller, request)
  if (whose.error) return whose.error
  const books = whose.books

  const bill = await readBillToPrint(id)
  if (!bill) return notFound()

  const actor = accessActor(caller)
  const subjects: AccessSubject[] = bill.people.length ? bill.people : [{ companyId: bill.payer.id }]
  const reader = books.companyId === bill.supplier.id ? 'ISSUER' : books.companyId === bill.payer.id ? 'PAYER' : 'STRANGER'

  if (reader === 'STRANGER' || (reader === 'PAYER' && UNSENT.has(bill.status))) {
    // Written before the refusal is sent (CLAUDE.md, 2026-10-08).
    await recordRefusal(subjects, {
      action: 'BILL_PDF_VIEW',
      ...actor,
      reason:
        reader === 'PAYER'
          ? `Refused a PDF of bill ${bill.number} to the company that pays it: the bill has not been sent yet.`
          : `Refused a PDF of bill ${bill.number}: the reader is neither the firm that issued it nor the firm that pays it.`,
    })
    return notFound()
  }

  try {
    await recordAccess(subjects, {
      action: 'BILL_PDF_VIEW',
      ...actor,
      reason: `Printed bill ${bill.number} as a PDF, as the firm that ${reader === 'ISSUER' ? 'issued' : 'pays'} it${bill.payer.onEtyme ? '' : ` (${bill.payer.name} was not on Etyme)`}: the hours, the weeks and the rate on this bill.`,
    })
  } catch (err) {
    void reportError('bill-pdf', err, { companyId: books.companyId }).catch(() => {})
    return NextResponse.json(
      { error: { code: 'NOT_RECORDED', message: 'The bill could not be printed just now, because the record of who printed it could not be written. Try again in a minute.' } },
      { status: 503 }
    )
  }
  noteMoneyRead(books, `a PDF of bill ${bill.number}`)

  const bytes = billPdf(bill.view, { payerOnEtyme: bill.payer.onEtyme })
  return new NextResponse(Buffer.from(bytes), {
    status: 200,
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `attachment; filename="${billPdfFileName(bill.number)}"`,
      'cache-control': 'private, no-store',
    },
  })
}
