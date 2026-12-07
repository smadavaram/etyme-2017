import type { Lesson, Level } from './types'

/**
 * Kids / student, level 1: Simple (chapters 1 to 3). The same ideas as the
 * other tracks' first level, told for a school-age learner (about 10 to 15)
 * in short sentences, one idea at a time. Every example is our own: Ayla, a
 * student whose class is doing a project on how a grocery works, helping out
 * at Maple Mart, the grocery Milo owns. Her examples are the class visit, the
 * herb pots, the seed packets and the class poster, never another track's.
 *
 * Maple Mart's facts hold across every track: the order agent alone places
 * orders, the stock agent only counts, and spending past a limit waits for
 * Milo's yes.
 *
 * Child-safe: no try-it or exercise asks the learner anything about
 * themselves, nothing frightening, no money advice, and the record-keeping
 * idea is told as keeping a class log, not as hours or pay.
 *
 * Agent is built in chapter 1, skill in chapter 2, agentic in chapter 3, and
 * none of the three words is said before its lesson (`foundationGaps`).
 */

/** The order this level builds its terms in: one new idea a lesson. */
export const KIDS_SIMPLE_GLOSSARY: readonly string[] = [
  'chatbot', 'prompt', 'model', 'reply', 'routine step', 'agent',
  'five parts', 'grounding', 'approval', 'multi-agent', 'skill',
  'record', 'memory', 'class log', 'context window', 'move-it test', 'agentic',
]

/** "What you will be good at": plain verbs. Opens the track. */
export const KIDS_GOOD_AT: string[] = [
  'Explain the difference between a helper that acts and a chat that talks',
  'Write a clear question for a chatbot',
  'Say which steps must wait for a person to say yes',
  'Check that a class log adds up',
  'Plan one small job as a list of steps',
]

/** A lesson with no video yet: its slot reads Video coming. */
const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

export const KIDS_SIMPLE: Level = {
  key: 'simple',
  title: 'Simple',
  chapters: [
    {
      key: 'kids-ch1-answer-or-do',
      title: 'A helper that talks, and a helper that does',
      lessons: [
        lesson({
          key: 'kids-1-1-1',
          title: 'A chat that only answers',
          intro:
            'Ayla’s class is doing a project on how a grocery works. ' +
            'Milo owns a grocery called Maple Mart, and Ayla helps out there. ' +
            'She types a question into a chat on a tablet. ' +
            'A chatbot is a computer program you can type questions to. ' +
            'It gives back one answer. After that, it is finished.',
          introduces: ['chatbot'],
          uses: [],
          example: {
            mono: true,
            text:
              'Ayla types, at the Maple Mart counter\n' +
              '  How does a grocery know what to put on its shelves?\n\n' +
              'The answer comes back\n' +
              '  Shops look at what people take home most often.\n\n' +
              'Then it stops. Ayla still fills the shelf herself.',
          },
          tryIt: {
            prompt: 'Type one question Ayla could ask a chatbot about Maple Mart. Use at least five words.',
            starter: '',
            rules: [
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A chatbot reads your question and writes one answer.',
          },
          exercise: {
            question: 'Ayla asks a chatbot about shelves. What does the chatbot do?',
            choices: ['It fills the shelf', 'It writes one answer and stops', 'It counts the shop'],
            correctIndex: 1,
            reason: 'A chatbot only answers, so Ayla still does the job.',
          },
        }),
        lesson({
          key: 'kids-1-1-2',
          title: 'The prompt: the words you send',
          intro:
            'Whatever you type to a chatbot is called a prompt. ' +
            'A good prompt is about just one thing. ' +
            'It also says what the question is about. ' +
            '“Tell me about plants” is too wide. ' +
            '“How often should basil be watered?” is clear.',
          introduces: ['prompt'],
          uses: ['chatbot'],
          example: {
            mono: true,
            text:
              'Too wide\n' +
              '  Tell me about plants.\n\n' +
              'A clear prompt from Ayla\n' +
              '  How often should the basil at Maple Mart be watered?',
          },
          tryIt: {
            prompt: 'Change “Tell me about the shop” into a short question about the herb pots.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'herb', says: 'It says what it is about: the herb pots.' },
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'maxWords', value: 14, says: 'It has fourteen words or fewer.' },
            ],
            expected: 'A clear prompt: one question about one thing.',
          },
          exercise: {
            question: 'Which prompt is clear?',
            choices: ['Plants?', 'How much sun does a mint plant need each day?'],
            correctIndex: 1,
            reason: 'It asks one thing and names the plant.',
          },
        }),
        lesson({
          key: 'kids-1-1-3',
          title: 'The model: where the answer comes from',
          intro:
            'Most chatbots have a model inside them. ' +
            'A model is a program that has read a giant pile of text. ' +
            'From all that reading, it guesses which word should come next. ' +
            'It has never walked into Maple Mart. ' +
            'It only knows its reading, plus what you put in your prompt. ' +
            'When it is stuck, it does not say so. ' +
            'It answers anyway, sure of itself, and can make up a number that sounds right. ' +
            'A made-up answer like that is called a hallucination. ' +
            'So always check what it says.',
          introduces: ['model'],
          uses: ['chatbot', 'prompt'],
          example: {
            mono: true,
            text:
              'Ayla asks: How many seed packets are on the Maple Mart shelf?\n' +
              '  → the model puts likely words in a row\n' +
              '  → a general answer about shops\n\n' +
              'The model has never seen that shelf.\n' +
              'It knows the number only if Ayla types it in.\n\n' +
              'Ayla asks again, and the model says: “There are 24 seed packets.”\n' +
              '  It sounds sure. Ayla counts the shelf: 30 packets.\n' +
              '  The model made the number up. Grown-ups call that a hallucination. Count first, then trust.',
          },
          tryIt: {
            prompt: 'Fill in the rest of the sentence. Before you ever typed a word to it, what did the model learn from?',
            starter: 'A model learned from ',
            rules: [
              { kind: 'containsAny', values: ['text', 'writing', 'words', 'reading', 'books'], says: 'It names what the model learned from.', also: ['internet', 'web pages', 'websites', 'articles'], missed: 'The model has never been inside Maple Mart. Look at the lesson’s first lines: what did it read, long ago?' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. All a model has is its reading, never a visit to the shop.',
          },
          exercise: {
            question: 'The model says there are 24 seed packets. Ayla counts 30. What do we call the model’s answer?',
            choices: ['A prompt', 'A hallucination', 'Ayla’s own count'],
            correctIndex: 1,
            reason: 'A number the model made up, said as if it were true, is a hallucination.',
          },
        }),
        lesson({
          key: 'kids-1-1-4',
          title: 'The reply: an answer, or a job to be done',
          intro:
            'The model sends back a reply. ' +
            'Sometimes the reply is just words for Ayla to read. ' +
            'Sometimes it asks for a job, like “count the seed packets.” ' +
            'The model has no hands, so it cannot count. ' +
            'Plain software in the shop counts instead. ' +
            'The model gets the number and uses it in the next reply.',
          introduces: ['reply'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Ayla asks       Are there enough seed packets for my class?\n' +
              'Reply 1         a request: count the seed packets\n' +
              'The software    counts the Maple Mart shelf: 30 packets\n' +
              'Reply 2         Yes, there are 30 packets on the shelf.',
          },
          tryIt: {
            prompt: 'A reply asks for a job. Who does that job? Type model or software.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'software', says: 'The model only asks. The software does it.' },
            ],
            expected: 'Software. The model asks, and the software does it and sends the number back.',
          },
          exercise: {
            question: 'A reply says “count the seed packets.” Who does the counting?',
            choices: ['The model, by itself', 'The software at Maple Mart', 'Nobody'],
            correctIndex: 1,
            reason: 'The model only asks, and the software does the counting.',
          },
        }),
        lesson({
          key: 'kids-1-1-5',
          title: 'A routine step: done one way, again and again',
          intro:
            'A routine step is a job that never changes from one day to the next. ' +
            'Each morning, Maple Mart’s software prints a list of empty shelves. ' +
            'Somebody wrote those steps once. They do not change. ' +
            'Some helpers instead decide what to do as things happen. ' +
            'Good helpers often mix the two.',
          introduces: ['routine step'],
          uses: [],
          example: {
            mono: true,
            text:
              'Done the same way each day: routine\n' +
              '  7:00 am   Maple Mart opens its back door\n' +
              '  7:05 am   print the list of empty shelves\n\n' +
              'Chosen on the day\n' +
              '  a class of 25 is coming at 10\n' +
              '  so the helper asks who can show them around',
          },
          tryIt: {
            prompt: 'Type one routine step from a school day. Say how often it happens.',
            starter: 'Every ',
            rules: [
              { kind: 'containsAny', values: ['every', 'each', 'always', 'daily', 'weekly'], says: 'It says how often it happens.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A job that never changes is a routine step.',
          },
          exercise: {
            question: 'Which Maple Mart task is done the same way every time?',
            choices: ['Finding a guide for a class visit', 'Printing the list of empty shelves each morning', 'Choosing a new poster'],
            correctIndex: 1,
            reason: 'It happens the same way each morning, so software can do it.',
          },
        }),
        lesson({
          key: 'kids-1-1-6',
          title: 'An agent: a helper that does the steps',
          intro:
            'A chatbot talks, and that is all. ' +
            'Now meet the agent: a helper that does not just answer, because it does steps for you. ' +
            'It can look up facts and use tools until a small job is done. ' +
            'First it picks a step, and the software does it. ' +
            'Next it reads what happened. Then it picks another step. ' +
            'An agent has limits too. ' +
            'It stops after a set number of steps. ' +
            'It asks a person before anything big. ' +
            'Three questions help you spot an agent. ' +
            'Does it act in the real world? Does it choose its own next step? ' +
            'Do the results change its plan?',
          introduces: ['agent'],
          uses: ['chatbot', 'reply', 'routine step'],
          example: {
            mono: true,
            text:
              'The same message: The herb pots look dry.\n\n' +
              'A chatbot\n' +
              '  writes one line about watering plants, and stops\n\n' +
              'An agent at the Maple Mart plant corner\n' +
              '  reads the soil sensor: dry\n' +
              '  sees the pots were watered two days ago\n' +
              '  turns on the small water pump for one minute\n' +
              '  reads the sensor again: damp\n' +
              '  done: the herb pots are watered',
          },
          tryIt: {
            prompt: 'Write one sentence about what an agent can do and a chat cannot. Use the word steps or job.',
            starter: 'An agent ',
            rules: [
              { kind: 'containsAny', values: ['steps', 'job'], says: 'It says the agent does steps or a job.' },
              { kind: 'minWords', value: 6, says: 'It has at least six words.' },
            ],
            expected: 'Yes. The agent works through the steps until the job is done.',
          },
          exercise: {
            question: 'Ask the three questions about the herb pots. Which helper is an agent?',
            choices: ['A screen that shows the soil reading', 'A helper that reads the soil, waters the pots and checks again', 'A chat that writes one answer'],
            correctIndex: 1,
            reason: 'It acts, picks its own steps and checks what happened, so it is an agent.',
          },
        }),
      ],
    },
    {
      key: 'kids-ch2-good-work',
      title: 'What helps an agent do good work',
      lessons: [
        lesson({
          key: 'kids-1-2-1',
          title: 'Five parts around an agent',
          intro:
            'An agent needs five parts around it. ' +
            'Reading: it looks at what is going on. ' +
            'Deciding: it chooses what to try. ' +
            'Acting: it carries out that step. ' +
            'Remembering: it writes a note about how it went. ' +
            'Passing on: it lets others know. ' +
            'You use the same five parts when you do a task well.',
          introduces: ['five parts'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'The class poster at Maple Mart has fallen down.\n\n' +
              '  Reading      Ayla sees the poster on the floor\n' +
              '  Deciding     the tape came loose\n' +
              '  Acting       she puts it back with new tape\n' +
              '  Remembering  tape holds better on the wall than the glass\n' +
              '  Passing on   she tells Milo where the poster is now',
          },
          tryIt: {
            prompt: 'Type the five parts in order, with commas between them.',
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
            question: 'Ayla notes that tape holds better on the wall. Which part is that?',
            choices: ['Reading', 'Remembering', 'Passing on'],
            correctIndex: 1,
            reason: 'Keeping a note of what worked is remembering.',
          },
        }),
        lesson({
          key: 'kids-1-2-2',
          title: 'Grounding: an answer you can check',
          intro:
            'Grounding means an answer is linked to a fact you can go and check. ' +
            'A number on a list is a fact like that. ' +
            '“I think there are lots of packets” is a guess. ' +
            '“The shelf list says 30 packets” is grounded. ' +
            'A careful agent finds the fact first, and answers second. ' +
            'Answer only from the facts you found. ' +
            'When the list shows nothing, say so and do not guess.',
          introduces: ['grounding'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Milo asks: Do we have a seed packet for each learner in the class?\n\n' +
              'A guess\n' +
              '  Probably, there are lots.\n\n' +
              'Grounded, by the Maple Mart seed shelf\n' +
              '  The shelf list says 30 packets. The class has 25 learners.\n\n' +
              'Nothing found: the shelf list has no line for sunflower seeds\n' +
              '  Wrong: There are 12 sunflower packets.\n' +
              '  Right: The shelf list does not say.',
          },
          tryIt: {
            prompt: 'Write a grounded answer about the seed packets. Name a number somebody could check.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'packet', says: 'It is about the seed packets.' },
              { kind: 'containsAny', values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], says: 'It names a number somebody can check.' },
            ],
            expected: 'Yes. A number from the list is a fact anybody can check.',
          },
          exercise: {
            question: 'Which answer about the seed packets is grounded?',
            choices: ['There are always plenty', 'There are 30 packets on the shelf list', 'Nobody has said we ran out'],
            correctIndex: 1,
            reason: 'It names a number on a list that anybody can check.',
          },
        }),
        lesson({
          key: 'kids-1-2-3',
          title: 'Some steps wait for a yes',
          intro:
            'Approval means a person says yes, and only then does the step happen. ' +
            'Small things, like reading a list, an agent can do alone. ' +
            'A big step waits for approval first. ' +
            'At Maple Mart, spending past a set limit waits for Milo’s yes. ' +
            'At school, you ask your teacher in the same way.',
          introduces: ['approval'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Only 5 seed packets are left on the Maple Mart shelf.\n\n' +
              '  1  the order agent writes an order for 40 packets\n' +
              '  2  that is past the spending limit\n' +
              '  3  so it waits for Milo to say yes\n' +
              '  4  Milo says yes, and the order agent places the order',
          },
          tryIt: {
            prompt: 'Write the message the helper sends Milo first. Ask for his yes.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'yes', says: 'It asks for a yes.' },
              { kind: 'isQuestion', says: 'It is a question.' },
            ],
            expected: 'Yes. The big step waits until Milo gives his approval.',
          },
          exercise: {
            question: 'Only 5 seed packets are left. Which step needs Milo’s approval first?',
            choices: ['Reading the shelf list', 'Spending past the limit', 'Counting the packets'],
            correctIndex: 1,
            reason: 'Spending past the limit is a big step, so Milo says yes first.',
          },
        }),
        lesson({
          key: 'kids-1-2-4',
          title: 'One agent or several',
          intro:
            'Start with one agent. One helper is simpler to watch and to mend. ' +
            'When a few agents share one job, that is a multi-agent team. ' +
            'A team makes sense when the job splits into pieces. ' +
            'Those parts can then run at the same time. ' +
            'Each time work is handed on, a detail can get lost. ' +
            'So somebody checks the finished work.',
          introduces: ['multi-agent'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Job: get Maple Mart ready for the class visit\n\n' +
              'Multi-agent: a team with one manager agent\n' +
              '  the stock agent   counts the seed packets, and only counts\n' +
              '  a second agent    plans the walk around the shop\n' +
              '  a third agent     writes a sign for each stop on the walk\n' +
              '  the order agent   the only agent that places orders for the shop\n' +
              '  the manager agent puts the work together, and Milo checks it\n\n' +
              'A detail can get lost each time work is handed on.',
          },
          tryIt: {
            prompt: 'Write one sentence: when is a team of agents better than one?',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['same time', 'at once', 'separate'], says: 'It says the pieces are apart, or run at once.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. A team helps when the pieces are apart and can run at once.',
          },
          exercise: {
            question: 'Ayla wants one short note for the class. One agent or several?',
            choices: ['One agent', 'Several agents', 'Ten agents'],
            correctIndex: 0,
            reason: 'For one small job, a single agent is simpler to watch and to fix.',
          },
        }),
        lesson({
          key: 'kids-1-2-5',
          title: 'A skill: one job, written down as steps',
          intro:
            'A skill is one job the agent knows how to do well, written down as steps. ' +
            'Think of a recipe card in a kitchen. ' +
            'The same card works every time. ' +
            'Each new skill adds one more job the agent can do. ' +
            'You learn new things the same way, one at a time.',
          introduces: ['skill'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Skill card at the Maple Mart plant corner\n' +
              '  Job: water the herb pots\n' +
              '  1  read the soil sensor in each pot\n' +
              '  2  if a pot is dry, water it for one minute\n' +
              '  3  read the sensor again\n' +
              '  4  write each reading on the plant list',
          },
          tryIt: {
            prompt: 'Write a skill card for one small job, like tidying a shelf. Start with Job: and number two steps.',
            starter: 'Job: ',
            rules: [
              { kind: 'contains', value: 'job:', says: 'It names the job.' },
              { kind: 'contains', value: '1', says: 'It has a step 1.' },
              { kind: 'contains', value: '2', says: 'It has a step 2.' },
            ],
            expected: 'Yes. That list of steps for one job is a skill.',
          },
          exercise: {
            question: 'Which of these could be written down as a skill?',
            choices: ['Be nice to plants', 'Job: water the mint. 1 read the sensor. 2 water it if dry.', 'Try hard'],
            correctIndex: 1,
            reason: 'A skill is one job, written down as steps.',
          },
        }),
      ],
    },
    {
      key: 'kids-ch3-keeping-track',
      title: 'Keeping track, reading limits, and working toward a goal',
      lessons: [
        lesson({
          key: 'kids-1-3-1',
          title: 'Why an agent forgets',
          intro:
            'After each question, a model forgets everything. ' +
            'The next question begins with a blank page. ' +
            'So the software must hand the facts over again. ' +
            'The record is where the software stores those facts, away from the model. ' +
            'A fact never written down is a fact that is gone.',
          introduces: ['record'],
          uses: ['model', 'agent'],
          example: {
            mono: true,
            text:
              'Monday, at Maple Mart\n' +
              '  Ayla’s class asks to see the flower stand on Thursday\n' +
              '  the record: Thursday, class visit, see the flower stand\n\n' +
              'Thursday, nothing sent back\n' +
              '  the agent knows of no visit\n\n' +
              'Thursday, the record sent back\n' +
              '  the agent tells Milo to get the flower stand ready',
          },
          tryIt: {
            prompt: 'What should the record say, so Thursday’s visit is not missed?',
            starter: '',
            rules: [
              { kind: 'contains', value: 'thursday', says: 'It names the day.' },
              { kind: 'contains', value: 'flower', says: 'It names what the class will see.' },
            ],
            expected: 'Yes. The agent knows about the visit only if the record is sent back.',
          },
          exercise: {
            question: 'Why did the agent not know about the visit on Thursday?',
            choices: ['The model was broken', 'The record was not sent back', 'The class forgot to ask'],
            correctIndex: 1,
            reason: 'A model forgets after each question, so the facts must be handed over again.',
          },
        }),
        lesson({
          key: 'kids-1-3-2',
          title: 'Memory is built, not automatic',
          intro:
            'Memory is the notes the software saves so an agent can use them another day. ' +
            'It does not happen by itself. ' +
            'A person has to set it up. ' +
            'One kind holds facts that do not change, like six herb pots in the corner. ' +
            'Another kind is a diary, like the day the pump stopped. ' +
            'A saved fact can be wrong or go out of date. ' +
            'Then somebody fixes it, so the agent does not use the old fact.',
          introduces: ['memory'],
          uses: ['agent', 'record'],
          example: {
            mono: true,
            text:
              'What Maple Mart’s software keeps about the plant corner\n\n' +
              '  facts    six herb pots\n' +
              '           mint needs water most often\n' +
              '  diary    Tuesday: the water pump stopped at noon\n' +
              '           Tuesday: Milo fixed it and wrote it down\n\n' +
              'Out of date: the class added two pots, so now there are eight.\n' +
              '  Fix the fact to eight herb pots.',
          },
          tryIt: {
            prompt: '“The plant corner has six herb pots.” Where does that go? Type facts or diary.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'facts', says: 'It stays true, so it goes with the facts.' },
            ],
            expected: 'Facts. It stays true from week to week.',
          },
          exercise: {
            question: 'Does an agent know about the six herb pots by itself?',
            choices: ['Yes, always', 'Only if somebody built the memory and stored the fact', 'Only at night'],
            correctIndex: 1,
            reason: 'Somebody has to set memory up; it never just appears.',
          },
        }),
        lesson({
          key: 'kids-1-3-3',
          title: 'Writing it down: a class log',
          intro:
            'A class log is a list your class keeps of what it did, day by day. ' +
            'It must be right, because others read it later. ' +
            'An agent can add up a class log. ' +
            'It can only use what was written down. ' +
            'So the class checks the log before the teacher signs it.',
          introduces: ['class log'],
          uses: ['record', 'agent'],
          example: {
            mono: true,
            text:
              'Ayla’s class log for the Maple Mart project\n' +
              '  Monday      watered the herb pots     3 times\n' +
              '  Wednesday   watered the herb pots     2 times\n' +
              '  Friday      watered the herb pots     4 times\n' +
              '  total                                 9 times',
          },
          tryIt: {
            prompt: 'Next week the class watered the pots 2, 3 and 1 times. Type the total as a number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '6', says: 'Two, three and one make six.' },
            ],
            expected: '6. The class checks that the log says the same before it is signed.',
          },
          exercise: {
            question: 'The class log says 4 times on Friday, but it was 3. What should the class do?',
            choices: ['Leave it, it is close', 'Fix it before the teacher signs it', 'Take one off Monday'],
            correctIndex: 1,
            reason: 'A class log must match what really happened before it is signed.',
          },
        }),
        lesson({
          key: 'kids-1-3-4',
          title: 'The context window: the model’s reading space',
          intro:
            'The context window is all the text a model looks at for one question. ' +
            'Instructions, earlier chat, notes and the answer all share that space. ' +
            'Think of it as a budget. It has a limit. ' +
            'Its size is measured in tokens. A token is a small piece of a word. ' +
            'In a long pile, facts in the middle get missed the most. ' +
            'Facts at the start or the end are read best.',
          introduces: ['context window'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Ayla sends a whole term of Maple Mart project notes in one question.\n\n' +
              '  the first weeks    read with care\n' +
              '  the middle weeks   often skimmed\n' +
              '  the last weeks     read with care\n\n' +
              'The note that the visit moved to Friday sits in the middle weeks.',
          },
          tryIt: {
            prompt: 'Ayla has one key note in a long pile. Pick its best spot: start, middle or end.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['start', 'end', 'first', 'last', 'beginning'], says: 'The start or the end is read best.' },
              { kind: 'maxWords', value: 3, says: 'It has three words or fewer.' },
            ],
            expected: 'Yes. The start or the end is read best.',
          },
          exercise: {
            question: 'With a bigger context window, is nothing in the middle missed?',
            choices: ['Yes, never again', 'No, the middle is still easier to miss', 'Only for short notes'],
            correctIndex: 1,
            reason: 'A bigger window helps, but the middle is still the easiest part to miss.',
          },
        }),
        lesson({
          key: 'kids-1-3-5',
          title: 'Sending less, and the move-it test',
          intro:
            'Give the model only what this one question needs. ' +
            'Instructions go first. ' +
            'The note that matters most comes next. ' +
            'Repeat the question at the very end. ' +
            'Three good notes do better than thirty. ' +
            'Now try the move-it test. ' +
            'Lift the key note up to the top, then ask once more. ' +
            'A new answer means the note’s spot was the trouble. ' +
            'When a chat gets too long for the window, the software swaps the old part for a short summary. ' +
            'The summary keeps the key facts, like the new visit day.',
          introduces: ['move-it test'],
          uses: ['context window'],
          example: {
            mono: true,
            text:
              'Ayla’s question about Maple Mart, in order\n' +
              '  1  the instructions go at the top\n' +
              '  2  the key note: the visit moved to Friday\n' +
              '  3  two more short notes that matter\n' +
              '  4  the question again: which day is the visit?',
          },
          tryIt: {
            prompt: 'Ayla lifted the note up, and the answer changed. What caused it? Answer in a few words.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['place', 'order', 'position', 'middle', 'where'], says: 'It names where the note sat.' },
              { kind: 'maxWords', value: 4, says: 'It has four words or fewer.' },
            ],
            expected: 'Its spot. The fact was always there; its spot made the difference.',
          },
          exercise: {
            question: 'The agent keeps missing the new visit day in a long pile of notes. What is the best fix?',
            choices: ['Send the whole pile again', 'Send a few notes, the key one on top', 'Ask louder'],
            correctIndex: 1,
            reason: 'A short pile with the key note on top is read best.',
          },
        }),
        lesson({
          key: 'kids-1-3-6',
          title: 'Agentic: step by step toward a goal',
          intro:
            'A chatbot answers your prompt with one reply, and that is all. ' +
            'Agentic means working step by step toward a goal, and checking as you go. ' +
            'It is how an agent works on a whole task, not just one answer. ' +
            'Every step can use a skill and read the record. ' +
            'The work ends when the goal is reached, or when a person’s yes is needed.',
          introduces: ['agentic'],
          uses: ['chatbot', 'prompt', 'reply', 'agent', 'skill', 'record'],
          example: {
            mono: true,
            text:
              'Goal: every herb pot at Maple Mart is watered by noon\n' +
              '  step 1   read the soil sensors        check: 4 pots are dry\n' +
              '  step 2   water the 4 dry pots         check: 3 are damp now\n' +
              '  step 3   water the last pot again     check: all are damp\n' +
              '  every pot is watered, so it stops',
          },
          tryIt: {
            prompt: 'Four pots were dry. After watering, three are damp. How many are still dry? Type the number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '1', says: 'Four dry, less three now damp, leaves one.' },
            ],
            expected: 'One. It checked after the step, so it waters only the pot still dry.',
          },
          exercise: {
            question: 'Which of these is agentic?',
            choices: ['One reply to one prompt', 'A step, a check, then the next step until the goal is met', 'Printing the same list each morning'],
            correctIndex: 1,
            reason: 'Agentic work goes step by step toward a goal and checks as it goes.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'kids-simple-project',
    title: 'Plan one small job for a helper',
    checklist: [
      'Picked one small job, like watering a plant, and said it in one sentence',
      'Listed the steps, and put a star by each routine one',
      'Named the five parts for that job',
      'Wrote one skill card for it, with numbered steps',
      'Said which facts must be written down for next time',
      'Circled each step where a person has to say yes first',
      'Checked that a class log for the job adds up',
    ],
    /** The chapter of this level each step uses, counted from 0: a step opens once that chapter's lessons are done. */
    stepChapters: [0, 0, 1, 1, 2, 1, 2],
  },
}

/** For each try-it: one input its rules accept and one they refuse. */
export const KIDS_SIMPLE_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'kids-1-1-1': { right: 'How does Maple Mart keep its herbs fresh?', wrong: 'Herbs?' },
  'kids-1-1-2': { right: 'How often should the herb pots be watered?', wrong: 'Tell me about the shop.' },
  'kids-1-1-3': { right: 'A model learned by reading lots and lots of writing.', wrong: 'A model learned from the shop.' },
  'kids-1-1-4': { right: 'software', wrong: 'model' },
  'kids-1-1-5': { right: 'Every morning the class hangs up their coats.', wrong: 'We like art.' },
  'kids-1-1-6': { right: 'An agent does the steps of a small job.', wrong: 'An agent is nice.' },
  'kids-1-2-1': { right: 'reading, deciding, acting, remembering, passing on', wrong: 'reading, acting' },
  'kids-1-2-2': { right: 'The shelf list says 30 packets.', wrong: 'There are lots of packets.' },
  'kids-1-2-3': { right: 'Milo, may the order agent order 40 packets? Please say yes or no.', wrong: 'Ordered the packets.' },
  'kids-1-2-4': { right: 'When the job splits into parts that can run at once.', wrong: 'More agents are always better.' },
  'kids-1-2-5': { right: 'Job: tidy the shelf. 1 face the packets forward. 2 fill the gaps.', wrong: 'Job: be tidy.' },
  'kids-1-3-1': { right: 'Thursday, the class visits the flower stand.', wrong: 'A class came by.' },
  'kids-1-3-2': { right: 'facts', wrong: 'diary' },
  'kids-1-3-3': { right: '6', wrong: '5' },
  'kids-1-3-4': { right: 'start', wrong: 'middle' },
  'kids-1-3-5': { right: 'where it sat', wrong: 'the model' },
  'kids-1-3-6': { right: '1', wrong: '3' },
}
