import { NextRequest, NextResponse } from 'next/server'
import { getCallerContext, refusalFor } from '@/lib/api-context'
import { staffOnly } from '@/lib/seat'
import { prisma } from '@/lib/db'
import { hasPermission } from '@/lib/permissions'
import { recordRefusal } from '@/lib/access-log'
import { writingDesk, seatedRefusal, moneyTrailFor } from '@/lib/money/seated-books'
import { RAISES_AN_ORDER } from '@/lib/money/order-raiser'
import { mayPinToOrder, mayPinBuyLine } from '@/lib/money/order-first-line'
import { orderOnEmploymentLineRefusal } from '@/lib/purchase-order'
import { ORDER_HEADER_SELECT, SELL_LINE_TERMS_SELECT } from '@/lib/money/order-terms'
import { orderSlotFor, ownSideTerms, lineCopyOfTerms, planBadges, type ContractForOrder } from '@/lib/money/contract-order'
import { visibleToReader } from '@/lib/money/team-lines'
import { POST as raiseOrder } from '@/app/api/purchase-orders/route'
import { orderLineage } from '@/lib/money/contract-order-lineage'
import { readReplaceAsk, lastDayBefore, oldOrderCloses } from '@/lib/money/order-replace'
import { POST as rateChange } from '@/app/api/rate-history/route'
import { ONE_TIME, chargeFrom, chargeState, type ChargeVerdict } from '@/lib/money/one-time-charge'

/**
 * GET  /api/contracts/:id/order?side=sell|buy
 * POST /api/contracts/:id/order?side=sell|buy
 *
 * The order on one contract, from the contract screen (decision 191).
 * A sell line's is the sales order its customer gave this firm: the bill
 * plan invoices are drawn on. A buy line's is the purchase order this firm
 * raised to the supplier: the pay terms vendor payments are drawn on. Each
 * side reads its own order and never the other's.
 *
 * GET says what is on the line now (the order and its plan as badges) or
 * what "+ Add" offers, with the open orders that may be picked.
 *
 * POST puts the line on an order: `{ workOrderId }` picks one already on
 * file; otherwise the order's own fields (`number`, `amount`, dates,
 * `billFrequency`, `paymentTerms`, `termsDifferReason`) raise or record a
 * new one through the one order door (`POST /api/purchase-orders`), with
 * every rule that door holds, and this line, and only this line, joins it.
 */

type Ctx = { params: Promise<{ id: string }> }

async function lineFor(id: string, side: 'sell' | 'buy', readerCompanyId: string) {
  if (side === 'sell') {
    // The client filter: a hidden member line of outcome work is read only by the firm that sells it.
    const s = await prisma.sellContract.findFirst({
      where: visibleToReader({ id }, readerCompanyId),
      select: {
        id: true, companyId: true, clientCompanyId: true, workOrderId: true, billRate: true, billCurrency: true,
        billFrequency: true, billAnchor: true, billStraddle: true, paymentTerms: true, paymentTermsFrom: true,
        // The line's own reason and agreement, as every money reader passes
        // them: a line that differs with a reason keeps its terms (termsFor).
        ...SELL_LINE_TERMS_SELECT,
        person: { select: { name: true } }, clientCompany: { select: { name: true } },
        workOrder: { select: { ...ORDER_HEADER_SELECT, issuedById: true, issuedToId: true, status: true, sellerNumber: true } },
      },
    })
    if (!s) return null
    const contract: ContractForOrder = {
      side, companyId: s.companyId, clientCompanyId: s.clientCompanyId, workOrderId: s.workOrderId,
      personName: s.person?.name ?? null, counterpartyName: s.clientCompany?.name ?? null,
    }
    return { contract, row: s, rateCents: s.billRate, currency: s.billCurrency, workOrder: s.workOrder }
  }
  const b = await prisma.buyContract.findUnique({
    where: { id },
    select: {
      id: true, companyId: true, vendorCompanyId: true, contractType: true, workOrderId: true, payCurrency: true,
      payFrequency: true, payAnchor: true, payStraddle: true, paymentTermsFrom: true, termsDifferReason: true,
      candidates: { select: { person: { select: { name: true } } }, take: 1 }, vendorCompany: { select: { name: true } },
      workOrder: { select: { ...ORDER_HEADER_SELECT, issuedById: true, issuedToId: true, status: true, sellerNumber: true } },
    },
  })
  if (!b) return null
  const contract: ContractForOrder = {
    side, companyId: b.companyId, vendorCompanyId: b.vendorCompanyId, contractType: b.contractType,
    workOrderId: b.workOrderId, personName: b.candidates[0]?.person.name ?? null, counterpartyName: b.vendorCompany?.name ?? null,
  }
  return { contract, row: b, rateCents: null as number | null, currency: b.payCurrency, workOrder: b.workOrder }
}

function sideFrom(request: NextRequest): 'sell' | 'buy' | null {
  const s = (request.nextUrl.searchParams.get('side') ?? '').toLowerCase()
  return s === 'sell' || s === 'buy' ? s : null
}

/** The caller, its desk and the line, or the refusal to send. */
async function open(request: NextRequest, id: string, writing: boolean): Promise<{ refusal: NextResponse } | { caller: NonNullable<Awaited<ReturnType<typeof getCallerContext>>['caller']>; desk: NonNullable<Awaited<ReturnType<typeof writingDesk>>>; side: 'sell' | 'buy'; line: NonNullable<Awaited<ReturnType<typeof lineFor>>> }> {
  const { caller, error } = await getCallerContext(request)
  if (error || !caller) return { refusal: error ?? NextResponse.json({ error: { code: 'UNAUTHENTICATED', message: 'Sign in first.' } }, { status: 401 }) }
  const notStaff = staffOnly(caller, 'Orders')
  if (notStaff) return { refusal: notStaff }
  const desk = await writingDesk(caller, request)
  if (!desk) {
    return { refusal: NextResponse.json({ error: { code: 'NO_COMPANY', message: 'An order belongs to a company, and your seat is not at one.' } }, { status: 403 }) }
  }
  const side = sideFrom(request)
  if (!side) {
    return { refusal: NextResponse.json({ error: { code: 'VALIDATION', message: 'Say which line this is: the sell line or the buy line.', field: 'side' } }, { status: 422 }) }
  }
  const line = await lineFor(id, side, desk.companyId)
  if (!line || line.contract.companyId !== desk.companyId) {
    // Written before the refusal is sent (CLAUDE.md, 2026-10-08).
    await recordRefusal([{ companyId: line?.contract.companyId ?? desk.companyId }], {
      actorPersonId: caller.isService ? undefined : caller.person.id,
      actorCompanyId: desk.companyId,
      action: 'CONTRACT_VIEW',
      reason: `Refused the order on ${side} contract ${id}: not a line of ${desk.companyName}`,
    })
    return { refusal: NextResponse.json({ error: { code: 'NOT_FOUND', message: 'That contract is not one of your firm’s lines.' } }, { status: 404 }) }
  }
  if (writing && !hasPermission(desk.permissions, RAISES_AN_ORDER)) {
    const doing = side === 'sell' ? 'Adding a sales order' : 'Adding a purchase order'
    const message = desk.seat ? seatedRefusal(desk.seat, doing) : refusalFor(caller, { doing, needs: RAISES_AN_ORDER })
    await recordRefusal([{ companyId: desk.companyId }], {
      actorPersonId: caller.isService ? undefined : caller.person.id,
      actorCompanyId: desk.companyId,
      action: 'CONTRACT_VIEW',
      reason: `Refused ${doing.toLowerCase()} on ${side} contract ${id}: ${message}`,
    })
    return { refusal: NextResponse.json({ error: { code: 'FORBIDDEN', message } }, { status: 403 }) }
  }
  return { caller, desk, side, line }
}

/**
 * Every order this contract has run on (decision 213): the one it points
 * at, and any other its own bills (sell) or invoice receipts (buy) were
 * drawn on. Read only; the current order leads, the rest read closed.
 */
async function lineageOf(id: string, side: 'sell' | 'buy', currentId: string | null) {
  const ids = new Set<string>(currentId ? [currentId] : [])
  // The contract's own record of the orders it was moved between (a rate
  // or terms change), so a replaced order it never billed on still shows.
  const links = await prisma.contractOrderLink.findMany({
    where: { contractType: side === 'sell' ? 'SELL' : 'BUY', contractId: id },
    select: { workOrderId: true, fromDate: true, toDate: true, changeKind: true },
  })
  for (const l of links) ids.add(l.workOrderId)
  if (side === 'sell') {
    const lines = await prisma.invoiceLine.findMany({
      where: { sellContractId: id, invoice: { workOrderId: { not: null } } },
      select: { invoice: { select: { workOrderId: true } } },
    })
    for (const l of lines) if (l.invoice.workOrderId) ids.add(l.invoice.workOrderId)
  } else {
    const bills = await prisma.vendorBill.findMany({
      where: { buyContractId: id, workOrderId: { not: null } },
      select: { workOrderId: true },
    })
    for (const b of bills) if (b.workOrderId) ids.add(b.workOrderId)
  }
  if (ids.size === 0) return []
  const orders = await prisma.workOrder.findMany({
    where: { id: { in: [...ids] } },
    select: { id: true, number: true, sellerNumber: true, status: true, startDate: true },
  })
  return orderLineage({
    side,
    currentId,
    orders: orders.map((w) => ({
      id: w.id,
      number: side === 'sell' && w.sellerNumber ? w.sellerNumber : w.number,
      status: w.status,
      startDate: w.startDate.toISOString().slice(0, 10),
    })),
    links: links.map((l) => ({
      workOrderId: l.workOrderId,
      fromDate: l.fromDate.toISOString().slice(0, 10),
      toDate: l.toDate?.toISOString().slice(0, 10) ?? null,
      endedBy: l.changeKind,
    })),
  })
}

export async function GET(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const o = await open(request, id, false)
  if ('refusal' in o) return o.refusal
  const { desk, side, line } = o
  const lineage = await lineageOf(id, side, line.workOrder?.id ?? null)

  if (line.workOrder) {
    const terms = ownSideTerms(side, { ...line.row, workOrder: line.workOrder })
    const ref = side === 'sell' && line.workOrder.sellerNumber ? line.workOrder.sellerNumber : line.workOrder.number
    const oneTime = line.workOrder.billFrequency === ONE_TIME
    // A sales order's one-time charges, each with whether it is billed yet.
    // What a charge bills is money: read by the seat that reads bills or
    // adds the charge, the permission the orders list asks for, and never
    // by a seat that sees no money (review of C1, 2026-12-10).
    const mayReplace = line.workOrder.status !== 'CANCELLED' && hasPermission(desk.permissions, RAISES_AN_ORDER)
    const replaceSlot = mayReplace ? orderSlotFor({ ...line.contract, workOrderId: null }) : null
    // Never an order this contract was already replaced on: the route refuses it.
    const replacedOn = replaceSlot?.offered
      ? (await prisma.contractOrderLink.findMany({ where: { contractType: side === 'sell' ? 'SELL' : 'BUY', contractId: id, toDate: { not: null } }, select: { workOrderId: true } })).map((l) => l.workOrderId)
      : []
    const replaceChoices = replaceSlot?.offered
      ? (await prisma.workOrder.findMany({
          where: { issuedById: replaceSlot.issuedById, issuedToId: replaceSlot.issuedToId, status: { in: ['OPEN', 'DRAFT'] }, id: { notIn: [line.workOrder.id, ...replacedOn] } },
          select: { id: true, number: true, sellerNumber: true },
          orderBy: { createdAt: 'desc' },
          take: 20,
        })).map((c) => ({ id: c.id, number: side === 'sell' && c.sellerNumber ? c.sellerNumber : c.number }))
      : []
    const readsCharges = hasPermission(desk.permissions, 'invoices.read') || hasPermission(desk.permissions, RAISES_AN_ORDER)
    const charges = side === 'sell' && readsCharges
      ? await prisma.orderCharge.findMany({
          where: { orderId: line.workOrder.id },
          select: { id: true, description: true, amountCents: true, currency: true, chargeOn: true, billedAt: true },
          orderBy: { chargeOn: 'asc' },
        })
      : []
    return NextResponse.json({
      data: {
        on: { id: line.workOrder.id, number: ref, short: side === 'sell' ? 'SO' : 'PO', status: line.workOrder.status },
        lineage,
        plan: oneTime ? ['One time', ...planBadges(terms).slice(1)] : planBadges(terms),
        add: null,
        charges: charges.map((c) => ({ id: c.id, description: c.description, amountMinor: c.amountCents, currency: c.currency, chargeOn: c.chargeOn.toISOString().slice(0, 10), state: chargeState(c) })),
        // A rate or terms change moves the contract to a new order (decision 213):
        // one raised here, or one the other firm already raised, picked.
        mayReplace,
        replaceChoices,
        // A one-time charge is added by the seat that adds a sales order, on a sell line only.
        mayCharge: side === 'sell' && line.workOrder.status !== 'CLOSED' && line.workOrder.status !== 'CANCELLED' && hasPermission(desk.permissions, RAISES_AN_ORDER),
      },
    })
  }

  const slot = orderSlotFor(line.contract)
  if (!slot.offered) {
    return NextResponse.json({ data: { on: null, plan: [], add: null, says: slot.says, lineage } })
  }
  // The open orders this line may go on: the same rule the pin holds.
  const choices = await prisma.workOrder.findMany({
    where: { issuedById: slot.issuedById, issuedToId: slot.issuedToId, status: { in: ['OPEN', 'DRAFT'] } },
    select: { id: true, number: true, sellerNumber: true },
    orderBy: { createdAt: 'desc' },
    take: 20,
  })
  const canAdd = hasPermission(desk.permissions, RAISES_AN_ORDER)
  return NextResponse.json({
    data: {
      on: null,
      plan: [],
      lineage,
      add: canAdd
        ? {
            label: slot.addLabel,
            short: slot.noun.short,
            choices: choices.map((c) => ({ id: c.id, number: side === 'sell' && c.sellerNumber ? c.sellerNumber : c.number })),
          }
        : null,
    },
  })
}

export async function POST(request: NextRequest, { params }: Ctx) {
  const { id } = await params
  const o = await open(request, id, true)
  if ('refusal' in o) return o.refusal
  const { caller, desk, side, line } = o

  const body = await request.json().catch(() => ({}))
  const said = { amount: body.chargeAmount, chargeOn: body.chargeOn, description: body.chargeDescription }

  // A one-time charge added to the sales order this line is already on.
  if (body.addCharge === true) {
    if (side !== 'sell' || !line.workOrder) {
      return NextResponse.json({ error: { code: 'NO_ORDER_HERE', message: 'A one-time charge goes on a sales order. Put this sell line on one first.' } }, { status: 422 })
    }
    if (line.workOrder.status === 'CLOSED' || line.workOrder.status === 'CANCELLED') {
      return NextResponse.json({ error: { code: 'ORDER_CLOSED', message: `This sales order is ${line.workOrder.status.toLowerCase()}, so nothing more is charged on it.` } }, { status: 422 })
    }
    const v = chargeFrom(said, line.workOrder.currency)
    if (!v.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: v.says, field: v.field } }, { status: 422 })
    const ref = line.workOrder.sellerNumber ?? line.workOrder.number
    await prisma.$transaction(async (tx) => {
      await tx.orderCharge.create({ data: { orderId: line.workOrder!.id, description: v.description, amountCents: v.amountCents, currency: line.workOrder!.currency, chargeOn: v.chargeOn, createdById: caller.person.id } })
      await tx.automationLog.create({
        data: {
          companyId: desk.companyId,
          action: 'PURCHASE_ORDER_CHANGED',
          summary: `${caller.person.name} added a one-time charge to SO ${ref}: ${v.description}`,
          reason: moneyTrailFor(desk.seat, `One-time charge added to SO ${ref}`) + ' It bills once, on the next bill drawn on this order from its day.',
          payload: { contractId: id, workOrderId: line.workOrder!.id, amountMinor: v.amountCents, currency: line.workOrder!.currency, chargeOn: v.chargeOn.toISOString().slice(0, 10), description: v.description },
          reversible: false,
        },
      })
    })
    return NextResponse.json({ data: { message: `One-time charge added to SO ${ref}. It bills once, on the next bill from ${v.chargeOn.toISOString().slice(0, 10)}.` } }, { status: 201 })
  }

  if (body.replace === true) return replaceOrder(request, id, body, o)

  const slot = orderSlotFor(line.contract)
  if (!slot.offered) {
    return NextResponse.json({ error: { code: 'NO_ORDER_HERE', message: slot.says } }, { status: 422 })
  }
  // One time is a plan for a sales order only; a new one-time order names its first charge.
  let firstCharge: Extract<ChargeVerdict, { ok: true }> | null = null
  if (!body.workOrderId && String(body.billFrequency ?? '').toUpperCase() === ONE_TIME) {
    if (side !== 'sell') {
      return NextResponse.json({ error: { code: 'VALIDATION', message: 'One time is a plan for a sales order. A purchase order pays on a rhythm.', field: 'billFrequency' } }, { status: 422 })
    }
    const v = chargeFrom(said, line.currency ?? 'USD')
    if (!v.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: v.says, field: v.field } }, { status: 422 })
    firstCharge = v
  }

  let orderId: string
  let raised = false
  if (body.workOrderId) {
    // Only an order between the two firms on this line is read: an id from
    // anywhere else is answered as not on file, and the refusal is kept
    // before it is sent. Its number is never printed.
    const mine = await prisma.workOrder.findFirst({
      where: { id: String(body.workOrderId), issuedById: slot.issuedById, issuedToId: slot.issuedToId },
      select: { id: true, number: true, sellerNumber: true, currency: true },
    })
    if (!mine) {
      await recordRefusal([{ companyId: desk.companyId }], {
        actorPersonId: caller.isService ? undefined : caller.person.id,
        actorCompanyId: desk.companyId,
        action: 'CONTRACT_VIEW',
        reason: `Refused putting ${side} contract ${id} on order ${String(body.workOrderId)}: not an order between this line's two firms`,
      })
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: `That order is not on file between ${desk.companyName} and ${line.contract.counterpartyName ?? 'this line’s other firm'}.`, field: 'workOrderId' } }, { status: 404 })
    }
    if (line.currency && mine.currency !== line.currency) {
      const ref = side === 'sell' && mine.sellerNumber ? mine.sellerNumber : mine.number
      return NextResponse.json({ error: { code: 'NOT_THIS_ORDER', message: `${slot.noun.short} ${ref} is in ${mine.currency} and this line is in ${line.currency}, so its ceiling could not apply. Pick an order in ${line.currency}, or add a new one.`, field: 'workOrderId' } }, { status: 422 })
    }
    orderId = mine.id
  } else {
    // A new order goes through the one order door, with every rule it holds.
    // This line alone joins it, below.
    const made = await raiseThroughDoor(request, body, side, slot, line.currency)
    if ('res' in made) return made.res
    orderId = made.id
    raised = true
  }

  const order = await prisma.workOrder.findUnique({
    where: { id: orderId },
    select: { ...ORDER_HEADER_SELECT, issuedById: true, issuedToId: true, status: true, sellerNumber: true, issuedBy: { select: { name: true } }, issuedTo: { select: { name: true } } },
  })
  // A raised order whose pin then fails is named, with the step that finishes it.
  const leftOver = (why: string) => raised && order
    ? `${slot.noun.short} ${order.number} was saved, but this line is not on it yet: ${why} Pick ${order.number} under “+ Add” to put the line on it.`
    : why
  const pinOrder = order ? { id: order.id, number: order.number, issuedById: order.issuedById, issuedToId: order.issuedToId, status: order.status, issuedByName: order.issuedBy.name } : null
  const verdict = side === 'sell'
    ? mayPinToOrder(pinOrder, { sellerId: desk.companyId, sellerName: desk.companyName, buyerId: slot.issuedById, buyerName: line.contract.counterpartyName ?? 'the customer' })
    : mayPinBuyLine(pinOrder, { buyerId: desk.companyId, buyerName: desk.companyName, supplierId: slot.issuedToId, supplierName: line.contract.counterpartyName ?? 'the supplier', issuedToName: order?.issuedTo.name ?? null })
  if (!verdict.ok) {
    return NextResponse.json({ error: { code: 'NOT_THIS_ORDER', message: leftOver(verdict.says), field: verdict.field } }, { status: 422 })
  }
  if (side === 'buy') {
    const employs = orderOnEmploymentLineRefusal({ contractType: String(line.contract.contractType), vendorCompanyId: line.contract.vendorCompanyId ?? null, workOrderId: orderId, personName: line.contract.personName })
    if (employs) return NextResponse.json({ error: { code: 'NO_ORDER_HERE', message: leftOver(employs) } }, { status: 422 })
  }

  // The line takes its own order's plan onto its copy; dates stay the line's.
  const terms = ownSideTerms(side, { ...line.row, workOrder: order })
  const copy = lineCopyOfTerms(side, terms)
  const short = slot.noun.short
  const who = line.contract.personName ?? 'This line'
  // The number this side reads the order by: our SO number on a sell line
  // where we recorded one, the PO number otherwise. One number on the
  // sentence, the chip on reload, and the activity row.
  const ref = side === 'sell' && order!.sellerNumber ? order!.sellerNumber : order!.number
  // Only a line not on an order joins one, in the same write as its row:
  // a second press, or a second person, finds it already on an order.
  const pinned = await prisma.$transaction(async (tx) => {
    const moved = side === 'sell'
      ? await tx.sellContract.updateMany({ where: { id, workOrderId: null }, data: { workOrderId: orderId, ...copy } })
      : await tx.buyContract.updateMany({ where: { id, workOrderId: null }, data: { workOrderId: orderId, ...copy } })
    if (moved.count !== 1) return false
    if (firstCharge) {
      await tx.orderCharge.create({ data: { orderId, description: firstCharge.description, amountCents: firstCharge.amountCents, currency: order!.currency, chargeOn: firstCharge.chargeOn, createdById: caller.person.id } })
    }
    await tx.automationLog.create({
    data: {
      companyId: desk.companyId,
      // The order gained a line; taking it off again has no door yet, so the row says so.
      action: 'PURCHASE_ORDER_CHANGED',
      summary: `${caller.person.name} put ${who}'s ${side} line on ${short} ${ref}`,
      reason: [
        moneyTrailFor(desk.seat, `${short} ${ref} added to a contract`),
        side === 'sell' ? 'Invoices on this line now draw their plan from this sales order.' : 'Payments on this line now draw their terms from this purchase order.',
      ].join(' '),
      payload: { contractId: id, side, workOrderId: orderId, raised, terms: copy, addedToLine: true, oneTimeCharge: firstCharge ? { amountMinor: firstCharge.amountCents, chargeOn: firstCharge.chargeOn.toISOString().slice(0, 10), description: firstCharge.description } : null },
      reversible: false,
    },
    })
    return true
  })
  if (!pinned) {
    return NextResponse.json({ error: { code: 'ALREADY_ON_ORDER', message: leftOver(`${who}'s line was put on an order a moment ago. Reload to see which.`) } }, { status: 409 })
  }

  const plan = order!.billFrequency === ONE_TIME ? ['One time', ...planBadges(terms).slice(1)] : planBadges(terms)
  return NextResponse.json({
    data: {
      on: { id: orderId, number: ref, short },
      plan: plan,
      message: side === 'sell'
        ? `${who} now bills on ${short} ${ref}: ${plan.join(', ')}.`
        : `${who} is now paid on ${short} ${ref}: ${plan.join(', ')}.`,
    },
  }, { status: raised ? 201 : 200 })
}

type Opened = Exclude<Awaited<ReturnType<typeof open>>, { refusal: NextResponse }>
type Slot = Extract<ReturnType<typeof orderSlotFor>, { offered: true }>

/**
 * A new order through the one order door (`POST /api/purchase-orders`),
 * with every rule it holds: a buyer on Etyme raises its own, terms that
 * differ need a reason, a number is never used twice.
 */
async function raiseThroughDoor(
  request: NextRequest,
  body: Record<string, unknown>,
  side: 'sell' | 'buy',
  slot: Slot,
  currency: string | null,
): Promise<{ id: string } | { res: NextResponse }> {
  const url = new URL('/api/purchase-orders', request.nextUrl)
  const books = request.nextUrl.searchParams.get('books')
  if (books) url.searchParams.set('books', books)
  const forward = new NextRequest(url, {
    method: 'POST',
    headers: request.headers,
    body: JSON.stringify({
      number: body.number,
      // Our own sales order number is ours to write on a sell line only;
      // on a purchase order we raise, the seller's number is the supplier's.
      sellerNumber: side === 'sell' ? body.sellerNumber : undefined,
      amount: body.amount,
      // Raised in the line's own currency, so the order's ceiling applies to its bills.
      currency: currency ?? undefined,
      startDate: body.startDate,
      endDate: body.endDate,
      billFrequency: body.billFrequency,
      paymentTerms: body.paymentTerms,
      termsDifferReason: body.termsDifferReason,
      issuedById: slot.issuedById,
      issuedToId: slot.issuedToId,
      attachExistingContracts: false,
    }),
  })
  const res = await raiseOrder(forward)
  if (!res) return { res: NextResponse.json({ error: { code: 'NOT_SAVED', message: 'The order was not saved. Try again.' } }, { status: 500 }) }
  if (res.status !== 201) return { res: res as NextResponse }
  const made = await res.json()
  return { id: made.data.order.id as string }
}

/**
 * A rate or terms change: the contract moves to a new order under the
 * same contract, and the old one reads Closed on it (decision 213, item 3).
 *
 * The rate itself goes through the rate door, with its approval; the old
 * order closes only if no other contract is still on it (decision 47).
 */
async function replaceOrder(request: NextRequest, id: string, body: Record<string, unknown>, o: Opened) {
  const { caller, desk, side, line } = o
  const short = side === 'sell' ? 'SO' : 'PO'
  const old = line.workOrder
  if (!old) {
    return NextResponse.json({ error: { code: 'NO_ORDER_YET', message: `This line is not on a ${short} yet. Add one first.` } }, { status: 422 })
  }
  const oldRef = side === 'sell' && old.sellerNumber ? old.sellerNumber : old.number
  if (old.status === 'CANCELLED') {
    return NextResponse.json({ error: { code: 'ORDER_CLOSED', message: `${short} ${oldRef} was cancelled. Add a new order instead.` } }, { status: 422 })
  }
  // Who issues the new order: the same two firms, asked as if the line had none yet.
  const slot = orderSlotFor({ ...line.contract, workOrderId: null })
  if (!slot.offered) {
    return NextResponse.json({ error: { code: 'NO_ORDER_HERE', message: slot.says } }, { status: 422 })
  }
  const ask = readReplaceAsk(body, { short, number: oldRef, startDate: old.startDate })
  if (!ask.ok) return NextResponse.json({ error: { code: 'VALIDATION', message: ask.says, field: ask.field } }, { status: 422 })
  if (ask.rateCents !== null && side === 'sell' && line.rateCents === ask.rateCents) {
    return NextResponse.json({ error: { code: 'VALIDATION', message: 'That is the rate this line has now. A rate change needs a new rate.', field: 'rate' } }, { status: 422 })
  }

  // The new order: one the other firm already raised, picked; or one raised
  // here through the one door, starting the day the change does.
  let newId: string
  if (body.workOrderId) {
    const picked = await prisma.workOrder.findFirst({
      where: { id: String(body.workOrderId), issuedById: slot.issuedById, issuedToId: slot.issuedToId },
      select: { id: true, currency: true, number: true, sellerNumber: true },
    })
    if (!picked || picked.id === old.id) {
      await recordRefusal([{ companyId: desk.companyId }], {
        actorPersonId: caller.isService ? undefined : caller.person.id,
        actorCompanyId: desk.companyId,
        action: 'CONTRACT_VIEW',
        reason: `Refused moving ${side} contract ${id} to order ${String(body.workOrderId)}: ${picked ? 'the order it is already on' : "not an order between this line's two firms"}`,
      })
      return NextResponse.json({ error: { code: 'NOT_FOUND', message: picked ? `The line is already on ${short} ${oldRef}. Pick the new order.` : `That order is not on file between ${desk.companyName} and ${line.contract.counterpartyName ?? 'this line’s other firm'}.`, field: 'workOrderId' } }, { status: picked ? 422 : 404 })
    }
    if (line.currency && picked.currency !== line.currency) {
      return NextResponse.json({ error: { code: 'NOT_THIS_ORDER', message: `That order is in ${picked.currency} and this line is in ${line.currency}. Pick an order in ${line.currency}.`, field: 'workOrderId' } }, { status: 422 })
    }
    // An order this contract was already replaced on keeps its closed stretch
    // as written (ContractOrderLink is never edited after its toDate is set).
    const was = await prisma.contractOrderLink.findUnique({
      where: { contractType_contractId_workOrderId: { contractType: side === 'sell' ? 'SELL' : 'BUY', contractId: id, workOrderId: picked.id } },
      select: { toDate: true },
    })
    if (was?.toDate) {
      const wasRef = side === 'sell' && picked.sellerNumber ? picked.sellerNumber : picked.number
      return NextResponse.json({ error: { code: 'ORDER_ALREADY_REPLACED', message: `This line was on ${short} ${wasRef} until ${was.toDate.toISOString().slice(0, 10)}. A rate or terms change moves it to a new order. Pick another order, or raise one.`, field: 'workOrderId' } }, { status: 422 })
    }
    newId = picked.id
  } else {
    const made = await raiseThroughDoor(request, { ...body, startDate: ask.from.toISOString().slice(0, 10) }, side, slot, line.currency)
    if ('res' in made) return made.res
    newId = made.id
  }
  const order = await prisma.workOrder.findUnique({
    where: { id: newId },
    select: { ...ORDER_HEADER_SELECT, issuedById: true, issuedToId: true, status: true, sellerNumber: true, issuedBy: { select: { name: true } }, issuedTo: { select: { name: true } } },
  })
  if (!order) return NextResponse.json({ error: { code: 'NOT_SAVED', message: 'The order was not saved. Try again.' } }, { status: 500 })
  const ref = side === 'sell' && order.sellerNumber ? order.sellerNumber : order.number
  const leftOver = (why: string) => body.workOrderId
    ? `This line is still on ${short} ${oldRef}: ${why}`
    : `${short} ${ref} was saved, but this line is still on ${short} ${oldRef}: ${why}`
  const pinOrder = { id: order.id, number: order.number, issuedById: order.issuedById, issuedToId: order.issuedToId, status: order.status, issuedByName: order.issuedBy.name }
  const verdict = side === 'sell'
    ? mayPinToOrder(pinOrder, { sellerId: desk.companyId, sellerName: desk.companyName, buyerId: slot.issuedById, buyerName: line.contract.counterpartyName ?? 'the customer' })
    : mayPinBuyLine(pinOrder, { buyerId: desk.companyId, buyerName: desk.companyName, supplierId: slot.issuedToId, supplierName: line.contract.counterpartyName ?? 'the supplier', issuedToName: order.issuedTo.name })
  if (!verdict.ok) return NextResponse.json({ error: { code: 'NOT_THIS_ORDER', message: leftOver(verdict.says), field: verdict.field } }, { status: 422 })
  if (side === 'buy') {
    const employs = orderOnEmploymentLineRefusal({ contractType: String(line.contract.contractType), vendorCompanyId: line.contract.vendorCompanyId ?? null, workOrderId: order.id, personName: line.contract.personName })
    if (employs) return NextResponse.json({ error: { code: 'NO_ORDER_HERE', message: leftOver(employs) } }, { status: 422 })
  }

  // A rate change is an amendment: it goes through the rate door, with
  // every rule and approval the door holds, before the contract moves.
  let rateSays: string | null = null
  if (ask.rateCents !== null) {
    const url = new URL('/api/rate-history', request.nextUrl)
    const books = request.nextUrl.searchParams.get('books')
    if (books) url.searchParams.set('books', books)
    const res = await rateChange(new NextRequest(url, {
      method: 'POST',
      headers: request.headers,
      body: JSON.stringify({ contractType: side === 'sell' ? 'SELL' : 'BUY', contractId: id, rate: ask.rateCents, fromDate: ask.from.toISOString().slice(0, 10), reason: ask.reason }),
    }))
    if (!res || res.status >= 300) {
      const said = res ? await res.json().catch(() => null) : null
      const why = said?.error?.message ?? 'The rate change was not saved.'
      return NextResponse.json({ error: { code: said?.error?.code ?? 'RATE_NOT_SAVED', message: leftOver(why), field: 'rate' } }, { status: res?.status && res.status >= 400 ? res.status : 422 })
    }
    const rated = await res.json().catch(() => null)
    rateSays = rated?.data?.approvalState === 'PROPOSED' ? ' The new rate waits for approval.' : ''
  }

  const terms = ownSideTerms(side, { ...line.row, workOrder: order })
  const copy = lineCopyOfTerms(side, terms)
  const type = side === 'sell' ? 'SELL' : 'BUY'
  const who = line.contract.personName ?? 'This line'
  const lastDay = lastDayBefore(ask.from)
  const moved = await prisma.$transaction(async (tx) => {
    // Only from the order it is on now: a second press finds it moved.
    const m = side === 'sell'
      ? await tx.sellContract.updateMany({ where: { id, workOrderId: old.id }, data: { workOrderId: order.id, ...copy } })
      : await tx.buyContract.updateMany({ where: { id, workOrderId: old.id }, data: { workOrderId: order.id, ...copy } })
    if (m.count !== 1) return null
    await tx.contractOrderLink.upsert({
      where: { contractType_contractId_workOrderId: { contractType: type, contractId: id, workOrderId: old.id } },
      create: { contractType: type, contractId: id, workOrderId: old.id, fromDate: old.startDate, toDate: lastDay, changeKind: ask.change, endedReason: ask.reason, createdById: caller.person.id },
      update: { toDate: lastDay, changeKind: ask.change, endedReason: ask.reason },
    })
    await tx.contractOrderLink.upsert({
      where: { contractType_contractId_workOrderId: { contractType: type, contractId: id, workOrderId: order.id } },
      create: { contractType: type, contractId: id, workOrderId: order.id, fromDate: ask.from, createdById: caller.person.id },
      update: { fromDate: ask.from, toDate: null, changeKind: null, endedReason: null },
    })
    const othersStillOn = (await tx.sellContract.count({ where: { workOrderId: old.id } })) + (await tx.buyContract.count({ where: { workOrderId: old.id } }))
    const closes = oldOrderCloses({ othersStillOn, status: old.status })
    if (closes) {
      await tx.workOrder.updateMany({ where: { id: old.id, status: { in: ['OPEN', 'DRAFT'] } }, data: { status: 'CLOSED' } })
    }
    await tx.automationLog.create({
      data: {
        companyId: desk.companyId,
        action: 'PURCHASE_ORDER_CHANGED',
        summary: `${caller.person.name} moved ${who}'s ${side} line from ${short} ${oldRef} to ${short} ${ref} (${ask.change === 'RATE' ? 'rate' : 'terms'} change)`,
        reason: [
          moneyTrailFor(desk.seat, `${short} ${oldRef} replaced by ${short} ${ref}`),
          ask.reason,
          closes ? `${short} ${oldRef} is closed: no other contract was on it.` : `${short} ${oldRef} stays open for the other contracts on it.`,
        ].join(' '),
        payload: { contractId: id, side, fromWorkOrderId: old.id, toWorkOrderId: order.id, change: ask.change, startDate: ask.from.toISOString().slice(0, 10), oldClosed: closes, rateCents: ask.rateCents, terms: copy },
        reversible: false,
      },
    })
    return { closes }
  })
  if (!moved) {
    return NextResponse.json({ error: { code: 'ALREADY_MOVED', message: leftOver(`${who}'s line was moved a moment ago. Reload to see where.`) } }, { status: 409 })
  }
  const plan = order.billFrequency === ONE_TIME ? ['One time', ...planBadges(terms).slice(1)] : planBadges(terms)
  return NextResponse.json({
    data: {
      on: { id: order.id, number: ref, short },
      plan,
      replaced: { id: old.id, number: oldRef, closed: moved.closes },
      message: `${who} is now on ${short} ${ref} from ${ask.from.toISOString().slice(0, 10)}. ${short} ${oldRef} reads Closed on this contract.${rateSays ?? ''}`,
    },
  }, { status: 201 })
}
