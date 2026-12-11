/**
 * Decision 211, addition 2: one reader decides whether a résumé may be read
 * by a model, and what a supplier's onboarding request does. Pure rules; the
 * route calls the model gateway only on READ, and writes nothing until a
 * person confirms the reading on a card.
 */
import { laneCRefusal } from '@/lib/model-gateway/lane-c'
import { laneOf, type Lane, type TaskKind } from '@/lib/model-gateway/twin'

export const RESUME_READING_TASK: TaskKind = 'EXTRACTION'

export type ResumeReadingVerdict =
  | { kind: 'ASK_HER'; says: string }
  | { kind: 'SWITCH_OFF'; says: string }
  | { kind: 'WAITING'; says: string }
  | { kind: 'LANE_C'; says: string }
  | { kind: 'READ'; lane: Lane; confirmOnCard: true; says: string }

export function mayReadResume(i: {
  herYes: boolean
  companyModelOn: boolean
  modelSetUp: boolean
  documentType: string
  text: string
}): ResumeReadingVerdict {
  if (!i.herYes) return { kind: 'ASK_HER', says: 'Her résumé is read only after she says yes.' }
  if (!i.companyModelOn) return { kind: 'SWITCH_OFF', says: 'The AI model is off for this company. Fill the profile by hand.' }
  const lc = laneCRefusal({ documentType: i.documentType, texts: [i.text] })
  if (lc.refused) return { kind: 'LANE_C', says: lc.says }
  if (!i.modelSetUp) return { kind: 'WAITING', says: 'Reading is waiting for the AI model to be set up. The profile can be filled by hand.' }
  return { kind: 'READ', lane: laneOf(RESUME_READING_TASK), confirmOnCard: true, says: 'Check what was read, then save it to her profile.' }
}

export function onboardingRequest(i: { mailLeaves: boolean }): { startFlow: true; sendInvitation: boolean; says: string } {
  return i.mailLeaves
    ? { startFlow: true, sendInvitation: true, says: 'Onboarding started. Her invitation is on its way.' }
    : { startFlow: true, sendInvitation: false, says: 'Onboarding started. Email is not set up, so copy her invitation from the record.' }
}
