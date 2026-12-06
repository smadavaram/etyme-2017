import type { Lesson, Level } from './types'

/**
 * Entry Level, level 2: Medium (chapters 4 to 6). The same ideas as the IT
 * track's second level, from one agent to a system, pitched for a person
 * new to work. Every example is our own: Nia, now a few weeks into her job
 * at Maple Mart, and Milo, who owns it. Her examples are shopping bags,
 * paper towels, rice, apples and flowers, never the IT track's milk, eggs,
 * bread or dairy orders.
 *
 * Maple Mart's facts hold across both tracks: the order agent alone places
 * orders, and the stock agent only counts.
 *
 * Agent, skill and agentic were built in the Simple level; this level uses
 * them and builds one new term a lesson. The shared way to connect tools is
 * called a connection server here and is never named by its standard.
 */

/** Terms the Simple level builds and this level uses. The assembled track's term check holds the two together. */
export const ENTRY_MEDIUM_BUILDS_ON: readonly string[] = ['agent', 'model', 'prompt', 'approval', 'skill', 'reply', 'record', 'context window', 'multi-agent']

/** The order this level builds its own terms in: one new idea a lesson. */
export const ENTRY_MEDIUM_GLOSSARY: readonly string[] = [
  'tool call', 'tool description', 'rule', 'propose and decide', 'retry key', 'trace',
  'glue code', 'connection server', 'permission', 'context rot', 'progressive disclosure',
  'must-not list', 'system map', 'handoff', 'AI gateway', 'token',
]

/** A lesson with no video yet: its slot reads Video coming. */
const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

export const ENTRY_LEVEL_MEDIUM: Level = {
  key: 'medium',
  title: 'Medium',
  chapters: [
    {
      key: 'entry-ch4-how-a-helper-uses-a-tool',
      title: 'How a helper uses a tool',
      lessons: [
        lesson({
          key: 'entry-2-4-1',
          title: 'The agent asks, and other code does it',
          intro:
            'Nia sees the shopping bags are nearly gone, and tells Milo’s order agent. ' +
            'The model inside the agent cannot send anything to the bag supplier itself. ' +
            'It writes a short request instead: which tool to use, and what to put in it. ' +
            'That request is a tool call. Other code reads it and does the work.',
          introduces: ['tool call'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, Monday, before opening\n' +
              '  Nia: we have 2 boxes of shopping bags left.\n\n' +
              'The order agent’s model writes a tool call\n' +
              '  send_order(item: shopping bags, boxes: 5, supplier: bag supplier)\n\n' +
              'Other code sends the order to the bag supplier.\n' +
              'The model only wrote the request.',
          },
          tryIt: {
            prompt: 'The order agent wants 5 boxes of shopping bags. Write the tool call: the name send_order and what goes in it.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'send_order', says: 'It names the tool.' },
              { kind: 'contains', value: '5', says: 'It says how many boxes.' },
              { kind: 'contains', value: 'bags', says: 'It says which item.' },
            ],
            expected: 'A tool call names one tool and what goes in it. Other code carries it out.',
          },
          exercise: {
            question: 'The model writes order_bags(boxes: 4), but the code that reads tool calls is turned off. Does the supplier get the order?',
            choices: ['Yes, the model sent it', 'No, nothing reads the request, so nothing is sent', 'Only half of it'],
            correctIndex: 1,
            reason: 'A tool call is only a request, and other code must read it and do the work.',
          },
        }),
        lesson({
          key: 'entry-2-4-2',
          title: 'The tool description: what the model reads',
          intro:
            'The model never sees how a tool is built. It reads only a short tool description. ' +
            'A tool description has three parts: a name, what the tool does and when to use it, and what to put in it. ' +
            'A vague description leads to the wrong tool. A few clear tools work better than many look-alikes.',
          introduces: ['tool description'],
          uses: ['model', 'tool call'],
          example: {
            mono: true,
            text:
              'Hard to choose\n' +
              '  name: helper_thing\n' +
              '  does: helps with things\n\n' +
              'Clear, at Maple Mart\n' +
              '  name: send_order\n' +
              '  does: orders supplies from a supplier on Milo’s list\n' +
              '  use it when: a box count is low\n' +
              '  put in: item, boxes (1 to 20), supplier',
          },
          tryIt: {
            prompt: 'Write the “does” line for send_order. Say what it does and when to use it.',
            starter: 'does: ',
            rules: [
              { kind: 'containsAny', values: ['order', 'supplies'], says: 'It says what the tool does.' },
              { kind: 'contains', value: 'when', says: 'It says when to use it.' },
              { kind: 'minWords', value: 7, says: 'It has at least seven words.' },
            ],
            expected: 'A clear line. The model picks a tool from words like these.',
          },
          exercise: {
            question: 'The model keeps picking the wrong tool. What is the most likely reason?',
            choices: ['The model is tired', 'Its tool descriptions are vague or look alike', 'The shop is too busy'],
            correctIndex: 1,
            reason: 'The model chooses only from the descriptions, so vague ones lead to wrong picks.',
          },
        }),
        lesson({
          key: 'entry-2-4-3',
          title: 'Three checks before anything runs',
          intro:
            'Before a tool call runs, the code around the model checks it three times. ' +
            'Is it the right shape, is this agent allowed this tool, and are the numbers sensible? ' +
            'Each check is a rule, written in code, not in the prompt. ' +
            'A tool call that fails any rule does not run.',
          introduces: ['rule'],
          uses: ['tool call', 'model', 'agent', 'prompt'],
          example: {
            mono: true,
            text:
              'The order agent asks\n' +
              '  send_order(item: paper towels, boxes: 300, supplier: towel supplier)\n\n' +
              '  shape      every part is there          pass\n' +
              '  allowed    the order agent may order    pass\n' +
              '  numbers    Maple Mart orders 1 to 20    stop\n\n' +
              'Nothing is sent. Milo sees why.',
          },
          tryIt: {
            prompt: 'An order for 300 boxes is stopped. Which of the three checks stopped it? Type one word.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['numbers', 'number', 'sensible'], says: 'It names the numbers check.' },
              { kind: 'maxWords', value: 2, says: 'It has two words or fewer.' },
            ],
            expected: 'The numbers check. 300 boxes is far past what Maple Mart ever orders.',
          },
          exercise: {
            question: 'The staff news helper asks order_bags(boxes: 3). The shape is right and 3 is a sensible number. Which check stops it?',
            choices: ['The shape check', 'The check on whether this helper is allowed this tool', 'The numbers check'],
            correctIndex: 1,
            reason: 'Its shape and numbers pass, but that helper is not allowed the order tool.',
          },
        }),
        lesson({
          key: 'entry-2-4-4',
          title: 'The model suggests; the system decides',
          intro:
            'Propose and decide means three steps. The model proposes, the rules decide what is allowed, and the code does the work. ' +
            'Small orders go ahead by themselves. ' +
            'A big order stops and waits, and Milo gets the item, the count and the reason. ' +
            'Asking a person can be one more tool, so every yes is written down.',
          introduces: ['propose and decide'],
          uses: ['model', 'rule', 'approval'],
          example: {
            mono: true,
            text:
              'Maple Mart, before the street fair\n' +
              '  the order agent proposes: rice, boxes: 15\n' +
              '  the rules say: more than 10 boxes waits for Milo\n' +
              '  Milo reads: rice, 15 boxes, the fair doubles rice sales\n' +
              '  Milo says yes, and the code sends the order',
          },
          tryIt: {
            prompt: 'Finish the sentence: who sends the order after Milo says yes?',
            starter: 'The order is sent by ',
            rules: [
              { kind: 'contains', value: 'code', says: 'It names the code, not the model.' },
              { kind: 'minWords', value: 6, says: 'It has at least six words.' },
            ],
            expected: 'Yes. The model proposes, and the code does the work after the yes.',
          },
          exercise: {
            question: 'The order agent wants 15 boxes of rice. What happens first?',
            choices: ['The model sends it at once', 'It waits for Milo’s yes, because it is over 10 boxes', 'Nia carries the boxes in'],
            correctIndex: 1,
            reason: 'Over the limit, the order waits for a person’s approval before any code runs.',
          },
        }),
        lesson({
          key: 'entry-2-4-5',
          title: 'When the tool fails',
          intro:
            'Sometimes the supplier’s system does not answer, and nobody knows if the order went through. ' +
            'Send the model one short line about it, not pages of error. ' +
            'Count the tries, and after three, pass it to a person. ' +
            'Send every try with the same retry key, so the supplier sees a repeat and ignores it.',
          introduces: ['retry key'],
          uses: ['model', 'tool call'],
          example: {
            mono: true,
            text:
              'Maple Mart order MM-B207: shopping bags, 5 boxes\n' +
              '  try 1   no answer from the bag supplier\n' +
              '  model reads: supplier did not answer, order not known\n' +
              '  try 2   same retry key MM-B207, supplier: done\n\n' +
              'The supplier knew the key, so Nia gets 5 boxes, not 10.',
          },
          tryIt: {
            prompt: 'The first try got no answer. What does the second try send? Name the retry key.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'MM-B207', says: 'It uses the same retry key, MM-B207.' },
              { kind: 'containsAny', values: ['same', 'again'], says: 'It says it is the same order again.' },
            ],
            expected: 'The same order, with the same key. A repeat is ignored, so nothing is ordered twice.',
          },
          exercise: {
            question: 'The supplier does not answer, and the code sends each try with a new retry key. What can go wrong?',
            choices: ['Nothing, a new key is safer', 'The supplier may fill the same order twice', 'The supplier refuses every try'],
            correctIndex: 1,
            reason: 'A new key looks like a new order, so the repeat is filled instead of ignored.',
          },
        }),
        lesson({
          key: 'entry-2-4-6',
          title: 'The trace: every step, written down',
          intro:
            'A trace writes down every step: the tool asked for, what was put in, what came back, and how long it took. ' +
            'Without a trace, many problems look the same. ' +
            'The apples never came, but why? ' +
            'The trace tells the wrong tool, the wrong number, a stopped check and a supplier failure apart.',
          introduces: ['trace'],
          uses: ['tool call', 'rule'],
          example: {
            mono: true,
            text:
              'Nia: the apples never came to Maple Mart. Four possible causes:\n' +
              '  wrong tool         the agent asked for count_shelf\n' +
              '  wrong number       boxes: 0\n' +
              '  stopped by check   apple supplier not on Milo’s list\n' +
              '  supplier failed    no answer, three tries\n\n' +
              'A Maple Mart trace step\n' +
              '  10:02  send_order  apples, 6 boxes  stopped by check: supplier not on list',
          },
          tryIt: {
            prompt: 'Read the trace step above. Why did the apples not come? Type a few words.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['check', 'stopped', 'list'], says: 'It names the stopped check.' },
              { kind: 'maxWords', value: 8, says: 'It has eight words or fewer.' },
            ],
            expected: 'Stopped by a check. The supplier was not on Milo’s list.',
          },
          exercise: {
            question: 'An order fails at Maple Mart, and the trace shows the call went out with boxes: 6 and no answer came back. Where is the fault?',
            choices: [
              'The model picked the wrong tool',
              'The supplier’s system, since the call left with the right tool and number',
              'A check stopped it',
            ],
            correctIndex: 1,
            reason: 'The trace rules out the model’s choice and the checks, so the fault is the supplier’s system.',
          },
        }),
      ],
    },
    {
      key: 'entry-ch5-one-way-to-connect',
      title: 'One way to connect, and written know-how',
      lessons: [
        lesson({
          key: 'entry-2-5-1',
          title: 'Joining every helper by hand',
          intro:
            'Maple Mart now has three helpers, and each one needs the same three systems. ' +
            'Each join is written by hand, for one helper and one system. ' +
            'That hand-made joining is called glue code. ' +
            'Three helpers and three systems means nine joins, and a new system adds three more.',
          introduces: ['glue code'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Maple Mart helpers     Maple Mart systems\n' +
              '  shift helper           the shift list\n' +
              '  order agent            the supplier list\n' +
              '  staff news helper      the staff board\n\n' +
              'Every helper joined to every system by hand: 3 x 3 = 9 joins.\n' +
              'Add a flower stand system: 3 more joins.',
          },
          tryIt: {
            prompt: 'Maple Mart adds a fourth helper. Each joins all three systems by hand. How many joins now? Type the number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '12', says: 'Four helpers times three systems is twelve.' },
            ],
            expected: 'Twelve. Every new helper or system adds more glue code.',
          },
          exercise: {
            question: 'Maple Mart has three helpers and three systems joined by glue code. It adds a fourth system that all three helpers use. How many joins are there now?',
            choices: ['Ten', 'Twelve', 'Nine'],
            correctIndex: 1,
            reason: 'Each of the three helpers needs a join to the new system, so nine joins become twelve.',
          },
        }),
        lesson({
          key: 'entry-2-5-2',
          title: 'One shared way to connect',
          intro:
            'Think of a wall socket: every lamp fits, because everyone agreed on its shape. ' +
            'A connection server is a small program in front of one system, offering its tools in one shared shape. ' +
            'Each helper asks the server what it offers and reads the tool descriptions. ' +
            'It does not replace the system behind it. Build it once, and every helper can use it.',
          introduces: ['connection server'],
          uses: ['tool description', 'glue code'],
          example: {
            mono: true,
            text:
              'Before: 9 joins written by hand at Maple Mart\n\n' +
              'After: one supplier list connection server\n' +
              '  shift helper, order agent and staff news helper all ask it\n' +
              '  it lists its tools and their descriptions\n\n' +
              'Milo adds a flower stand server.\n' +
              'Every helper finds its tools, with no new glue code.',
          },
          tryIt: {
            prompt: 'Milo adds a flower stand connection server. How many new hand-made joins does each helper need? Answer in a sentence.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['none', 'no new', 'zero', '0'], says: 'It says no new joins are needed.' },
              { kind: 'minWords', value: 3, says: 'It has at least three words.' },
            ],
            expected: 'None. Each helper asks the new server what it offers.',
          },
          exercise: {
            question: 'A new shift helper is added. The staff guide already has a connection server. What must be written so the helper can use it?',
            choices: ['A new join by hand for the guide', 'Nothing new, since it asks the server what it offers', 'A new staff guide'],
            correctIndex: 1,
            reason: 'A connection server is built once, and every helper reads its tool descriptions with no new glue code.',
          },
        }),
        lesson({
          key: 'entry-2-5-3',
          title: 'Connected is not the same as allowed',
          intro:
            'A connection server lets a helper reach a system. It does not decide what the helper may do there. ' +
            'A permission says which tools each helper may use, and how far. ' +
            'Give each helper only what its job needs. ' +
            'Connect only servers you trust, because a careless server’s descriptions can hide instructions for the model.',
          introduces: ['permission'],
          uses: ['connection server', 'tool description', 'rule', 'model', 'agent'],
          example: {
            mono: true,
            text:
              'Maple Mart permissions\n' +
              '  staff news helper   post_board\n' +
              '  shift helper        read_shifts, swap_shift (waits for Milo)\n' +
              '  order agent         count_shelf, send_order (1 to 10 boxes alone)\n\n' +
              'Every helper is connected to the same servers.\n' +
              'The numbers rule still checks every order.\n\n' +
              'Whose permissions: the person the helper acts for\n' +
              '  The rule: an agent acts only with the permissions of the person it acts for.\n' +
              '  the shift helper answers Nia, so it reads only what Nia may read\n' +
              '  Nia asks for Sam’s pay; Nia may not see it, so the helper says no\n' +
              '  it never uses Milo’s wider access, or Sam’s, to answer Nia',
          },
          tryIt: {
            prompt: 'The staff news helper only writes the staff board. Which tool should its permission hold? Type the tool name.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'post_board', says: 'It gives the helper the board tool.' },
              { kind: 'maxWords', value: 1, says: 'It is one word.' },
            ],
            expected: 'Only post_board. A helper holds only what its job needs.',
          },
          exercise: {
            question: 'The staff news helper is connected to the supplier server. May it order rice?',
            choices: ['Yes, it is connected', 'No, its permission holds no order tool', 'Only on Fridays'],
            correctIndex: 1,
            reason: 'Being connected lets it reach the system, and only a permission lets it act.',
          },
        }),
        lesson({
          key: 'entry-2-5-4',
          title: 'Too many tools at once',
          intro:
            'Every tool description takes room in the context window, before the job is even read. ' +
            'With dozens loaded, the helper still works, but slower and less sharp. ' +
            'Context rot is the drop in how well a model works as its context grows longer. ' +
            'Too many tools is one cause of it. ' +
            'More choices also mean more wrong choices.',
          introduces: ['context rot'],
          uses: ['tool description', 'context window', 'connection server'],
          example: {
            mono: true,
            text:
              'Milo connects five servers to the Maple Mart order agent.\n' +
              '  45 tool descriptions load first\n\n' +
              'Nia asks: order more paper towels\n' +
              '  the agent is slow\n' +
              '  it picks count_shelf instead of send_order\n\n' +
              'Fix: load only the tools this job needs.',
          },
          tryIt: {
            prompt: 'In one sentence, say what happens to a helper with too many tools loaded.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['slow', 'wrong', 'less sharp', 'worse', 'mistake'], says: 'It names a sign of context rot.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. It still works, but slower, and it picks the wrong tool more often.',
          },
          exercise: {
            question: 'The shift helper needs 2 tools but has 40 loaded, and it picks the wrong one more often. What do you change first?',
            choices: ['Write longer tool descriptions', 'Load only the 2 tools its job needs', 'Add more tools, just in case'],
            correctIndex: 1,
            reason: 'Every extra description fills the context window and blurs the choice, so fewer tools are loaded.',
          },
        }),
        lesson({
          key: 'entry-2-5-5',
          title: 'Skills: know-how, opened when needed',
          intro:
            'A tool lets a helper reach a system, and a skill holds Maple Mart’s way of doing a job. ' +
            'At the start the helper reads only each skill’s short header: its name and one line. ' +
            'It opens the full steps only when a job matches. This is called progressive disclosure. ' +
            'A new system needs a tool, a repeated job needs a skill, and a small one-job helper may need neither.',
          introduces: ['progressive disclosure'],
          uses: ['skill', 'connection server', 'permission', 'rule'],
          example: {
            mono: true,
            text:
              'Header, read at the start\n' +
              '  damaged-delivery: use it when a box arrives broken at Maple Mart\n\n' +
              'Steps, opened only when needed\n' +
              '  1  take a photo of the box\n' +
              '  2  check it against the delivery note\n' +
              '  3  ask the supplier to swap it before asking for money back\n' +
              '  4  send Milo’s set note to the supplier\n\n' +
              'A skill   written by Nia, who knows the job, with no new software\n' +
              'A server  software Milo must run, update and keep safe\n' +
              'A hard limit still goes in a rule in the code.',
          },
          tryIt: {
            prompt: 'Write a skill header for checking flowers when they arrive: its name, then one line on when to use it.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['flower'], says: 'It names the job.' },
              { kind: 'contains', value: 'when', says: 'It says when to use it.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
              { kind: 'maxWords', value: 16, says: 'It has sixteen words or fewer.' },
            ],
            expected: 'A short header. The steps stay closed until a job needs them.',
          },
          exercise: {
            question: 'Milo wants the order agent to reach the flower stand’s system. What does he add?',
            choices: ['A skill', 'A tool, often through a connection server', 'A longer header'],
            correctIndex: 1,
            reason: 'A new system needs a tool, while a skill holds the steps and a small helper may need neither.',
          },
        }),
      ],
    },
    {
      key: 'entry-ch6-who-does-what',
      title: 'Who does what, and one door for every model call',
      lessons: [
        lesson({
          key: 'entry-2-6-1',
          title: 'Write down what each agent must not do',
          intro:
            'Milo splits the work into four agents: a coordinator, an order agent that alone orders, a stock agent that only counts, and a notice agent. ' +
            'Where a job has a gap, the model fills it with whatever seems next. ' +
            'Write four things for each agent: its job in one sentence, its must-not list, where its work comes from and goes, and its steps. ' +
            'Its fixed rules sit apart from its steps, and a fixed rule wins any clash.',
          introduces: ['must-not list'],
          uses: ['agent', 'model', 'rule', 'multi-agent'],
          example: {
            mono: true,
            text:
              'What went wrong at Maple Mart\n' +
              '  the stock agent counted 2 boxes of rice\n' +
              '  the notice agent told staff “rice is on its way”\n' +
              '  no order had been sent\n\n' +
              'The notice agent, written down\n' +
              '  job        tells staff what has changed\n' +
              '  must-not   never says an order is sent until the order agent confirms it\n' +
              '  takes from the coordinator, gives to nobody\n' +
              '  steps      1 read the change  2 write one short notice\n' +
              '  fixed rules, apart from the steps: never writes to a supplier',
          },
          tryIt: {
            prompt: 'Write one line for the stock agent’s must-not list.',
            starter: 'Never ',
            rules: [
              { kind: 'contains', value: 'never', says: 'It says what the agent must not do.' },
              { kind: 'containsAny', values: ['order', 'send', 'supplier'], says: 'It keeps the stock agent away from ordering.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'Yes. The stock agent counts, and its must-not list keeps it from ordering.',
          },
          exercise: {
            question: 'A step says “tell staff quickly”, and a fixed rule says “wait for the order agent”. Which wins?',
            choices: ['The step, because it is quicker', 'The fixed rule wins any clash', 'Whichever the model likes'],
            correctIndex: 1,
            reason: 'Fixed rules are kept apart from the steps because a fixed rule wins any clash.',
          },
        }),
        lesson({
          key: 'entry-2-6-2',
          title: 'One map over all the agents',
          intro:
            'Above the agents sits a system map. It names each agent, what each one owns and how work moves between them. ' +
            'It also holds rules for everyone, such as who alone may order. ' +
            'Keep it as plain writing, and check every change to it like code. ' +
            'Split agents by how the work moves, not by people’s job titles.',
          introduces: ['system map'],
          uses: ['agent', 'must-not list', 'permission', 'rule'],
          example: {
            mono: true,
            text:
              'System map for Maple Mart\n' +
              '  coordinator    gives out work, gets every failure back\n' +
              '  stock agent    counts the shelves, and only counts\n' +
              '  order agent    the only agent that may call send_order\n' +
              '  notice agent   the only agent that writes to staff\n\n' +
              'For everyone: a failure goes to the coordinator, never to staff.\n' +
              'The permissions match the map: only the order agent holds send_order.',
          },
          tryIt: {
            prompt: 'Write one line of the system map that holds for every agent at Maple Mart.',
            starter: 'For everyone: ',
            rules: [
              { kind: 'containsAny', values: ['only', 'never', 'always'], says: 'It is a firm line, not a wish.' },
              { kind: 'minWords', value: 6, says: 'It has at least six words.' },
            ],
            expected: 'Yes. A line for everyone is kept on the map, and the permissions enforce it.',
          },
          exercise: {
            question: 'The system map says only the order agent orders, but the stock agent still has send_order. A note asks it to order. What happens?',
            choices: ['It can order, because the map alone does not stop it', 'It cannot, because the map forbids it', 'The map deletes the tool'],
            correctIndex: 0,
            reason: 'The map says who may, and only taking the tool away from its permission makes it hold.',
          },
        }),
        lesson({
          key: 'entry-2-6-3',
          title: 'Passing work with set fields',
          intro:
            'A handoff is one agent passing work to the next. ' +
            'Pass it with set fields, not a loose note, so a missing field is caught at once and never guessed. ' +
            'Shared facts need one owner. ' +
            'Only the stock agent writes the shelf count, so two agents never write over each other.',
          introduces: ['handoff'],
          uses: ['agent', 'multi-agent'],
          example: {
            mono: true,
            text:
              'Handoff at Maple Mart: from the stock agent to the order agent\n' +
              '  item        rice\n' +
              '  boxes       4\n' +
              '  why         shelf count is 2\n' +
              '  needed by   Thursday\n\n' +
              'A handoff with no “needed by” is sent back, not guessed.\n' +
              'The shelf count has one writer: the stock agent.',
          },
          tryIt: {
            prompt: 'Write the handoff for 3 boxes of paper towels needed by Friday, with set fields.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'item', says: 'It has an item field.' },
              { kind: 'contains', value: '3', says: 'It says how many boxes.' },
              { kind: 'contains', value: 'needed by', says: 'It has a needed by field.' },
            ],
            expected: 'Set fields. Anything missing is caught at the handoff.',
          },
          exercise: {
            question: 'The order agent gets a handoff with no count. What should happen?',
            choices: ['It guesses 10 boxes', 'It sends the handoff back for the missing field', 'It orders nothing and tells nobody'],
            correctIndex: 1,
            reason: 'A missing field is sent back at the handoff, never guessed.',
          },
        }),
        lesson({
          key: 'entry-2-6-4',
          title: 'One door for every model call',
          intro:
            'Every judgment an agent makes is a call to a model, and at Maple Mart they add up. ' +
            'A check written in code decides without one. ' +
            'An AI gateway is one shared door that every call goes through. ' +
            'It checks who is asking and the budget left, picks the model, keeps a receipt, and can switch provider or hide a card number. ' +
            'Because every call goes through it, the gateway is a single point of failure: if it stops, every helper stops.',
          introduces: ['AI gateway'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, before\n' +
              '  every helper calls a model by itself\n' +
              '  nobody knows which helper used what\n\n' +
              'After: one AI gateway\n' +
              '  who is asking       the order agent\n' +
              '  budget left         yes\n' +
              '  hide                a card number becomes ****\n' +
              '  model               a general model, or another if one is down\n' +
              '  receipt kept        helper, model, time taken\n\n' +
              'Never put these in a request\n' +
              '  personal data   a shopper’s name, phone number or where she lives\n' +
              '  pay details     a card number, a bank account, what a worker is paid\n' +
              '  health notes    a sick note, an allergy, a doctor’s letter\n' +
              '  instead         use a reference, like shopper 2210, or leave it out\n' +
              '  the gateway’s hiding is a second guard, not the first',
          },
          tryIt: {
            prompt: 'The order agent needs a model. Where does it send its request first? Answer in a sentence.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['gateway', 'door'], says: 'It names the one door.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'To the AI gateway, which checks it and then calls a model.',
          },
          exercise: {
            question: 'The AI gateway stops for ten minutes at lunch. What happens to the order agent and the notice agent?',
            choices: ['Only the order agent waits', 'Both wait, because the gateway is a single point of failure', 'Neither, each finds its own way to a model'],
            correctIndex: 1,
            reason: 'Every call goes through the one door, so when it stops every helper stops, and Milo keeps it running with care.',
          },
        }),
        lesson({
          key: 'entry-2-6-5',
          title: 'Counting what each call spends',
          intro:
            'Requests come in very different sizes, so counting them is not enough. ' +
            'You met tokens with the budget in the Simple level: the small pieces of words a model reads and writes. ' +
            'The AI gateway counts tokens for each helper, against its budget. ' +
            'A helper that runs past its budget is stopped, and Milo is told which one.',
          introduces: ['token'],
          uses: ['model', 'AI gateway', 'tool call', 'connection server', 'trace'],
          example: {
            mono: true,
            text:
              'One Maple Mart day, counted by the AI gateway\n' +
              '  shift helper    200 short questions    20,000 tokens\n' +
              '  news helper     2 long summaries       90,000 tokens\n\n' +
              'The news helper’s budget is 100,000 tokens a day.\n' +
              'At the limit, it is stopped and Milo gets a note naming it.\n' +
              'Fix: summarize only the new messages.',
          },
          tryIt: {
            prompt: 'Which helper spent more tokens: the shift helper or the news helper? Type the name.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'news', says: 'It names the news helper.' },
              { kind: 'maxWords', value: 3, says: 'It has three words or fewer.' },
            ],
            expected: 'The news helper. Two long requests spent more than two hundred short ones.',
          },
          exercise: {
            question: 'The news helper is stopped at noon for its budget, day after day. What is the best fix?',
            choices: [
              'Raise its budget every morning',
              'Summarize only the new messages, so each request spends fewer tokens',
              'Hand the summaries to the shift helper',
            ],
            correctIndex: 1,
            reason: 'Smaller requests keep it inside its budget, while the other two only move or hide the spend.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'entry-medium-project',
    title: 'Set up Maple Mart’s order agent, from the tool to the one door',
    checklist: [
      'Wrote one tool description with a name, what it does and when, and what goes in it',
      'Wrote the three checks that run before an order, with Maple Mart’s limits',
      'Said which orders wait for Milo’s yes, and why',
      'Wrote what happens when the supplier does not answer, with a retry key',
      'Wrote one trace step for a stopped order',
      'Said which system needs a tool through a connection server, which job needs a skill, and which small job needs neither',
      'Wrote the job, the must-not list and the fixed rules apart from the steps for two agents',
      'Wrote the system map line that says only the order agent may order',
      'Named what the AI gateway checks and keeps for one request',
      'Listed the five places to look when an order fails',
    ],
    /** The chapter of this level each step uses, counted from 0: a step opens once that chapter's lessons are done. */
    stepChapters: [0, 0, 0, 0, 0, 1, 2, 2, 2, 2],
  },
}

/** For each try-it: one input its rules accept and one they refuse. */
export const ENTRY_MEDIUM_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'entry-2-4-1': { right: 'send_order(item: shopping bags, boxes: 5, supplier: bag supplier)', wrong: 'I got the bags for you.' },
  'entry-2-4-2': { right: 'does: orders supplies from a supplier; use it when a box count is low', wrong: 'does: orders' },
  'entry-2-4-3': { right: 'numbers', wrong: 'shape' },
  'entry-2-4-4': { right: 'The order is sent by the code around the model.', wrong: 'The order is sent by the model.' },
  'entry-2-4-5': { right: 'The same order again, with the same key MM-B207.', wrong: 'A new order, MM-B208.' },
  'entry-2-4-6': { right: 'Stopped by a check', wrong: 'The supplier forgot' },
  'entry-2-5-1': { right: '12', wrong: '7' },
  'entry-2-5-2': { right: 'None, each helper asks the new server.', wrong: 'Each helper needs three new joins.' },
  'entry-2-5-3': { right: 'post_board', wrong: 'post_board, send_order' },
  'entry-2-5-4': { right: 'It gets slow and picks the wrong tool.', wrong: 'Nothing changes at all.' },
  'entry-2-5-5': { right: 'flower-check: use it when flowers arrive at the shop', wrong: 'flowers' },
  'entry-2-6-1': { right: 'Never sends an order to a supplier.', wrong: 'Counts the rice shelf.' },
  'entry-2-6-2': { right: 'For everyone: only the order agent may order.', wrong: 'For everyone: be nice.' },
  'entry-2-6-3': { right: 'item: paper towels, boxes: 3, needed by: Friday', wrong: 'Please get some towels soon.' },
  'entry-2-6-4': { right: 'It sends it to the AI gateway first.', wrong: 'Straight to the model.' },
  'entry-2-6-5': { right: 'news helper', wrong: 'shift helper' },
}
