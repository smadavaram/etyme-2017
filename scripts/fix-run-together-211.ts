/**
 * Decision 211: put back the spaces lost from the confirmed live values.
 *
 *   npx tsx scripts/fix-run-together-211.ts                 # lists only; writes nothing
 *   npx tsx scripts/fix-run-together-211.ts --write         # corrects the confirmed values
 *   npx tsx scripts/fix-run-together-211.ts --company=slug  # another firm than tapin
 *
 * Reads one firm's records only (tapin unless told): its bench listings, and
 * the people and profiles on them. Changes ONLY "Anudeep Kumar Panchireddy",
 * "Sowjanya Kuppili" and the skill "Java Developer", matched by their
 * run-together forms. Each change is saved together with a row on the firm's
 * activity log. Every other run-together name or skill is listed and never
 * changed. Safe to run twice. Prepared, not run: local database only until a
 * person gives the word for anything else.
 */
import { PrismaClient } from '@prisma/client'
import { CONFIRMED_NAMES, CONFIRMED_SKILLS, correctionFor, correctionLogRow, looksRunTogether, recordsOf } from '../src/lib/corrections/run-together'

const write = process.argv.includes('--write')
const slug = process.argv.find((a) => a.startsWith('--company='))?.slice('--company='.length) || 'tapin'
const db = new PrismaClient()
const verb = write ? 'CHANGED' : 'WOULD CHANGE'

function fixSkills(skills: string[]): { next: string[]; changed: { before: string; after: string }[] } {
  const changed: { before: string; after: string }[] = []
  const next = skills.map((s) => {
    const good = correctionFor(s, CONFIRMED_SKILLS)
    if (good) changed.push({ before: s, after: good })
    return good ?? s
  })
  return { next, changed }
}

async function main() {
  const firm = await db.company.findUnique({ where: { slug }, select: { id: true, name: true } })
  if (!firm) {
    console.log(`No company at "${slug}". Nothing was read and nothing was changed.`)
    return
  }
  const scope = recordsOf(firm.id)
  const log = (record: 'person' | 'profile' | 'listing', recordId: string, field: 'name' | 'skill', before: string, after: string) =>
    db.automationLog.create({ data: correctionLogRow({ companyId: firm.id, record, recordId, field, before, after }) })
  const listed: string[] = []

  for (const p of await db.person.findMany({ where: scope.people, select: { id: true, name: true } })) {
    const good = correctionFor(p.name ?? '', CONFIRMED_NAMES)
    if (good) {
      console.log(`${verb} person ${p.id} name: "${p.name}" -> "${good}"`)
      if (write) await db.$transaction([db.person.update({ where: { id: p.id }, data: { name: good } }), log('person', p.id, 'name', p.name, good)])
    } else if (p.name && looksRunTogether(p.name)) listed.push(`person ${p.id} name "${p.name}"`)
  }
  for (const c of await db.consultantProfile.findMany({ where: scope.profiles, select: { id: true, skills: true } })) {
    const { next, changed } = fixSkills(c.skills)
    for (const ch of changed) console.log(`${verb} profile ${c.id} skill: ${ch.before} -> ${ch.after}`)
    if (changed.length && write) await db.$transaction([db.consultantProfile.update({ where: { id: c.id }, data: { skills: next } }), ...changed.map((ch) => log('profile', c.id, 'skill', ch.before, ch.after))])
    for (const s of next) if (looksRunTogether(s)) listed.push(`profile ${c.id} skill "${s}"`)
  }
  for (const b of await db.benchListing.findMany({ where: scope.listings, select: { id: true, firmName: true, firmSkills: true } })) {
    const good = b.firmName ? correctionFor(b.firmName, CONFIRMED_NAMES) : null
    const { next, changed } = fixSkills(b.firmSkills)
    if (good) console.log(`${verb} listing ${b.id} name: "${b.firmName}" -> "${good}"`)
    for (const ch of changed) console.log(`${verb} listing ${b.id} skill: ${ch.before} -> ${ch.after}`)
    if (write && (good || changed.length)) await db.$transaction([db.benchListing.update({ where: { id: b.id }, data: { ...(good ? { firmName: good } : {}), ...(changed.length ? { firmSkills: next } : {}) } }), ...(good ? [log('listing', b.id, 'name', b.firmName!, good)] : []), ...changed.map((ch) => log('listing', b.id, 'skill', ch.before, ch.after))])
    if (!good && b.firmName && looksRunTogether(b.firmName)) listed.push(`listing ${b.id} name "${b.firmName}"`)
    for (const s of next) if (looksRunTogether(s)) listed.push(`listing ${b.id} skill "${s}"`)
  }
  console.log(`\n${firm.name}: listed for a person, not changed (${listed.length}):`)
  for (const l of listed) console.log(`  ${l}`)
}

main().finally(() => db.$disconnect())
