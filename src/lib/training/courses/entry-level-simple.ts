import type { Lesson, Level } from './types'

/**
 * Entry Level, level 1: Simple (chapters 1 to 3). The same ideas as the IT
 * track's first level, pitched for a person starting her first job: no IT
 * background, plainer words, everyday moments. Every example is our own:
 * Nia, who has just started work at Maple Mart, the small grocery Milo owns.
 * Her examples are her first weeks (shifts, the till, a cake order, her
 * hours), never the IT track's milk, eggs and dairy orders.
 *
 * Agent is built in chapter 1, skill in chapter 2, agentic in chapter 3, and
 * none of the three words is said before its lesson (`foundationGaps`).
 */

/** The order this level builds its terms in: one new idea a lesson. */
export const ENTRY_SIMPLE_GLOSSARY: readonly string[] = [
  'chatbot', 'prompt', 'model', 'reply', 'routine step', 'agent',
  'five parts', 'grounding', 'approval', 'multi-agent', 'skill',
  'record', 'memory', 'timesheet', 'context window', 'move-it test', 'Etyme', 'agentic',
]

/** "What you will be good at": plain verbs. Opens the track. */
export const ENTRY_LEVEL_GOOD_AT: string[] = [
  'Explain how a helper that finishes a job differs from a chat that only answers',
  'Write a clear question to a chatbot and check what comes back',
  'Say which steps at work need a person’s yes first',
  'Read your own week of hours and check it adds up',
  'Plan one small job at work as a list of steps',
]

/** A lesson with no video yet: its slot reads Video coming. */
const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

export const ENTRY_LEVEL_SIMPLE: Level = {
  key: 'simple',
  title: 'Simple',
  chapters: [
    {
      key: 'entry-ch1-from-answering-to-doing',
      title: 'Your first helper: from answering to doing',
      lessons: [
        lesson({
          key: 'entry-1-1-1',
          title: 'A chat that only answers',
          intro:
            'Nia has just started her first job, at the till in Maple Mart. ' +
            'Before her shift, she types into a chat on her phone: “How do I greet a customer?” ' +
            'A chatbot is a program that answers typed questions in a chat. ' +
            'It writes one answer, and then it stops. Greeting the customer is still Nia’s job.',
          introduces: ['chatbot'],
          uses: [],
          example: {
            mono: true,
            text:
              'Nia types, on her first morning at Maple Mart\n' +
              '  How do I greet a customer?\n\n' +
              'The chatbot writes back\n' +
              '  Smile, say hello, and ask if they found everything.\n\n' +
              'Then it stops. Nia does the greeting.',
          },
          tryIt: {
            prompt: 'Type one question Nia could ask a chatbot about her first day at work. Use at least five words.',
            starter: '',
            rules: [
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A chatbot reads a question like that and writes one answer.',
          },
          exercise: {
            question: 'The card reader stops, and Nia asks a chatbot what to tell the line of customers. Who speaks to the customers?',
            choices: ['The chatbot, once it has answered', 'Nia, using the answer it wrote', 'Nobody until the reader works'],
            correctIndex: 1,
            reason: 'A chatbot writes one answer and stops, so the doing is still left to Nia.',
          },
        }),
        lesson({
          key: 'entry-1-1-2',
          title: 'The prompt: the words you send',
          intro:
            'The words you send to a chatbot are called a prompt. ' +
            'A clear prompt asks one thing and says what it is about. ' +
            '“Help me with work” gets a vague answer. ' +
            '“What should I check before I open the till?” gets a useful one.',
          introduces: ['prompt'],
          uses: ['chatbot'],
          example: {
            mono: true,
            text:
              'Too vague to help\n' +
              '  Help me with work.\n\n' +
              'A clear prompt from Nia\n' +
              '  What should I check before I open the till at Maple Mart?',
          },
          tryIt: {
            prompt: 'Rewrite “Tell me about work” so it asks one thing about Nia’s lunch break.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'break', says: 'It says what it is about: the lunch break.' },
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'maxWords', value: 14, says: 'It has fourteen words or fewer.' },
            ],
            expected: 'A clear prompt: one question, about one thing.',
          },
          exercise: {
            question: 'Which prompt will get Nia a useful answer?',
            choices: ['Work stuff?', 'How long is a lunch break on an eight-hour shift?'],
            correctIndex: 1,
            reason: 'It asks one thing and says which shift.',
          },
        }),
        lesson({
          key: 'entry-1-1-3',
          title: 'The model: where the answer comes from',
          intro:
            'Inside most chatbots there is a model. ' +
            'A model is a program that learned how words go together by reading a huge amount of text. ' +
            'It writes an answer one likely word after another. ' +
            'It has never seen the staff room at Maple Mart. ' +
            'It knows only what it learned, and what your prompt tells it. ' +
            'When it does not know, it still answers in a sure voice, and it may make the answer up. ' +
            'A made-up answer like this is called a hallucination. ' +
            'So check what it says against the real list before you act on it.',
          introduces: ['model'],
          uses: ['chatbot', 'prompt'],
          example: {
            mono: true,
            text:
              'Nia asks: When is my break today?\n' +
              '  → the model picks likely words, one by one\n' +
              '  → a general answer about breaks\n\n' +
              'The model has never seen the Maple Mart shift list.\n' +
              'It knows the list only if Nia puts it in her prompt.\n\n' +
              'Nia asks: Who covers my shift on Saturday?\n' +
              '  the model: “Sam covers your Saturday shift.”\n' +
              '  It sounds sure. The shift list says Jo.\n' +
              '  The model made the name up. That is a hallucination. Check the shift list first.',
          },
          tryIt: {
            prompt: 'Finish the sentence in the box. What did the model learn from, long before Nia asked it anything?',
            starter: 'A model learned from ',
            rules: [
              { kind: 'containsAny', values: ['text', 'writing', 'words', 'language', 'reading'], says: 'It names what the model learned from.', also: ['internet', 'books', 'web pages', 'websites', 'articles'], missed: 'The model never saw the staff room at Maple Mart. It learned from something else, long before Nia asked. Read the lesson’s first lines again.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A model learned from text, not from the shop where Nia works.',
          },
          exercise: {
            question: 'The model says Sam covers Nia’s Saturday shift. The shift list says Jo. What is the model’s answer called?',
            choices: ['A prompt', 'A hallucination', 'The shift list’s name'],
            correctIndex: 1,
            reason: 'That is a hallucination: the model made the name up and said it in a sure voice.',
          },
        }),
        lesson({
          key: 'entry-1-1-4',
          title: 'The reply: words, or a request to do something',
          intro:
            'What comes back from the model is called a reply. A reply can be plain words for Nia. ' +
            'It can also be a request, such as “look up Nia’s shift on Friday.” ' +
            'The model cannot do that by itself. ' +
            'Ordinary software at Maple Mart does it and sends the answer back. ' +
            'Then the model writes its next reply with that answer in front of it.',
          introduces: ['reply'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Nia asks        When do I work on Friday?\n' +
              'Reply 1         a request: look up Nia’s Friday shift\n' +
              'The software    finds it on the Maple Mart shift list: 9 to 3\n' +
              'Reply 2         You work 9 to 3 on Friday.',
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
            question: 'A reply asks to look up Nia’s Friday shift. Who actually looks it up?',
            choices: ['The model, by itself', 'The software at Maple Mart', 'Nobody can look it up'],
            correctIndex: 1,
            reason: 'The model only asks, and ordinary software does the work and sends the answer back.',
          },
        }),
        lesson({
          key: 'entry-1-1-5',
          title: 'The same steps every time: a routine step',
          intro:
            'A routine step is a task done the same way every time. ' +
            'Every night at closing, Maple Mart’s software prints tomorrow’s shift list for the staff room. ' +
            'Somebody wrote those steps once, and they never change. ' +
            'Other helpers choose their next step while they work. ' +
            'Most useful helpers sit somewhere between the two.',
          introduces: ['routine step'],
          uses: [],
          example: {
            mono: true,
            text:
              'The same every night: routine\n' +
              '  9:00 pm   Maple Mart closes\n' +
              '  9:05 pm   print tomorrow’s shift list\n\n' +
              'Picked on the day, while it works\n' +
              '  a cashier calls in sick at 7 am\n' +
              '  so the helper asks who is free to come in',
          },
          tryIt: {
            prompt: 'Type one routine step from a job like Nia’s. Say how often it happens.',
            starter: 'Every ',
            rules: [
              { kind: 'containsAny', values: ['every', 'each', 'always', 'daily', 'weekly'], says: 'It says how often: the same way each time.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A task done the same way each time is a routine step.',
          },
          exercise: {
            question: 'Which task at Maple Mart is done the same way every time?',
            choices: ['Finding cover for a sick cashier', 'Printing the shift list every night', 'Helping a lost child find a parent'],
            correctIndex: 1,
            reason: 'It is done the same way every night, so software can do it.',
          },
        }),
        lesson({
          key: 'entry-1-1-6',
          title: 'An agent: a helper that does the steps',
          intro:
            'A chatbot answers you and stops. An agent is a helper that does not just answer: it does steps for you. ' +
            'It looks things up, uses tools, and finishes a small job. ' +
            'It works in a loop: it picks a step, a tool does that step, it reads what happened, and it picks again. ' +
            'An agent has limits: a limit on how many steps it may take, and a person’s yes before anything risky. ' +
            'To tell if something is an agent, ask three questions. Does it act, not just answer? ' +
            'Does it pick its own next step? Does what happened change what it does next? If all three answers are yes, it is an agent.',
          introduces: ['agent'],
          uses: ['chatbot', 'reply', 'routine step'],
          example: {
            mono: true,
            text:
              'The same message: A cashier is sick today.\n\n' +
              'A chatbot\n' +
              '  writes Milo one line of advice and is done\n\n' +
              'An agent on the Maple Mart shift list\n' +
              '  looks up who is off today: Nia and Sam\n' +
              '  sees Nia worked late last night\n' +
              '  asks Sam to come in, after Milo says yes\n' +
              '  puts Sam on the shift list\n' +
              '  done: the gap on the list is filled',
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
            question: 'Ask the three questions. Which one is an agent?',
            choices: ['A screen that shows the shift list', 'A helper that finds who is free, asks them in and updates the shift list', 'A chat that writes one answer'],
            correctIndex: 1,
            reason: 'It acts, picks its own next steps and changes course on what happened, so all three answers are yes and it is an agent.',
            whyNot: ['A screen only shows the list. It does not act, so the first question is already no.', '', 'A chat writes one answer and stops. It takes no steps, so the first question is already no.'],
          },
        }),
      ],
    },
    {
      key: 'entry-ch2-what-helps-an-agent',
      title: 'What helps an agent do good work',
      lessons: [
        lesson({
          key: 'entry-1-2-1',
          title: 'Five parts around an agent',
          intro:
            'An agent needs five parts around it to be useful. ' +
            'Reading: it takes in what is in front of it. Deciding: it works out what to do next. ' +
            'Acting: it does the step through software. Remembering: it keeps notes on what worked. The model itself does not change. ' +
            'Passing on: it tells the next person what they need to know. ' +
            'A new worker uses the same five parts on a first shift.',
          introduces: ['five parts'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'A customer leaves a blue scarf at the Maple Mart till.\n\n' +
              '  Reading      Nia sees the scarf on the counter\n' +
              '  Deciding     it goes in the lost and found box\n' +
              '  Acting       she writes it in the lost and found book\n' +
              '  Remembering  most things are picked up the next day\n' +
              '  Passing on   she tells the morning cashier',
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
            question: 'A shopper says the drinks cooler is leaking. Nia puts a wet-floor sign next to it. Which part is that?',
            choices: ['Reading', 'Acting', 'Passing on'],
            correctIndex: 1,
            reason: 'Seeing the leak was reading, and putting the sign out is the step itself, which is acting.',
          },
        }),
        lesson({
          key: 'entry-1-2-2',
          title: 'Grounding: an answer you can check',
          intro:
            'Grounding means tying an answer to a fact somebody can check, like a number on a list. ' +
            '“We have enough bags” is a guess. ' +
            '“The stock list says 3 boxes of bags” is grounded. ' +
            'A good agent looks the fact up before it says anything. ' +
            'Answer only from what was found. If the list has nothing on it, say so instead of guessing.',
          introduces: ['grounding'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Milo asks: Do we have enough paper bags for Saturday?\n\n' +
              'A guess\n' +
              '  Probably, we usually do.\n\n' +
              'Grounded, at Maple Mart\n' +
              '  The stock list says 3 boxes. Saturday uses about 2.\n\n' +
              'Nothing found: the stock list has no line for gift bags\n' +
              '  Wrong: We have plenty of gift bags.\n' +
              '  Right: The stock list does not show gift bags.',
          },
          tryIt: {
            prompt: 'Write a grounded answer about the paper bags. Name a number you could check.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'bags', says: 'It is about the bags.' },
              { kind: 'containsAny', values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], says: 'It names a number somebody can check.' },
            ],
            expected: 'Yes. A number from the list is a fact somebody can check.',
          },
          exercise: {
            question: 'Milo asks if there is enough tape for Saturday. The stock list has no line for tape. Which answer is grounded?',
            choices: ['We always have plenty of tape', 'The stock list does not show tape', 'About 2 rolls, probably'],
            correctIndex: 1,
            reason: 'When the list has nothing, a grounded answer says so instead of guessing.',
          },
        }),
        lesson({
          key: 'entry-1-2-3',
          title: 'Some steps wait for a yes',
          intro:
            'Approval is a person saying yes before a step goes ahead. ' +
            'An agent may look things up alone. ' +
            'A step that is hard to undo waits for approval, like changing somebody’s shift or spending money. ' +
            'At work, you ask your manager in the same way.',
          introduces: ['approval'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Nia wants to swap her Saturday shift at Maple Mart with Sam.\n\n' +
              '  1  the agent checks Sam is free on Saturday\n' +
              '  2  it writes the swap\n' +
              '  3  it waits for Milo’s yes\n' +
              '  4  Milo says yes, so the swap goes on the list',
          },
          tryIt: {
            prompt: 'Write the message the agent sends Milo before it swaps the shift. Ask for his yes.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'yes', says: 'It asks for a yes.' },
              { kind: 'isQuestion', says: 'It is a question.' },
            ],
            expected: 'Yes. The swap waits until Milo gives his approval.',
          },
          exercise: {
            question: 'Which step needs Milo’s approval first?',
            choices: ['Reading the shift list', 'Swapping Nia’s shift with Sam’s', 'Counting the shifts this week'],
            correctIndex: 1,
            reason: 'Changing somebody’s shift is hard to undo, so a person says yes first.',
          },
        }),
        lesson({
          key: 'entry-1-2-4',
          title: 'One agent or several',
          intro:
            'Start with one agent. It is easier to follow and to fix. ' +
            'One agent suits a single question or a short note. ' +
            'Several agents working together are called a multi-agent setup. ' +
            'Use several only when a job has separate parts that can run at the same time. ' +
            'Each handoff can lose a detail, so somebody checks the finished work.',
          introduces: ['multi-agent'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Job: get Maple Mart ready for a new worker’s first week\n\n' +
              'Multi-agent, with one manager\n' +
              '  agent 1   lists the name badge and apron she needs\n' +
              '  agent 2   plans the first week of shifts\n' +
              '  agent 3   picks a buddy to show her around\n' +
              '  the manager joins the three, and Milo checks it\n\n' +
              'Every handoff can drop a detail.',
          },
          tryIt: {
            prompt: 'In one sentence, say when several agents help more than one.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['same time', 'at once', 'separate', 'together'], says: 'It says the parts are separate or run at the same time.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. Several agents help when the parts are separate and can run at the same time.',
          },
          exercise: {
            question: 'Nia wants a short note about tomorrow’s shift. One agent or several?',
            choices: ['One agent', 'Several agents', 'Five agents and a manager'],
            correctIndex: 0,
            reason: 'A short single job is easier to follow and fix with one agent.',
          },
        }),
        lesson({
          key: 'entry-1-2-5',
          title: 'A skill: one job, written down as steps',
          intro:
            'A skill is one job the agent knows how to do well, written down as steps. ' +
            'Think of a recipe card in a kitchen: the same card works every time. ' +
            'More skills mean more jobs the agent can do. ' +
            'A new worker learns the same way, one job card at a time.',
          introduces: ['skill'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Skill card at Maple Mart\n' +
              '  Job: find cover for a sick cashier\n' +
              '  1  read who called in sick\n' +
              '  2  find who is off and free\n' +
              '  3  ask Milo for a yes\n' +
              '  4  message the person and update the shift list',
          },
          tryIt: {
            prompt: 'Write a skill card for one small job at Maple Mart. Start with Job: and number two steps.',
            starter: 'Job: ',
            rules: [
              { kind: 'contains', value: 'job:', says: 'It names the job.' },
              { kind: 'contains', value: '1', says: 'It has a step 1.' },
              { kind: 'contains', value: '2', says: 'It has a step 2.' },
            ],
            expected: 'Yes. One job, written down as steps, is a skill.',
          },
          exercise: {
            question: 'Which of these is a skill?',
            choices: ['Be a good worker', 'Job: close the till. 1 count the cash. 2 lock the drawer.', 'Work hard on Saturdays'],
            correctIndex: 1,
            reason: 'A skill is one job written down as steps.',
          },
        }),
      ],
    },
    {
      key: 'entry-ch3-memory-and-the-goal',
      title: 'Remembering, the reading limit, and working toward a goal',
      lessons: [
        lesson({
          key: 'entry-1-3-1',
          title: 'Why an agent forgets',
          intro:
            'A model keeps nothing from one question to the next. ' +
            'Each new question starts empty, unless the software sends the facts again. ' +
            'The record is the set of facts the software keeps, outside the model. ' +
            'If nobody writes down a cake order, nobody remembers it on Saturday.',
          introduces: ['record'],
          uses: ['model', 'agent'],
          example: {
            mono: true,
            text:
              'Thursday, Nia’s shift at Maple Mart\n' +
              '  a customer orders a birthday cake for Saturday\n' +
              '  the record: Saturday, one cake, name Rosa\n\n' +
              'Saturday, nothing sent back\n' +
              '  the agent knows of no cake\n\n' +
              'Saturday, the record sent back\n' +
              '  the agent reminds the baker',
          },
          tryIt: {
            prompt: 'Write what the record must hold, so the cake is ready on Saturday.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'saturday', says: 'It names the day.' },
              { kind: 'contains', value: 'cake', says: 'It names the order.' },
            ],
            expected: 'Yes. The agent knows the order only if the record is sent back.',
          },
          exercise: {
            question: 'Why did the agent not know about Rosa’s cake on Saturday?',
            choices: ['The model was broken', 'The record was not sent back with Saturday’s question', 'Rosa forgot to ask'],
            correctIndex: 1,
            reason: 'A model keeps nothing between questions unless the software sends it back.',
          },
        }),
        lesson({
          key: 'entry-1-3-2',
          title: 'Memory is built, not automatic',
          intro:
            'Memory is what the software stores for an agent to use later. ' +
            'It does not happen by itself: somebody has to build it. ' +
            'Some of it is facts that stay true, like Nia never working Sundays. ' +
            'Some of it is a diary of what happened, like the day the till jammed. ' +
            'Software that searches stored notes is a place to keep memory, not the memory itself. ' +
            'A stored fact can be wrong or go out of date, so somebody updates it, removes it, or corrects it.',
          introduces: ['memory'],
          uses: ['agent', 'record'],
          example: {
            mono: true,
            text:
              'What Maple Mart’s software keeps about Nia\n\n' +
              '  facts    never works Sundays\n' +
              '           trained on the till\n' +
              '  diary    Tuesday: the till jammed at 4 pm\n' +
              '           Tuesday: Nia reset it and wrote it down\n\n' +
              'Out of date: in May Nia starts working Sundays.\n' +
              '  Update the fact the same day, or the agent plans her week wrong.',
          },
          tryIt: {
            prompt: '“Nia never works Sundays.” Is that a fact or a diary note? Type one word: facts or diary.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'facts', says: 'It stays true, so it is kept with the facts.' },
            ],
            expected: 'Facts. It stays true from week to week.',
          },
          exercise: {
            question: 'Does an agent remember Nia’s Sundays off by itself?',
            choices: ['Yes, always', 'Only if the memory was built and the fact stored', 'Only on Sundays'],
            correctIndex: 1,
            reason: 'Memory is built and stored by the software, never automatic.',
          },
        }),
        lesson({
          key: 'entry-1-3-3',
          title: 'Your hours, written down: a timesheet',
          intro:
            'A timesheet is the record of the hours you worked, day by day, for one week. ' +
            'Your employer pays you from it, so it must be right. ' +
            'An agent can add up the hours, but only from what was written down. ' +
            'You check it before anybody signs it.',
          introduces: ['timesheet'],
          uses: ['record', 'agent'],
          example: {
            mono: true,
            text:
              'Nia’s first week at Maple Mart\n' +
              '  Monday      9 to 3    6 hours\n' +
              '  Wednesday   9 to 3    6 hours\n' +
              '  Saturday    1 to 5    4 hours\n' +
              '  total                 16 hours',
          },
          tryIt: {
            prompt: 'Nia’s next week is 6, 5 and 4 hours. Type the total as a number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '15', says: 'Six, five and four make fifteen.' },
            ],
            expected: '15. She checks the timesheet says the same before it is signed.',
          },
          exercise: {
            question: 'Nia’s timesheet shows Saturday as 5 hours, but she worked 4. What should she do?',
            choices: ['Leave it, it is close', 'Ask for it to be fixed before it is signed', 'Add an hour to Monday'],
            correctIndex: 1,
            reason: 'A timesheet must match the hours worked before anybody signs it.',
          },
        }),
        lesson({
          key: 'entry-1-3-4',
          title: 'The context window: how much it can read at once',
          intro:
            'The context window is everything the model reads for one question. ' +
            'It holds the instructions, the chat so far, any notes, and room for the answer. ' +
            'Think of it as a budget: it has a limit. ' +
            'The budget is counted in tokens, which are small pieces of words. ' +
            'A key fact in the middle of a long pile is missed more often than one at the start or end. ' +
            'More to read also takes longer.',
          introduces: ['context window'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Nia sends a month of Maple Mart staff room messages in one question.\n\n' +
              '  first week          read closely\n' +
              '  second, third week  the middle, often skimmed\n' +
              '  last week           read closely\n\n' +
              'The message that closing moved to 8 pm sits in week 3.',
          },
          tryIt: {
            prompt: 'Nia has one key message in a month of them. Where should it go? Type start, middle or end.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['start', 'end', 'first', 'last', 'beginning'], says: 'The start or the end is read best.' },
              { kind: 'maxWords', value: 3, says: 'It has three words or fewer.' },
            ],
            expected: 'Yes. The start or the end is read best, and the middle is easy to miss.',
          },
          exercise: {
            question: 'Does a bigger context window mean nothing in the middle is missed?',
            choices: ['Yes, always', 'No, the middle is still easier to miss', 'Only for short messages'],
            correctIndex: 1,
            reason: 'Bigger windows help, but the middle is still the easiest place to miss.',
          },
        }),
        lesson({
          key: 'entry-1-3-5',
          title: 'Sending less, and the move-it test',
          intro:
            'Send only what this question needs. Put the instructions at the top. ' +
            'Put the most important message first, and ask the question again at the end. ' +
            'A few good messages beat a big pile. ' +
            'Then try the move-it test: move the key message to the top and ask again. ' +
            'If the answer changes, where it sat was the problem. ' +
            'When a long chat outgrows the window, the software swaps its oldest part for a short summary that keeps the key facts.',
          introduces: ['move-it test'],
          uses: ['context window'],
          example: {
            mono: true,
            text:
              'Nia’s question about Maple Mart, in order\n' +
              '  1  the instructions, at the top\n' +
              '  2  the week 3 message: closing moved to 8 pm\n' +
              '  3  two other short messages\n' +
              '  4  the question again: what time do we close now?',
          },
          tryIt: {
            prompt: 'The answer changed when Nia moved the closing message to the top. What was the problem? Type a few words.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['place', 'order', 'position', 'middle', 'where'], says: 'It names where the message sat.' },
              { kind: 'maxWords', value: 4, says: 'It has four words or fewer.' },
            ],
            expected: 'Where it sat. The fact was there, but its place changed the answer.',
          },
          exercise: {
            question: 'The agent keeps missing the closing time in a month of messages. What is the best fix?',
            choices: ['Send the whole month again', 'Send fewer messages, with the key one first', 'Ask louder'],
            correctIndex: 1,
            reason: 'A few good messages, with the key one first, are read best.',
          },
        }),
        lesson({
          key: 'entry-1-3-6',
          title: 'The same ideas at work: Etyme',
          intro:
            'Etyme is a system that keeps the facts of contract work in one place. ' +
            'It is a real product, made by the company that made this course, and it is shown here only as an example. ' +
            'Its record holds where you work, each timesheet you file and each paper you sign. ' +
            'The ideas in this level work the same way there. ' +
            'Your hours are grounded in what you filed, and your week waits for a person’s approval before you are paid.',
          introduces: ['Etyme'],
          uses: ['record', 'timesheet', 'grounding', 'approval'],
          example: {
            mono: true,
            text:
              'Nia at Maple Mart             A worker in Etyme\n' +
              '  hours on the staff room list   a timesheet she files\n' +
              '  Milo says yes to a swap        a person approves her week\n' +
              '  the cake order book            the record of her work',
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
            question: 'In Etyme, what waits for a person’s yes before you are paid?',
            choices: ['Opening your page', 'Your week of hours', 'Reading your contract'],
            correctIndex: 1,
            reason: 'Your week of hours waits for a person’s approval before you are paid.',
          },
        }),
        lesson({
          key: 'entry-1-3-7',
          title: 'Agentic: step by step toward a goal',
          intro:
            'A chatbot gives one reply to one prompt, and then it stops. ' +
            'Agentic means working step by step toward a goal, and checking as you go. ' +
            'It is how an agent works when it does a whole task, not just one answer. ' +
            'Each step uses a skill and the record. ' +
            'It stops when the goal is met, or when a person must say yes.',
          introduces: ['agentic'],
          uses: ['chatbot', 'prompt', 'reply', 'agent', 'skill', 'record'],
          example: {
            mono: true,
            text:
              'Goal: every shift at Maple Mart next week has a cashier\n' +
              '  step 1   read the shift list      check: 4 shifts are empty\n' +
              '  step 2   ask who is free          check: 3 are filled\n' +
              '  step 3   ask Milo about the last  check: all are filled\n' +
              '  every shift has a cashier, so it stops',
          },
          tryIt: {
            prompt: 'Four shifts were empty. The agent checks, and three are filled. How many are still empty? Type the number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '1', says: 'Four empty, less three filled, leaves one.' },
            ],
            expected: 'One. It checked after the step, so it works only on the shift still empty.',
          },
          exercise: {
            question: 'Which of these is working in an agentic way?',
            choices: ['Giving one reply to one prompt', 'Taking a step, checking, then choosing the next step until the goal is met', 'Printing the shift list every night'],
            correctIndex: 1,
            reason: 'Agentic work moves step by step toward a goal and checks as it goes.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'entry-simple-project',
    title: 'Plan one small job from your first week',
    checklist: [
      'Described one small job from a first week at Maple Mart in one sentence',
      'Named its steps, and marked which are routine',
      'Named the five parts for that job',
      'Wrote one skill card for the job, with numbered steps',
      'Said which facts must go in the record',
      'Marked every step that waits for a person’s yes',
      'Checked one week of hours adds up on a timesheet',
    ],
    /** The chapter of this level each step uses, counted from 0: a step opens once that chapter's lessons are done. */
    stepChapters: [0, 0, 1, 1, 2, 1, 2],
  },
}

/** For each try-it: one input its rules accept and one they refuse. */
export const ENTRY_SIMPLE_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'entry-1-1-1': { right: 'Where do I put my coat on my first day?', wrong: 'Coat?' },
  'entry-1-1-2': { right: 'How long is my lunch break on Friday?', wrong: 'Tell me about work.' },
  'entry-1-1-3': { right: 'A model learned from a huge amount of text.', wrong: 'A model learned from the staff room.' },
  'entry-1-1-4': { right: 'software', wrong: 'model' },
  'entry-1-1-5': { right: 'Every night Nia wipes down the till counter.', wrong: 'Nia helps customers.' },
  'entry-1-1-6': { right: 'An agent does the steps of a small job for Nia.', wrong: 'An agent is friendly.' },
  'entry-1-2-1': { right: 'reading, deciding, acting, remembering, passing on', wrong: 'reading, deciding' },
  'entry-1-2-2': { right: 'We have bags: the stock list says 3 boxes.', wrong: 'We probably have bags.' },
  'entry-1-2-3': { right: 'Milo, may I swap Nia and Sam on Saturday? Say yes to go ahead.', wrong: 'Swapped the shift.' },
  'entry-1-2-4': { right: 'When the parts are separate and run at the same time.', wrong: 'More agents are always better.' },
  'entry-1-2-5': { right: 'Job: restock bags. 1 count the boxes. 2 fill the till shelf.', wrong: 'Job: work hard.' },
  'entry-1-3-1': { right: 'Saturday, one birthday cake for Rosa.', wrong: 'A customer came in.' },
  'entry-1-3-2': { right: 'facts', wrong: 'diary' },
  'entry-1-3-3': { right: '15', wrong: '16' },
  'entry-1-3-4': { right: 'start', wrong: 'middle' },
  'entry-1-3-5': { right: 'where it sat', wrong: 'the model' },
  'entry-1-3-6': { right: 'Etyme keeps the record of my work in one place.', wrong: 'Etyme sells cakes.' },
  'entry-1-3-7': { right: '1', wrong: '3' },
}
