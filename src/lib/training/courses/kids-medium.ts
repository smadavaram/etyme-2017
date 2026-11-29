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
            'What it can do is write a tool call: a tool’s name, with its blanks filled in. ' +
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
              'All the model did was choose and fill in.',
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
            reason: 'The model wrote the request down, and the program is the part that sent it.',
          },
        }),
        lesson({
          key: 'kids-2-4-2',
          title: 'A tool description is like a label on a jar',
          intro:
            'Every jar in the craft corner has a label, and tools have labels too, called tool descriptions. ' +
            'A model picks a tool by reading these labels. ' +
            'A label gives the tool’s name, its job, the right time for it, and its blanks. ' +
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
            prompt: 'Finish the label for count_boxes: its job, and the time to pick it.',
            starter: 'does: ',
            rules: [
              { kind: 'containsAny', values: ['count', 'box'], says: 'Your line names the job: counting.' },
              { kind: 'contains', value: 'when', says: 'Your line tells the moment to pick it.' },
              { kind: 'minWords', value: 6, says: 'Your line is long enough to pick by.' },
            ],
            expected: 'Nice. Now the model knows to count first, before any other tool runs.',
          },
          exercise: {
            question: 'Ayla asked for more crayons, but the agent only counted them. Why?',
            choices: ['The shelf was too high', 'Two tool labels looked almost the same', 'Ayla typed too fast'],
            correctIndex: 1,
            reason: 'Labels are all the model reads, so two near twins are easy to mix up.',
          },
        }),
        lesson({
          key: 'kids-2-4-3',
          title: 'Three checks on every tool call',
          intro:
            'Before sending, the program checks three things: right shape, allowed for this agent, and sensible numbers. ' +
            'The program holds each check as a rule. ' +
            'A kind request in the prompt is not enough. ' +
            'One failed rule, and nothing leaves the shop.',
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
            question: 'Milo never wants more than 20 boxes at once. Where is that limit kept best?',
            choices: ['In the prompt, asked nicely', 'In a rule inside the program', 'On a note taped to the shelf'],
            correctIndex: 1,
            reason: 'The program runs its rule on every request, and words in a prompt may be missed.',
          },
        }),
        lesson({
          key: 'kids-2-4-4',
          title: 'Suggest first, then a yes or a no',
          intro:
            'With propose and decide, three helpers each do one part of an order. ' +
            'The model suggests, the rules give a yes or a no, and then the program sends. ' +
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
            prompt: 'Milo said yes to 10 boxes. Complete this line about who sends it.',
            starter: 'The sketchbook order is sent by ',
            rules: [
              { kind: 'contains', value: 'program', says: 'The sender is the program. The model only suggested.' },
              { kind: 'minWords', value: 8, says: 'You finished the sentence.' },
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
            'Think of a ticket at the school lunch line: show it twice, and you still get one tray. ' +
            'A retry key is a ticket number put on a request. ' +
            'If the request is sent again, it keeps the same ticket number. ' +
            'The maker sees the number it already made, and skips it. ' +
            'If the maker stays silent after three sends, a person takes over.',
          introduces: ['retry key'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'What the name tag maker sees, from Maple Mart\n' +
              '  ticket T-25   25 name tags for Ayla’s class   new, so make them\n' +
              '  ticket T-25   25 name tags for Ayla’s class   made already, skip\n\n' +
              'The shop’s line was slow, so the agent sent it again.\n' +
              'Same ticket, so the class gets 25 tags, not 50.',
          },
          tryIt: {
            prompt: 'The maker saw ticket T-25 two times. How many sets of name tags did it make? Type the ticket and the number.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'T-25', says: 'You found the ticket number, T-25.' },
              { kind: 'containsAny', values: ['one', '1', 'single', 'once'], says: 'You saw that the maker made just one set.' },
            ],
            expected: 'T-25, one set. The second send had a ticket the maker knew, so it skipped it.',
          },
          exercise: {
            question: 'The agent sends the name tag request again. Which ticket should it carry?',
            choices: ['A brand new ticket number', 'The same ticket, T-25', 'No ticket at all'],
            correctIndex: 1,
            reason: 'A new ticket would look like a new request, and the class would get 50 tags.',
          },
        }),
        lesson({
          key: 'kids-2-4-6',
          title: 'Reading back each step',
          intro:
            'A trace is a step-by-step diary: each tool, what went in, what came out, and the time. ' +
            'Without it, Ayla can only say “something is off.” ' +
            'She asked for blue markers, and red ones came. ' +
            'The trace lets her read each step and find the bad one.',
          introduces: ['trace'],
          uses: ['tool call', 'rule'],
          example: {
            mono: true,
            text:
              'Maple Mart trace, Friday: blue markers asked for, red came\n' +
              '  09:02  Ayla types       blue markers, 2 boxes\n' +
              '  09:03  order_supplies   item: markers, color: red, boxes: 2\n' +
              '  09:04  checks           shape fine, allowed, numbers fine\n' +
              '  09:05  maker            2 boxes of red markers on the way\n\n' +
              'The checks and the maker did what they were told.',
          },
          tryIt: {
            prompt: 'Which line of the trace went wrong, and what was wrong in it? Keep it short.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['color', 'red', '09:03'], says: 'You spotted the color blank at 09:03.' },
              { kind: 'maxWords', value: 8, says: 'Short and clear.' },
            ],
            expected: 'The 09:03 tool call. Ayla said blue, and the color blank said red.',
          },
          exercise: {
            question: 'Why did the checks let the red markers through?',
            choices: ['The checks were turned off', 'Red is a real color, so the request looked fine', 'The maker changed it'],
            correctIndex: 1,
            reason: 'Checks catch a bad shape or number, and a wrong but real color still passes.',
          },
        }),
      ],
    },
    {
      key: 'kids-ch5-joining-the-systems',
      title: 'Linking the shop’s systems, and keeping a job’s steps',
      lessons: [
        lesson({
          key: 'kids-2-5-1',
          title: 'Too many joins to keep',
          intro:
            'Picture a classroom where every tablet has its own cord to every outlet. ' +
            'Maple Mart’s agents were linked to its systems like that, one cord each. ' +
            'A link built by hand for one agent and one system is called glue code. ' +
            'Maple Mart has 3 agents and 6 systems, so 18 links need looking after. ' +
            'Add a seventh system, and Ayla has three more links to build.',
          introduces: ['glue code'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Ayla’s drawing of the Maple Mart cords\n' +
              '  agents:   order agent, stock agent, sign agent\n' +
              '  systems:  shelf list, maker list, school list, front counter, sign printer, calendar\n' +
              '  links:    3 × 6 = 18, each one hand-made\n\n' +
              'A lost-and-found system would make it 21.',
          },
          tryIt: {
            prompt: 'Say Maple Mart had 2 agents and 7 systems. How many hand-made links? Type the number.',
            starter: '',
            rules: [
              { kind: 'contains', value: '14', says: 'Two agents times seven systems.' },
              { kind: 'maxWords', value: 2, says: 'Only the number.' },
            ],
            expected: 'Fourteen. Each agent needs its own link to all seven.',
          },
          exercise: {
            question: 'Why does glue code get harder as Maple Mart grows?',
            choices: ['Each new system needs a link for every agent', 'Glue code gets tired', 'The cords are too short'],
            correctIndex: 0,
            reason: 'Every agent and every system adds links, so the count grows fast.',
          },
        }),
        lesson({
          key: 'kids-2-5-2',
          title: 'Like one battery size for every toy',
          intro:
            'In Ayla’s classroom, every toy in the science box takes the same battery size. ' +
            'A connection server is the battery size for a shop system. ' +
            'It is a small program beside one system, showing its tools in a shape all agents know. ' +
            'Every agent may ask it which tools it has. ' +
            'Nothing inside the system changes, and one server is enough for all.',
          introduces: ['connection server'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Maple Mart, with connection servers\n' +
              '  shelf list     → one server\n' +
              '  maker list     → one server\n' +
              '  school list    → one server\n' +
              '  front counter  → one server\n' +
              '  sign printer   → one server\n' +
              '  calendar       → one server\n\n' +
              'Each agent asks a server, “Which tools do you have?”\n' +
              'Six servers, each made one time, and no more cords: not 18.',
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
            'Reaching a server is one thing, and being allowed to use its tools is another. ' +
            'A permission names which tools one agent is allowed to use. ' +
            'At Maple Mart, only some staff hold the stockroom key. ' +
            'In the same way, each agent gets just the tools its own job calls for. ' +
            'Join a server only if you trust it, since a bad label can hide sneaky instructions.',
          introduces: ['permission'],
          uses: ['agent', 'connection server'],
          example: {
            mono: true,
            text:
              'Who holds which tool at Maple Mart\n' +
              '  order agent   order_supplies\n' +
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
            'This slow drop in how well it works is called context rot. ' +
            'The fix: give the agent just the labels for today’s job.',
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
            'An agent starts by reading just the first line of every skill: its name and its use. ' +
            'The full steps open later, for the job in hand, and that is called progressive disclosure. ' +
            'To reach a new system, add a tool, and for a job Ayla repeats, add a skill. ' +
            'A very small agent with one easy job can do without both.',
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
      title: 'Clear jobs for each agent, and one way in to the model',
      lessons: [
        lesson({
          key: 'kids-2-6-1',
          title: 'What each agent must never do',
          intro:
            'Maple Mart has four agents: a leader, the order agent, the stock agent and the sign agent. ' +
            'The order agent is the only agent that places orders, and the stock agent only counts. ' +
            'A gap in an agent’s job gets filled with a guess. ' +
            'So each agent gets a short job, a must-not list, and its steps. ' +
            'When a step and a fixed rule disagree, the fixed rule comes first.',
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
            prompt: 'Write one more thing the stock agent is never allowed to do.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['never', 'not', 'no '], says: 'It says what must not happen.' },
              { kind: 'containsAny', values: ['buy', 'sign', 'move', 'change'], says: 'It names something the stock agent must not do.' },
            ],
            expected: 'Good. A clear must-not line leaves no gap for a guess.',
          },
          exercise: {
            question: 'The sign agent’s steps say “make it bright,” and a fixed rule says “Milo picks the colors.” Which comes first?',
            choices: ['The step', 'The fixed rule', 'Whichever came last'],
            correctIndex: 1,
            reason: 'A fixed rule always comes before a step.',
          },
        }),
        lesson({
          key: 'kids-2-6-2',
          title: 'One page that shows every agent',
          intro:
            'A system map is one page that shows all four agents together. ' +
            'For each agent it shows what it looks after, and who gets its work next. ' +
            'Some lines on the map hold for every agent at Maple Mart. ' +
            'Split the agents by where the work travels, not by what grown-ups are called. ' +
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
            prompt: 'Write a map line that holds for all four agents. Start with “For every agent:”',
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
            'A handoff is work moving from one agent to the next on a form with set boxes. ' +
            'If a box is blank, the form goes back, and nobody makes something up. ' +
            'Only one agent may change a shared fact. The shelf count is the stock agent’s, and the order agent just reads it.',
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
            prompt: 'Glue sticks, 3 boxes, by Friday. Fill the form with item, how many and needed by.',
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
            reason: 'A blank box sends the form back, so nobody fills it with a made-up answer.',
          },
        }),
        lesson({
          key: 'kids-2-6-4',
          title: 'Every ask goes through one door',
          intro:
            'An agent asks a model every time it has a choice to make. ' +
            'An AI gateway is the one door all those asks go through. ' +
            'First it checks the caller and the budget still left today. ' +
            'It covers up private details, chooses a model, and saves a receipt. ' +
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
            'A quick question about pencils is short, but reading the whole school list is long. ' +
            'So counting questions tells Milo the wrong thing. ' +
            'Models read text as little bits of words, called tokens. ' +
            'The AI gateway keeps a running token total for each agent. ' +
            'Once an agent reaches its limit, it stops, and Milo gets its name.',
          introduces: ['token'],
          uses: ['model', 'agent', 'AI gateway', 'tool call', 'trace', 'connection server'],
          example: {
            mono: true,
            text:
              'Maple Mart, one week of asks\n' +
              '  order agent   30 short asks    about 3,000 tokens\n' +
              '  stock agent   1 long read      about 9,000 tokens\n\n' +
              'The stock agent asked once and used the most.\n' +
              'Counting asks would have named the wrong agent.',
          },
          tryIt: {
            prompt: 'Which agent used the most tokens this week? Type its name.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'stock', says: 'It names the agent that used the most.' },
              { kind: 'maxWords', value: 3, says: 'It is the name only.' },
            ],
            expected: 'The stock agent. Its single long read beat thirty quick asks.',
          },
          exercise: {
            question: 'The sign request never arrived. Which places could Ayla and Milo check?',
            choices: [
              'Only at the maker',
              'What the model chose, any of the checks, a connection server, the maker, or the AI gateway',
              'Nowhere, just try again',
            ],
            correctIndex: 1,
            reason: 'It could have broken at any of those five, and reading the trace shows which.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'kids-medium-project',
    title: 'Plan the agents for the first school week at Maple Mart',
    checklist: [
      'Wrote clear labels for two tools, so counting and buying never mix',
      'Set the three checks for a school supplies request',
      'Listed the requests that need Milo first, and what he is shown',
      'Gave one request a ticket number that stays the same on every send',
      'Read a trace and found the step with the wrong blank',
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
  'kids-2-4-4': { right: 'The sketchbook order is sent by the program.', wrong: 'The sketchbook order goes out from the model.' },
  'kids-2-4-5': { right: 'T-25, one set', wrong: 'T-26, two sets' },
  'kids-2-4-6': { right: '09:03, the color was red', wrong: 'the maker was slow' },
  'kids-2-5-1': { right: '14', wrong: '9' },
  'kids-2-5-2': { right: 'It stays the same.', wrong: 'It gets rebuilt.' },
  'kids-2-5-3': { right: 'count_boxes', wrong: 'count_boxes, make_sign' },
  'kids-2-5-4': { right: 'Load only the two tools it needs.', wrong: 'Add more.' },
  'kids-2-5-5': { right: 'tidy-stickers: use it when the sticker bin is messy', wrong: 'stickers' },
  'kids-2-6-1': { right: 'It must not move a box to a new shelf.', wrong: 'Counting is its job.' },
  'kids-2-6-2': { right: 'For every agent: only Milo picks the sign colors.', wrong: 'Be nice.' },
  'kids-2-6-3': { right: 'item: glue sticks, how many: 3, needed by: Friday', wrong: 'glue sticks soon' },
  'kids-2-6-4': { right: 'To the AI gateway.', wrong: 'Straight to a model.' },
  'kids-2-6-5': { right: 'stock agent', wrong: 'order agent' },
}
