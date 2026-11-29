import type { Lesson, Level } from './types'

/**
 * Kids / student, level 2: Medium (chapters 4 to 6). The same ideas as the
 * other tracks' second level, from one agent to a system, told for a
 * school-age learner in short sentences. Every example is our own: Ayla, the
 * student helping out at Maple Mart, during back-to-school week, with the
 * school supplies shelf (crayons, markers, notebooks, sketchbooks, erasers,
 * pencils, glue sticks), the science box batteries, the backpack, and the
 * lost-and-found. Milo owns the shop. Never another track's people or goods.
 *
 * Maple Mart's facts hold across every track: the order agent alone places
 * orders, the stock agent only counts, and spending past a limit waits for
 * Milo's yes.
 *
 * Child-safe, as the Simple level: nothing asks the learner about
 * themselves, nothing frightening, no money advice.
 *
 * Agent, skill and agentic were built in the Simple level in story words;
 * this level uses them and builds one new term a lesson. The shared way to
 * connect tools is called a connection server here and is never named by
 * its standard.
 */

/** Terms the Simple level builds and this level uses. */
export const KIDS_MEDIUM_BUILDS_ON: readonly string[] = ['agent', 'model', 'prompt', 'approval', 'skill', 'context window']

/** The order this level builds its own terms in: one new idea a lesson. */
export const KIDS_MEDIUM_GLOSSARY: readonly string[] = [
  'tool call', 'tool description', 'rule', 'propose and decide', 'retry key', 'trace',
  'glue code', 'connection server', 'permission', 'context rot', 'progressive disclosure',
  'must-not list', 'system map', 'handoff', 'AI gateway', 'token',
]

/** A lesson with no video yet: its slot reads Video coming. */
const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

export const KIDS_MEDIUM: Level = {
  key: 'medium',
  title: 'Medium',
  chapters: [
    {
      key: 'kids-ch4-how-a-job-gets-done',
      title: 'How an agent gets a real job done',
      lessons: [
        lesson({
          key: 'kids-2-4-1',
          title: 'The model asks, and a program does it',
          intro:
            'It is back-to-school week at Maple Mart, and the crayon shelf is nearly empty. ' +
            'Ayla asks the order agent to get more crayons. ' +
            'Its model cannot reach the crayon maker by itself. ' +
            'So the model writes a tool call, naming a tool and filling in its blanks. ' +
            'A program at Maple Mart reads the tool call and sends it.',
          introduces: ['tool call'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, back-to-school week\n' +
              '  Ayla: the crayon shelf needs more boxes\n\n' +
              'What the model writes down\n' +
              '  order_supplies(item: crayons, boxes: 4, maker: rainbow crayon works)\n\n' +
              'A program reads it and sends it to the maker.\n' +
              'The model only picked the tool and filled in the blanks.',
          },
          tryIt: {
            prompt: 'Ayla wants 3 boxes of markers. Type the tool call for it.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'order_supplies', says: 'It names the tool for getting supplies.' },
              { kind: 'contains', value: 'marker', says: 'It names what Ayla wants.' },
              { kind: 'contains', value: '3', says: 'It says how many boxes.' },
            ],
            expected: 'Yes. The model writes the tool and the blanks, and a program sends it.',
          },
          exercise: {
            question: 'The crayons are on their way. Which part sent the request?',
            choices: ['The model, all by itself', 'The program that read the tool call', 'The crayon maker, guessing'],
            correctIndex: 1,
            reason: 'The model just named the tool, and the program carried out the sending.',
          },
        }),
        lesson({
          key: 'kids-2-4-2',
          title: 'A tool description is like a label on a jar',
          intro:
            'Every jar in the craft corner has a label, so you know what is inside. ' +
            'A tool description is the label on a tool, and the model picks tools by their labels alone. ' +
            'Each label holds a name, a line on its job and when to use it, and its blanks. ' +
            'Two labels that look almost the same get mixed up. ' +
            'So keep tools few, and make each label clear.',
          introduces: ['tool description'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Two labels at Maple Mart that look too alike\n' +
              '  get_crayons     gets crayons\n' +
              '  grab_crayons    grabs crayons\n' +
              'One counts the shelf. One buys more. The model cannot tell which.\n\n' +
              'The same two, with clear labels\n' +
              '  count_boxes      counts boxes on the school shelf; pick it before buying; blanks: item\n' +
              '  order_supplies   buys from a maker; pick it once the count is low; blanks: item, boxes',
          },
          tryIt: {
            prompt: 'Write the “does” part of the label for count_boxes. Say what it does and when.',
            starter: 'does: ',
            rules: [
              { kind: 'containsAny', values: ['count', 'box'], says: 'It says what the tool does.' },
              { kind: 'contains', value: 'when', says: 'It says when the tool is used.' },
              { kind: 'minWords', value: 6, says: 'It says enough for the model to choose.' },
            ],
            expected: 'Nice. A clear label helps the model tell counting from buying.',
          },
          exercise: {
            question: 'Ayla asked for more crayons, but the agent only counted them. Why?',
            choices: ['The shelf was too high', 'Two tool labels looked almost the same', 'Ayla typed too fast'],
            correctIndex: 1,
            reason: 'The model chooses by labels alone, so labels that look alike get swapped.',
          },
        }),
        lesson({
          key: 'kids-2-4-3',
          title: 'Three checks before anything happens',
          intro:
            'Each tool call gets three checks: right shape, allowed for this agent, and sensible numbers. ' +
            'The program holds each check as a rule. ' +
            'A kind request in the prompt is not enough. ' +
            'If any rule fails, the tool call goes nowhere.',
          introduces: ['rule'],
          uses: ['tool call', 'agent', 'prompt'],
          example: {
            mono: true,
            text:
              'Ayla watches the Maple Mart order agent try this\n' +
              '  order_supplies(item: notebooks, boxes: “lots”)\n\n' +
              '  shape     boxes must be a number, and “lots” is not one   stop\n' +
              '  allowed   not checked yet\n' +
              '  numbers   not checked yet\n\n' +
              'Nothing is sent. Ayla reads: boxes was not a number.',
          },
          tryIt: {
            prompt: 'The notebook request said “lots” of boxes. Name the check that caught it, in one word.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['shape'], says: 'It names the shape check.' },
              { kind: 'maxWords', value: 2, says: 'It is one word.' },
            ],
            expected: 'The shape check. How many boxes has to be a number first.',
          },
          exercise: {
            question: 'Milo never wants more than 20 boxes at once. Where should that limit live?',
            choices: ['In the prompt, asked nicely', 'In a rule inside the program', 'On a note taped to the shelf'],
            correctIndex: 1,
            reason: 'A rule in the program catches it each time, and a prompt can be skipped.',
          },
        }),
        lesson({
          key: 'kids-2-4-4',
          title: 'Suggest first, then a yes or a no',
          intro:
            'Propose and decide means three parts share one order. ' +
            'The model suggests it, the rules say if it may go, and the program sends it. ' +
            'A small order goes through by itself. ' +
            'Any order past Milo’s limit waits for his yes, and he sees what, how many, and why.',
          introduces: ['propose and decide'],
          uses: ['model', 'rule', 'approval'],
          example: {
            mono: true,
            text:
              'Maple Mart, the week before school starts\n' +
              '  suggested  sketchbooks, 14 boxes\n' +
              '  rule       more than 8 boxes waits for Milo’s yes\n' +
              '  Milo sees  sketchbooks, 14 boxes, the art class asked for them\n' +
              '  Milo       yes to 10 boxes, not 14\n' +
              '  program    sends the order for 10',
          },
          tryIt: {
            prompt: 'Milo said yes to 10 boxes. Finish the sentence: who sends that order?',
            starter: 'The sketchbook order is sent by ',
            rules: [
              { kind: 'contains', value: 'program', says: 'It names the program, not the model.' },
              { kind: 'minWords', value: 8, says: 'It is a whole sentence.' },
            ],
            expected: 'Yes. The model said 14, Milo chose 10, and the program sent it.',
          },
          exercise: {
            question: 'The order agent suggests 14 boxes of sketchbooks. What happens next?',
            choices: ['The boxes are bought right away', 'The order waits for Milo, because it is over 8 boxes', 'Ayla counts the boxes by hand'],
            correctIndex: 1,
            reason: 'An order over the limit waits for Milo’s yes, and then the program sends it.',
          },
        }),
        lesson({
          key: 'kids-2-4-5',
          title: 'When the maker does not answer',
          intro:
            'Sometimes a tool asks a maker’s system and hears nothing back. ' +
            'Tell the model in one short line, not a whole page of error. ' +
            'After three tries with no answer, a person takes over. ' +
            'Each try is sent with the same retry key, and the maker fills it only once.',
          introduces: ['retry key'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Maple Mart request MM-K318: erasers, 2 boxes\n' +
              '  08:00  try 1  key MM-K318  no answer\n' +
              '  08:10  try 2  key MM-K318  no answer\n' +
              '  08:30  try 3  key MM-K318  no answer\n' +
              '  passed to Milo: erasers, maker not answering\n\n' +
              'Milo calls the maker. “Just one, MM-K318, please.”\n' +
              'Three tries, one key, so 2 boxes come, not 6.',
          },
          tryIt: {
            prompt: 'Milo calls the maker about the erasers. Which key does he ask about, and how many requests is it?',
            starter: '',
            rules: [
              { kind: 'contains', value: 'MM-K318', says: 'It names the one retry key, MM-K318.' },
              { kind: 'containsAny', values: ['one', '1', 'single', 'once'], says: 'It says the tries were one request.' },
            ],
            expected: 'One request, MM-K318. Every try had that key, so the maker sent it once.',
          },
          exercise: {
            question: 'The third try gets no answer too. What should happen now?',
            choices: ['Try again with a brand new key', 'Pass it to a person with one short line', 'Ask every maker at once'],
            correctIndex: 1,
            reason: 'After three tries a person takes over, so nothing gets sent twice.',
          },
        }),
        lesson({
          key: 'kids-2-4-6',
          title: 'Reading back each step',
          intro:
            'A trace is a step-by-step diary: each tool, what went in, what came out, and the time. ' +
            'Without it, every problem just looks like “it went wrong.” ' +
            'Ayla asked for 6 boxes of pencils, and only 1 came. ' +
            'The trace shows which step went wrong.',
          introduces: ['trace'],
          uses: ['tool call', 'rule'],
          example: {
            mono: true,
            text:
              'Maple Mart, Friday: 6 boxes of pencils asked for, 1 came\n\n' +
              'Four things that can go wrong\n' +
              '  wrong tool      it used count_boxes and bought nothing\n' +
              '  wrong number    it put 1 where Ayla said 6\n' +
              '  blocked         a check held it inside Maple Mart\n' +
              '  maker short     the maker sent less than it said\n\n' +
              'The line Ayla finds\n' +
              '  09:15  order_supplies  pencils, boxes: 1  maker answered: 1 box coming',
          },
          tryIt: {
            prompt: 'Read Ayla’s line. Why did only one box of pencils come? Type a few words.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['wrong number', 'number', 'boxes: 1', 'asked for 1'], says: 'It names the wrong number.' },
              { kind: 'maxWords', value: 8, says: 'It is a few words.' },
            ],
            expected: 'The number was wrong. Ayla wanted 6, but the tool call said 1.',
          },
          exercise: {
            question: 'The trace shows the maker said 6 and sent 1. Which problem is it?',
            choices: ['A wrong tool', 'The maker sent too few', 'A check blocked it'],
            correctIndex: 1,
            reason: 'The tool call asked for 6, so the missing boxes came from the maker’s side.',
          },
        }),
      ],
    },
    {
      key: 'kids-ch5-joining-the-systems',
      title: 'Joining the shop’s systems, and writing down how a job is done',
      lessons: [
        lesson({
          key: 'kids-2-5-1',
          title: 'Too many joins to keep',
          intro:
            'Maple Mart has three agents, and each needs four of the shop’s systems. ' +
            'Each agent gets its own hand-made join to each system. ' +
            'People call this hand-made joining glue code. ' +
            'With three agents and four systems, Maple Mart has twelve joins to look after. ' +
            'One new system means three more joins.',
          introduces: ['glue code'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Maple Mart’s joins, drawn on Ayla’s class poster\n' +
              '  agents:  order agent, stock agent, sign agent\n' +
              '  systems: shelf list, maker list, school list, front counter\n' +
              '  joins:   3 × 4 = 12, each built by hand\n\n' +
              'Add a lost-and-found system, and that is 3 more joins: 15.',
          },
          tryIt: {
            prompt: 'Maple Mart has 3 agents and 5 systems. How many hand-made joins is that? Type the number.',
            starter: '',
            rules: [
              { kind: 'contains', value: '15', says: 'It is three times five.' },
              { kind: 'maxWords', value: 2, says: 'It is just the number.' },
            ],
            expected: 'Fifteen. Every new system adds a join for each agent.',
          },
          exercise: {
            question: 'Why does glue code get harder as Maple Mart grows?',
            choices: ['Each new system needs a join for every agent', 'Glue code gets tired', 'The joins are too short'],
            correctIndex: 0,
            reason: 'Joins grow with every agent and every system, so the count climbs fast.',
          },
        }),
        lesson({
          key: 'kids-2-5-2',
          title: 'Like one battery size for every toy',
          intro:
            'In Ayla’s classroom, every toy in the science box takes the same battery size. ' +
            'A connection server works like that shared size. ' +
            'It is a small program before one system, and it offers that system’s tools in the common shape. ' +
            'Every agent may ask it which tools it has. ' +
            'The system stays the same, and the server is built only once.',
          introduces: ['connection server'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Maple Mart, with connection servers\n' +
              '  shelf list     → one server\n' +
              '  maker list     → one server\n' +
              '  school list    → one server\n' +
              '  front counter  → one server\n\n' +
              'Each agent asks a server, “Which tools do you have?”\n' +
              'Four servers, built once each, instead of twelve joins.',
          },
          tryIt: {
            prompt: 'Maple Mart adds a lost-and-found system with a connection server. What happens to the system itself?',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['same', 'stays', 'unchanged', 'no change'], says: 'It says the system is not changed.' },
            ],
            expected: 'Right. The system stays as it is, and one server sits before it.',
          },
          exercise: {
            question: 'How many times is a connection server built for one system?',
            choices: ['Once for each agent', 'Once, for every agent to share', 'Every morning'],
            correctIndex: 1,
            reason: 'One server is built once, and every agent can use it.',
          },
        }),
        lesson({
          key: 'kids-2-5-3',
          title: 'Joining is not the same as being allowed',
          intro:
            'Being joined to a server does not say what an agent may do there. ' +
            'A permission is a list of the tools each agent may use. ' +
            'At Maple Mart, only some staff hold the stockroom key. ' +
            'In the same way, each agent gets just the tools its own job calls for. ' +
            'Join a server only if you trust it, since a bad label can hide sneaky instructions.',
          introduces: ['permission'],
          uses: ['agent', 'connection server'],
          example: {
            mono: true,
            text:
              'Who holds which tool at Maple Mart\n' +
              '  order agent   count_boxes, order_supplies\n' +
              '  stock agent   count_boxes\n' +
              '  sign agent    make_sign\n\n' +
              'The stock agent can reach the maker list.\n' +
              'It still holds no tool for buying, so it cannot buy.',
          },
          tryIt: {
            prompt: 'Which tools should the stock agent hold? Type only the tool names.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'count_boxes', says: 'It names only the counting tool.' },
            ],
            expected: 'Yes. The stock agent only counts, so it holds only count_boxes.',
          },
          exercise: {
            question: 'The sign agent has ten tools but makes only signs. What should change?',
            choices: ['Give it more tools', 'Give it only the tool its job uses', 'Join it to every server'],
            correctIndex: 1,
            reason: 'An agent should hold only the tools its own job needs.',
          },
        }),
        lesson({
          key: 'kids-2-5-4',
          title: 'A backpack packed too full',
          intro:
            'A backpack stuffed too full makes it hard to find your pencil. ' +
            'Too many tool labels crowd the context window before the agent even starts its job. ' +
            'With dozens of labels, the agent gets slower and makes more mistakes. ' +
            'This slow slide is called context rot. ' +
            'The fix is to load only the tools this job uses.',
          introduces: ['context rot'],
          uses: ['context window', 'agent'],
          example: {
            mono: true,
            text:
              'Maple Mart, the first Monday of school\n' +
              '  the stock agent starts with 40 tool labels loaded\n' +
              '  it needs 2 of them to count the notebooks\n\n' +
              'Ayla’s fix\n' +
              '  load count_boxes and read_shelf_list, and nothing else\n' +
              '  the count comes back faster, and right',
          },
          tryIt: {
            prompt: 'The stock agent has 40 tool labels loaded and needs 2. What should Ayla do? Write one sentence.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['only', 'just', 'fewer', '2', 'two'], says: 'It loads fewer tools.' },
              { kind: 'minWords', value: 5, says: 'It is a whole sentence.' },
            ],
            expected: 'Good. Load only what the job uses, and the window stays clear.',
          },
          exercise: {
            question: 'What is context rot?',
            choices: ['A slow drop in how well an agent works when its window is too full', 'A broken tablet', 'A fruit going bad'],
            correctIndex: 0,
            reason: 'Too much in the context window slows an agent down and causes more mistakes.',
          },
        }),
        lesson({
          key: 'kids-2-5-5',
          title: 'Opening a skill only when it is needed',
          intro:
            'A skill holds the steps for one job that Ayla does again and again. ' +
            'At first, the agent reads only each skill’s top line: a name and what it is for. ' +
            'Opening the full steps only when needed has a name: progressive disclosure. ' +
            'A new system takes a tool, and a job Ayla repeats takes a skill. ' +
            'A tiny agent with one small job may need neither.',
          introduces: ['progressive disclosure'],
          uses: ['skill', 'agent'],
          example: {
            mono: true,
            text:
              'Maple Mart skills, top lines only\n' +
              '  face-the-shelf   turn every box label forward; use it after a busy day\n' +
              '  fill-the-gaps    move stock up from the back; use it when a row is empty\n\n' +
              'Job today: the notebook row is empty\n' +
              '  fill-the-gaps opens in full\n' +
              '  face-the-shelf stays closed',
          },
          tryIt: {
            prompt: 'Write the top line for a skill that tidies the sticker bin. Give a name, then say when to use it.',
            starter: '',
            rules: [
              { kind: 'contains', value: ':', says: 'It has a name, then a colon.' },
              { kind: 'contains', value: 'when', says: 'It says when to use it.' },
              { kind: 'minWords', value: 6, says: 'It says enough to choose by.' },
            ],
            expected: 'Nice. The agent reads that line first, and opens the steps only when needed.',
          },
          exercise: {
            question: 'Maple Mart adds a new lost-and-found system. What does an agent need to reach it?',
            choices: ['A tool', 'A skill', 'Neither'],
            correctIndex: 0,
            reason: 'A new system is reached through a tool, and a skill is for a repeated job.',
          },
        }),
      ],
    },
    {
      key: 'kids-ch6-who-does-what',
      title: 'Who does what, and one door to the model',
      lessons: [
        lesson({
          key: 'kids-2-6-1',
          title: 'What each agent must never do',
          intro:
            'Maple Mart has four agents: a leader, the order agent, the stock agent and the sign agent. ' +
            'The order agent is the only agent that places orders, and the stock agent only counts. ' +
            'A gap in an agent’s job gets filled with a guess. ' +
            'So each agent gets a short job, a must-not list, and its steps. ' +
            'When a step and a fixed rule disagree, the fixed rule wins any clash.',
          introduces: ['must-not list'],
          uses: ['agent', 'rule'],
          example: {
            mono: true,
            text:
              'Maple Mart, the stock agent’s page\n' +
              '  job         count the boxes on the school shelf\n' +
              '  must not    buy anything, change a sign, or move a box\n' +
              '  work from   the leader\n' +
              '  work to     the order agent, when a count is low\n' +
              '  fixed rule  Milo picks the sign colors, nobody else',
          },
          tryIt: {
            prompt: 'Add a line to the stock agent’s must-not list.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['never', 'not', 'no '], says: 'It says what must not happen.' },
              { kind: 'containsAny', values: ['buy', 'sign', 'move', 'change'], says: 'It names something the stock agent must not do.' },
            ],
            expected: 'Good. A clear must-not line leaves no gap for a guess.',
          },
          exercise: {
            question: 'The sign agent’s steps say “make it bright,” and a fixed rule says “Milo picks the colors.” Which wins?',
            choices: ['The step', 'The fixed rule', 'Whichever came last'],
            correctIndex: 1,
            reason: 'A fixed rule wins any clash with a step.',
          },
        }),
        lesson({
          key: 'kids-2-6-2',
          title: 'One page that shows every agent',
          intro:
            'Above the four agents sits a system map. ' +
            'On it you see every agent, the things it looks after, and where its work goes next. ' +
            'It holds the lines that bind every agent, like only the order agent may order. ' +
            'Group the agents by the path the work takes, not by people’s job titles. ' +
            'Keep it in plain words, and check each change two times.',
          introduces: ['system map'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'The system map at Maple Mart\n' +
              '  leader        hands out each job, and never buys\n' +
              '  order agent   the only agent that places orders\n' +
              '  stock agent   counts the boxes, and only counts\n' +
              '  sign agent    makes shelf signs, after Milo says yes\n\n' +
              'For every agent: spending past Milo’s limit waits for his yes.',
          },
          tryIt: {
            prompt: 'Write one line for the system map that binds every agent. Start with “For every agent:”',
            starter: 'For every agent: ',
            rules: [
              { kind: 'contains', value: 'for every agent', says: 'It starts with For every agent.' },
              { kind: 'minWords', value: 7, says: 'It says the whole line.' },
            ],
            expected: 'Good. A line on the map holds for all four agents.',
          },
          exercise: {
            question: 'How should Maple Mart split its agents?',
            choices: ['By how the work flows', 'By people’s job titles', 'By the color of their icons'],
            correctIndex: 0,
            reason: 'Agents split by the path of the work pass jobs cleanly to each other.',
          },
        }),
        lesson({
          key: 'kids-2-6-3',
          title: 'A note with boxes to fill in',
          intro:
            'When Ayla leaves a job for the next helper, a messy note wastes time. ' +
            'A handoff is one agent passing work to another, using set boxes, not a loose note. ' +
            'A missing box is caught right away, never guessed. ' +
            'Only one agent writes each shared fact, so the shelf count comes from the stock agent alone.',
          introduces: ['handoff'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Maple Mart, from the stock agent, for the order agent\n' +
              '  item        water bottles\n' +
              '  count       2 left\n' +
              '  needed by   Wednesday\n' +
              '  how many    ___   missing, sent back to fill in\n\n' +
              'Nothing moves on until every box is filled.',
          },
          tryIt: {
            prompt: 'Fill the handoff for 3 boxes of glue sticks, needed by Friday. Use item, how many and needed by.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'item', says: 'It fills the item box.' },
              { kind: 'contains', value: 'how many', says: 'It fills the how many box.' },
              { kind: 'contains', value: 'needed by', says: 'It fills the needed by box.' },
            ],
            expected: 'Yes. Every box is filled, so nothing is guessed.',
          },
          exercise: {
            question: 'A handoff arrives with “needed by” left empty. What happens?',
            choices: ['The agent guesses a day', 'It is sent back to be filled in', 'It is thrown away'],
            correctIndex: 1,
            reason: 'A missing box is caught at once and never guessed.',
          },
        }),
        lesson({
          key: 'kids-2-6-4',
          title: 'Every ask goes through one door',
          intro:
            'An agent asks a model every time it has a choice to make. ' +
            'An AI gateway is the one door all those asks go through. ' +
            'First it checks the caller and the budget still left today. ' +
            'It picks the model, keeps a receipt, and hides private details first. ' +
            'If one model is down, it switches to another.',
          introduces: ['AI gateway'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, one ask from the sign agent\n' +
              '  sign agent → AI gateway\n' +
              '  checks      who is asking: the sign agent\n' +
              '  checks      budget left today: plenty\n' +
              '  hides       the names on the class list\n' +
              '  sends to    a model that is working\n' +
              '  keeps       a receipt of the ask',
          },
          tryIt: {
            prompt: 'The stock agent wants to ask a model. Where does the ask go first?',
            starter: '',
            rules: [
              { kind: 'contains', value: 'gateway', says: 'It names the AI gateway.' },
            ],
            expected: 'Right. Every ask goes through the AI gateway first.',
          },
          exercise: {
            question: 'One model is not answering today. What does the AI gateway do?',
            choices: ['Stops every agent', 'Sends the ask to another model', 'Waits until next week'],
            correctIndex: 1,
            reason: 'The gateway moves the ask to a model that is working.',
          },
        }),
        lesson({
          key: 'kids-2-6-5',
          title: 'Counting the pieces of words',
          intro:
            'A one-line question and a long page of notes take very different amounts of work. ' +
            'So counting questions gives Milo the wrong picture. ' +
            'A model reads words in small pieces, and each piece is called a token. ' +
            'The AI gateway adds up the tokens of every agent, one by one. ' +
            'When an agent reaches its limit, it stops, and Milo is told which one.',
          introduces: ['token'],
          uses: ['model', 'agent', 'AI gateway', 'tool call', 'trace'],
          example: {
            mono: true,
            text:
              'Maple Mart, one week of asks\n' +
              '  order agent   30 short asks    about 3,000 tokens\n' +
              '  stock agent   1 long read      about 9,000 tokens\n\n' +
              'The stock agent asked once and used the most.\n' +
              'Counting asks would have pointed at the wrong agent.',
          },
          tryIt: {
            prompt: 'Which agent used the most tokens this week? Type its name.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'stock', says: 'It names the agent that used the most.' },
              { kind: 'maxWords', value: 3, says: 'It is the name only.' },
            ],
            expected: 'The stock agent. One long read used more than thirty short asks.',
          },
          exercise: {
            question: 'The sign request did not go through. Where should Ayla and Milo look?',
            choices: [
              'Only at the maker',
              'The model’s pick, the three checks, the server, the maker’s system or the AI gateway',
              'Nowhere, just try again',
            ],
            correctIndex: 1,
            reason: 'Any of those five spots can be where the tool call broke, and the trace points to it.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'kids-medium-project',
    title: 'Run one back-to-school week at Maple Mart with the agents',
    checklist: [
      'Wrote clear labels for two tools, so counting and buying never mix',
      'Set the three checks for a school supplies request',
      'Wrote which requests wait for Milo’s yes, and what he will see',
      'Planned three tries with one retry key, then a person',
      'Read one trace line and named its problem',
      'Chose what needs a tool, what needs a skill, and what needs neither',
      'Wrote a job and a must-not list for two agents',
      'Wrote one map line so only the order agent can order',
      'Named three jobs of the AI gateway for one ask',
    ],
  },
}

/** For each try-it: one input its rules accept and one they refuse. */
export const KIDS_MEDIUM_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'kids-2-4-1': { right: 'order_supplies(item: markers, boxes: 3)', wrong: 'Markers please.' },
  'kids-2-4-2': { right: 'does: counts boxes on the shelf, use it when you need a number', wrong: 'does: stuff' },
  'kids-2-4-3': { right: 'shape', wrong: 'numbers' },
  'kids-2-4-4': { right: 'The sketchbook order is sent by the program.', wrong: 'The sketchbook order is sent by the model.' },
  'kids-2-4-5': { right: 'MM-K318, just one request', wrong: 'MM-K319, three of them' },
  'kids-2-4-6': { right: 'wrong number, boxes: 1', wrong: 'the maker was slow' },
  'kids-2-5-1': { right: '15', wrong: '8' },
  'kids-2-5-2': { right: 'It stays the same.', wrong: 'It gets rebuilt.' },
  'kids-2-5-3': { right: 'count_boxes', wrong: 'count_boxes, order_supplies' },
  'kids-2-5-4': { right: 'Load only the two tools it needs.', wrong: 'Add more.' },
  'kids-2-5-5': { right: 'tidy-stickers: use it when the sticker bin is messy', wrong: 'stickers' },
  'kids-2-6-1': { right: 'Never buys anything from a maker.', wrong: 'Counts the boxes.' },
  'kids-2-6-2': { right: 'For every agent: only Milo picks the sign colors.', wrong: 'Be nice.' },
  'kids-2-6-3': { right: 'item: glue sticks, how many: 3, needed by: Friday', wrong: 'glue sticks soon' },
  'kids-2-6-4': { right: 'To the AI gateway.', wrong: 'Straight to a model.' },
  'kids-2-6-5': { right: 'stock agent', wrong: 'order agent' },
}
