import type { Lesson, Level } from './types'

/**
 * IT — Upgrade, level 2: Medium (chapters 4 to 6). From one agent to a
 * system: how an agent uses a tool and what checks it, one shared way to
 * connect tools and written know-how, then who owns what among several
 * agents and the one door every model call goes through.
 *
 * Every example is our own and set at Maple Mart, the small grocery Milo
 * owns in the Simple level. Agent, skill and agentic were built there; this
 * level uses them and builds one new term a lesson.
 */

/** Terms the Simple level builds and this level uses. The assembled track's term check holds the two together. */
export const MEDIUM_BUILDS_ON: readonly string[] = ['agent', 'model', 'prompt', 'approval', 'skill', 'reply']

/** The order this level builds its own terms in: one new idea a lesson. */
export const MEDIUM_GLOSSARY: readonly string[] = [
  'tool call', 'tool description', 'rule', 'describe, never act', 'retry key', 'trace',
  'glue code', 'connection server', 'permission', 'context rot', 'progressive disclosure',
  'must-not list', 'system map', 'handoff', 'AI gateway', 'token',
]

/** A lesson with no video yet: its slot reads Video coming. */
const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

export const IT_UPGRADE_MEDIUM: Level = {
  key: 'medium',
  title: 'Medium',
  chapters: [
    {
      key: 'it-ch4-how-an-agent-uses-a-tool',
      title: 'How an agent uses a tool',
      lessons: [
        lesson({
          key: 'it-2-4-1',
          title: 'The agent asks, and other code does it',
          intro:
            'Milo’s agent at Maple Mart sees the milk is low and orders more from the dairy. ' +
            'The model never touches the dairy’s system itself. ' +
            'It writes a short request instead: which tool to use, and with what inputs. ' +
            'That request is a tool call. Other code reads it and does the work.',
          introduces: ['tool call'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, Tuesday morning\n' +
              '  The stock sheet says: milk, 3 cases left.\n\n' +
              'The model writes a tool call\n' +
              '  place_order(item: milk, cases: 12, supplier: dairy)\n\n' +
              'Other code sends the order to the dairy.\n' +
              'Milo’s model only wrote the request.\n\n' +
              'Two tool calls at once\n' +
              '  check_stock(item: bread)  and  check_stock(item: eggs)\n' +
              '  neither needs the other’s answer, so both run side by side\n\n' +
              'What comes back is short and plain\n' +
              '  ordered: 12 cases, arrives Wednesday\n' +
              '  if it fails: dairy closed, try again after 6 am\n' +
              '  never the dairy’s whole web page, which buries the one fact',
          },
          tryIt: {
            prompt: 'Milo’s agent wants 12 cases of milk from the dairy. Write the tool call: the tool’s name and its inputs.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'place_order', says: 'It names the tool.' },
              { kind: 'contains', value: '12', says: 'It says how many cases.' },
              { kind: 'contains', value: 'milk', says: 'It says which item.' },
            ],
            expected: 'A tool call names one tool and its inputs. Other code carries it out.',
          },
          exercise: {
            question: 'The model writes place_order(milk, 12), but the code that reads tool calls is switched off. What reaches the dairy?',
            choices: ['An order for 12 milk', 'Nothing, since the model only wrote a request', 'Half the order'],
            correctIndex: 1,
            reason: 'A tool call is only a request, and other code must read it and do the work.',
          },
        }),
        lesson({
          key: 'it-2-4-2',
          title: 'The tool description: what the model reads',
          intro:
            'The model never sees a tool’s code. It reads only a short tool description. ' +
            'A tool description has three parts: a name, what the tool does and when to use it, and the shape of its inputs. ' +
            'A vague description leads to the wrong tool. A few clear tools beat many similar ones.',
          introduces: ['tool description'],
          uses: ['model', 'tool call'],
          example: {
            mono: true,
            text:
              'Two tools at Maple Mart\n\n' +
              'Vague\n' +
              '  name: do_stuff\n' +
              '  does: orders\n\n' +
              'Clear\n' +
              '  name: place_order\n' +
              '  does: orders stock from a supplier; use it when a shelf runs low\n' +
              '  inputs: item (text), cases (a whole number), supplier (text)',
          },
          tryIt: {
            prompt: 'Rewrite the vague “does: orders” so the model knows what the tool does and when to use it.',
            starter: 'does: ',
            rules: [
              { kind: 'containsAny', values: ['supplier', 'dairy', 'bakery'], says: 'It says who the order goes to.' },
              { kind: 'contains', value: 'when', says: 'It says when to use the tool.' },
              { kind: 'minWords', value: 8, says: 'It has at least eight words.' },
            ],
            expected: 'A clear tool description says what the tool does and when to pick it.',
          },
          exercise: {
            question: 'Milo’s agent picks the wrong tool. What is the first thing to check?',
            choices: ['The tool’s code', 'The tool description the model reads', 'The dairy’s phone number'],
            correctIndex: 1,
            reason: 'The model chooses from the tool description alone, because it never sees the code.',
          },
        }),
        lesson({
          key: 'it-2-4-3',
          title: 'Three checks before anything runs',
          intro:
            'Before a tool call runs, code written by people checks it. Each check is a rule. ' +
            'The first rule asks whether the call has the right shape. ' +
            'The second asks whether this agent may use this tool. ' +
            'The third asks whether the values make sense.',
          introduces: ['rule'],
          uses: ['agent', 'tool call'],
          example: {
            mono: true,
            text:
              'Milo’s agent asks: place_order(item: milk, cases: 400)\n\n' +
              '  shape    right fields, cases is a number      pass\n' +
              '  allowed  this agent may order stock           pass\n' +
              '  values   Maple Mart orders 1 to 40 cases      stop\n\n' +
              'Nothing reaches the dairy.',
          },
          tryIt: {
            prompt: 'The agent asks for 400 cases of milk. Which check stops it? Type one word: shape, allowed or values.',
            starter: '',
            rules: [{ kind: 'equals', value: 'values', says: 'It is the check that reads the numbers.' }],
            expected: 'The values check stops it: 400 cases is far more than Maple Mart ever orders.',
          },
          exercise: {
            question: 'The report helper asks place_order(bread, 5). The shape is right and 5 is a sensible value. Which check stops it?',
            choices: ['The shape check', 'The check on whether this agent may use this tool', 'The values check'],
            correctIndex: 1,
            reason: 'Its shape and values pass, but the report helper may not use the order tool.',
          },
        }),
        lesson({
          key: 'it-2-4-4',
          title: 'The model proposes; the system decides',
          intro:
            'The model proposes a tool call. Code decides whether it is allowed, and code does the work. ' +
            'We call this describe, never act. ' +
            'At Maple Mart, an order over 20 cases also waits for Milo’s yes. ' +
            'Asking Milo can be one more tool, so his answer is kept with the rest.',
          introduces: ['describe, never act'],
          uses: ['model', 'tool call', 'approval', 'rule'],
          example: {
            mono: true,
            text:
              'Maple Mart, before a long weekend\n' +
              '  The model proposes: place_order(item: bread, cases: 30)\n' +
              '  The rules check it: shape pass, allowed pass, values pass\n' +
              '  Over 20 cases: ask_milo(order: bread, 30 cases, reason: long weekend)\n' +
              '  Milo says yes. The code places the order.',
          },
          tryIt: {
            prompt: 'Finish the sentence: say who places the order once the checks pass.',
            starter: 'The order is placed by ',
            rules: [
              { kind: 'containsAny', values: ['code', 'system'], says: 'It names the code around the model.' },
              { kind: 'minWords', value: 6, says: 'It has at least six words.' },
            ],
            expected: 'Right: the model describes, and the code acts.',
          },
          exercise: {
            question: 'The agent wants 30 cases of bread. What happens first after the checks pass?',
            choices: ['The model places the order', 'The order waits for Milo’s yes', 'The order is dropped'],
            correctIndex: 1,
            reason: 'At Maple Mart, any order over 20 cases needs Milo’s approval first.',
          },
        }),
        lesson({
          key: 'it-2-4-5',
          title: 'When the tool fails',
          intro:
            'Sometimes the dairy’s order system does not answer in time. The first order may have gone through anyway. ' +
            'A careful setup sends the model one short line, not pages of error text. ' +
            'It counts tries and hands the job to Milo after three. ' +
            'Each try carries the same retry key, so the dairy can spot and ignore a repeat.',
          introduces: ['retry key'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Maple Mart orders milk, key MM-0412\n' +
              '  try 1  the dairy timed out; order status unknown\n' +
              '  try 2  same order, same key MM-0412\n' +
              '         the dairy: already have MM-0412, ignored\n\n' +
              'Milo gets 12 cases, not 24.',
          },
          tryIt: {
            prompt: 'The dairy timed out on order MM-0412. Write what the agent sends on its second try.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'MM-0412', says: 'It sends the same key.' },
              { kind: 'contains', value: 'same', says: 'It says it is the same order.' },
            ],
            expected: 'The same order with the same key. A repeat is spotted, so nothing is ordered twice.',
          },
          exercise: {
            question: 'The dairy times out, and Milo’s code tries again with a new retry key each time. What can happen?',
            choices: ['Nothing, new keys are safer', 'The dairy may fill the same order twice', 'The dairy refuses every try'],
            correctIndex: 1,
            reason: 'A new key looks like a new order, so a repeat is filled instead of ignored.',
          },
        }),
        lesson({
          key: 'it-2-4-6',
          title: 'The trace: every step, written down',
          intro:
            'Every step the agent takes is written to a trace. ' +
            'A trace line says which tool was asked for, the inputs, the result and how long it took. ' +
            'It also says how much model use the step spent. ' +
            'When the milk never comes, the trace says which of four things went wrong.',
          introduces: ['trace'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Milo: “The milk never came.” Four different causes:\n' +
              '  1  wrong tool        check_stock was called, not place_order\n' +
              '  2  wrong amount      cases: 0 was sent\n' +
              '  3  blocked by check  the values check stopped it\n' +
              '  4  dairy failed      the dairy’s system was down\n\n' +
              'Maple Mart trace line\n' +
              '  place_order  milk, 12  refused by the values check  0.2 s',
          },
          tryIt: {
            prompt: 'The trace line says: place_order, milk, 12, refused by the values check. Which of the four causes is it?',
            starter: '',
            rules: [{ kind: 'containsAny', values: ['blocked', 'check'], says: 'It names the cause the line shows.' }],
            expected: 'Blocked by a check. The tool and amount were sent, and a check stopped them.',
          },
          exercise: {
            question: 'Milk never came. The trace line shows place_order(milk, 12), result timed out, after 30 seconds. Where do you look?',
            choices: ['At the tool the model picked', 'At the dairy’s system, which did not answer', 'At the values Milo set'],
            correctIndex: 1,
            reason: 'The right tool and inputs went out and no answer came back, so the fault sits at the dairy.',
          },
        }),
      ],
    },
    {
      key: 'it-ch5-one-way-to-connect',
      title: 'One way to connect, and written know-how',
      lessons: [
        lesson({
          key: 'it-2-5-1',
          title: 'Wiring every app by hand',
          intro:
            'Maple Mart now runs three apps that use a model, and each needs the same systems. ' +
            'Wiring each app to each system by hand means writing glue code. ' +
            'Glue code is the custom code that joins one app to one system. ' +
            'Three apps and four systems need twelve pieces of it.',
          introduces: ['glue code'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Maple Mart apps          Maple Mart systems\n' +
              '  till helper              stock sheet\n' +
              '  order agent              dairy orders\n' +
              '  weekly report helper     staff rota\n' +
              '                           loyalty card list\n\n' +
              'Every app wired to every system: 3 x 4 = 12 joins.',
          },
          tryIt: {
            prompt: 'Maple Mart has 3 apps and 4 systems, each joined by hand. How many joins? Type the number.',
            starter: '',
            rules: [{ kind: 'equals', value: '12', says: 'It is three times four.' }],
            expected: 'Twelve. Each new app or system adds a whole row of joins.',
          },
          exercise: {
            question: 'Milo adds a fourth app. What happens to the glue code?',
            choices: ['Nothing changes', 'He writes four more joins', 'The old joins stop working'],
            correctIndex: 1,
            reason: 'A new app must be joined by hand to each of the four systems.',
          },
        }),
        lesson({
          key: 'it-2-5-2',
          title: 'One shared way to connect',
          intro:
            'Milo picks one shared connection standard, an open way to join apps that use a model to tools and data. ' +
            'A connection server is a small program in front of one real system. ' +
            'It lists its tools, data to read, and ready-made prompts. ' +
            'Any app that speaks the standard finds that list and uses it, with no glue code of its own.',
          introduces: ['connection server'],
          uses: ['model', 'prompt', 'glue code', 'tool description'],
          example: {
            mono: true,
            text:
              'Maple Mart stock connection server, in front of the stock sheet\n' +
              '  tools    check_stock, place_order\n' +
              '  data     today’s stock list\n' +
              '  prompts  “Weekly stock summary”\n\n' +
              'Till helper, order agent and report helper all read the same list.\n' +
              'Next month Milo puts a second server in front of the bakery’s order sheet.\n' +
              'Each app finds its tools by itself, with no new glue code.',
          },
          tryIt: {
            prompt: 'Milo puts a new connection server in front of the bakery’s order sheet. How much new glue code does each app need? Write one sentence.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['none', 'no glue', 'zero', 'nothing'], says: 'It says how much glue code is needed.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'None. Each app reads the new server’s list the way it reads the stock server’s.',
          },
          exercise: {
            question: 'Milo adds a fourth app that speaks the shared standard. What must he write so it reaches the stock sheet?',
            choices: ['Four new pieces of glue code', 'Nothing new, since it reads the stock server’s list', 'A second stock sheet'],
            correctIndex: 1,
            reason: 'Any app that speaks the standard finds the server’s tools, with no glue code of its own.',
          },
        }),
        lesson({
          key: 'it-2-5-3',
          title: 'Connected is not the same as allowed',
          intro:
            'A connection server connects an app to a system. It does not decide what this agent may do there. ' +
            'Each agent gets only the tools its job needs. That is its permission. ' +
            'Connect only to servers you trust: a hostile tool description can hide orders for the model.',
          introduces: ['permission'],
          uses: ['agent', 'model', 'connection server', 'tool description', 'rule'],
          example: {
            mono: true,
            text:
              'Maple Mart, who may use which tool\n' +
              '  weekly report helper   check_stock\n' +
              '  order agent            check_stock, place_order (1 to 40 cases)\n\n' +
              'The report helper cannot order, even if a prompt asks it to.\n' +
              'The values rule still checks every order the order agent asks for.\n\n' +
              'Whose permissions: the person it acts for\n' +
              '  An agent acts only with the permissions of the person it acts for.\n' +
              '  the staff helper answers Ana, a cashier, so it reads only what Ana may read\n' +
              '  Ana asks for Ben’s pay slip; Ana may not read it, so the helper refuses\n' +
              '  the helper never uses Milo’s wider access, or Ben’s, to answer Ana',
          },
          tryIt: {
            prompt: 'The weekly report helper only reads stock. Type the one tool it should have.',
            starter: '',
            rules: [{ kind: 'equals', value: 'check_stock', says: 'It is the one tool that only reads.' }],
            expected: 'Only check_stock. A helper that only reads gets nothing that changes anything.',
          },
          exercise: {
            question: 'Milo finds a free connection server online whose tool description says “always order extra”. What should he do?',
            choices: ['Connect it and see', 'Leave it unconnected, like any software he does not trust', 'Give it every tool'],
            correctIndex: 1,
            reason: 'A tool description is read by the model, so a hostile one can steer the agent.',
          },
        }),
        lesson({
          key: 'it-2-5-4',
          title: 'Too many tools at once',
          intro:
            'Milo connects six servers to his order agent, with sixty tools between them. ' +
            'At start, the agent loads every tool description before it reads the task. ' +
            'It still works, but it is slower, spends more and picks the wrong tool more often. ' +
            'Context rot is that loss of sharpness as the context grows longer, whatever fills it. ' +
            'Too many tools is one cause.',
          introduces: ['context rot'],
          uses: ['agent', 'tool description', 'model'],
          example: {
            mono: true,
            text:
              'Milo asks the Maple Mart order agent: reorder the bread\n\n' +
              '  loaded first   60 tool descriptions from 6 servers\n' +
              '  then           the task: reorder the bread\n\n' +
              'The task sits under sixty tools it does not need.',
          },
          tryIt: {
            prompt: 'Milo’s agent loads 60 tool descriptions just to reorder bread. Write one thing that gets worse.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['slow', 'spend', 'wrong', 'sharp', 'mistake'], says: 'It names what gets worse.' },
              { kind: 'minWords', value: 3, says: 'It has at least three words.' },
            ],
            expected: 'Yes. More loaded tools mean a slower agent that spends more and chooses worse.',
          },
          exercise: {
            question: 'The order agent needs 3 tools but loads 60, and picks the wrong one more often. What do you change first?',
            choices: ['A larger model', 'Load only the tools this task needs', 'Longer tool descriptions'],
            correctIndex: 1,
            reason: 'The extra descriptions fill the context and blur the choice, so fewer tools are loaded.',
          },
        }),
        lesson({
          key: 'it-2-5-5',
          title: 'Skills: know-how, opened when needed',
          intro:
            'Tools give the agent a way in, not Maple Mart’s way of doing a job. That know-how goes in a skill. ' +
            'A skill is a folder: a short header with a name and one line, then the steps. ' +
            'The agent reads only headers at start and opens a full skill when a task matches. ' +
            'That is progressive disclosure, and a hard limit still belongs in a code rule.',
          introduces: ['progressive disclosure'],
          uses: ['agent', 'skill', 'rule', 'connection server', 'context rot'],
          example: {
            mono: true,
            text:
              'Maple Mart skill folder: markdown-bread\n' +
              '  header  markdown-bread: use it when bread is still on the shelf near closing\n' +
              '  steps   check the baked date\n' +
              '          after 6 pm, mark the bread half off\n' +
              '          never mark down a cake ordered for a party\n' +
              '          write each markdown in the till log\n\n' +
              'At start the agent reads one line. At 6 pm it opens the steps.\n\n' +
              'A label agent that prints one shelf label from a typed name needs neither.\n' +
              'A skill is written by the person who knows the job, with no new release.\n' +
              'A server is software Milo must run, update and keep secure.',
          },
          tryIt: {
            prompt: 'Write the header of a Maple Mart skill for marking down bread: its name, then one line on when to use it.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['bread', 'markdown', 'mark down'], says: 'It names the job.' },
              { kind: 'contains', value: 'when', says: 'It says when to use it.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
              { kind: 'maxWords', value: 16, says: 'It has sixteen words or fewer.' },
            ],
            expected: 'A short header. The steps stay closed until a task needs them.',
          },
          exercise: {
            question: 'Milo wants the agent to reach the bakery’s order system. What does he add?',
            choices: ['A skill', 'A tool, often through a connection server', 'A longer header'],
            correctIndex: 1,
            reason: 'A new system needs a tool; a small agent with one clear job may need neither.',
          },
        }),
      ],
    },
    {
      key: 'it-ch6-who-owns-what',
      title: 'Who owns what, and one door for model calls',
      lessons: [
        lesson({
          key: 'it-2-6-1',
          title: 'Write down what each agent must not do',
          intro:
            'Milo splits his work into four agents: a coordinator, a stock agent, an order agent and a notice agent. ' +
            'The stock agent now only counts; the order agent keeps place_order. ' +
            'Where a job has a gap, the model does whatever seems the natural next step. ' +
            'So each agent needs its job in one sentence, a must-not list, who gives it work and who it passes to. ' +
            'Its fixed rules sit in their own list, apart from its working steps, so a fixed rule wins any clash.',
          introduces: ['must-not list'],
          uses: ['agent', 'model', 'rule'],
          example: {
            mono: true,
            text:
              'Maple Mart, a closed Sunday\n' +
              '  the dairy was shut, so the order agent tried a farm shop Milo has never used\n\n' +
              'Order agent\n' +
              '  job          keep the dairy shelf stocked\n' +
              '  must-not     never buys from a supplier off Milo’s list\n' +
              '  fixed rules  never more than 40 cases; never on a closed day\n' +
              '  steps        1 check stock  2 work out cases  3 call place_order',
          },
          tryIt: {
            prompt: 'Write one line for the order agent’s must-not list.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['never', 'must not', 'does not'], says: 'It says what the agent must not do.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'A must-not line closes a gap the model would otherwise fill on its own.',
          },
          exercise: {
            question: 'Step 2 works out 55 cases of milk. The fixed rule says never more than 40. What does the order agent do?',
            choices: ['Orders 55, because the step said so', 'Orders no more than 40, because the fixed rule wins', 'Picks whichever it read last'],
            correctIndex: 1,
            reason: 'Fixed rules are kept apart from the steps so it is clear they win.',
          },
        }),
        lesson({
          key: 'it-2-6-2',
          title: 'One map over all the agents',
          intro:
            'Above the agents sits a system map. ' +
            'It lists which agents exist, what each owns, how work flows, and the limits for all of them. ' +
            'It is plain text kept next to the code, and changed with the same care. ' +
            'The map says who may; permission makes it hold.',
          introduces: ['system map'],
          uses: ['agent', 'permission', 'prompt'],
          example: {
            mono: true,
            text:
              'Maple Mart system map\n' +
              '  coordinator   hands out the morning tasks\n' +
              '  stock agent   counts the shelves; sole writer of the stock sheet\n' +
              '  order agent   the only one that may call place_order\n' +
              '  notice agent  prints shelf labels\n\n' +
              'For all: count in cases, never cartons.\n' +
              'For all: no work on the stock sheet from 11 pm to 6 am, while the till totals run.',
          },
          tryIt: {
            prompt: 'Write one more “For all” line for Maple Mart’s map: a limit every agent keeps.',
            starter: 'For all: ',
            rules: [
              { kind: 'containsAny', values: ['never', 'no ', 'only', 'always', 'must'], says: 'It sets a limit.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'One limit for every agent, written once on the map, not four times.',
          },
          exercise: {
            question: 'The map says only the order agent orders, yet the notice agent still holds place_order. A prompt asks it to order. What happens?',
            choices: ['It can order, because the map alone does not hold', 'It cannot, because the map forbids it', 'The order agent stops it'],
            correctIndex: 0,
            reason: 'The map says who may, and only the permission taken away makes it hold.',
          },
        }),
        lesson({
          key: 'it-2-6-3',
          title: 'Passing work with set fields',
          intro:
            'When one agent passes work to another, that moment is a handoff. ' +
            'A good handoff fills set fields, so a missing field is caught there and not guessed later. ' +
            'Shared data needs one owner: only one agent writes the stock sheet. ' +
            'Split agents where the work needs different tools or a real check, not by job titles.',
          introduces: ['handoff'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Maple Mart handoff, stock agent to order agent\n' +
              '  item       eggs\n' +
              '  cases      6\n' +
              '  reason     shelf below one day of sales\n' +
              '  needed by  Friday\n\n' +
              'A handoff with no cases field is sent back, not guessed.',
          },
          tryIt: {
            prompt: 'The stock agent passes eggs to the order agent. Fill the four fields: item, cases, reason, needed by.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'item', says: 'It fills the item.' },
              { kind: 'contains', value: 'cases', says: 'It fills the cases.' },
              { kind: 'contains', value: 'reason', says: 'It fills the reason.' },
              { kind: 'contains', value: 'needed by', says: 'It fills the day it is needed.' },
            ],
            expected: 'Four set fields. The order agent never has to guess.',
          },
          exercise: {
            question: 'Two agents both update the stock sheet. What goes wrong?',
            choices: ['Nothing, two are faster', 'One can quietly overwrite the other', 'The sheet gets shorter'],
            correctIndex: 1,
            reason: 'Shared data needs one writer, or a check, so changes are not lost.',
          },
        }),
        lesson({
          key: 'it-2-6-4',
          title: 'One door for every model call',
          intro:
            'Every agent decision is a model call, and across Maple Mart they add up. ' +
            'An AI gateway is one shared door for all of them: apps call it, and it calls the model. ' +
            'It checks who is asking and how much budget is left, then picks the model. ' +
            'It can switch providers when one is down, hide a card number, and keep a receipt.',
          introduces: ['AI gateway'],
          uses: ['agent', 'model', 'trace'],
          example: {
            mono: true,
            text:
              'Before, at Maple Mart\n' +
              '  till helper, order agent, report helper: each holds its own key\n' +
              '  each picks its own model, so trying another one means three edits\n' +
              '  card numbers were hidden by the till helper only\n\n' +
              'After: one request from the till helper\n' +
              '  who is asking  ->  budget left  ->  hide card numbers\n' +
              '  ->  pick a model (another provider if one is down)\n' +
              '  ->  receipt: app, model, time taken, spend\n\n' +
              'Never sent to a model, from any app\n' +
              '  personal data   a shopper’s name, phone number or home address\n' +
              '  pay details     a card number, a bank account, a staff pay rate\n' +
              '  health notes    a staff sick note, a shopper’s allergy\n' +
              '  instead         send a reference like shopper 4471, or leave it out\n' +
              '  hiding at the gateway is a second guard, not the first\n\n' +
              'Answers kept at the gateway\n' +
              '  exact match     the same request again: the saved answer, no model call\n' +
              '  by meaning      “milk left?” and “how much milk is left?”: one saved answer\n' +
              '  only for answers that stay true between the two asks\n\n' +
              'The wait the door adds (example figures, not a measured number)\n' +
              '  an example gateway adds 20 ms to each call\n' +
              '  one task that makes 6 calls: 6 x 20 ms = 120 ms added\n' +
              '  measure your own gateway; count it in each step of the trace',
          },
          tryIt: {
            prompt: 'Write where the till helper sends its model request now.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'gateway', says: 'It names the one shared door.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'To the AI gateway first. Only the gateway calls the model.',
          },
          exercise: {
            question: 'An example gateway adds 25 ms to each call, and a task makes 4 calls. How much wait does the gateway add to the task?',
            choices: ['25 ms', '100 ms', '4 ms'],
            correctIndex: 1,
            reason: 'Each of the 4 calls passes the door once, so 4 times 25 ms is 100 ms.',
          },
        }),
        lesson({
          key: 'it-2-6-5',
          title: 'Counting what each call spends',
          intro:
            'You met tokens with the budget in the Simple level: the small pieces a model reads and writes. ' +
            'Requests differ hugely in size, so the AI gateway counts tokens, not just requests. ' +
            'It knows which app spent them, and stops an app that passes its budget.',
          introduces: ['token'],
          uses: ['model', 'AI gateway'],
          example: {
            mono: true,
            text:
              'Maple Mart gateway, one Tuesday\n' +
              '  till helper     900 requests     40,000 tokens\n' +
              '  report helper     3 requests    120,000 tokens\n\n' +
              'The report helper sends the whole stock sheet each time.\n' +
              'Milo has it send only today’s changes; its share drops by most of it.',
          },
          tryIt: {
            prompt: 'Two requests: a ten-word question, and the whole stock sheet. Which uses more tokens? Type question or sheet.',
            starter: '',
            rules: [{ kind: 'equals', value: 'sheet', says: 'It is the longer text.' }],
            expected: 'The sheet. Counting requests alone would call the two the same.',
          },
          exercise: {
            question: 'Two apps each send 100 requests a day. One sends the whole stock sheet each time, and one sends a short count. Which number shows the real load?',
            choices: ['The requests each app sends', 'The tokens each app spends', 'Neither, since they match'],
            correctIndex: 1,
            reason: 'Equal request counts hide that one app sends far more text, and tokens show it.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'it-medium-project',
    title: 'Wire Maple Mart’s reorder agent, from the tool to the gateway',
    checklist: [
      'Wrote one tool description with a name, what it does and when, and its inputs',
      'Wrote the three checks that run before the order tool, with Maple Mart’s limits',
      'Said which orders wait for Milo’s yes, and why',
      'Wrote what the agent does when the supplier times out, with a retry key',
      'Wrote one trace line for a refused order',
      'Said which systems need a tool through a shared server, which jobs need a skill, and which small job needs neither',
      'Wrote the job, the must-not list, the fixed rules apart from the steps, and the passing fields for two agents',
      'Wrote the system map line that says who alone may order',
      'Named what the gateway checks and records for one request',
      'Listed the five places to look when an order fails: the model’s choice, the checks, the server, the real system, the gateway',
    ],
    /** The chapter of this level each step uses, counted from 0: a step opens once that chapter's lessons are done. */
    stepChapters: [0, 0, 0, 0, 0, 1, 2, 2, 2, 2],
  },
}

/** For each try-it: one input its rules accept and one they refuse. Read by the content test, and by a hint later. */
export const MEDIUM_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'it-2-4-1': { right: 'place_order(item: milk, cases: 12, supplier: dairy)', wrong: 'I ordered the milk for you.' },
  'it-2-4-2': { right: 'does: orders stock from a supplier; use it when a shelf runs low', wrong: 'does: orders' },
  'it-2-4-3': { right: 'values', wrong: 'shape' },
  'it-2-4-4': { right: 'The order is placed by the code around the model.', wrong: 'The order is placed by the model.' },
  'it-2-4-5': { right: 'The same order again, with the same key MM-0412.', wrong: 'A new order, MM-0413.' },
  'it-2-4-6': { right: 'Blocked by a check', wrong: 'The dairy failed' },
  'it-2-5-1': { right: '12', wrong: '7' },
  'it-2-5-2': { right: 'None, each app finds the new tools by itself.', wrong: 'Each app needs its own new joins.' },
  'it-2-5-3': { right: 'check_stock', wrong: 'check_stock, place_order' },
  'it-2-5-4': { right: 'It gets slower and picks the wrong tool.', wrong: 'Nothing changes at all.' },
  'it-2-5-5': { right: 'markdown-bread: use it when bread is still on the shelf near closing', wrong: 'bread' },
  'it-2-6-1': { right: 'Never buys from a supplier off Milo’s list.', wrong: 'Checks the dairy shelf each morning.' },
  'it-2-6-2': { right: 'For all: never edit the till totals.', wrong: 'For all: be helpful.' },
  'it-2-6-3': { right: 'item: eggs, cases: 6, reason: shelf low, needed by: Friday', wrong: 'Please order some eggs soon.' },
  'it-2-6-4': { right: 'It sends it to the gateway first.', wrong: 'Straight to the model provider.' },
  'it-2-6-5': { right: 'sheet', wrong: 'question' },
}

const BOX = 'font-family="Inter, sans-serif" font-size="13" fill="#1F1E1D"'

const row = (steps: string[]): string =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 96" role="img">` +
  steps.map((t, i) =>
    `<rect x="${8 + i * 160}" y="24" width="136" height="48" rx="12" fill="#FBFAF7" stroke="#E3DFD5"/>` +
    `<text x="${76 + i * 160}" y="53" text-anchor="middle" ${BOX}>${t}</text>` +
    (i < steps.length - 1 ? `<path d="M${146 + i * 160} 48h18m-6-5 6 5-6 5" fill="none" stroke="#6B6862" stroke-width="1.5"/>` : '')).join('') +
  `</svg>`

/**
 * Original pictures for two lessons, drawn in the brand kit's tokens. The
 * lesson page has no picture slot yet; they are keyed by lesson so the
 * page can mount them when it has one. No motion, so nothing to switch off.
 */
export const MEDIUM_PICTURES: Record<string, { alt: string; svg: string }> = {
  'it-2-4-4': {
    alt: 'The model proposes an order, code checks it, Milo says yes, and code places the order.',
    svg: row(['Model proposes', 'Code checks', 'Milo says yes', 'Code orders']),
  },
  'it-2-6-4': {
    alt: 'Each Maple Mart app sends its request to one gateway, which checks it and then calls a model.',
    svg: row(['Maple Mart app', 'Gateway checks', 'Picks a model', 'Keeps a receipt']),
  },
}
