/**
 * The home page's Ask Etyme panel and CFO view draw one sample company,
 * Corvane Packaging, and every figure in them is worked out from the
 * seed, never typed. The approved design of 2026-11-18 showed figures of
 * its own (62 contractors, $612,480); a figure no seed holds is not on
 * the page.
 *
 * Brought back on 2026-12-02 (Sharath: "Bring back Corvane", record 152),
 * after a day in which the panel read Tapin's live counts. Corvane is a
 * demo, labeled so on every surface, and no real firm's figure is on the
 * home page.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { homeCfoCopy } from '@/lib/public-site/home-cfo'
import { homeLines } from '@/lib/public-site/home-copy'
import { ASK, SAMPLE_NOTE } from '@/lib/public-site/home-page-words'
import { describe, it, expect } from 'vitest'
import { homeSample } from '@/lib/public-site/home-sample'
import { corvaneContractors, CORVANE_RECEIPTS } from '@/lib/seed-corvane'
import { corvaneDemoFacts } from '@/lib/seed-corvane/plan'
import { spendInDollars, daysToLimit } from '@/lib/public-site/corvane-map'
import { format, fromMinor } from '@/lib/money'

const S = homeSample()
const { onSite, onHold } = corvaneContractors()
const f = corvaneDemoFacts()
const usd = (m: number) => format(fromMinor(m, 'USD'), { compact: true })
const q = (k: string) => S.questions.find((x) => x.key === k)!

describe('The Ask Etyme sample on the home page is the seed’s', () => {
  it('has four questions: what is paid, who is nearest the limit, which invoices are held, whose start is on hold', () => {
    expect(S.questions.map((x) => x.key)).toEqual(['pay', 'limit', 'held', 'start'])
    expect(S.company).toBe('Corvane Packaging')
  })

  it('the proof says the contractors and suppliers of the seeded company and what they cost a month, and the Ask panel’s opening line repeats none of it (decision 210)', () => {
    expect(S.proof.contractors).toBe(`${onSite.length} contractors`)
    expect(S.proof.suppliers).toBe(`${f.suppliers === 0 ? 0 : new Set(onSite.map((c) => c.supplier)).size} suppliers`)
    expect(S.proof.spend).toBe(usd(spendInDollars(onSite)!))
    expect(S.context).not.toMatch(/\d/)
  })

  it('the spend by supplier adds up to the month’s total, and names five suppliers with the rest on one line', () => {
    const pay = q('pay')
    expect(pay.total![2]).toBe(usd(spendInDollars(onSite)!))
    expect(pay.total![1]).toBe(String(onSite.length))
    expect(pay.rows.reduce((n, r) => n + Number(r[1]), 0)).toBe(onSite.length)
    expect(pay.rows.length).toBeLessThanOrEqual(6)
    expect(pay.rows.at(-1)![0]).toMatch(/^\d+ other suppliers$/)
  })

  it('the contractor nearest the time limit is the seed’s, in days, and the next two follow in order', () => {
    const nearest = [...onSite].sort((a, b) => daysToLimit(a) - daysToLimit(b)).slice(0, 3)
    expect(q('limit').rows.map((r) => r[0])).toEqual(nearest.map((c) => c.name))
    expect(q('limit').lead).toBe(nearest[0].name)
    expect(q('limit').rest).toContain(`${daysToLimit(nearest[0])} day`)
  })

  it('the held invoices are the seed’s held receipts, one row each', () => {
    const held = CORVANE_RECEIPTS.filter((r) => r.held)
    expect(q('held').rows).toHaveLength(held.length)
    expect(q('held').head[1]).toBe('Hours billed of signed')
    expect(q('held').lead).toBe(`${held.length} supplier invoices`)
  })

  it('the start on hold is the seeded contractor waiting on an I-9', () => {
    expect(q('start').rows).toEqual([[onHold.name, onHold.plant.city, 'I-9']])
  })

  it('the CFO view’s four tiles are contractors, suppliers, sites and the month’s spend', () => {
    expect(S.cfo.tiles).toHaveLength(4)
    expect(S.cfo.tiles[0]).toEqual({ b: String(onSite.length), s: 'contractors' })
  })
})

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')

describe('Corvane is the home page’s demo company, labeled and never a customer', () => {
  it('the Ask Etyme panel is tagged "Demo — not a customer", once, and the CFO view does not say it again', () => {
    // Decision 213 (item 4): demo is said once per section, on the panel's badge; the CFO view and the panel line do not repeat it.
    expect(ASK.tag).toBe('Demo — not a customer')
    expect(ASK.cfoNote).not.toContain('not a customer')
  })

  it('the sample’s opening line names Corvane, under the panel’s demo badge, before any figure', () => {
    // Decision 213 (item 4): demo is said once per section, on the panel's badge; the CFO view and the panel line do not repeat it.
    expect(S.context).toBe('Corvane Packaging')
  })

  it('the record set is the earlier one: 359 contractors through 25 suppliers, $3,615,443.20 this month at sample rates, all read from the seed', () => {
    expect(onSite.length).toBe(359)
    expect(new Set(onSite.map((c) => c.supplier)).size).toBe(25)
    expect(usd(spendInDollars(onSite)!)).toBe('$3,615,443.20')
    expect(S.proof).toEqual({ contractors: '359 contractors', suppliers: '25 suppliers', spend: '$3,615,443.20' })
  })

  it('every Corvane figure on the home page reads from one source: the proof, the pay total and the CFO tiles say the same count and the same spend', () => {
    const spend = usd(spendInDollars(onSite)!)
    expect(q('pay').total).toEqual(['All suppliers', String(onSite.length), spend])
    expect(S.cfo.tiles[0].b).toBe(String(onSite.length))
    expect(S.cfo.tiles[1].b).toBe(String(new Set(onSite.map((c) => c.supplier)).size))
    expect(S.cfo.tiles[3].b).toBe(spend)
    expect(homeCfoCopy(S.cfo).every((l) => homeLines().includes(l))).toBe(true)
  })

  it('no Corvane figure is typed on a public surface: the page and the words file hold no digit of the sample', () => {
    for (const f of ['src/app/page.tsx', 'src/lib/public-site/home-page-words.ts', 'src/lib/public-site/home-ask.tsx']) {
      const text = read(f)
      for (const n of ['359', '3,615,443', '43.4', '17,344']) expect(text, `${f}: ${n}`).not.toContain(n)
    }
  })

  it('the sample reads the seed and never the database, so no real firm’s record is counted in it and it is counted in no real figure', () => {
    const src = read('src/lib/public-site/home-sample.ts') + read('src/lib/public-site/home-cfo.ts')
    expect(src).not.toMatch(/@\/lib\/db|prisma/)
  })

  it('no real firm’s count is on the home page: Tapin is not named and no live-record reader is drawn', () => {
    const page = read('src/app/page.tsx')
    expect(page).not.toMatch(/Tapin/)
    for (const l of homeLines()) expect(l).not.toMatch(/Tapin|our own staffing firm/)
    expect(page).toContain('<HomeAsk sample={SAMPLE} startOn="held" />') // decision 210: opens on the held invoices; the totals are said once, in the proof
  })

  it('the page’s closing note says demo and sample companies are labeled and are not customers', () => {
    expect(SAMPLE_NOTE).toBe('Demo and sample companies are labeled as such. They are not customers.')
  })
})
