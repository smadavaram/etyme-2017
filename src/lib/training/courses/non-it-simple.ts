import type { Lesson, Level } from './types'

/**
 * Non-IT, level 1: Simple (chapters 1 to 3). The same ideas as the other
 * tracks' first level, pitched for a working person whose job is not in IT:
 * the shop floor, an office, care work, a trade or sales. Every example is
 * our own: Grace, who has run the fresh produce section at Maple Mart for
 * twelve years, in the grocery Milo owns. Her examples are her working day
 * (fridges, fruit crates, the delivery van, a wet floor, her hours), never
 * the IT track's orders or the Entry Level track's first weeks.
 *
 * Maple Mart's facts hold across every track: the order agent alone places
 * orders, and the stock agent only counts.
 *
 * Agent is built in chapter 1, skill in chapter 2, agentic in chapter 3, and
 * none of the three words is said before its lesson (`foundationGaps`).
 */

/** The order this level builds its terms in: one new idea a lesson. */
export const NON_IT_SIMPLE_GLOSSARY: readonly string[] = [
  'chatbot', 'prompt', 'model', 'reply', 'routine step', 'agent',
  'five parts', 'grounding', 'approval', 'multi-agent', 'skill',
  'record', 'memory', 'timesheet', 'context window', 'move-it test', 'Etyme', 'agentic',
]

/** "What you will be good at": plain verbs. Opens the track. */
export const NON_IT_GOOD_AT: string[] = [
  'Explain how a helper that does the work differs from a chat that only answers',
  'Write a clear question to a chatbot about your own job',
  'Say which steps in your work need a manager’s yes first',
  'Check a week of your own hours before anybody signs it',
  'Plan one task from your working day as a list of steps',
]

/** A lesson with no video yet: its slot reads Video coming. */
const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

export const NON_IT_SIMPLE: Level = {
  key: 'simple',
  title: 'Simple',
  chapters: [
    {
      key: 'nonit-ch1-from-answering-to-doing',
      title: 'In your own work: from answering to doing',
      lessons: [
        lesson({
          key: 'nonit-1-1-1',
          title: 'A chat that only answers',
          intro:
            'Grace has run the fresh produce section at Maple Mart for twelve years. ' +
            'One morning she types into a chat on her phone: “How do I stop bananas going brown so fast?” ' +
            'A chatbot is a program that answers typed questions in a chat. ' +
            'It writes one answer, and then it stops. Moving the bananas is still Grace’s job.',
          introduces: ['chatbot'],
          uses: [],
          example: {
            mono: true,
            text:
              'Grace types, before Maple Mart opens\n' +
              '  How do I stop bananas going brown so fast?\n\n' +
              'Its answer comes back\n' +
              '  Keep them away from apples, somewhere cool but not cold.\n\n' +
              'Then it stops. Grace moves the bananas herself.',
          },
          tryIt: {
            prompt: 'Type one question Grace could ask a chatbot about her working day. Use at least five words.',
            starter: '',
            rules: [
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A chatbot reads a question like that and writes one answer.',
          },
          exercise: {
            question: 'Grace asks a chatbot about brown bananas. What does the chatbot do?',
            choices: ['It moves the bananas for her', 'It writes one answer and stops', 'It cools the fruit shelf'],
            correctIndex: 1,
            reason: 'A chatbot only answers, so the work is still left to Grace.',
          },
        }),
        lesson({
          key: 'nonit-1-1-2',
          title: 'The prompt: the words you send',
          intro:
            'The words you send to a chatbot are called a prompt. ' +
            'A clear prompt asks one thing and says what it is about. ' +
            '“Help with the fruit” gets a vague answer. ' +
            '“How cold should a fridge for salad leaves be?” gets a useful one.',
          introduces: ['prompt'],
          uses: ['chatbot'],
          example: {
            mono: true,
            text:
              'Too vague to be useful\n' +
              '  Help with the fruit.\n\n' +
              'A clear prompt from Grace\n' +
              '  How cold should the Maple Mart fridge for salad leaves be?',
          },
          tryIt: {
            prompt: 'Rewrite “Tell me about the shop” so it asks one thing about the delivery van.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'van', says: 'It says what it is about: the delivery van.' },
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'maxWords', value: 14, says: 'It has fourteen words or fewer.' },
            ],
            expected: 'A clear prompt: one question, about one thing.',
          },
          exercise: {
            question: 'Which prompt will get Grace a useful answer?',
            choices: ['Fruit stuff?', 'How long do pears keep in a fridge at 34°F?'],
            correctIndex: 1,
            reason: 'It asks one thing and says which fruit and how cold.',
          },
        }),
        lesson({
          key: 'nonit-1-1-3',
          title: 'The model: where the answer comes from',
          intro:
            'Inside most chatbots there is a model. ' +
            'A model is a program that learned how words go together by reading a huge amount of text. ' +
            'It writes an answer one likely word after another. ' +
            'It has never stood in the Maple Mart walk-in fridge. ' +
            'It knows only what it learned, and what your prompt tells it. ' +
            'When it does not know, it still answers in a sure voice, and it may make the answer up. ' +
            'A made-up answer like this is called a hallucination. ' +
            'So check any number it gives against the real reading before you act on it.',
          introduces: ['model'],
          uses: ['chatbot', 'prompt'],
          example: {
            mono: true,
            text:
              'Grace asks: Is the walk-in fridge cold enough today?\n' +
              '  → the model writes likely words, one after another\n' +
              '  → a general answer about fridges\n\n' +
              'The model has never seen the Maple Mart fridge thermometer.\n' +
              'It knows today’s reading only if Grace puts it in her prompt.\n\n' +
              'Grace asks: What did the walk-in fridge read at 7 am?\n' +
              '  the model: “It read 41°F at 7 am.”\n' +
              '  It sounds sure. The thermometer list says 37°F, inside the safe range.\n' +
              '  The model made the number up. That is a hallucination. Check the list first.',
          },
          tryIt: {
            prompt: 'Finish the sentence in the box. What did the model learn from, long before Grace asked it anything?',
            starter: 'A model learned from ',
            rules: [
              { kind: 'containsAny', values: ['text', 'writing', 'words', 'language', 'reading'], says: 'It names what the model learned from.', also: ['internet', 'books', 'web pages', 'websites', 'articles'], missed: 'The model never stood in the Maple Mart fridge. It learned from something else, long before Grace asked. Read the lesson’s first lines again.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A model learned from text, not from the shop where Grace works.',
          },
          exercise: {
            question: 'The model says the walk-in fridge read 41°F at 7 am. The thermometer list says 37°F. What is the model’s answer called?',
            choices: ['A prompt', 'A hallucination', 'A reading from the thermometer'],
            correctIndex: 1,
            reason: 'That is a hallucination: the model made the number up and said it in a sure voice.',
          },
        }),
        lesson({
          key: 'nonit-1-1-4',
          title: 'The reply: words, or a request to do something',
          intro:
            'What comes back from the model is called a reply. A reply can be plain words for Grace. ' +
            'It can also be a request, such as “read the walk-in fridge thermometer.” ' +
            'The model cannot do that by itself. ' +
            'Ordinary software at Maple Mart does it and sends the answer back. ' +
            'Then the model writes its next reply with that answer in front of it.',
          introduces: ['reply'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Grace asks      Is the walk-in fridge cold enough?\n' +
              'Reply 1         a request: read the walk-in fridge thermometer\n' +
              'The software    reads the Maple Mart thermometer: 37°F\n' +
              'Reply 2         Yes, it reads 37°F, inside the safe range.',
          },
          tryIt: {
            prompt: 'Who does the request inside a reply? Type one word: model or software.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'software', says: 'The model only asks. Ordinary software does the work.' },
            ],
            expected: 'Software. The model only asks, and ordinary software does the work and sends the answer back.',
          },
          exercise: {
            question: 'A reply asks to read the fridge thermometer. Who actually reads it?',
            choices: ['The model, by itself', 'The software at Maple Mart', 'Nobody can read it'],
            correctIndex: 1,
            reason: 'The model only asks, and ordinary software does the work and sends the answer back.',
          },
        }),
        lesson({
          key: 'nonit-1-1-5',
          title: 'The same steps every time: a routine step',
          intro:
            'A routine step is a task done the same way every time. ' +
            'Every morning at six, Maple Mart’s software prints the list of fruit arriving on the van. ' +
            'Somebody wrote those steps once, and they never change. ' +
            'Other helpers choose their next step while they work. ' +
            'Most useful helpers sit somewhere between the two.',
          introduces: ['routine step'],
          uses: [],
          example: {
            mono: true,
            text:
              'The same every morning: routine\n' +
              '  6:00 am   the Maple Mart van leaves the grower\n' +
              '  6:05 am   print the list of crates on the van\n\n' +
              'Chosen on the day, as things happen\n' +
              '  the van is stuck in traffic at 7 am\n' +
              '  so the helper asks who can stay late to unload',
          },
          tryIt: {
            prompt: 'Type one routine step from your own job. Say how often it happens.',
            starter: 'Every ',
            rules: [
              { kind: 'containsAny', values: ['every', 'each', 'always', 'daily', 'weekly'], says: 'It says how often: the same way each time.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A task done the same way each time is a routine step.',
          },
          exercise: {
            question: 'Which task in Grace’s section is done the same way every time?',
            choices: ['Finding help when the van is late', 'Printing the van’s crate list every morning', 'Calming a customer who slipped'],
            correctIndex: 1,
            reason: 'It is done the same way every morning, so software can do it.',
          },
        }),
        lesson({
          key: 'nonit-1-1-6',
          title: 'An agent: a helper that does the steps',
          intro:
            'A chatbot answers you and stops. An agent is a helper that does not just answer: it does steps for you. ' +
            'It looks things up, uses tools, and finishes a small job. ' +
            'It works in a loop: it picks a step, a tool carries the step out, it reads what happened, and it picks again. ' +
            'An agent has limits: a cap on how many steps it may take, and a person’s yes before anything risky. ' +
            'To tell if something is an agent, ask three questions. Does it act, not just answer? ' +
            'Does it pick its own next step? Does what happened change what it does next? If all three answers are yes, it is an agent. ' +
            'In a shop, an office or a care home, the test is the same.',
          introduces: ['agent'],
          uses: ['chatbot', 'reply', 'routine step'],
          example: {
            mono: true,
            text:
              'The same message: The freezer by the back door feels warm.\n\n' +
              'A chatbot\n' +
              '  writes Grace one line of advice and is done\n\n' +
              'An agent on the Maple Mart freezers\n' +
              '  reads the back freezer: 15°F, too warm\n' +
              '  sees it read 0°F an hour ago\n' +
              '  asks Ana to move the frozen peas, after Milo says yes\n' +
              '  asks Milo to book the repair, and Milo says yes\n' +
              '  done: nothing frozen is left in the warm freezer',
          },
          tryIt: {
            prompt: 'In one sentence of at least six words, say what an agent does that a plain answer does not.',
            starter: 'An agent ',
            rules: [
              { kind: 'containsAny', values: ['steps', 'job'], says: 'It says the agent does steps or a job, not only an answer.' },
              { kind: 'minWords', value: 6, says: 'It has at least six words.' },
            ],
            expected: 'Yes. An agent does the steps and finishes a small job for you.',
          },
          exercise: {
            question: 'Ask the three questions about the back freezer. Which one is an agent?',
            choices: ['A screen that shows the freezer reading', 'A helper that reads the freezer, moves the stock and books a repair', 'A chat that writes one answer'],
            correctIndex: 1,
            reason: 'It acts, picks its own next steps and changes course on what happened, so all three answers are yes and it is an agent.',
            whyNot: ['A screen only shows the reading. It does not act, so the first question is already no.', '', 'A chat writes one answer and stops. It takes no steps, so the first question is already no.'],
          },
        }),
      ],
    },
    {
      key: 'nonit-ch2-what-helps-an-agent',
      title: 'What helps an agent do good work',
      lessons: [
        lesson({
          key: 'nonit-1-2-1',
          title: 'Five parts around an agent',
          intro:
            'An agent needs five parts around it to be useful. ' +
            'Reading: it takes in what is in front of it. Deciding: it works out what to do next. ' +
            'Acting: it does the step through software. Remembering: it keeps notes on what worked. The model itself does not change. ' +
            'Passing on: it tells the next person what they need to know. ' +
            'A careful worker uses the same five parts in any job.',
          introduces: ['five parts'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Water on the floor under the Maple Mart salad stand.\n\n' +
              '  Reading      Grace sees water under the salad stand\n' +
              '  Deciding     it is a leak, not a spill\n' +
              '  Acting       she puts out the wet floor sign and shuts the water off\n' +
              '  Remembering  the pipe leaks when the water is turned up high\n' +
              '  Passing on   she tells the evening team',
          },
          tryIt: {
            prompt: 'Type the five parts, in order, with commas between them.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'reading', says: 'It starts with reading.' },
              { kind: 'contains', value: 'deciding', says: 'It has deciding.' },
              { kind: 'contains', value: 'acting', says: 'It has acting.' },
              { kind: 'contains', value: 'remembering', says: 'It has remembering.' },
              { kind: 'contains', value: 'passing on', says: 'It ends with passing on.' },
            ],
            expected: 'Yes: reading, deciding, acting, remembering, passing on.',
          },
          exercise: {
            question: 'Grace notes that the pipe leaks when the water is turned up high. Which part is that?',
            choices: ['Reading', 'Remembering', 'Passing on'],
            correctIndex: 1,
            reason: 'Keeping a note of what worked, or what went wrong, is remembering.',
          },
        }),
        lesson({
          key: 'nonit-1-2-2',
          title: 'Grounding: an answer you can check',
          intro:
            'Grounding means tying an answer to a fact somebody can check, like a number on a list. ' +
            '“The fridge is fine” is a guess. ' +
            '“The thermometer list says 37°F at 7 am” is grounded. ' +
            'A good agent looks the fact up before it says anything. ' +
            'Answer only from what was found. If the list has nothing on it, say so instead of guessing.',
          introduces: ['grounding'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Milo asks: Is the salad fridge cold enough for the inspector?\n\n' +
              'A guess\n' +
              '  It should be, it usually is.\n\n' +
              'Grounded, in the Maple Mart produce section\n' +
              '  The thermometer list says 37°F at 7 am. Safe is 34°F to 40°F.\n\n' +
              'Nothing found: the list has no reading for the deli fridge today\n' +
              '  Wrong: The deli fridge is at 38°F.\n' +
              '  Right: The list has no reading for the deli fridge today.',
          },
          tryIt: {
            prompt: 'Write a grounded answer about the salad fridge. Name a number you could check.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'fridge', says: 'It is about the fridge.' },
              { kind: 'containsAny', values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], says: 'It names a number somebody can check.' },
            ],
            expected: 'Yes. A number from the list is a fact somebody can check.',
          },
          exercise: {
            question: 'Milo asks about the salad fridge. Which answer is grounded?',
            choices: ['The fridge is always fine', 'The thermometer list shows 37°F at 7 am', 'Nobody has complained'],
            correctIndex: 1,
            reason: 'It names a fact on a list that anybody can check.',
          },
        }),
        lesson({
          key: 'nonit-1-2-3',
          title: 'Some steps wait for a yes',
          intro:
            'Approval is a person saying yes before a step goes ahead. ' +
            'An agent may look things up alone. ' +
            'A step that is hard to undo waits for approval, like throwing food away or spending money. ' +
            'At work, you check with your manager in the same way.',
          introduces: ['approval'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Grace finds a crate of soft pears at Maple Mart.\n\n' +
              '  1  the agent checks the date on the crate\n' +
              '  2  it writes a waste note: 1 crate of pears\n' +
              '  3  it waits until Milo says yes\n' +
              '  4  Milo says yes, so the pears go to the food bank',
          },
          tryIt: {
            prompt: 'Write the message the agent sends Milo before the pears go. Ask for his yes.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'yes', says: 'It asks for a yes.' },
              { kind: 'isQuestion', says: 'It is a question.' },
            ],
            expected: 'Yes. The pears wait until Milo gives his approval.',
          },
          exercise: {
            question: 'Which step with the soft pears needs Milo’s approval first?',
            choices: ['Reading the date on the crate', 'Sending a whole crate of pears away', 'Counting the crates in the back'],
            correctIndex: 1,
            reason: 'Sending food away is hard to undo, so a person says yes first.',
          },
        }),
        lesson({
          key: 'nonit-1-2-4',
          title: 'One agent or several',
          intro:
            'Start with one agent. It is easier to follow and to fix. ' +
            'One agent suits a single question or a short note. ' +
            'Several agents working together are called a multi-agent setup. ' +
            'Use several only when a job has separate parts that can run at the same time. ' +
            'Each handoff can lose a detail, so somebody checks the finished work, as a supervisor would.',
          introduces: ['multi-agent'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Job: get Maple Mart ready for the summer fruit season\n\n' +
              'Multi-agent, with one manager agent\n' +
              '  the stock agent   counts the fruit crates, and only counts\n' +
              '  a second agent    plans longer summer hours for the team\n' +
              '  a third agent     writes the new shelf labels\n' +
              '  the order agent   is the only agent that places orders\n' +
              '  the manager agent joins the work, and Grace checks it\n\n' +
              'A detail can drop out at every handoff.',
          },
          tryIt: {
            prompt: 'In one sentence, say when several agents help more than one.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['same time', 'at once', 'separate'], says: 'It says the parts are separate or run at the same time.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. Several agents help when the parts are separate and can run at the same time.',
          },
          exercise: {
            question: 'Grace wants a short note about tomorrow’s van. One agent or several?',
            choices: ['One agent', 'Several agents', 'Five agents and a manager'],
            correctIndex: 0,
            reason: 'A short single job is easier to follow and fix with one agent.',
          },
        }),
        lesson({
          key: 'nonit-1-2-5',
          title: 'A skill: one job, written down as steps',
          intro:
            'A skill is one job the agent knows how to do well, written down as steps. ' +
            'Think of a recipe card in a kitchen: the same card works every time. ' +
            'More skills mean more jobs the agent can do. ' +
            'In any trade, a good worker learns jobs the same way, one at a time.',
          introduces: ['skill'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Skill card in the Maple Mart produce section\n' +
              '  Job: the morning fridge check\n' +
              '  1  read each fridge’s thermometer\n' +
              '  2  compare it with the safe range, 34°F to 40°F\n' +
              '  3  if one is warm, tell Grace at once\n' +
              '  4  write every reading on the fridge list',
          },
          tryIt: {
            prompt: 'Write a skill card for one small job in your own work. Start with Job: and number two steps.',
            starter: 'Job: ',
            rules: [
              { kind: 'contains', value: 'job:', says: 'It names the job.' },
              { kind: 'contains', value: '1', says: 'It has a step 1.' },
              { kind: 'contains', value: '2', says: 'It has a step 2.' },
            ],
            expected: 'Yes. One job, written down as steps, is a skill.',
          },
          exercise: {
            question: 'Which of these could Grace write down as a skill?',
            choices: ['Keep the fruit looking nice', 'Job: unload the van. 1 check the crate list. 2 stack the crates in the cold room.', 'Be careful on busy days'],
            correctIndex: 1,
            reason: 'A skill is one job written down as steps.',
          },
        }),
      ],
    },
    {
      key: 'nonit-ch3-memory-and-the-goal',
      title: 'Remembering, the reading limit, and working toward a goal',
      lessons: [
        lesson({
          key: 'nonit-1-3-1',
          title: 'Why an agent forgets',
          intro:
            'A model keeps nothing from one question to the next. ' +
            'Each new question starts empty, unless the software sends the facts again. ' +
            'The record is the set of facts the software keeps, outside the model. ' +
            'If nobody writes down a box a customer asked to be kept, nobody remembers it on Friday.',
          introduces: ['record'],
          uses: ['model', 'agent'],
          example: {
            mono: true,
            text:
              'Monday, at the Maple Mart fruit stand\n' +
              '  Joe Okafor asks Grace to keep a box of ripe mangoes\n' +
              '  the record: Friday, one box of mangoes, name Okafor\n\n' +
              'Friday, nothing sent back\n' +
              '  the agent knows of no mangoes\n\n' +
              'Friday, the record sent back\n' +
              '  the agent reminds Grace to set the box aside',
          },
          tryIt: {
            prompt: 'Write what the record must hold, so the mangoes are kept for Friday.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'friday', says: 'It names the day.' },
              { kind: 'contains', value: 'mango', says: 'It names what is kept.' },
            ],
            expected: 'Yes. The agent knows about the box only if the record is sent back.',
          },
          exercise: {
            question: 'Why did the agent not know about the mangoes on Friday?',
            choices: ['The model was broken', 'The record was not sent back with Friday’s question', 'Joe Okafor forgot to ask'],
            correctIndex: 1,
            reason: 'A model keeps nothing between questions unless the software sends it back.',
          },
        }),
        lesson({
          key: 'nonit-1-3-2',
          title: 'Memory is built, not automatic',
          intro:
            'Memory is what the software stores for an agent to use later. ' +
            'It does not happen by itself: somebody has to build it. ' +
            'Some of it is facts that stay true, like Grace being certified to drive the forklift. ' +
            'Some of it is a diary of what happened, like the day the cold room door stuck. ' +
            'Software that searches stored notes is a place to keep memory, not the memory itself. ' +
            'A stored fact can be wrong or go out of date, so somebody updates it, removes it, or corrects it.',
          introduces: ['memory'],
          uses: ['agent', 'record'],
          example: {
            mono: true,
            text:
              'What Maple Mart’s software keeps about Grace\n\n' +
              '  facts    certified to drive the forklift\n' +
              '           leads the fresh produce section\n' +
              '  diary    Wednesday: the cold room door stuck at 2 pm\n' +
              '           Wednesday: Grace freed it and wrote it down\n\n' +
              'Out of date: the forklift certificate ends in June.\n' +
              '  Give the fact an end date, and update it when Grace renews.',
          },
          tryIt: {
            prompt: '“Grace is certified to drive the forklift.” Is that a fact or a diary note? Type one word: facts or diary.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'facts', says: 'It stays true, so it is kept with the facts.' },
            ],
            expected: 'Facts. It stays true from week to week.',
          },
          exercise: {
            question: 'Does an agent remember that Grace may drive the forklift, by itself?',
            choices: ['Yes, always', 'Only if the memory was built and the fact stored', 'Only on weekdays'],
            correctIndex: 1,
            reason: 'Memory is built and stored by the software, never automatic.',
          },
        }),
        lesson({
          key: 'nonit-1-3-3',
          title: 'Your hours, written down: a timesheet',
          intro:
            'A timesheet is the record of the hours you worked, day by day, for one week. ' +
            'You are paid from it, so it must be right. ' +
            'An agent can add up the hours, but only from what was written down. ' +
            'You check it before anybody signs it.',
          introduces: ['timesheet'],
          uses: ['record', 'agent'],
          example: {
            mono: true,
            text:
              'Grace’s week at Maple Mart\n' +
              '  Monday      7 to 3     8 hours\n' +
              '  Thursday    7 to 3     8 hours\n' +
              '  Saturday    6 to 12    6 hours\n' +
              '  total                  22 hours',
          },
          tryIt: {
            prompt: 'Grace’s next week is 8, 7 and 5 hours. Type the total as a number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '20', says: 'Eight, seven and five make twenty.' },
            ],
            expected: '20. She checks the timesheet says the same before it is signed.',
          },
          exercise: {
            question: 'Grace’s timesheet shows Saturday as 7 hours, but she worked 6. What should she do?',
            choices: ['Leave it, it is close', 'Ask for it to be fixed before it is signed', 'Take an hour off Monday'],
            correctIndex: 1,
            reason: 'A timesheet must match the hours worked before anybody signs it.',
          },
        }),
        lesson({
          key: 'nonit-1-3-4',
          title: 'The context window: how much it can read at once',
          intro:
            'The context window is everything the model reads for one question. ' +
            'It holds the instructions, the chat so far, any notes, and room for the answer. ' +
            'Think of it as a budget: it has a limit. ' +
            'The budget is counted in tokens, which are small pieces of words. ' +
            'A key fact in the middle of a long pile is missed more often than one at the start or end. ' +
            'More to read also takes longer, just as a long pile of notes does for a person.',
          introduces: ['context window'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Grace sends three months of Maple Mart team messages in one question.\n\n' +
              '  first month    read closely\n' +
              '  second month   the middle, often skimmed\n' +
              '  third month    read closely\n\n' +
              'The message that the van now comes at 5 am sits in month 2.',
          },
          tryIt: {
            prompt: 'Grace has one key message in three months of them. Where should it go? Type start, middle or end.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['start', 'end', 'first', 'last', 'beginning'], says: 'The start or the end is read best.' },
              { kind: 'maxWords', value: 3, says: 'It has three words or fewer.' },
            ],
            expected: 'Yes. The start or the end is read best, and the middle is easy to miss.',
          },
          exercise: {
            question: 'Grace uses a bigger context window. Is nothing in the middle missed now?',
            choices: ['Yes, always', 'No, the middle is still easier to miss', 'Only for short notes'],
            correctIndex: 1,
            reason: 'Bigger windows help, but the middle is still the easiest place to miss.',
          },
        }),
        lesson({
          key: 'nonit-1-3-5',
          title: 'Sending less, and the move-it test',
          intro:
            'Send only what this question needs. Put the instructions at the top. ' +
            'Put the most important message first, and ask the question again at the end. ' +
            'A few good messages beat a big pile. ' +
            'Then try the move-it test: move the key message to the top and ask again. ' +
            'If the answer changes, where it sat was the problem, not the fact itself. ' +
            'When a long chat outgrows the window, the software swaps its oldest part for a short summary that keeps the key facts.',
          introduces: ['move-it test'],
          uses: ['context window'],
          example: {
            mono: true,
            text:
              'Grace’s question about Maple Mart, in order\n' +
              '  1  the instructions come first\n' +
              '  2  the month 2 message: the van now comes at 5 am\n' +
              '  3  two more short messages that matter\n' +
              '  4  the question again: what time does the van come now?',
          },
          tryIt: {
            prompt: 'The answer changed when Grace moved the van message to the top. What was the problem? Type a few words.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['place', 'order', 'position', 'middle', 'where'], says: 'It names where the message sat.' },
              { kind: 'maxWords', value: 4, says: 'It has four words or fewer.' },
            ],
            expected: 'Where it sat. The fact was there, but its place changed the answer.',
          },
          exercise: {
            question: 'The agent keeps missing the new van time in three months of messages. What is the best fix?',
            choices: ['Send all three months again', 'Send fewer messages, with the key one first', 'Ask the same thing twice'],
            correctIndex: 1,
            reason: 'A few good messages, with the key one first, are read best.',
          },
        }),
        lesson({
          key: 'nonit-1-3-6',
          title: 'The same ideas at work: Etyme',
          intro:
            'Etyme is a system that keeps the facts of contract work in one place. ' +
            'It is a real product, made by the company that made this course, and it is shown here only as an example. ' +
            'Its record holds where you work, each timesheet you file and each paper you sign. ' +
            'The ideas in this level work the same way there, in any line of work. ' +
            'Your hours are grounded in what you filed, and your week waits for a person’s approval before you are paid.',
          introduces: ['Etyme'],
          uses: ['record', 'timesheet', 'grounding', 'approval'],
          example: {
            mono: true,
            text:
              'Grace at Maple Mart               A worker in Etyme\n' +
              '  hours on the team’s weekly list    a timesheet she files\n' +
              '  Milo says yes to the waste note    a person approves her week\n' +
              '  the box kept for Joe Okafor       the record of her work',
          },
          tryIt: {
            prompt: 'In one sentence, say what Etyme keeps. Use the word record or the word facts.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['record', 'facts'], says: 'It names the record or the facts.' },
              { kind: 'minWords', value: 6, says: 'It has at least six words.' },
            ],
            expected: 'Yes. Etyme keeps one record of your work in one place.',
          },
          exercise: {
            question: 'In Etyme, what must a person say yes to before you are paid?',
            choices: ['Your page', 'Your week of hours', 'The papers you have read'],
            correctIndex: 1,
            reason: 'Your week of hours waits for a person’s approval before you are paid.',
          },
        }),
        lesson({
          key: 'nonit-1-3-7',
          title: 'Agentic: step by step toward a goal',
          intro:
            'A chatbot gives one reply to one prompt, and then it stops. ' +
            'Agentic means working step by step toward a goal, and checking as you go. ' +
            'It is how an agent works when it does a whole task, not just one answer. ' +
            'Each step uses a skill and the record. ' +
            'It stops when the goal is met, or when a person must say yes, the way a good worker does.',
          introduces: ['agentic'],
          uses: ['chatbot', 'prompt', 'reply', 'agent', 'skill', 'record'],
          example: {
            mono: true,
            text:
              'Goal: every shelf in the Maple Mart fruit aisle has its new label by Saturday\n' +
              '  step 1   read the shelf list        check: 12 labels are missing\n' +
              '  step 2   print the labels, and the team puts them up   check: 9 are up\n' +
              '  step 3   ask Grace about the last 3     check: all are up\n' +
              '  every shelf has its label, so it stops',
          },
          tryIt: {
            prompt: 'Twelve labels were missing. The agent checks, and nine are up. How many are still missing? Type the number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '3', says: 'Twelve missing, less nine put up, leaves three.' },
            ],
            expected: 'Three. It checked after the step, so it works only on the labels still missing.',
          },
          exercise: {
            question: 'Which of these is done in an agentic way?',
            choices: ['Giving one reply to one prompt', 'Taking a step, checking, then choosing the next step until the goal is met', 'Printing the van’s crate list every morning'],
            correctIndex: 1,
            reason: 'Agentic work moves step by step toward a goal and checks as it goes.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'nonit-simple-project',
    title: 'Plan one task from your own working day',
    checklist: [
      'Described one task from your own working day in one sentence',
      'Named its steps, and marked which are routine',
      'Named the five parts for that task',
      'Wrote one skill card for the task, with numbered steps',
      'Said which facts must go in the record',
      'Marked every step that waits for a person’s yes',
      'Checked one week of your hours adds up on a timesheet',
    ],
    /** The chapter of this level each step uses, counted from 0: a step opens once that chapter's lessons are done. */
    stepChapters: [0, 0, 1, 1, 2, 1, 2],
  },
}

/** For each try-it: one input its rules accept and one they refuse. */
export const NON_IT_SIMPLE_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'nonit-1-1-1': { right: 'How do I keep salad leaves fresh longer?', wrong: 'Salad?' },
  'nonit-1-1-2': { right: 'What time does the delivery van come on Monday?', wrong: 'Tell me about the shop.' },
  'nonit-1-1-3': { right: 'A model learned from a huge amount of text.', wrong: 'A model learned from the fridge.' },
  'nonit-1-1-4': { right: 'software', wrong: 'model' },
  'nonit-1-1-5': { right: 'Every morning Grace checks the fridge thermometers.', wrong: 'Grace sells fruit.' },
  'nonit-1-1-6': { right: 'An agent does the steps of a small job for Grace.', wrong: 'An agent is helpful.' },
  'nonit-1-2-1': { right: 'reading, deciding, acting, remembering, passing on', wrong: 'reading, acting' },
  'nonit-1-2-2': { right: 'The fridge read 37°F at 7 am.', wrong: 'The fridge is probably fine.' },
  'nonit-1-2-3': { right: 'Milo, may the soft pears go to the food bank? Say yes to go ahead.', wrong: 'Threw the pears out.' },
  'nonit-1-2-4': { right: 'When the parts are separate and run at the same time.', wrong: 'More agents are always better.' },
  'nonit-1-2-5': { right: 'Job: wipe the scales. 1 turn them off. 2 wipe them with a damp cloth.', wrong: 'Job: be tidy.' },
  'nonit-1-3-1': { right: 'Friday, one box of mangoes for Joe Okafor.', wrong: 'A customer came by.' },
  'nonit-1-3-2': { right: 'facts', wrong: 'diary' },
  'nonit-1-3-3': { right: '20', wrong: '21' },
  'nonit-1-3-4': { right: 'start', wrong: 'middle' },
  'nonit-1-3-5': { right: 'where it sat', wrong: 'the model' },
  'nonit-1-3-6': { right: 'Etyme keeps the record of my work in one place.', wrong: 'Etyme sells fruit.' },
  'nonit-1-3-7': { right: '3', wrong: '9' },
}
