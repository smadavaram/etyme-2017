import type { AiTrackKey, TrackKey } from './types'

/**
 * Pure. "Start here", the page that opens lesson 1 of every track (Sharath,
 * 2026-12-07: "introduce Business model picture in slide 1 and give context",
 * then "yes ... build it for all four tracks").
 *
 * Each track meets Maple Mart through its own person, so each has its own
 * picture: who supplies the shop, who works there, the papers it runs on, who
 * buys, and one job an agent does start to finish. Every name, paper and step
 * here is already in that track's own lessons, and
 * `learn-start-here.test.ts` fails on one that is not. The job's steps are the
 * lines of the track's lesson that first builds "agent" (`jobFrom`), word for
 * word. The three projects are read from the track itself, never typed here.
 */
export interface ShopBit { name: string; note: string; paper?: true; lesson1?: true }
export interface StartHere {
  lead: string
  suppliers: { title: string; items: string[] }
  /** The four arrows: goods in and money out on the supplier side, goods out and money in on the customer side. */
  lanes: { goodsIn: string; moneyOut: string; goodsOut: string; moneyIn: string }
  shop: { title: string; bits: ShopBit[] }
  customers: { title: string; items: string[] }
  job: { title: string; jobFrom: string; steps: string[]; yesStep: number | null; now: string; end: string }
  /** The words around the picture. Absent on the four AI tracks, which read Maple Mart's. */
  labels?: { title: string; caption: string; goods: string; endLesson: number; road: string; supplyIcon: 'truck' | 'person' }
}

export const START_HERE: Record<AiTrackKey, StartHere> = {
  'it-upgrade': {
    lead: 'Every lesson happens at one small grocery. Here is how it runs, and the kind of job you will hand to an agent.',
    suppliers: { title: 'Suppliers', items: ['The dairy', 'The bakery, shut on Sundays'] },
    lanes: { goodsIn: 'goods and a delivery note', moneyOut: 'Milo pays the dairy', goodsOut: 'groceries', moneyIn: 'they pay at the till' },
    shop: {
      title: 'Maple Mart, a small grocery',
      bits: [
        { name: 'Milo', note: 'the owner' },
        { name: 'Sam', note: 'works there' },
        { name: 'The milk shelf', note: 'half empty one morning', lesson1: true },
        { name: 'The stock sheet', note: 'what is on the shelves', paper: true },
        { name: 'The till', note: 'a till note each day' },
        { name: 'The delivery note', note: 'what came in', paper: true },
      ],
    },
    customers: { title: 'Customers', items: ['Buy what is on the shelves'] },
    job: {
      title: 'One job, start to finish: milk is short',
      jobFrom: 'it-1-1-6',
      steps: ['Looks up the milk count: 14 cartons', 'Checks the dates: 6 go off tomorrow', 'Orders 40 from the dairy, after Milo says yes', 'Tells the baker the milk is coming'],
      yesStep: 2,
      now: 'In lesson 1, Milo asks a chat about the milk. It can only answer.',
      end: 'In lesson 6, an agent does these steps, and waits for Milo’s yes before it orders.',
    },
  },
  entry: {
    lead: 'Every lesson happens at one grocery, where Nia has her first job. Here is how it runs, and the kind of job you will hand to an agent.',
    suppliers: { title: 'Suppliers on Milo’s list', items: ['The bag supplier, and the others Milo orders from'] },
    lanes: { goodsIn: 'what Maple Mart orders', moneyOut: 'Maple Mart pays its suppliers', goodsOut: 'groceries', moneyIn: 'they pay at the till' },
    shop: {
      title: 'Maple Mart, a grocery',
      bits: [
        { name: 'Milo', note: 'the owner' },
        { name: 'Nia', note: 'her first job, at the till', lesson1: true },
        { name: 'Sam', note: 'works there too' },
        { name: 'The shift list', note: 'printed every night at closing', paper: true },
        { name: 'The staff guide', note: 'how work is done here', paper: true },
        { name: 'The lost and found', note: 'for what customers leave' },
      ],
    },
    customers: { title: 'Customers', items: ['Nia greets them at the till'] },
    job: {
      title: 'One job, start to finish: a cashier is sick',
      jobFrom: 'entry-1-1-6',
      steps: ['Looks up who is off today: Nia and Sam', 'Sees Nia worked late last night', 'Asks Sam to come in, after Milo says yes', 'Puts Sam on the shift list'],
      yesStep: 2,
      now: 'In lesson 1, Nia asks a chat how to greet a customer. It can only answer.',
      end: 'In lesson 6, an agent fills the gap on the shift list, after Milo says yes.',
    },
  },
  'non-it': {
    lead: 'Every lesson happens at one grocery, where Grace runs fresh produce. Here is how it runs, and the kind of job you will hand to an agent.',
    suppliers: { title: 'Suppliers', items: ['The grower', 'The van, every morning at six'] },
    lanes: { goodsIn: 'fruit on the van', moneyOut: 'Maple Mart pays the grower', goodsOut: 'fresh produce', moneyIn: 'customers pay' },
    shop: {
      title: 'Maple Mart, a grocery',
      bits: [
        { name: 'Milo', note: 'the owner' },
        { name: 'Grace', note: 'runs fresh produce, twelve years', lesson1: true },
        { name: 'Ana', note: 'works there' },
        { name: 'The walk-in cooler', note: 'only produce staff hold the key' },
        { name: 'The waste log', note: 'the program Grace always used', paper: true },
        { name: 'The produce binder', note: 'a care sheet for each crop', paper: true },
      ],
    },
    customers: { title: 'Customers', items: ['Buy fresh fruit and vegetables'] },
    job: {
      title: 'One job, start to finish: the back freezer feels warm',
      jobFrom: 'nonit-1-1-6',
      steps: ['Reads the back freezer: 15°F, too warm', 'Sees it read 0°F an hour ago', 'Asks Ana to move the frozen peas, after Milo says yes', 'Asks Milo to book the repair, and Milo says yes'],
      yesStep: 2,
      now: 'In lesson 1, Grace asks a chat about her bananas. It can only answer.',
      end: 'In lesson 6, an agent does these steps, and asks Milo before anything risky.',
    },
  },
  kids: {
    lead: 'Ayla’s class is doing a project on how a grocery works. Every lesson happens at that grocery, Maple Mart. Here is how it runs.',
    suppliers: { title: 'Suppliers', items: ['The makers, for glue sticks and more'] },
    lanes: { goodsIn: 'boxes of supplies', moneyOut: 'Maple Mart pays the makers', goodsOut: 'groceries and supplies', moneyIn: 'shoppers pay' },
    shop: {
      title: 'Maple Mart, a grocery',
      bits: [
        { name: 'Milo', note: 'owns Maple Mart' },
        { name: 'Ayla', note: 'helps out there', lesson1: true },
        { name: 'The shelves', note: 'a list of empty ones each morning' },
        { name: 'The plant corner', note: 'herb pots that need water' },
        { name: 'The word list', note: 'kept by Ayla', paper: true },
        { name: 'The class log', note: 'the class checks it', paper: true },
      ],
    },
    customers: { title: 'Shoppers', items: ['Ask where things are, like the glue sticks'] },
    job: {
      title: 'One job, start to finish: the herb pots look dry',
      jobFrom: 'kids-1-1-6',
      steps: ['Reads the soil sensor: dry', 'Sees the pots were watered two days ago', 'Turns on the small water pump for one minute', 'Reads the sensor again: damp'],
      yesStep: null,
      now: 'In lesson 1, Ayla asks a chat a question. It can only answer.',
      end: 'In lesson 6, an agent does these steps. It asks a person before anything big.',
    },
  },
}

/**
 * The founder course's own Start here (Sharath, 2026-12-08: "finish the second
 * course ... just like the previous one"). Dana's agency in place of Maple
 * Mart: the people doing the work on one side, the clients on the other, hours
 * one way and money the other. Every name here is already in the founder
 * lessons, and the job is lesson 22's checklist, word for word.
 */
export const FOUNDER_START_HERE: StartHere = {
  lead: 'Every lesson follows Dana, a recruiter for nine years, as she starts her own agency. Here is how an agency runs, and what you set up tonight.',
  suppliers: { title: 'The people doing the work', items: ['Data engineers, placed full time', 'Cloud people'] },
  lanes: { goodsIn: 'hours of work', moneyOut: 'Dana pays the pay rate', goodsOut: 'people for each job request', moneyIn: 'the client pays the bill rate' },
  shop: {
    title: 'Dana’s agency',
    bits: [
      { name: 'Dana', note: 'a recruiter for nine years' },
      { name: 'Her list', note: 'the work buyers paid her for', lesson1: true },
      { name: 'The workbook', note: 'her own answers, section by section', paper: true },
      { name: 'Dana’s agent', note: 'on watch for buy signals' },
      { name: 'The certificate of insurance', note: 'ready before day one', paper: true },
      { name: 'The portal', note: 'set up tonight, from the workbook' },
    ],
  },
  customers: { title: 'Clients', items: ['Banks, her niche', 'Hiring managers, who send job requests'] },
  job: {
    title: 'Your first five steps, start to finish',
    jobFrom: 'founder-3-8-2',
    steps: ['Workbook done', 'Portal set up', 'Insurance certificates uploaded', 'First client invited', 'First job request on the record'],
    yesStep: null,
    now: 'In lesson 1, Dana lists the work buyers have paid her for.',
    end: 'In lesson 22, the workbook is done and the portal is set up, tonight. Nothing is published until you say yes.',
  },
  labels: { title: 'Meet Dana’s agency', caption: 'How an agency runs', goods: 'work', endLesson: 22, road: 'Three parts, three projects', supplyIcon: 'person' },
}

/** The Start here a track opens on: its own, or the founder course's. */
export const startHereOf = (key: TrackKey): StartHere => (key === 'founder' ? FOUNDER_START_HERE : START_HERE[key])

/**
 * How we got here, and what may come (Sharath, 2026-12-07: "this timeline of
 * Gen AI and prior timeline would be great to give larger perspective and if
 * possible till 2027 or future into quantum"). One timeline for every track.
 * The past is dated fact; what is ahead is marked expected, never promised.
 * No company or product is named (CLAUDE.md), so each step says what happened.
 * Where each date comes from, kept here and not shown:
 *   1950 Turing, "Computing Machinery and Intelligence", Mind, 1950.
 *   1956 the Dartmouth summer research project that named the field.
 *   1966 Weizenbaum, "ELIZA", Communications of the ACM, January 1966.
 *   1997 Kasparov loses a six-game match to a chess computer, May 1997.
 *   2011 the first voice assistant built into a phone, October 2011.
 *   2012 Krizhevsky, Sutskever and Hinton win the ImageNet challenge with a deep network.
 *   2014-16 a talking home speaker, November 2014; chatbots in messaging apps, 2016.
 *   2016 Lee Sedol loses four of five Go games to a program, March 2016.
 *   2017 Vaswani et al., "Attention Is All You Need".
 *   2020 Brown et al., "Language Models are Few-Shot Learners".
 *   2022 a chat assistant on a large model opens to the public, 30 November 2022.
 *   2023 models that read images (March) and call tools (June); the first open agent experiments (spring).
 *   2025 agents that use a computer, write code and finish tasks reach everyday tools.
 */
export interface TimelineItem { year: string; says: string; word?: 'chatbot' | 'agent'; here?: true }
export interface TimelineEra { era: string; ahead?: true; items: TimelineItem[] }

export const AI_TIMELINE: TimelineEra[] = [
  { era: 'First ideas', items: [
    { year: '1950', says: 'Alan Turing asks: can machines think?' },
    { year: '1956', says: 'Researchers name the field: artificial intelligence.' },
    { year: '1966', says: 'The first chatbot answers typed messages with fixed rules.', word: 'chatbot' },
    { year: '1997', says: 'A computer beats the world chess champion.' },
  ] },
  { era: 'Learning from examples', items: [
    { year: '2011', says: 'Voice assistants arrive on phones.' },
    { year: '2012', says: 'Computers learn to recognize pictures from many examples.' },
    { year: '2014–16', says: 'Talking speakers come into homes. Chatbots spread to websites and apps.', word: 'chatbot' },
    { year: '2016', says: 'A program beats a top player at Go, a harder game than chess.' },
  ] },
  { era: 'Models that write', items: [
    { year: '2017', says: 'A new model design is published. Today’s models build on it.' },
    { year: '2020', says: 'A model trained on a great deal of text writes fluent paragraphs.' },
    { year: '2022', says: 'Chat assistants built on these models open to everyone.' },
    { year: '2023', says: 'Models start to read pictures and use tools. The first agents are tried.' },
  ] },
  { era: 'Agents', items: [
    { year: '2025', says: 'Agents come into everyday tools: helpers that take steps and finish small jobs.', word: 'agent' },
    { year: '2026', says: 'You are here, learning to work with agents.', here: true },
  ] },
  { era: 'Ahead: expected, not certain', ahead: true, items: [
    { year: '2027', says: 'Many expect agents to take on longer jobs, with a person’s yes on what matters.' },
    { year: 'Later', says: 'Quantum computers work in labs today, on narrow problems. When they will help everyday work is not known.' },
  ] },
]
