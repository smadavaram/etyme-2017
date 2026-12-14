import { prisma } from '@/lib/db'
import { negotiation, mayMove, type Event, type Move } from '@/lib/rate-negotiation'

/**
 * The rate on a submission, held at every door that writes a move
 * (three-rule check, rule 2; Pax 2026-12-13; 2017: "You cannot change the
 * rate once accepted by you").
 *
 * The candidate's own door (`/api/me/submissions/:id/rate`) asked
 * `mayMove` before writing. The thread's message door did not: it wrote
 * any type with any metadata, so a RATE_CONFIRMATION offer posted on the
 * thread after the candidate accepted went straight into the record, and
 * reading the record back reopened the agreed rate. Every door now asks
 * the same question of the same record.
 *
 * Returns the sentence to refuse with, or null where the move may be
 * written. A message that carries no move is not a rate move.
 */
export async function rateMoveRefusal(args: {
  conversation: { id: string; topic: string | null; topicId: string | null }
  authorId: string
  type: string
  metadata: unknown
}): Promise<string | null> {
  if (String(args.type).toUpperCase() !== 'RATE_CONFIRMATION') return null
  const move = String((args.metadata as { move?: unknown } | null)?.move ?? '').toUpperCase() as Move
  if (move !== 'OFFER' && move !== 'ACCEPT' && move !== 'DECLINE') return null
  if (args.conversation.topic !== 'SUBMISSION' || !args.conversation.topicId) return null

  const submission = await prisma.submission.findUnique({
    where: { id: args.conversation.topicId },
    select: { personId: true, fromCompany: { select: { homeCurrency: true } } },
  })
  if (!submission) return null
  const messages = await prisma.message.findMany({
    where: { conversationId: args.conversation.id, type: 'RATE_CONFIRMATION', deletedAt: null },
    orderBy: { createdAt: 'asc' },
    select: { authorId: true, metadata: true, createdAt: true },
  })
  const events: Event[] = []
  for (const m of messages) {
    const meta = (m.metadata ?? {}) as { move?: unknown; cents?: unknown }
    const mv = String(meta.move ?? '') as Move
    if (mv !== 'OFFER' && mv !== 'ACCEPT' && mv !== 'DECLINE') continue
    events.push({
      at: m.createdAt,
      by: m.authorId === submission.personId ? 'CANDIDATE' : 'VENDOR',
      move: mv,
      cents: typeof meta.cents === 'number' ? meta.cents : null,
    })
  }
  const state = negotiation(events, submission.fromCompany.homeCurrency ?? 'USD')
  const side = args.authorId === submission.personId ? 'CANDIDATE' : 'VENDOR'
  const allowed = mayMove(state, side, move)
  return allowed.ok ? null : allowed.reason
}
