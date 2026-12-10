/**
 * Decision 207: a start waits on verified years of experience (company
 * minimum, default 7). A fixture that starts somebody records them, the way
 * an employer's own check would, beside the I-9 it already records.
 */
import { prisma } from '@/lib/db'

export async function verifiedExperience(personId: string, uploadedById: string, years = 7): Promise<void> {
  await prisma.verification.create({
    data: {
      personId, type: 'EXPERIENCE', status: 'CLEAR', verifiedYears: years, claimedYears: years,
      provider: 'Employer reference check', uploadedById, verifiedById: uploadedById, verifiedAt: new Date(),
    },
  })
}
