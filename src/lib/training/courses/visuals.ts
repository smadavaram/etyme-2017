/**
 * Pure. The course's small flowcharts, as data, keyed by the lesson they
 * open. Each is drawn before the lesson's teaching text and adds nothing the
 * text does not already say: the text stays complete without it.
 */
export interface FlowStep { label: string; detail: string }
export interface Flowchart { title: string; question: string; steps: FlowStep[] }

export const VISUALS: Record<string, Flowchart> = {
  // IT — Upgrade, chapter 5: tool, skill, or neither.
  'it-2-5-5': {
    title: 'Tool, skill, or neither',
    question: 'A job for the agent',
    steps: [
      { label: 'Tool', detail: 'It must reach a system it cannot reach today. A connection server gives the way in.' },
      { label: 'Skill', detail: 'It must follow the firm’s own way of doing the job. A skill holds that know-how.' },
      { label: 'Neither', detail: 'A small job the agent can already do. Add nothing.' },
    ],
  },
}

export const FLOW_STEP_MS = 700

/** The next lit step. It stops at the last one: a flowchart plays once and never loops. */
export const nextLit = (lit: number, steps: number): number => Math.min(lit + 1, steps)

/** How many steps are lit at first: all of them under reduced motion (the final frame, still), else none. */
export const firstLit = (steps: number, reduced: boolean): number => (reduced ? steps : 0)
