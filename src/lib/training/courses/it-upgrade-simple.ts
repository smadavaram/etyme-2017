import type { Lesson, Level } from './types'

/**
 * IT — Upgrade, level 1: Simple (chapters 1 to 3). From answering to doing:
 * what makes a helper an agent, the five parts around it, one agent or
 * several, why it forgets, and the context window as a budget. Every example
 * is our own: Milo, who owns Maple Mart, a small grocery.
 *
 * Each chapter closes with one of the three foundational terms, in order
 * (record 133): agent in chapter 1, skill in chapter 2, agentic in chapter
 * 3. None of the three words is said before the lesson that builds it;
 * `foundationGaps` in `./shape` holds every track to that.
 *
 * The level also builds the plain terms the Medium and Complex levels use
 * (chatbot, prompt, model, reply, routine step, record, timesheet, approval,
 * Etyme), each as a Maple Mart moment.
 */

/** The order this level builds its terms in: one new idea a lesson. */
export const SIMPLE_GLOSSARY: readonly string[] = [
  'chatbot', 'prompt', 'model', 'reply', 'routine step', 'agent',
  'five parts', 'grounding', 'approval', 'multi-agent', 'skill',
  'record', 'memory', 'timesheet', 'context window', 'move-it test', 'Etyme', 'agentic',
]

/** "What you will be good at": plain verbs. Opens the track and is recapped at its end. */
export const IT_UPGRADE_GOOD_AT: string[] = [
  'Explain how a helper that finishes a job differs from a chatbot that only answers',
  'Say what software remembers, and what fits in one request',
  'Write a clear request to a chatbot and check what comes back',
  'Say which tools software may use, and who owns each step',
  'Say what software may do alone and what needs a person’s yes',
]

/** A lesson with no video yet: its slot reads Video coming. */
const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

export const IT_UPGRADE_SIMPLE: Level = {
  key: 'simple',
  title: 'Simple',
  chapters: [
    {
      key: 'it-ch1-from-answering-to-doing',
      title: 'From answering to doing',
      lessons: [
        lesson({
          key: 'it-1-1-1',
          title: 'A chat that only answers',
          intro:
            'Milo owns Maple Mart, a small grocery. One morning the milk shelf is half empty. ' +
            'He types into a chat on his laptop: “Milk is short today. What now?” ' +
            'A chatbot is a program that answers typed questions in a chat. ' +
            'It writes one answer, and then it stops. Calling the dairy is still Milo’s job.',
          introduces: ['chatbot'],
          uses: [],
          example: {
            mono: true,
            text:
              'Milo at Maple Mart types\n' +
              '  Milk is short today. What now?\n\n' +
              'The chatbot answers\n' +
              '  Call the dairy and ask for an early delivery.\n\n' +
              'Then it stops. Milo makes the call.',
          },
          tryIt: {
            prompt: 'Type one question Milo could ask a chatbot about his shop. Use at least five words.',
            starter: '',
            rules: [
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A chatbot reads a question like that and writes one answer.',
          },
          exercise: {
            question: 'The milk is running short, and Milo asks a chatbot what to do. What does the chatbot do?',
            choices: ['It calls the dairy and orders milk', 'It writes one answer and stops', 'It fills the shelf'],
            correctIndex: 1,
            reason: 'A chatbot only answers, so the doing is still left to Milo.',
          },
        }),
        lesson({
          key: 'it-1-1-2',
          title: 'The prompt: what Milo sends',
          intro:
            'The text you send to a chatbot is a prompt. A clear prompt asks one thing and names what it is about. ' +
            '“Help with the shop” gets a vague answer. ' +
            '“Which three items run out first on Saturdays?” gets a useful one.',
          introduces: ['prompt'],
          uses: ['chatbot'],
          example: {
            mono: true,
            text:
              'A vague prompt\n' +
              '  Help with the shop.\n\n' +
              'A clear prompt from Milo\n' +
              '  Which three items at Maple Mart run out first on Saturdays?',
          },
          tryIt: {
            prompt: 'Rewrite “Tell me about stock” so it asks one thing about the bread at Maple Mart.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'bread', says: 'It says what it is about: the bread.' },
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'maxWords', value: 14, says: 'It has fourteen words or fewer.' },
            ],
            expected: 'A clear prompt: one question, about one thing.',
          },
          exercise: {
            question: 'Which is the clearer prompt?',
            choices: ['Stuff about eggs?', 'How many eggs did Maple Mart sell last week?'],
            correctIndex: 1,
            reason: 'It asks one thing and says which week.',
          },
        }),
        lesson({
          key: 'it-1-1-3',
          title: 'The model: where the words come from',
          intro:
            'Behind most chatbots sits a model. ' +
            'A model is a program that learned the patterns of language from a great deal of text. ' +
            'It writes an answer by choosing likely next words, one after another. ' +
            'It has never seen the shelves at Maple Mart. ' +
            'It knows only what it learned and what the prompt tells it. ' +
            'When it does not know, it still writes a fluent answer in a confident voice, and it may make the answer up. ' +
            'A made-up answer like this is called a hallucination. ' +
            'So check any figure it gives against the stock sheet before you use it.',
          introduces: ['model'],
          uses: ['chatbot', 'prompt'],
          example: {
            mono: true,
            text:
              'Milo’s prompt\n' +
              '  → the model chooses likely words, one by one\n' +
              '  → an answer about milk in general\n\n' +
              'The model has not seen the Maple Mart stock sheet.\n' +
              'It knows the sheet only if Milo puts it in the prompt.\n\n' +
              'Milo asks: How many cartons of milk came on Tuesday?\n' +
              '  the model: “Twelve cartons of milk arrived on Tuesday.”\n' +
              '  It sounds sure. The delivery note says 8.\n' +
              '  The model made the number up. That is a hallucination. Check the note first.',
          },
          tryIt: {
            prompt: 'Finish the sentence in the box. What did the model learn from, long before Milo asked it anything?',
            starter: 'A model learned from ',
            rules: [
              { kind: 'containsAny', values: ['text', 'writing', 'words', 'language'], says: 'It names what the model learned from.', also: ['internet', 'books', 'web pages', 'websites', 'articles'], missed: 'The model never saw Maple Mart’s stock sheet. It learned from something else, long before Milo asked. Read the lesson’s first lines again.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A model learned from text, not from Milo’s shop.',
          },
          exercise: {
            question: 'The model says 12 cartons of milk came on Tuesday. The delivery note says 8. What is the model’s answer called?',
            choices: ['A prompt', 'A hallucination', 'The stock sheet’s count'],
            correctIndex: 1,
            reason: 'That is a hallucination: the model made the number up and said it in a sure voice.',
          },
        }),
        lesson({
          key: 'it-1-1-4',
          title: 'The reply: an answer, or a request to run something',
          intro:
            'The text that comes back from the model is a reply. A reply can be plain words for Milo. ' +
            'It can also be a request, such as “look up today’s milk count.” ' +
            'The model cannot run that request itself. ' +
            'Ordinary software at Maple Mart runs it and sends the result back. ' +
            'Then the model writes its next reply with that result in front of it. ' +
            'The model asks, the software does the work, and the result comes back.',
          introduces: ['reply'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Milo asks       How much milk is left?\n' +
              'Reply 1         a request: look up the milk count\n' +
              'The software    runs it at Maple Mart: 14 cartons\n' +
              'Reply 2         There are 14 cartons, about half a day.',
          },
          tryIt: {
            prompt: 'Who runs the request inside a reply? Type one word: model or software.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'software', says: 'The model only asks. Ordinary software runs the request.' },
            ],
            expected: 'Software. The model only asks, and ordinary software does the work and sends the result back.',
          },
          exercise: {
            question: 'A reply asks to send an order to the dairy. Who actually sends it?',
            choices: ['The model, by itself', 'The software at Maple Mart, which runs the request', 'Nobody can send it'],
            correctIndex: 1,
            reason: 'The model only asks, and ordinary software runs the request and sends back the result.',
          },
        }),
        lesson({
          key: 'it-1-1-5',
          title: 'Steps written in advance: a routine step',
          intro:
            'A routine step is a task done the same way every time. ' +
            'Every Monday, the software at Maple Mart counts the shelves and prints a list of what to order. ' +
            'Somebody wrote those steps in advance, and they never change. That is one end of a line. ' +
            'At the other end, the software picks its own next step while it works. ' +
            'Most useful helpers sit somewhere between the two ends.',
          introduces: ['routine step'],
          uses: [],
          example: {
            mono: true,
            text:
              'Written in advance: routine\n' +
              '  Monday 7:00   count the shelves at Maple Mart\n' +
              '  Monday 7:05   print the list of what to order\n' +
              '  the same steps every week\n\n' +
              'Chosen while it works\n' +
              '  milk is low and the dairy is late\n' +
              '  so Milo’s helper asks a second dairy',
          },
          tryIt: {
            prompt: 'Type one routine step from a shop like Maple Mart. Say how often it happens.',
            starter: 'Every ',
            rules: [
              { kind: 'containsAny', values: ['every', 'each', 'always', 'daily', 'weekly'], says: 'It says how often: the same way each time.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A task done the same way each time is a routine step.',
          },
          exercise: {
            question: 'Which of these is a routine step at Maple Mart?',
            choices: ['Choosing a new supplier', 'Printing the Monday order list', 'Calming an upset customer'],
            correctIndex: 1,
            reason: 'It is done the same way every week, so software can do it.',
          },
        }),
        lesson({
          key: 'it-1-1-6',
          title: 'An agent: a helper that does the steps',
          intro:
            'A chatbot answers you and stops. An agent is a helper that does not just answer: it does steps for you. ' +
            'It looks things up, uses tools, and finishes a small job. ' +
            'It works in a loop: it picks a step, a tool carries the step out, it reads what happened, and it picks again. ' +
            'An agent has limits: a cap on how many steps it may take, and a person’s yes before anything risky. ' +
            'To tell if something is an agent, ask three questions. Does it act, not just answer? ' +
            'Does it pick its own next step? Does what happened change what it does next? If all three answers are yes, it is an agent.',
          introduces: ['agent'],
          uses: ['chatbot', 'reply', 'routine step'],
          example: {
            mono: true,
            text:
              'The same message: Milk is short today.\n\n' +
              'A chatbot\n' +
              '  writes one note for Milo, then stops\n\n' +
              'An agent at Maple Mart\n' +
              '  looks up the milk count: 14 cartons\n' +
              '  checks the dates: 6 go off tomorrow\n' +
              '  orders 40 from the dairy, after Milo says yes\n' +
              '  tells the baker the milk is coming\n' +
              '  the small job is finished',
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
            question: 'Use the three questions. Which of these is an agent?',
            choices: ['A screen that shows the milk count', 'A helper that checks the milk, orders more and tells the baker', 'A chat that writes one answer'],
            correctIndex: 1,
            reason: 'It acts, picks its own next steps and changes course on what happened, so all three answers are yes and it is an agent.',
            whyNot: ['A screen only shows a number. It does not act, so the first question is already no.', '', 'A chat writes one answer and stops. It takes no steps, so the first question is already no.'],
          },
        }),
      ],
    },
    {
      key: 'it-ch2-what-sits-around-an-agent',
      title: 'What sits around an agent',
      lessons: [
        lesson({
          key: 'it-1-2-1',
          title: 'Five parts around an agent',
          intro:
            'An agent needs five parts around it to be useful. ' +
            'Reading: it takes in what is in front of it. Deciding: it works out what to do next. ' +
            'Acting: it does the step through software. Remembering: it keeps notes on what worked. The model itself does not change. ' +
            'Passing on: it hands the work or the news to the next person. ' +
            'Diagrams draw it this way: the model does the reading and deciding, its tools do the acting, and saved notes are the remembering. ' +
            'A loop runs the steps and hands the work on. ' +
            'Limits on what it is allowed to do are not a sixth part: they sit across all five.',
          introduces: ['five parts'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Milo’s agent and the Monday order at Maple Mart\n' +
              '  reading      the stock sheet\n' +
              '  deciding     what to order\n' +
              '  acting       places the order\n' +
              '  remembering  notes that eggs ran out early\n' +
              '  passing on   tells Milo what it ordered',
          },
          tryIt: {
            prompt: 'Name the five parts around an agent, in any order, with commas between them.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'reading', says: 'It names reading.' },
              { kind: 'contains', value: 'deciding', says: 'It names deciding.' },
              { kind: 'contains', value: 'acting', says: 'It names acting.' },
              { kind: 'contains', value: 'remembering', says: 'It names remembering.' },
              { kind: 'contains', value: 'passing', says: 'It names passing on.' },
            ],
            expected: 'Yes: reading, deciding, acting, remembering and passing on.',
          },
          exercise: {
            question: 'Milo’s agent orders the same bread twice, because it kept no note of the first order. Which part is weak?',
            choices: ['Reading', 'Remembering', 'Passing on'],
            correctIndex: 1,
            reason: 'Remembering keeps notes of what it did, so it does not repeat a step.',
          },
        }),
        lesson({
          key: 'it-1-2-2',
          title: 'Reading, and tying an answer to a number',
          intro:
            'Reading is taking in what is there. Grounding is tying an answer to a fact the agent looked up. ' +
            '“Eggs are low” is a guess. “Eggs are low: the stock sheet says 6 boxes left” is grounded. ' +
            'Deciding includes planning the steps. ' +
            'It can also send an easy step to a small, fast model and a hard step to a larger one. ' +
            'Answer from what was found. If the sheet has nothing on it, say so instead of answering from the model.',
          introduces: ['grounding'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Guessed\n' +
              '  Eggs are probably low.\n\n' +
              'Grounded\n' +
              '  Eggs are low: the Maple Mart stock sheet says 6 boxes left.\n\n' +
              'Nothing found: the stock sheet has no line for oat milk\n' +
              '  Wrong: Oat milk is fine, 10 cartons.   (the model guessed)\n' +
              '  Right: The stock sheet has no line for oat milk.',
          },
          tryIt: {
            prompt: 'Write one answer about the apples at Maple Mart that says where its number came from.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['sheet', 'count', 'says', 'list'], says: 'It says where the number came from.' },
              { kind: 'containsAny', values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], says: 'It gives the number.' },
            ],
            expected: 'Grounded: the answer names its number and where it came from.',
          },
          exercise: {
            question: 'Which answer is grounded?',
            choices: ['Bread will sell out, I think', 'Bread is low: today’s count says 4 loaves left'],
            correctIndex: 1,
            reason: 'It ties the answer to a number somebody can check.',
          },
        }),
        lesson({
          key: 'it-1-2-3',
          title: 'Acting safely: steps that wait for a yes',
          intro:
            'The acting part checks every request before it runs. Does it have the right shape, with an item and an amount? ' +
            'If a step fails, the error goes back to the agent as news to act on. ' +
            'A step nobody can undo, like paying a supplier, waits for an approval. ' +
            'An approval is a person’s yes before the step runs. At Maple Mart, Milo gives it.',
          introduces: ['approval'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Milo’s agent at Maple Mart\n' +
              '  check the stock        runs alone\n' +
              '  write the order        runs alone\n' +
              '  pay the dairy          waits for approval: Milo says yes\n' +
              '  the dairy is closed    the error goes back: try tomorrow',
          },
          tryIt: {
            prompt: 'Write the line Milo’s agent shows him before it pays the dairy.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['yes', 'approve', 'approval'], says: 'It asks for Milo’s yes.' },
              { kind: 'containsAny', values: ['pay', 'paying'], says: 'It says what waits: the payment.' },
            ],
            expected: 'Yes. The payment waits until Milo says yes.',
          },
          exercise: {
            question: 'Which step at Maple Mart waits for Milo’s approval?',
            choices: ['Counting the eggs', 'Paying the produce supplier', 'Reading the stock sheet'],
            correctIndex: 1,
            reason: 'A payment cannot be undone, so it waits for a person’s yes.',
          },
        }),
        lesson({
          key: 'it-1-2-4',
          title: 'One agent or several',
          intro:
            'One decision loop that runs a job is a single agent, however many models it calls. ' +
            'A multi-agent setup splits one job across several agents. ' +
            'One agent suits a summary or a single request, and it is easy to follow. ' +
            'Start with one agent. ' +
            'Split only for parts that run at once, a job too big for one, or a separate check.',
          introduces: ['multi-agent'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart gets ready for a holiday weekend\n\n' +
              'One agent\n' +
              '  stock, then shifts, then weather, one after another\n\n' +
              'Multi-agent\n' +
              '  agent 1   checks the stock        } at the same time\n' +
              '  agent 2   checks the staff shifts }\n' +
              '  agent 3   checks the weather      }\n' +
              '  writer    drafts Milo’s plan\n' +
              '  checker   reviews it, and can be wrong too\n\n' +
              'Two ways to organize them\n' +
              '  one manager sends out the work: easy to follow, but slow\n' +
              '  agents pass work to each other: harder to predict\n\n' +
              'What each split adds\n' +
              '  more calls, some facts lost at each handoff,\n' +
              '  and a fault that is harder to find',
          },
          tryIt: {
            prompt: 'Give one good reason to split a job across several agents.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['same time', 'at once', 'too big', 'check', 'parallel'], says: 'It names a real reason: parts at once, a job too big, or a separate check.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'Yes. Split only for parts that run at once, a job too big for one, or a separate check.',
          },
          exercise: {
            question: 'When should Milo split one job across several agents?',
            choices: ['Always, because more is better', 'When parts can run at the same time, or a separate check is needed', 'Never'],
            correctIndex: 1,
            reason: 'Start with one agent, and split only for parts at once, a job too big, or a check.',
          },
        }),
        lesson({
          key: 'it-1-2-5',
          title: 'A skill: one job, written down as steps',
          intro:
            'An agent cannot do a job nobody wrote down for it. ' +
            'A skill is one job the agent knows how to do well, written down as steps. ' +
            'Think of a recipe card: one card, one dish, the same steps each time. ' +
            'More skills mean more jobs the agent can do. ' +
            'This is not learning: the agent keeps notes and saved steps while it works. ' +
            'The model itself is not changed or trained again.',
          introduces: ['skill'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'A recipe card\n' +
              '  Dish: tomato soup\n' +
              '  1 chop   2 cook   3 taste   4 serve\n\n' +
              'A skill at Maple Mart\n' +
              '  Job: Milo’s weekly milk order\n' +
              '  1 count the cartons on the shelf\n' +
              '  2 check the dates on each one\n' +
              '  3 write the order, and wait for Milo’s yes\n' +
              '  4 stop when the dairy confirms',
          },
          tryIt: {
            prompt: 'Write a skill as a recipe card: name one job, then give three numbered steps. Use 1, 2 and 3.',
            starter: 'Job: ',
            rules: [
              { kind: 'contains', value: '1', says: 'It has a step 1.' },
              { kind: 'contains', value: '2', says: 'It has a step 2.' },
              { kind: 'contains', value: '3', says: 'It has a step 3.' },
              { kind: 'minWords', value: 10, says: 'It has at least ten words.' },
            ],
            expected: 'One job, written down as steps: that is a skill.',
          },
          exercise: {
            question: 'Milo’s agent has two skills. He writes a third one for it. What changes?',
            choices: ['It does the first two jobs faster', 'It can do one more job', 'Nothing changes'],
            correctIndex: 1,
            reason: 'Each skill is one job, so more skills mean more jobs it can do.',
          },
        }),
      ],
    },
    {
      key: 'it-ch3-memory-and-the-budget',
      title: 'Memory, the budget, and working toward a goal',
      lessons: [
        lesson({
          key: 'it-1-3-1',
          title: 'Why an agent forgets',
          intro:
            'A model carries nothing from one request to the next. ' +
            'Each request starts empty, unless the software sends the facts again. ' +
            'The record is the set of facts the software keeps, outside the model. ' +
            'On Monday, Milo’s agent ordered 40 cartons. On Tuesday it ordered 40 more, because nobody sent Monday’s order back. ' +
            'A long job needs the record sent back at each step.',
          introduces: ['record'],
          uses: ['model', 'agent'],
          example: {
            mono: true,
            text:
              'Maple Mart, Monday\n' +
              '  the agent orders 40 cartons of milk\n' +
              '  the record: Monday, 40 cartons, ordered\n\n' +
              'Tuesday, nothing sent back\n' +
              '  the agent orders 40 more\n\n' +
              'Tuesday, the record sent back\n' +
              '  the agent sees Monday’s order and waits',
          },
          tryIt: {
            prompt: 'Write what the software must send back on Tuesday, so Milo’s agent does not order twice.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'monday', says: 'It names Monday’s order.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. The agent knows Monday’s order only if the record is sent back.',
          },
          exercise: {
            question: 'Why did Milo’s agent order the milk twice?',
            choices: ['The model was broken', 'Monday’s order was not sent back with Tuesday’s request', 'The dairy asked for it'],
            correctIndex: 1,
            reason: 'A model keeps nothing between requests unless the software sends it back.',
          },
        }),
        lesson({
          key: 'it-1-3-2',
          title: 'Four kinds of memory',
          intro:
            'Memory is what the software stores for an agent to use later. ' +
            'Working memory is the scratch space for the step in hand. ' +
            'A log keeps what happened, and its failures teach the most. ' +
            'Facts are things that stay true, like the day the dairy delivers. ' +
            'How-to steps are mostly written by a person, and a saved change gets a person’s review. ' +
            'Some tools store memory and search it, such as a vector database or a knowledge graph. ' +
            'Those are filing cabinets for memory, not the memory itself. ' +
            'Memory is what is stored. The model sees only the part picked for one request. ' +
            'A stored fact can be wrong or go out of date, so it is updated, given a date to look again, and corrected when wrong.',
          introduces: ['memory'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Memory at Maple Mart\n' +
              '  working   the order Milo’s agent is writing now\n' +
              '  log       last week the bread came late\n' +
              '  facts     the bakery is shut on Sundays   (out of date from June: update it)\n' +
              '            the dairy delivers on Tuesdays\n' +
              '  how-to    the steps of the Monday order',
          },
          tryIt: {
            prompt: 'Which kind of memory holds “the bakery is shut on Sundays”? Type one word: working, log, facts or how-to.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'facts', says: 'It stays true from one week to the next, so it is a fact.' },
            ],
            expected: 'Facts. It stays true from one week to the next.',
          },
          exercise: {
            question: 'The bread came late last week, and the agent saved a note. Which kind of memory is that?',
            choices: ['Facts', 'A log of what happened', 'How-to steps'],
            correctIndex: 1,
            reason: 'A log keeps what happened, and a failure is the most useful thing in it.',
          },
        }),
        lesson({
          key: 'it-1-3-3',
          title: 'When a fact goes missing: three checks',
          intro:
            'A timesheet is one week of a person’s work hours. ' +
            'Sam works at Maple Mart, and his timesheet says he worked on Saturday. ' +
            'Milo’s agent says Sam had Saturday off. ' +
            'When an agent forgets a fact, ask three things in order. ' +
            'Was it saved? Was it found when it was needed? Did it fit in what was sent?',
          introduces: ['timesheet'],
          uses: ['agent', 'record'],
          example: {
            mono: true,
            text:
              'Sam’s timesheet at Maple Mart: Saturday, 6 hours\n\n' +
              '1 Was it saved?   yes, in the record\n' +
              '2 Was it found?   no: the search read last week\n' +
              '3 Did it fit?     never reached\n\n' +
              'The fault is check 2.',
          },
          tryIt: {
            prompt: 'Sam’s timesheet was saved and found, but the request was so full that it was cut off. Which check failed? Type: saved, found or fit.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'fit', says: 'It was saved and found, so the last check is the one that failed.' },
            ],
            expected: 'Fit. It was there and it was found, but it did not fit in what was sent.',
          },
          exercise: {
            question: 'Milo’s agent never wrote Sam’s Saturday down. Which check failed?',
            choices: ['Was it saved?', 'Was it found?', 'Did it fit?'],
            correctIndex: 0,
            reason: 'Nothing can be found or fit if it was never saved.',
          },
        }),
        lesson({
          key: 'it-1-3-4',
          title: 'The context window is a budget',
          intro:
            'The context window is everything the model reads for one request. ' +
            'It holds the instructions, the chat so far, any documents, earlier results, and room for the answer. ' +
            'It is measured in tokens, which are small pieces of words. ' +
            'A key fact in the middle of a long pile is missed more often than one at the start or end. ' +
            'A bigger window does not remove that. More to read also takes more time and more money.',
          introduces: ['context window'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Milo sends a month of till notes in one request.\n' +
              'A till note is the cash register’s note for one day.\n\n' +
              '  week 1         read well\n' +
              '  weeks 2 and 3  the middle: easy to miss\n' +
              '  week 4         read well\n\n' +
              'The note that egg deliveries moved to Friday sits in week 2.',
          },
          tryIt: {
            prompt: 'Milo has one key till note in a month of them. Where should it go? Type start, middle or end.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['start', 'end', 'first', 'last'], says: 'The start or the end is read best.' },
              { kind: 'maxWords', value: 3, says: 'It has three words or fewer.' },
            ],
            expected: 'Yes. The start or the end is read best, and the middle is easy to miss.',
          },
          exercise: {
            question: 'Will a bigger context window stop the middle from being missed?',
            choices: ['Yes, always', 'No, the middle is still easy to miss', 'Only for short notes'],
            correctIndex: 1,
            reason: 'Newer models do better, but the middle is still riskier.',
          },
        }),
        lesson({
          key: 'it-1-3-5',
          title: 'Spending the budget well',
          intro:
            'Send only what this step needs. Pin the instructions at the top. ' +
            'Put the strongest piece first and the next strongest last. Repeat the question at the end. ' +
            'Fewer, better pieces beat a big pile. Split a huge file into parts, then one more request combines the answers. ' +
            'Then try the move-it test: move the key note to the top and ask again. ' +
            'If the answer changes, its place was the problem. ' +
            'When a long chat outgrows the window, swap its oldest part for a short summary that keeps the key facts.',
          introduces: ['move-it test'],
          uses: ['context window'],
          example: {
            mono: true,
            text:
              'Milo’s request, in order\n' +
              '  1  the instructions, pinned at the top\n' +
              '  2  the week 2 egg delivery note, the strongest\n' +
              '  3  two other weeks of till notes\n' +
              '  4  the last week’s note, the next strongest\n' +
              '  5  the question again: when do eggs arrive now?',
          },
          tryIt: {
            prompt: 'Milo’s answer changed when he moved the egg delivery note to the top. What was the problem? Type a few words.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['place', 'order', 'position', 'middle', 'where'], says: 'It names where the note sat.' },
              { kind: 'maxWords', value: 4, says: 'It has four words or fewer.' },
            ],
            expected: 'Its place. The fact was there, but where it sat changed the answer.',
          },
          exercise: {
            question: 'Milo’s agent misses the key note in a month of till notes. What is the best fix?',
            choices: ['Send the whole month again', 'Send fewer notes, with the key one first', 'Ask the same way twice'],
            correctIndex: 1,
            reason: 'Fewer, better pieces, with the strongest first, are read best.',
          },
        }),
        lesson({
          key: 'it-1-3-6',
          title: 'The same ideas at work: Etyme',
          intro:
            'Etyme is a system that keeps the facts of contract work in one place. ' +
            'It is a real product, made by the company that made this course, and it is shown here only as an example. ' +
            'Its record holds who works where, each week of hours and each paper. ' +
            'The ideas in this level work the same way there. ' +
            'A timesheet is read and grounded before anything is said about it, and a payment waits for a person’s approval, just as Milo’s does.',
          introduces: ['Etyme'],
          uses: ['record', 'timesheet', 'grounding', 'approval'],
          example: {
            mono: true,
            text:
              'At Maple Mart                In Etyme\n' +
              '  the stock sheet            a week of hours\n' +
              '  Milo says yes to pay       a person approves the week\n' +
              '  the record of orders       the record of each job',
          },
          tryIt: {
            prompt: 'In one sentence, say what Etyme keeps. Use the word record or the word facts.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['record', 'facts'], says: 'It names the record or the facts.' },
              { kind: 'minWords', value: 6, says: 'It has at least six words.' },
            ],
            expected: 'Yes. Etyme keeps one record of the work, as Maple Mart keeps one of its stock.',
          },
          exercise: {
            question: 'In Etyme, what waits for a person’s yes, as Milo’s payment does?',
            choices: ['Reading a timesheet', 'Approving a week of hours', 'Adding up the hours'],
            correctIndex: 1,
            reason: 'A step with money behind it waits for a person’s approval.',
          },
        }),
        lesson({
          key: 'it-1-3-7',
          title: 'Agentic: step by step toward a goal',
          intro:
            'A chatbot gives one reply to one prompt, and then it stops. ' +
            'Agentic means working step by step toward a goal, and checking as you go. ' +
            'It is how an agent works when it does a whole task, not just one answer. ' +
            'Each step uses a skill, the record and a context window built for that step. ' +
            'It stops when the goal is met, or when a person must say yes.',
          introduces: ['agentic'],
          uses: ['chatbot', 'prompt', 'reply', 'agent', 'skill', 'record', 'context window'],
          example: {
            mono: true,
            text:
              'Goal: every shelf at Maple Mart has stock by Friday\n' +
              '  step 1   count the shelves     check: 3 items are low\n' +
              '  step 2   order the 3 items     check: 2 have arrived\n' +
              '  step 3   chase the last one    check: every shelf is full\n' +
              '  goal met, so stop',
          },
          tryIt: {
            prompt: 'Milo’s agent ordered three items. It checks, and two have arrived. How many does it chase? Type the number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '1', says: 'Three items, less two that arrived, leaves one.' },
            ],
            expected: 'One. It checked after the step, so it chases only the item still missing.',
          },
          exercise: {
            question: 'Which of these is agentic work?',
            choices: ['Giving one reply to one prompt', 'Taking a step, checking the result, then choosing the next step until the goal is met', 'Printing the same list every Monday'],
            correctIndex: 1,
            reason: 'Agentic work moves step by step toward a goal and checks as it goes.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'it-simple-project',
    title: 'Plan one weekly job at Maple Mart',
    checklist: [
      'Described one weekly job at Maple Mart in one sentence',
      'Named its steps, and marked which are routine',
      'Drew the five parts around the agent that would do it',
      'Wrote one skill card for the job, with numbered steps',
      'Listed the memory it needs, sorted into the four kinds',
      'Put the pieces of one request in order, strongest first and last',
      'Named every step where Milo must say yes before it runs',
    ],
    /** The chapter of this level each step uses, counted from 0: a step opens once that chapter's lessons are done. */
    stepChapters: [0, 0, 1, 1, 2, 2, 1],
  },
}

/** For each try-it: one input its rules accept and one they refuse. Read by the content test, and by a hint later. */
export const SIMPLE_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'it-1-1-1': { right: 'Which shelf should Milo fill first today?', wrong: 'Milk?' },
  'it-1-1-2': { right: 'How many loaves of bread does Maple Mart sell on Fridays?', wrong: 'Tell me about stock.' },
  'it-1-1-3': { right: 'A model learned from a great deal of text.', wrong: 'A model learned from the shelves at Maple Mart.' },
  'it-1-1-4': { right: 'software', wrong: 'model' },
  'it-1-1-5': { right: 'Every night Milo counts the cash in the till.', wrong: 'Milo talks to customers.' },
  'it-1-1-6': { right: 'An agent does the steps of a small job for Milo.', wrong: 'An agent is nice.' },
  'it-1-2-1': { right: 'reading, deciding, acting, remembering, passing on', wrong: 'reading, deciding, acting' },
  'it-1-2-2': { right: 'Apples are low: the stock sheet says 12 left.', wrong: 'Apples are probably fine.' },
  'it-1-2-3': { right: 'Milo, may I pay the dairy for 40 cartons? Say yes to go ahead.', wrong: 'Paid the dairy.' },
  'it-1-2-4': { right: 'The parts can run at the same time.', wrong: 'More agents are always better.' },
  'it-1-2-5': { right: 'Job: order milk. 1 count the cartons. 2 check the dates. 3 order what is short.', wrong: 'Job: run the shop well.' },
  'it-1-3-1': { right: 'Send back Monday’s order of 40 cartons.', wrong: 'Nothing.' },
  'it-1-3-2': { right: 'facts', wrong: 'log' },
  'it-1-3-3': { right: 'fit', wrong: 'saved' },
  'it-1-3-4': { right: 'start', wrong: 'middle' },
  'it-1-3-5': { right: 'its place', wrong: 'the model' },
  'it-1-3-6': { right: 'Etyme keeps the record of each job in one place.', wrong: 'Etyme sells groceries.' },
  'it-1-3-7': { right: '1', wrong: '3' },
}

const TEXT = 'font-family="Inter, sans-serif" font-size="13" fill="#1F1E1D"'
const ARROW = 'fill="none" stroke="#6B6862" stroke-width="1.5"'
const row = (labels: string[], marked: number) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 96" role="img">` +
  labels.map((t, i) =>
    `<rect x="${8 + i * 160}" y="24" width="136" height="48" rx="10" fill="${i === marked ? '#E6F2E6' : '#FBFAF7'}" stroke="${i === marked ? '#4F6F52' : '#E3DFD5'}"/>` +
    `<text x="${76 + i * 160}" y="53" text-anchor="middle" ${TEXT}>${t}</text>` +
    (i < labels.length - 1 ? `<path d="M${146 + i * 160} 48h18m-6-5 6 5-6 5" ${ARROW}/>` : '')).join('') +
  `</svg>`

/**
 * Original pictures for three lessons, drawn in the brand kit's tokens. The
 * lesson page has no picture slot yet; they are keyed by lesson so the page
 * can mount them when it has one. No motion, so nothing to switch off. The
 * look is not settled: it waits on the visual pass.
 */
export const SIMPLE_PICTURES: Record<string, { alt: string; svg: string }> = {
  'it-1-1-4': {
    alt: 'Milo asks, the model asks for a count, the software runs it, and the result comes back.',
    svg: row(['Milo asks', 'Model asks', 'Software runs', 'Result back'], 2),
  },
  'it-1-2-3': {
    alt: 'The agent checks the stock, writes the order, waits for Milo’s yes, and then pays.',
    svg: row(['Check stock', 'Write order', 'Milo says yes', 'Pay'], 2),
  },
  'it-1-3-4': {
    alt: 'A long pile is read well at the start and the end, and the middle is easy to miss.',
    svg: row(['Start: read well', 'Middle: missed', 'End: read well'], 1),
  },
}
