/**
 * Pure. The course's small flowcharts, as data, keyed by the lesson they
 * open. Each is drawn before the lesson's teaching text and adds nothing the
 * text does not already say: the text stays complete without it.
 */
export interface FlowStep { label: string; detail: string }
/**
 * `branch`: the steps are choices out of the question, each with its own
 * arrow from it. Otherwise the steps are a sequence, one arrow between each
 * step and the next.
 */
export interface Flowchart { title: string; question: string; steps: FlowStep[]; branch?: true }

export const VISUALS: Record<string, Flowchart> = {
  // IT — Upgrade, chapter 5: tool, skill, or neither.
  'it-2-5-5': {
    title: 'Tool, skill, or neither',
    question: 'A job for the agent',
    branch: true,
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

// Item 28, visual 1: the five parts around an agent, in order, on every track (chapter 2, lesson 1).
const fiveParts = (question: string, d: [string, string, string, string, string]): Flowchart => ({
  title: 'Five parts around an agent',
  question,
  steps: ['Reading', 'Deciding', 'Acting', 'Remembering', 'Passing on'].map((label, i) => ({ label, detail: d[i] })),
})
// Item 28, visual 2: one request traveling agent → server → system, at the lesson that introduces the server.
const throughServer = (question: string, d: [string, string, string]): Flowchart => ({
  title: 'One request, agent to server to system',
  question,
  steps: ['Agent', 'Connection server', 'System'].map((label, i) => ({ label, detail: d[i] })),
})
// Item 28, visual 4: work passing from one agent to the next in set fields.
const handoff = (question: string, fields: string, d: [string, string, string]): Flowchart => ({
  title: 'A handoff between two agents',
  question,
  steps: ['Stock agent', fields, 'Order agent'].map((label, i) => ({ label, detail: d[i] })),
})
// Item 28, visual 5: one request through the AI gateway.
const gateway = (question: string, labels: [string, string, string, string], d: [string, string, string, string]): Flowchart => ({
  title: 'One request through the AI gateway',
  question,
  steps: labels.map((label, i) => ({ label, detail: d[i] })),
})
// Item 28, visual 6: look it up first, then answer from what was found.
const lookup = (question: string, labels: [string, string, string], d: [string, string, string]): Flowchart => ({
  title: 'Look it up, then answer',
  question,
  steps: labels.map((label, i) => ({ label, detail: d[i] })),
})

Object.assign(VISUALS, {
  'it-1-2-1': fiveParts('Milo’s agent and the Monday order', ['It reads the stock sheet.', 'It decides what to order.', 'It places the order.', 'It notes that eggs ran out early.', 'It tells Milo what it ordered.']),
  'entry-1-2-1': fiveParts('A blue scarf is left at the till', ['Nia sees the scarf on the counter.', 'It goes in the lost and found box.', 'She writes it in the lost and found book.', 'Most things are picked up the next day.', 'She tells the morning cashier.']),
  'nonit-1-2-1': fiveParts('Water under the salad stand', ['Grace sees water under the salad stand.', 'It is a leak, not a spill.', 'She puts out the sign and shuts the water off.', 'The pipe leaks when the water is turned up high.', 'She tells the evening team.']),
  'kids-1-2-1': fiveParts('The class poster has fallen down', ['Ayla sees the poster on the floor.', 'The tape came loose.', 'She puts it back with new tape.', 'Tape holds better on the wall than the glass.', 'She tells Milo where the poster is now.']),

  'it-2-5-2': throughServer('The order agent needs today’s stock', ['The order agent asks what tools the server lists.', 'The stock connection server answers with check_stock and place_order.', 'The stock sheet does the work, and it did not change.']),
  'entry-2-5-2': throughServer('The order agent needs the supplier list', ['The order agent asks the server what it offers.', 'The supplier list connection server lists its tools and their descriptions.', 'The system behind it stays as it was.']),
  'nonit-2-5-2': throughServer('The stock agent needs the waste log', ['The stock agent asks the server: what can you do?', 'The connection server answers with its tools, each with its tag.', 'The waste log is the same program Grace always used.']),

  'it-2-6-3': handoff('Eggs are running low', 'Set fields', ['It finds the shelf below one day of sales.', 'Item, cases, reason and needed by are filled. A missing field is sent back.', 'It orders 6 cases of eggs by Friday, with nothing guessed.']),
  'entry-2-6-3': handoff('Rice is running low', 'Set fields', ['It writes the shelf count, and only it does.', 'Item, boxes, why and needed by are filled. A missing field is sent back.', 'It orders 4 boxes of rice by Thursday, with nothing guessed.']),
  'nonit-2-6-3': handoff('Basil is running low', 'Set fields', ['It counts half a crate in the cooler.', 'Item, crates, count now and needed by are filled. An empty field goes back.', 'It orders 2 crates of basil by Tuesday, with nothing guessed.']),
  'kids-2-6-3': handoff('Pencils are running low', 'Set boxes', ['It counts the pencils, because the shelf count is its fact.', 'Item, left and needed by go on the form. A blank box is sent back.', 'It only reads the count, then orders by Monday.']),

  'it-2-6-4': gateway('One request from the till helper', ['Who is asking', 'Budget left', 'Pick a model', 'Receipt'], ['The gateway checks which app is calling.', 'It checks how much budget is left.', 'It picks the model, or another provider if one is down.', 'It keeps a receipt: app, model, time taken, spend.']),
  'entry-2-6-4': gateway('One request from the order agent', ['Who is asking', 'Budget left', 'Model', 'Receipt'], ['The gateway sees the order agent is calling.', 'Budget is left, so the call goes on.', 'It picks a general model, or another if one is down.', 'It keeps a receipt: helper, model, time taken.']),
  'nonit-2-6-4': gateway('One call in berry season', ['Who is calling', 'Budget', 'Model', 'Receipt'], ['The gateway sees the order agent is calling.', 'The call is still inside today’s amount.', 'The usual model is down, so it chooses the spare one.', 'It keeps a receipt: caller, model used, time taken.']),
  'kids-2-6-4': gateway('The stock agent asks a model', ['Caller', 'Budget', 'Model', 'Receipt'], ['The gateway checks the caller is the stock agent.', 'Budget is left for today.', 'The first model is not answering, so it tries the next one.', 'A receipt of the ask is kept.']),

  'it-3-7-1': lookup('When does the bakery deliver in a holiday week?', ['Lookup', 'Pieces', 'Answer'], ['Code finds the pieces of Maple Mart’s papers closest in meaning to the question.', 'The bakery page’s holiday line goes into the request as evidence.', 'A day later than usual, says the bakery page.']),
  'entry-3-7-1': lookup('Can I take my break before noon on a Saturday?', ['Lookup', 'Part of the staff guide', 'Reply'], ['The helper looks in the staff guide first.', 'It finds Breaks, weekends: Saturday breaks start after 11:30.', 'The reply quotes that part of the guide.']),
  'nonit-3-7-1': lookup('How cold should the cooler be for sweet corn?', ['Lookup', 'Care sheet', 'Answer'], ['The binder agent looks in Grace’s produce binder first.', 'It finds the sweet corn care sheet: 32°F to 34°F.', 'The answer comes from Grace’s own sheet.']),
  'kids-3-7-1': lookup('Where do the magnets go?', ['Lookup', 'How-to card', 'Answer'], ['The help agent searches the how-to cards first.', 'It finds the card for magnets.', 'The answer uses the card’s own words.']),
})

// Item 28, visual 3 (decision 158, item 9): tool, skill or neither, on every track that teaches the choice. Kids does not teach it.
const toolSkillNeither = (question: string, d: [string, string, string]): Flowchart => ({
  title: 'Tool, skill, or neither',
  question,
  branch: true,
  steps: ['Tool', 'Skill', 'Neither'].map((label, i) => ({ label, detail: d[i] })),
})

Object.assign(VISUALS, {
  'kids-2-5-2': throughServer('The order agent needs the makers system', ['The order agent asks the makers server what it can do.', 'The connection server answers with its tools: order_supplies, check_arrival.', 'The system behind it does not change.']),
  'entry-2-5-5': toolSkillNeither('A job for a helper', ['A new system needs a tool, so the helper can reach it.', 'A repeated job needs a skill: Maple Mart’s way of doing it.', 'A small one-job helper may need neither.']),
  'nonit-2-5-5': toolSkillNeither('A job for an agent', ['A new system needs a tool, so the agent can reach it.', 'A job done again and again needs a skill: the way Grace does it.', 'A tiny one-job agent may need neither.']),
})

/**
 * The priority visuals of course QA round 1, item 28, and where each sits
 * on every track that teaches its idea (decision 158, item 9). A track that
 * does not teach an idea has no entry for it, and says why here.
 * Kids does not teach "tool, skill or neither"; the consolidation is Kids only.
 */
export const PRIORITY_VISUALS: Record<string, Partial<Record<'it-upgrade' | 'entry' | 'non-it' | 'kids', string>>> = {
  'the five parts around an agent': { 'it-upgrade': 'it-1-2-1', entry: 'entry-1-2-1', 'non-it': 'nonit-1-2-1', kids: 'kids-1-2-1' },
  'one request through the connection server': { 'it-upgrade': 'it-2-5-2', entry: 'entry-2-5-2', 'non-it': 'nonit-2-5-2', kids: 'kids-2-5-2' },
  'tool, skill or neither': { 'it-upgrade': 'it-2-5-5', entry: 'entry-2-5-5', 'non-it': 'nonit-2-5-5' },
  'a handoff between two agents': { 'it-upgrade': 'it-2-6-3', entry: 'entry-2-6-3', 'non-it': 'nonit-2-6-3', kids: 'kids-2-6-3' },
  'one request through the AI gateway': { 'it-upgrade': 'it-2-6-4', entry: 'entry-2-6-4', 'non-it': 'nonit-2-6-4', kids: 'kids-2-6-4' },
  'looking it up before answering': { 'it-upgrade': 'it-3-7-1', entry: 'entry-3-7-1', 'non-it': 'nonit-3-7-1', kids: 'kids-3-7-1' },
  'where a model’s habits come from': { 'it-upgrade': 'it-3-9-7', entry: 'entry-3-9-7', 'non-it': 'nonit-3-9-7', kids: 'kids-3-9-7' },
  'the Kids consolidation': { kids: 'kids-2-5-6' },
}

export const FLOW_STEP_MS = 700

/** The next lit step. It stops at the last one: a flowchart plays once and never loops. */
export const nextLit = (lit: number, steps: number): number => Math.min(lit + 1, steps)

/** How many steps are lit at first: all of them under reduced motion (the final frame, still), else none. */
export const firstLit = (steps: number, reduced: boolean): number => (reduced ? steps : 0)
