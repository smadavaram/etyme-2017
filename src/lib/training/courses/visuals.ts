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
  // Kids, chapter 5 (course QA item 26 and visual 8): one ask traveling agent → server → system through the chapter's five ideas.
  'kids-2-5-6': {
    title: 'One ask, all the way through',
    question: 'Ayla says the glue sticks are low',
    steps: [
      { label: 'Skill top lines', detail: 'The order agent reads only the top lines, then opens the one skill this job needs.' },
      { label: 'Two tool notes', detail: 'It loads only the notes this job uses, so context rot stays away.' },
      { label: 'Connection server', detail: 'It asks the makers server, which every agent shares, so no glue code is needed.' },
      { label: 'Permission', detail: 'The server checks the order agent may use order_supplies, so the ask goes on.' },
      { label: 'Makers’ system', detail: 'The system gets the order, and nothing inside it had to change.' },
    ],
  },
  // Item 19: the pipeline, drawn once, before each track's closing lesson. Same three steps, each track's own words.
  'it-3-9-7': {
    title: 'Where a model’s habits come from',
    question: 'How the model in this story was made',
    steps: [
      { label: 'Pre-training', detail: 'It read a huge amount of text, so it learned to guess the next word.' },
      { label: 'Fine-tuning', detail: 'Examples of one job came next, so it learned that job’s way of answering.' },
      { label: 'Learning from scores', detail: 'Its answers were scored, so it kept more of what scored well.' },
    ],
  },
  'entry-3-9-7': {
    title: 'How a model got its habits',
    question: 'Three steps before a model reaches you',
    steps: [
      { label: 'Pre-training', detail: 'It read a huge amount of text, so it can guess the next word.' },
      { label: 'Fine-tuning', detail: 'Worked examples followed, so it learned one job.' },
      { label: 'Learning from scores', detail: 'Its replies were scored, so it kept more of what scored well.' },
    ],
  },
  'nonit-3-9-7': {
    title: 'Where a model’s habits come from',
    question: 'Three steps that made the model',
    steps: [
      { label: 'Pre-training', detail: 'It read a great deal of text, so it learned to guess the next word.' },
      { label: 'Fine-tuning', detail: 'Examples of one kind of work followed, so it learned that work.' },
      { label: 'Learning from scores', detail: 'Its answers were scored, so it kept more of what scored well.' },
    ],
  },
  'kids-3-9-7': {
    title: 'How a model is made',
    question: 'Three steps that make a model',
    steps: [
      { label: 'Pre-training', detail: 'It reads lots and lots of text, so it learns to guess the next word.' },
      { label: 'Fine-tuning', detail: 'A practice set shows it one job, so it learns that job.' },
      { label: 'Learning from scores', detail: 'Its answers get scores, so it does more of what scored well.' },
    ],
  },
}

export const FLOW_STEP_MS = 700

/** The next lit step. It stops at the last one: a flowchart plays once and never loops. */
export const nextLit = (lit: number, steps: number): number => Math.min(lit + 1, steps)

/** How many steps are lit at first: all of them under reduced motion (the final frame, still), else none. */
export const firstLit = (steps: number, reduced: boolean): number => (reduced ? steps : 0)
