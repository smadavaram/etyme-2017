import type { Lesson, Level } from './types'

/**
 * Non-IT, level 2: Medium (chapters 4 to 6). The same ideas as the other
 * tracks' second level, from one agent to a system, pitched for a working
 * person whose job is not in IT. Every example is our own: Grace, who has
 * run the fresh produce section at Maple Mart for twelve years, and Milo,
 * who owns it. Her examples are lettuce, potatoes, herbs, onions, berries
 * and shelf labels, never the IT track's milk, eggs or bread, and never the
 * Entry Level track's shopping bags, paper towels, rice, apples or flowers.
 *
 * Maple Mart's facts hold across every track: the order agent alone places
 * orders, the stock agent only counts, and spending money waits for Milo's
 * yes above a set size.
 *
 * Agent, skill and agentic were built in the Simple level; this level uses
 * them and builds one new term a lesson. The shared way to connect tools is
 * called a connection server here and is never named by its standard.
 */

/** Terms the Simple level builds and this level uses. The assembled track's term check holds the two together. */
export const NON_IT_MEDIUM_BUILDS_ON: readonly string[] = ['agent', 'model', 'prompt', 'approval', 'skill', 'reply', 'record', 'context window', 'multi-agent']

/** The order this level builds its own terms in: one new idea a lesson. */
export const NON_IT_MEDIUM_GLOSSARY: readonly string[] = [
  'tool call', 'tool description', 'rule', 'propose and decide', 'retry key', 'trace',
  'glue code', 'connection server', 'permission', 'context rot', 'progressive disclosure',
  'must-not list', 'system map', 'handoff', 'AI gateway', 'token',
]

/** A lesson with no video yet: its slot reads Video coming. */
const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

export const NON_IT_MEDIUM: Level = {
  key: 'medium',
  title: 'Medium',
  chapters: [
    {
      key: 'nonit-ch4-how-an-agent-does-a-task',
      title: 'In your own work: how an agent does a task',
      lessons: [
        lesson({
          key: 'nonit-2-4-1',
          title: 'The agent asks, and a program does it',
          intro:
            'Grace sees only one crate of lettuce left, and tells Milo’s order agent. ' +
            'The model inside the agent cannot reach the produce supplier by itself. ' +
            'It writes a short request instead: which tool to use, and what to put in it. ' +
            'That request is a tool call. A program reads it and does the work.',
          introduces: ['tool call'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, Tuesday, 6 in the morning\n' +
              '  Grace: one crate of lettuce left on the floor.\n\n' +
              'What the model inside the order agent writes\n' +
              '  order_produce(item: lettuce, crates: 4, supplier: green farm)\n\n' +
              'A program sends the order to the supplier.\n' +
              'The model wrote the request, and nothing more.',
          },
          tryIt: {
            prompt: 'The order agent wants 4 crates of lettuce. Write the tool call: the name order_produce and what goes in it.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'order_produce', says: 'It names the tool.' },
              { kind: 'contains', value: '4', says: 'It says how many crates.' },
              { kind: 'contains', value: 'lettuce', says: 'It says which item.' },
            ],
            expected: 'A tool call names one tool and what goes in it. A program carries it out.',
          },
          exercise: {
            question: 'Who actually sends Grace’s lettuce order to the supplier?',
            choices: ['The model, by itself', 'A program that reads the tool call', 'Grace, by phone'],
            correctIndex: 1,
            reason: 'The model only writes the request, and a program does the work.',
          },
        }),
        lesson({
          key: 'nonit-2-4-2',
          title: 'The tool description: the label the model reads',
          intro:
            'The model never sees how a tool is built. It reads only a short tool description, like a label on a shelf. ' +
            'A tool description has three parts: a name, what the tool does and when to use it, and what to put in it. ' +
            'A vague label leads to the wrong tool. A few clear tools work better than many that look alike.',
          introduces: ['tool description'],
          uses: ['model', 'tool call'],
          example: {
            mono: true,
            text:
              'A label nobody can choose by\n' +
              '  name: produce_stuff\n' +
              '  does: does produce things\n\n' +
              'A clear label, in Grace’s section at Maple Mart\n' +
              '  name: order_produce\n' +
              '  does: orders fresh produce from a supplier on Milo’s list\n' +
              '  use it when: a crate count on the floor is low\n' +
              '  put in: item, crates (1 to 20), supplier',
          },
          tryIt: {
            prompt: 'Write the “does” line for order_produce. Say what it does and when to use it.',
            starter: 'does: ',
            rules: [
              { kind: 'containsAny', values: ['order', 'produce'], says: 'It says what the tool does.' },
              { kind: 'contains', value: 'when', says: 'It says when to use it.' },
              { kind: 'minWords', value: 7, says: 'It is long enough to choose by.' },
            ],
            expected: 'A clear line. The model picks a tool from words like these.',
          },
          exercise: {
            question: 'Milo’s agent keeps choosing the wrong tool. What should Grace check first?',
            choices: ['Whether the model needs a rest', 'Whether the tool descriptions are vague or look alike', 'Whether the shop is too busy'],
            correctIndex: 1,
            reason: 'The model chooses only from the descriptions, so vague ones lead to wrong picks.',
          },
        }),
        lesson({
          key: 'nonit-2-4-3',
          title: 'Three checks before anything happens',
          intro:
            'Before a tool call runs, the program around the model checks it three times. ' +
            'Is it the right shape, is this agent allowed this tool, and are the numbers sensible? ' +
            'Each check is a rule, written into the program, not into the prompt. ' +
            'A tool call that fails any rule does not run.',
          introduces: ['rule'],
          uses: ['tool call', 'model', 'agent', 'prompt'],
          example: {
            mono: true,
            text:
              'The order agent writes\n' +
              '  order_produce(item: potatoes, crates: 400, supplier: green farm)\n\n' +
              '  shape      item, crates and supplier are all there   pass\n' +
              '  allowed    this is the order agent’s own tool      pass\n' +
              '  numbers    Maple Mart buys 1 to 20      stop\n\n' +
              'Nothing goes to the farm. Grace sees why.',
          },
          tryIt: {
            prompt: 'An order for 400 crates of potatoes is stopped. Which of the three checks stopped it? Type one word.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['numbers', 'number', 'sensible'], says: 'It names the numbers check.' },
              { kind: 'maxWords', value: 2, says: 'It is one word.' },
            ],
            expected: 'The numbers check. 400 crates is far past Maple Mart’s limit of 20.',
          },
          exercise: {
            question: 'Where are Maple Mart’s three checks kept?',
            choices: ['In the prompt, as a polite request', 'In the program around the model, as rules', 'In Grace’s head'],
            correctIndex: 1,
            reason: 'A prompt only asks, while a rule in the program stops a bad tool call every time.',
          },
        }),
        lesson({
          key: 'nonit-2-4-4',
          title: 'The model suggests; the system decides',
          intro:
            'Propose and decide means three steps. The model proposes, the rules decide what is allowed, and the program does the work. ' +
            'Small orders go ahead by themselves. ' +
            'A big order stops and waits, and Milo gets the item, the count and the reason. ' +
            'Asking a person can be one more tool, so every yes is written down.',
          introduces: ['propose and decide'],
          uses: ['model', 'rule', 'approval'],
          example: {
            mono: true,
            text:
              'Maple Mart, before the town market day\n' +
              '  the order agent proposes: strawberries, crates: 14\n' +
              '  the rules say: more than 10 crates waits for Milo\n' +
              '  Milo reads: strawberries, 14 crates, market day sold out last year\n' +
              '  Milo says yes, and the program sends the order',
          },
          tryIt: {
            prompt: 'Finish the sentence: who sends the strawberry order after Milo says yes?',
            starter: 'The order is sent by ',
            rules: [
              { kind: 'contains', value: 'program', says: 'It names the program, not the model.' },
              { kind: 'minWords', value: 6, says: 'It is a whole sentence.' },
            ],
            expected: 'Yes. The model proposes, and the program does the work after the yes.',
          },
          exercise: {
            question: 'The order agent wants 14 crates of strawberries. What happens first?',
            choices: ['The model sends it at once', 'It waits for Milo’s yes, because it is over 10 crates', 'Grace drives to the farm'],
            correctIndex: 1,
            reason: 'Over the limit, spending money waits for Milo’s approval before the program acts.',
          },
        }),
        lesson({
          key: 'nonit-2-4-5',
          title: 'When the tool fails',
          intro:
            'Sometimes the farm’s system does not answer, and nobody knows if the order arrived. ' +
            'Send the model one short line about it, not pages of error. ' +
            'Count the tries, and after three, pass it to a person. ' +
            'Send every try with the same retry key, so the farm sees a repeat and ignores it.',
          introduces: ['retry key'],
          uses: ['model', 'tool call'],
          example: {
            mono: true,
            text:
              'Maple Mart order MM-P318: fresh herbs, 3 crates\n' +
              '  try 1   no answer from the herb grower\n' +
              '  model reads: grower did not answer, order not known\n' +
              '  try 2   same retry key MM-P318, grower: done\n\n' +
              'The grower knew the key, so Grace gets 3 crates, not 6.',
          },
          tryIt: {
            prompt: 'The first try got no answer. What does the second try send? Name the retry key.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'MM-P318', says: 'It uses the same retry key, MM-P318.' },
              { kind: 'containsAny', values: ['same', 'again'], says: 'It says it is the same order again.' },
            ],
            expected: 'The same order, with the same key. A repeat is ignored, so nothing is bought twice.',
          },
          exercise: {
            question: 'Why does every try carry the same retry key?',
            choices: ['So each try looks like a new order', 'So the grower sees a repeat and never fills it twice', 'So the model writes less'],
            correctIndex: 1,
            reason: 'The first try may have worked, and the same key stops a second order.',
          },
        }),
        lesson({
          key: 'nonit-2-4-6',
          title: 'The trace: every step, written down',
          intro:
            'A trace writes down every step: the tool asked for, what was put in, what came back, and how long it took. ' +
            'Without a trace, many problems look the same. ' +
            'The onions never came, but why? ' +
            'The trace tells the wrong tool, the wrong number, a stopped check and a supplier failure apart.',
          introduces: ['trace'],
          uses: ['tool call', 'rule'],
          example: {
            mono: true,
            text:
              'Grace: the onions never came to Maple Mart. Four possible causes:\n' +
              '  wrong tool         the agent asked for count_crates\n' +
              '  wrong number       crates: 0\n' +
              '  stopped by check   onion grower not on Milo’s list\n' +
              '  supplier failed    the grower never answered, three tries\n\n' +
              'One line of the trace for Grace’s section\n' +
              '  05:40  order_produce  onions, 5 crates  supplier failed: no answer, three tries',
          },
          tryIt: {
            prompt: 'Read the trace step above. Why did the onions not come? Type a few words.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['supplier', 'grower', 'no answer', 'failed'], says: 'It names the supplier failure.' },
              { kind: 'maxWords', value: 8, says: 'It is a few words.' },
            ],
            expected: 'The supplier failed. The grower did not answer after three tries.',
          },
          exercise: {
            question: 'What does a trace let Grace and Milo do?',
            choices: ['Order faster', 'Tell apart why something went wrong', 'Skip the checks'],
            correctIndex: 1,
            reason: 'A trace keeps every step, so four look-alike problems can be told apart.',
          },
        }),
      ],
    },
    {
      key: 'nonit-ch5-one-way-to-connect',
      title: 'One way to connect, and the know-how of the job',
      lessons: [
        lesson({
          key: 'nonit-2-5-1',
          title: 'Joining every helper by hand',
          intro:
            'Maple Mart now has two helpers, and each one needs the same four systems. ' +
            'Each join is written by hand, for one helper and one system. ' +
            'That hand-made joining is called glue code. ' +
            'Two helpers and four systems means eight joins, and every new helper adds four more.',
          introduces: ['glue code'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Helpers at Maple Mart   Systems they each need\n' +
              '  order agent            the produce supplier list\n' +
              '  schedule helper        the staff schedule\n' +
              '                         the shelf labels\n' +
              '                         the delivery log\n\n' +
              'Every helper joined to every system by hand: 2 x 4 = 8 joins.',
          },
          tryIt: {
            prompt: 'Maple Mart adds a third helper. Each joins all four systems by hand. How many joins now? Type the number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '12', says: 'Three helpers times four systems is twelve.' },
            ],
            expected: 'Twelve. Every new helper or system adds more glue code.',
          },
          exercise: {
            question: 'Milo keeps adding helpers. Why does glue code start to hurt?',
            choices: ['It is too short to read', 'Every new helper or system needs new joins by hand', 'It only works in summer'],
            correctIndex: 1,
            reason: 'Each helper and each system is joined one by one, so the joins keep multiplying.',
          },
        }),
        lesson({
          key: 'nonit-2-5-2',
          title: 'One shared way to connect',
          intro:
            'Think of a standard pallet: every forklift can lift it, because everyone agreed on its size. ' +
            'A connection server is a small program in front of one system, offering its tools in one shared shape. ' +
            'Each helper asks the server what it offers and reads the tool descriptions. ' +
            'It does not replace the system behind it. Build it once, and every helper can use it.',
          introduces: ['connection server'],
          uses: ['tool description', 'glue code'],
          example: {
            mono: true,
            text:
              'Before: 8 joins written by hand at Maple Mart\n\n' +
              'After: one connection server for the produce supplier list\n' +
              '  the order agent and the schedule helper both ask it\n' +
              '  it shows what it offers, each tool with its description\n\n' +
              'Milo adds a server for the delivery log.\n' +
              'Both helpers see the new tools at once, and nobody writes glue code.',
          },
          tryIt: {
            prompt: 'Milo adds a connection server for the delivery log. How many new hand-made joins does each helper need? Answer in a sentence.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['none', 'no new', 'zero', '0'], says: 'It says no new joins are needed.' },
              { kind: 'minWords', value: 3, says: 'It is a sentence.' },
            ],
            expected: 'None. Each helper asks the new server what it offers.',
          },
          exercise: {
            question: 'What does a connection server do at Maple Mart?',
            choices: ['Replaces the delivery log', 'Offers one system’s tools in one shared shape to every helper', 'Writes the helpers’ prompts'],
            correctIndex: 1,
            reason: 'It sits in front of one system and offers its tools in a shape every helper reads.',
          },
        }),
        lesson({
          key: 'nonit-2-5-3',
          title: 'Connected is not the same as allowed',
          intro:
            'A connection server lets a helper reach a system. It does not decide what the helper may do there. ' +
            'A permission says which tools each helper may use, and how far. ' +
            'Give each helper only what its job needs, like keys to only the rooms you work in. ' +
            'Connect only servers you trust, because a careless server’s descriptions can hide instructions for the model.',
          introduces: ['permission'],
          uses: ['connection server', 'tool description', 'rule', 'model'],
          example: {
            mono: true,
            text:
              'Who may use which tool at Maple Mart\n' +
              '  label agent       print_label\n' +
              '  schedule helper   read_schedule, swap_hours (waits for Milo)\n' +
              '  order agent       count_crates, order_produce (1 to 10 crates alone)\n\n' +
              'All three reach the same connection servers.\n' +
              'The numbers rule still checks each crate count before it goes out.',
          },
          tryIt: {
            prompt: 'The label agent only prints shelf labels. Which tool should its permission hold? Type the tool name.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'print_label', says: 'It gives the agent the label tool.' },
              { kind: 'maxWords', value: 1, says: 'It holds that one tool and nothing more.' },
            ],
            expected: 'Only print_label. A helper holds only what its job needs.',
          },
          exercise: {
            question: 'The label agent is connected to the supplier server. May it buy potatoes?',
            choices: ['Yes, it is connected', 'No, its permission holds no order tool', 'Only on market day'],
            correctIndex: 1,
            reason: 'Being connected lets it reach the system, and only a permission lets it act.',
          },
        }),
        lesson({
          key: 'nonit-2-5-4',
          title: 'Too many tools at once',
          intro:
            'Every tool description takes room in the context window, before the job is even read. ' +
            'With dozens loaded, the helper still works, but slower and less sharp. ' +
            'That slow decline is called context rot. ' +
            'More choices also mean more wrong choices, like a cluttered back room.',
          introduces: ['context rot'],
          uses: ['tool description', 'context window', 'connection server'],
          example: {
            mono: true,
            text:
              'Milo connects six servers to the Maple Mart order agent.\n' +
              '  50 tool descriptions load first\n\n' +
              'Grace asks: we need more potatoes\n' +
              '  the answer takes a long time\n' +
              '  it picks print_label instead of order_produce\n\n' +
              'Fix: give the order agent only the produce tools.',
          },
          tryIt: {
            prompt: 'In one sentence, say what happens to a helper with too many tools loaded.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['slow', 'wrong', 'less sharp', 'worse', 'mistake'], says: 'It names a sign of context rot.' },
              { kind: 'minWords', value: 5, says: 'It is a whole sentence.' },
            ],
            expected: 'Yes. It still works, but slower, and it picks the wrong tool more often.',
          },
          exercise: {
            question: 'What is the best fix for context rot at Maple Mart?',
            choices: ['Load every tool, just in case', 'Load only the tools this job needs', 'Write longer descriptions'],
            correctIndex: 1,
            reason: 'Fewer tools leave room for the job and leave fewer wrong choices.',
          },
        }),
        lesson({
          key: 'nonit-2-5-5',
          title: 'Skills: know-how, opened when needed',
          intro:
            'A tool lets a helper reach a system, and a skill holds Grace’s way of doing a job. ' +
            'At the start the helper reads only each skill’s short header: its name and one line. ' +
            'It opens the full steps only when a job matches. This is called progressive disclosure. ' +
            'A new system needs a tool, a repeated job needs a skill, and a small one-job helper may need neither.',
          introduces: ['progressive disclosure'],
          uses: ['skill', 'connection server', 'permission', 'rule'],
          example: {
            mono: true,
            text:
              'The header, read when the helper starts\n' +
              '  warm-delivery: use it when a chilled delivery reaches Maple Mart warm\n\n' +
              'The steps, opened only when a warm delivery comes\n' +
              '  1  check the temperature on the label\n' +
              '  2  set the crates aside, away from the floor\n' +
              '  3  ask the grower to replace them before asking for money back\n' +
              '  4  send Milo’s set note to the grower\n\n' +
              'A skill   written by Grace, who knows the job, with no new software\n' +
              'A server  a program Milo has to run, keep up to date and protect\n' +
              'A hard limit still goes in a rule in the program.',
          },
          tryIt: {
            prompt: 'Write a skill header for checking berries when they arrive: its name, then one line on when to use it.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['berr'], says: 'It names the job.' },
              { kind: 'contains', value: 'when', says: 'It says when to use it.' },
              { kind: 'minWords', value: 4, says: 'It has a name and a line.' },
              { kind: 'maxWords', value: 16, says: 'It is short, because every header is read at the start.' },
            ],
            expected: 'A short header. The steps stay closed until a job needs them.',
          },
          exercise: {
            question: 'Milo wants the order agent to reach the delivery log. What does he add?',
            choices: ['A skill', 'A tool, often through a connection server', 'A longer header'],
            correctIndex: 1,
            reason: 'A new system needs a tool, while a skill holds the steps and a small helper may need neither.',
          },
        }),
      ],
    },
    {
      key: 'nonit-ch6-who-does-what',
      title: 'Who does what, and one door for every model call',
      lessons: [
        lesson({
          key: 'nonit-2-6-1',
          title: 'Write down what each agent must not do',
          intro:
            'Milo splits the work into four agents: a coordinator, an order agent that alone orders, a stock agent that only counts, and a label agent. ' +
            'Where a job has a gap, the model fills it with whatever seems next. ' +
            'Write four things for each agent: its job in one sentence, its must-not list, where its work comes from and goes, and its steps. ' +
            'Its fixed rules sit apart from its steps, and a fixed rule wins any clash.',
          introduces: ['must-not list'],
          uses: ['agent', 'model', 'rule', 'multi-agent'],
          example: {
            mono: true,
            text:
              'A Thursday mix-up at Maple Mart\n' +
              '  the stock agent counted 1 crate of lettuce\n' +
              '  the label agent printed “more lettuce tomorrow”\n' +
              '  nothing had been sent to the farm\n\n' +
              'The label agent, written down\n' +
              '  job        prints shelf labels for the floor\n' +
              '  must-not   never prints “more coming” until the order agent confirms it\n' +
              '  takes work from the coordinator, passes it to nobody\n' +
              '  steps      1 read the change  2 print one label\n' +
              '  fixed rules, kept apart: never contacts a grower or a farm',
          },
          tryIt: {
            prompt: 'Write one line for the stock agent’s must-not list.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'never', says: 'It says what the agent must not do.' },
              { kind: 'containsAny', values: ['order', 'send', 'supplier', 'buy'], says: 'It keeps the stock agent away from buying.' },
              { kind: 'minWords', value: 4, says: 'It is a whole line.' },
            ],
            expected: 'Yes. The stock agent counts, and its must-not list keeps it from buying.',
          },
          exercise: {
            question: 'A step says “print the label quickly”, and a fixed rule says “wait for the order agent”. Which wins?',
            choices: ['The step, because it is quicker', 'The fixed rule wins any clash', 'Whichever the model likes'],
            correctIndex: 1,
            reason: 'Fixed rules are kept apart from the steps because a fixed rule wins any clash.',
          },
        }),
        lesson({
          key: 'nonit-2-6-2',
          title: 'One map over all the agents',
          intro:
            'Above the agents sits a system map. It names each agent, what each one owns and how work moves between them. ' +
            'It also holds rules for everyone, such as only the order agent may order. ' +
            'Keep it as plain writing, and check every change to it with care. ' +
            'Split agents by how the work moves, not by people’s job titles.',
          introduces: ['system map'],
          uses: ['agent', 'must-not list', 'permission', 'rule'],
          example: {
            mono: true,
            text:
              'The Maple Mart system map, one page\n' +
              '  coordinator    hands out each task, and every failure comes back to it\n' +
              '  stock agent    counts the crates, and only counts\n' +
              '  order agent    the only agent that may call order_produce\n' +
              '  label agent    the only agent that prints labels\n\n' +
              'For everyone: a failure goes to the coordinator, never to the floor.\n' +
              'The permissions match the map: only the order agent holds order_produce.',
          },
          tryIt: {
            prompt: 'Write one line of the system map that holds for every agent at Maple Mart.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['only', 'never', 'always'], says: 'It is a firm line, not a wish.' },
              { kind: 'minWords', value: 6, says: 'It is a whole line.' },
            ],
            expected: 'Yes. A line for everyone is kept on the map, and the permissions enforce it.',
          },
          exercise: {
            question: 'Who at Maple Mart may send an order to a grower?',
            choices: ['The stock agent', 'Only the order agent', 'Any agent that is connected'],
            correctIndex: 1,
            reason: 'The system map names the order agent as the only one that may order.',
          },
        }),
        lesson({
          key: 'nonit-2-6-3',
          title: 'Passing work with set fields',
          intro:
            'A handoff is one agent passing work to the next, like a note at the end of a shift. ' +
            'Pass it with set fields, not a loose note, so a missing field is caught at once and never guessed. ' +
            'Shared facts need one owner. ' +
            'Only the stock agent writes the crate count, so two agents never write over each other.',
          introduces: ['handoff'],
          uses: ['agent', 'multi-agent'],
          example: {
            mono: true,
            text:
              'A potato handoff at Maple Mart, from the stock agent to the order agent\n' +
              '  item        potatoes\n' +
              '  crates      6\n' +
              '  why         crate count is 1\n' +
              '  needed by   Wednesday\n\n' +
              'If “needed by” is empty, the handoff goes back to the stock agent.\n' +
              'The crate count has one writer: the stock agent.',
          },
          tryIt: {
            prompt: 'Write the handoff for 2 crates of berries needed by Saturday, with set fields.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'item', says: 'It has an item field.' },
              { kind: 'contains', value: '2', says: 'It says how many crates.' },
              { kind: 'contains', value: 'needed by', says: 'It has a needed by field.' },
            ],
            expected: 'Set fields. Anything missing is caught at the handoff.',
          },
          exercise: {
            question: 'The order agent gets a handoff with no crate count. What should happen?',
            choices: ['It guesses 10 crates', 'It sends the handoff back for the missing field', 'It buys nothing and tells nobody'],
            correctIndex: 1,
            reason: 'A missing field is sent back at the handoff, never guessed.',
          },
        }),
        lesson({
          key: 'nonit-2-6-4',
          title: 'One door for every model call',
          intro:
            'Every agent decision is a call to a model, and at Maple Mart they add up. ' +
            'An AI gateway is one shared door that every call goes through. ' +
            'It checks who is asking and how much budget is left, picks the model, and keeps a receipt. ' +
            'It can switch to another model provider when one is down, and hide a phone number first.',
          introduces: ['AI gateway'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, last spring\n' +
              '  every agent calls a model by itself\n' +
              '  nobody knows which agent used what\n\n' +
              'Now: every call goes through one AI gateway\n' +
              '  who is asking       the schedule helper\n' +
              '  budget left today   enough\n' +
              '  hide                a staff phone number becomes ****\n' +
              '  model               the usual one, or a spare if it is down\n' +
              '  receipt kept        which helper, which model, how long',
          },
          tryIt: {
            prompt: 'The schedule helper needs a model. Where does it send its request first? Answer in a sentence.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['gateway', 'door'], says: 'It names the one door.' },
              { kind: 'minWords', value: 4, says: 'It is a sentence.' },
            ],
            expected: 'To the AI gateway, which checks it and then calls a model.',
          },
          exercise: {
            question: 'Every call at Maple Mart goes through one AI gateway. What must Milo look after?',
            choices: ['Nothing, it never stops', 'Keeping the gateway running, since every helper needs it', 'Giving each helper its own door again'],
            correctIndex: 1,
            reason: 'One shared door means every helper waits when it stops, so it is run with care.',
          },
        }),
        lesson({
          key: 'nonit-2-6-5',
          title: 'Counting what each call spends',
          intro:
            'Some requests are short and some are very long, so counting requests tells Milo little. ' +
            'A model reads and writes in small pieces of words, and each piece is a token. ' +
            'The AI gateway counts tokens for each helper, against its budget. ' +
            'A helper that runs past its budget is stopped, and Milo is told which one.',
          introduces: ['token'],
          uses: ['model', 'AI gateway', 'tool call', 'connection server', 'trace'],
          example: {
            mono: true,
            text:
              'Wednesday at Maple Mart, as the AI gateway counted it\n' +
              '  schedule helper   150 short questions     15,000 tokens\n' +
              '  label agent       3 long label batches    80,000 tokens\n\n' +
              'The label agent’s budget is 90,000 tokens a day.\n' +
              'When it reaches the limit, it stops, and Milo’s note names the label agent.\n' +
              'Fix: print only the labels that changed.',
          },
          tryIt: {
            prompt: 'Which spent more tokens: the schedule helper or the label agent? Type the name.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'label', says: 'It names the label agent.' },
              { kind: 'maxWords', value: 3, says: 'It is the name only.' },
            ],
            expected: 'The label agent. Three long requests spent more than 150 short ones.',
          },
          exercise: {
            question: 'Grace’s onion order fails. Where should she and Milo look?',
            choices: [
              'Only at the model',
              'At the model’s choice, the checks, the connection server, the supplier’s system and the AI gateway',
              'Nowhere, they order again',
            ],
            correctIndex: 1,
            reason: 'A failed tool call can start in any of those five places, and the trace shows which.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'nonit-medium-project',
    title: 'Set up Maple Mart’s produce orders, from the tool to the one door',
    checklist: [
      'Wrote one tool description with a name, what it does and when, and what goes in it',
      'Wrote the three checks that run before a produce order, with Maple Mart’s limits',
      'Said which orders wait for Milo’s yes, and why',
      'Wrote what happens when the grower does not answer, with a retry key',
      'Wrote one trace step for an order that never came',
      'Said which system needs a tool through a connection server, which job needs a skill, and which small job needs neither',
      'Wrote the job, the must-not list and the fixed rules apart from the steps for two agents',
      'Wrote the system map line that says only the order agent may order',
      'Named what the AI gateway checks and keeps for one request',
      'Listed the five places to look when an order fails',
    ],
  },
}

/** For each try-it: one input its rules accept and one they refuse. */
export const NON_IT_MEDIUM_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'nonit-2-4-1': { right: 'order_produce(item: lettuce, crates: 4, supplier: green farm)', wrong: 'I got the lettuce for you.' },
  'nonit-2-4-2': { right: 'does: orders fresh produce from a supplier; use it when a crate count is low', wrong: 'does: orders' },
  'nonit-2-4-3': { right: 'numbers', wrong: 'shape' },
  'nonit-2-4-4': { right: 'The order is sent by the program around the model.', wrong: 'The order is sent by the model.' },
  'nonit-2-4-5': { right: 'The same order again, with the same key MM-P318.', wrong: 'A new order, MM-P319.' },
  'nonit-2-4-6': { right: 'The grower did not answer', wrong: 'Stopped by a check' },
  'nonit-2-5-1': { right: '12', wrong: '8' },
  'nonit-2-5-2': { right: 'None, each helper asks the new server.', wrong: 'Each helper needs one more join.' },
  'nonit-2-5-3': { right: 'print_label', wrong: 'print_label, order_produce' },
  'nonit-2-5-4': { right: 'It gets slow and picks the wrong tool.', wrong: 'Nothing changes at all.' },
  'nonit-2-5-5': { right: 'berry-check: use it when berries arrive at the shop', wrong: 'berries' },
  'nonit-2-6-1': { right: 'Never sends anything to a supplier.', wrong: 'Counts the lettuce crates.' },
  'nonit-2-6-2': { right: 'For everyone: only the order agent may order.', wrong: 'For everyone: be kind.' },
  'nonit-2-6-3': { right: 'item: berries, crates: 2, needed by: Saturday', wrong: 'Please get some berries soon.' },
  'nonit-2-6-4': { right: 'It sends it to the AI gateway first.', wrong: 'Straight to the model.' },
  'nonit-2-6-5': { right: 'label agent', wrong: 'schedule helper' },
}
