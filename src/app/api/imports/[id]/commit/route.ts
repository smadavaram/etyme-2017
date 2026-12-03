import { NextRequest, NextResponse } from 'next/server'
import { reportError } from '@/lib/alerts'
import { getCallerContext } from '@/lib/api-context'
import { importRefusal, ownImport } from '../../door'
import { prisma } from '@/lib/db'
import { invitation } from '@/lib/bench-consent'
import { contractTypeOf, isOwnEmployeeRow, rateCents } from '@/lib/import-mapper'
import { logAccess } from '@/lib/access-log'
import { employeeRole } from '@/lib/employee-role'
import { listingAnswer, mayRecordFor } from '@/lib/money/recorded-person'

/**
 * POST /api/imports/:id/commit
 *
 * Creates people, and their contracts where the row carries them.
 *
 * A W2 row at a firm that employs people is its own employee: an EMPLOYEE
 * seat and no bench listing. Every other row is a record kept to the firm
 * and a bench invitation the person answers (2026-10-27). Nothing an
 * import writes is shown outside the firm: every profile is INTERNAL.
 *
 * Somebody whose address already has an account on Etyme, and whom the
 * firm does not already seat, is only asked onto the bench on their own
 * record (review, 2026-11-13): no seat, no employee seat for a W2 row, and
 * no contract naming them until they say yes, the way Add consultant asks
 * (`askOntoBench`). Their name stays theirs. Looking them up by address is
 * logged. Whatever the row says about them is not a yes of theirs.
 *
 * BUILD.md: "any row with an endDate inside 8 weeks immediately creates a
 * RolloffEvent". Rows with gaps still commit; the review lists the gaps.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  // One door, then the caller's own company's import only (./door).
  const { caller, error } = await getCallerContext(request)
  if (error) return error
  const refused = importRefusal(caller)
  if (refused) return refused

  const { id } = await params

  const { import: importRecord, error: notOurs } = await ownImport(caller, id)
  if (notOurs) return notOurs

  if (importRecord.committedAt) {
    return NextResponse.json(
      { error: { code: 'ALREADY_COMMITTED', message: 'This import has already been committed.' } },
      { status: 409 }
    )
  }

  const rows = await prisma.importRow.findMany({
    where: { importId: id },
    orderBy: { id: 'asc' },
  })

  const now = new Date()
  const eightWeeksOut = new Date(now.getTime() + 8 * 7 * 24 * 60 * 60 * 1000)

  let created = 0
  let skipped = 0
  let rolloffCount = 0
  let employees = 0
  let invited = 0
  let alreadyOnEtyme = 0
  /** People whose row carried a contract that waits on their own yes (decision 151). */
  const contractWaits: { personId: string; name: string; says: string }[] = []
  /** People already on Etyme the import looked up by address, logged after the commit. */
  const lookedUp: string[] = []
  /** People this import made, so a second row with the same address is still the firm's own. */
  const madeHere = new Set<string>()
  let employeeRoleId: string | undefined
  const importer = await prisma.company.findUniqueOrThrow({ where: { id: importRecord.companyId }, select: { kind: true, name: true } })
  const companyKind = importer.kind
  const fileName = importRecord.fileName ?? 'a file'

  try {
    await prisma.$transaction(async (tx) => {
      for (const row of rows) {
        const parsed = row.parsed as Record<string, any>

        // Skip rows that are truly unparseable (no name and no email)
        if (!parsed.name && !parsed.email) {
          skipped++
          continue
        }

        // Find or create Person
        let person
        if (parsed.email) {
          person = await tx.person.findUnique({
            where: { primaryEmail: parsed.email },
          })

          if (!person) {
            person = await tx.person.create({
              data: {
                name: parsed.name || parsed.email.split('@')[0],
                primaryEmail: parsed.email,
              },
            })
            madeHere.add(person.id)
          }
        } else {
          // No email — create with a placeholder. The import log records this gap.
          person = await tx.person.create({
            data: {
              name: parsed.name,
              primaryEmail: `import-${id}-${row.id}@placeholder.etyme.local`,
            },
          })
          madeHere.add(person.id)
        }

        const existingContext = await tx.context.findFirst({
          where: {
            personId: person.id,
            companyId: importRecord.companyId,
            revokedAt: null,
          },
        })
        // Somebody already on Etyme whom this firm does not seat: asked, never seated.
        const theirsToAnswer = !madeHere.has(person.id) && !existingContext
        if (theirsToAnswer) lookedUp.push(person.id)

        // ── Whose person this row is ──────────────────────────────
        //
        // The onboarding walk of 2026-10-27, at an integrator: two W2 rows
        // became CONSULTANT seats "RETAINED on bench" — a listing born
        // granted, which no person had agreed to. Two cases now:
        //
        //   - A W2 row at a firm that employs people is its own employee:
        //     an EMPLOYEE seat holding a role that reads only their own
        //     work, the way the seeded integrators' engineers are seated,
        //     and no bench listing. The employment is the consent.
        //   - Every other row is a contractor the firm knows: a record,
        //     kept to the firm, and a bench listing that is an INVITATION
        //     (`invitation` in lib/bench-consent). Only the person moves it
        //     to granted; the firm sends the ask from Bench.
        const ownEmployee = !theirsToAnswer && isOwnEmployeeRow(parsed, companyKind)

        // The record of their skills, never marketed by an import: a
        // profile written here is INTERNAL and stays so until the person
        // says yes to a bench.
        let profile = await tx.consultantProfile.findUnique({
          where: { personId: person.id },
        })

        const profileMade = !profile
        if (!profile) {
          profile = await tx.consultantProfile.create({
            data: {
              personId: person.id,
              headline: parsed.headline ?? null,
              skills: parsed.skills ?? [],
              location: parsed.location ?? null,
              workAuth: parsed.workAuth ?? null,
              availableFrom: parsed.availableFrom ? new Date(parsed.availableFrom) : null,
              visibility: 'INTERNAL',
            },
          })
        }

        if (!ownEmployee) {
          const existingListing = await tx.benchListing.findUnique({
            where: {
              consultantId_companyId: {
                consultantId: profile.id,
                companyId: importRecord.companyId,
              },
            },
          })

          if (!existingListing) {
            await tx.benchListing.create({
              data: {
                consultantId: profile.id,
                companyId: importRecord.companyId,
                tier: 'RETAINED',
                // The sheet's rates are dollars an hour; the columns hold cents.
                rateMin: rateCents(parsed.payRate),
                rateMax: rateCents(parsed.billRate),
                // The name the firm's own sheet typed, which is what it reads
                // of her before her yes (`firmReadsAt`, lib/consultant-
                // portfolio/before-her-yes), the way Add consultant keeps it.
                firmName: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : null,
                ...invitation(now),
              },
            })
          }
          if (theirsToAnswer) alreadyOnEtyme++
          else invited++
        }

        // A consultant record this import made: its own row, as Add
        // consultant writes one, so `firmReadsAt` knows the words on it are
        // this firm's (`madeHere`) even after another firm lists her.
        if (profileMade) {
          await tx.automationLog.create({
            data: {
              companyId: importRecord.companyId,
              action: 'CONSULTANT_CREATED',
              summary: `A consultant record was made for "${parsed.name || person.name}" from ${fileName}. Nothing reaches past the firm until they say yes.`,
              reason: 'A person at the firm pressed Import on the review page, for a row with no consultant record on Etyme.',
              payload: {
                personId: person.id,
                profileId: profile.id,
                createdBy: caller.person.id,
                door: 'IMPORT',
                importId: id,
                personCreated: madeHere.has(person.id),
              },
              reversible: true,
            },
          })
        }

        if (theirsToAnswer) {
          // No seat and no contract naming them until they say yes.
          await tx.importRow.update({ where: { id: row.id }, data: { createdId: person.id } })
          created++
          continue
        }

        if (!existingContext) {
          await tx.context.create({
            data: ownEmployee
              ? {
                  personId: person.id,
                  type: 'EMPLOYEE',
                  companyId: importRecord.companyId,
                  roleId: (employeeRoleId ??= await employeeRole(tx, importRecord.companyId)),
                  grantReason: `Imported as a W2 employee from ${fileName} on ${now.toISOString().slice(0, 10)}`,
                }
              : {
                  personId: person.id,
                  type: 'CONSULTANT',
                  companyId: importRecord.companyId,
                },
          })
        }
        if (ownEmployee) employees++

        // No placement without the person's own yes (decision 151,
        // 2026-12-02). A row's contract is written only where the one
        // reader passes: the firm employs her, she said yes to its bench
        // and has not withdrawn it, or she is the firm. An invitation this
        // import just wrote is not a yes. Otherwise the contract stays on
        // the import row's own parsed data, and the summary says it waits.
        let herYes: ReturnType<typeof mayRecordFor> | null = null
        if ((parsed.payRate || parsed.billRate) && parsed.startDate) {
          const [employed, listings, own] = await Promise.all([
            tx.context.count({ where: { personId: person.id, companyId: importRecord.companyId, type: 'EMPLOYEE', revokedAt: null }, take: 1 }),
            tx.benchListing.findMany({ where: { companyId: importRecord.companyId, consultantId: profile.id }, select: { state: true, revokedAt: true } }),
            Promise.resolve(profile.ownCompanyId === importRecord.companyId),
          ])
          herYes = mayRecordFor({ employee: employed > 0, listing: listingAnswer(listings), ownCompany: own }, person.name, importer.name)
          if (!herYes.ok) contractWaits.push({ personId: person.id, name: person.name, says: 'contract waits on their yes' })
        }

        // If there's contract data (payRate or billRate, startDate), create contracts
        if (herYes?.ok && (parsed.payRate || parsed.billRate) && parsed.startDate) {
          const contractStart = new Date(parsed.startDate)
          const contractEnd = parsed.endDate ? new Date(parsed.endDate) : null
          const isEnded = contractEnd && contractEnd < now

          // Create sell contract if billRate is present
          let sellContract = null
          if (parsed.billRate) {
            sellContract = await tx.sellContract.create({
              data: {
                companyId: importRecord.companyId,
                clientCompanyId: importRecord.companyId, // placeholder — enriched later
                personId: person.id,
                billRate: rateCents(parsed.billRate)!,
                state: isEnded ? 'ENDED' : 'IN_PROGRESS',
                startDate: contractStart,
                endDate: contractEnd,
              },
            })
          }

          // Create buy contract if payRate is present
          let buyContract = null
          if (parsed.payRate) {
            buyContract = await tx.buyContract.create({
              data: {
                companyId: importRecord.companyId,
                // Read through the one map, so a row parsed before it
                // ("1099" as typed) still lands on a value the column holds.
                contractType: contractTypeOf(parsed.contractType) ?? 'W2',
                state: isEnded ? 'ENDED' : 'IN_PROGRESS',
                startDate: contractStart,
                endDate: contractEnd,
                candidates: {
                  create: {
                    personId: person.id,
                    payRate: rateCents(parsed.payRate)!,
                    startDate: contractStart,
                    endDate: contractEnd,
                  },
                },
              },
            })
          }

          // Link them if both exist
          if (sellContract && buyContract) {
            await tx.contractLink.create({
              data: {
                sellContractId: sellContract.id,
                buyContractId: buyContract.id,
                effectiveFrom: contractStart,
                effectiveTo: contractEnd,
              },
            })
          }

          // BUILD.md: "any row with an endDate inside 8 weeks immediately creates a RolloffEvent"
          if (sellContract && parsed.endDate) {
            const endDate = new Date(parsed.endDate)
            if (endDate > now && endDate <= eightWeeksOut) {
              await tx.rolloffEvent.create({
                data: {
                  sellContractId: sellContract.id,
                  endDate,
                  notified: {},
                  checklist: {
                    knowledgeTransfer: false,
                    finalTimesheet: false,
                    accessRevocation: false,
                    assets: false,
                  },
                },
              })
              rolloffCount++
            }
          }
        }

        // Update the row with the created person ID
        await tx.importRow.update({
          where: { id: row.id },
          data: { createdId: person.id },
        })

        created++
      }

      // Mark import as committed
      await tx.import.update({
        where: { id },
        data: { committedAt: now },
      })

      // Write AutomationLog
      await tx.automationLog.create({
        data: {
          companyId: importRecord.companyId,
          action: 'IMPORT_COMMITTED',
          summary: `Imported ${created} people: ${employees} as the firm\u2019s own W2 employees, ${invited} asked to join its bench, ${alreadyOnEtyme} already on Etyme and waiting on their own yes (${skipped} skipped). ${rolloffCount} ending within eight weeks flagged.`,
          reason: 'A person at the firm pressed Import on the review page',
          payload: {
            importId: id,
            kind: importRecord.kind,
            created,
            skipped,
            rolloffCount,
            employees,
            invited,
            alreadyOnEtyme,
            contractWaits,
            totalRows: rows.length,
          },
          reversible: true,
        },
      })
    })

    // Each person already on Etyme was read by their address.
    for (const subjectId of lookedUp) {
      logAccess({
        subjectId,
        actorPersonId: caller.person.id,
        actorCompanyId: importRecord.companyId,
        action: 'MARKETING_REQUEST',
        reason: `Looked up by email address in an import (${fileName}); asked onto the bench on their own record, no seat and no contract written.`,
      })
    }

    return NextResponse.json({
      data: {
        importId: id,
        committed: true,
        created,
        skipped,
        rolloffCount,
        employees,
        invited,
        alreadyOnEtyme,
        contractWaits,
        message: committedSentence({ employees, invited, alreadyOnEtyme, skipped, rolloffCount, contractWaits }),
      },
    })
  } catch (err: any) {
    reportError('Import commit failed:', err)
    return NextResponse.json(
      { error: { code: 'INTERNAL', message: 'The import did not go through, and nothing was written. Try again; if it fails twice, Etyme staff have been told.' } },
      { status: 500 }
    )
  }
}


/** What the page says once the import is in, in the trade's words. */
function committedSentence(o: { employees: number; invited: number; alreadyOnEtyme: number; skipped: number; rolloffCount: number; contractWaits: { name: string }[] }): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`
  const parts: string[] = []
  if (o.employees) parts.push(`${n(o.employees, 'person is', 'people are')} on your payroll as your own employee${o.employees === 1 ? '' : 's'}`)
  if (o.invited) parts.push(`${n(o.invited, 'person is', 'people are')} on your records, waiting to be asked to join your bench from Bench`)
  if (o.alreadyOnEtyme) {
    parts.push(
      `${n(o.alreadyOnEtyme, 'person already has', 'people already have')} an account on Etyme, so ${o.alreadyOnEtyme === 1 ? 'they are' : 'each is'} only asked to join your bench from Bench. ` +
        `Nobody is put on your staff and no contract is written for them until they say yes`
    )
  }
  for (const w of o.contractWaits) parts.push(`${w.name}: contract waits on their yes`)
  if (o.skipped) parts.push(`${n(o.skipped, 'row was', 'rows were')} skipped for having no name and no email`)
  if (o.rolloffCount) parts.push(`${n(o.rolloffCount, 'contract ends', 'contracts end')} within eight weeks and ${o.rolloffCount === 1 ? 'is' : 'are'} on Rolloff`)
  return parts.length ? `${parts.join('. ')}.` : 'Nothing was imported.'
}
