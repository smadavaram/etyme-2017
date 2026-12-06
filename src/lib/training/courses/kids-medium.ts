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
          key: 'kids-2-4-0',
          kind: 'bridge',
          title: 'From picking a step to getting it done',
          intro:
            'In the Simple level, Ayla’s agents picked their own steps. ' +
            'But a model can only write words. ' +
            'It cannot carry a box or send a message to a supply maker. ' +
            'So it writes its step on a form with blanks, and a program does the job. ' +
            'The next lesson shows that form, written the way a program reads it.',
          introduces: [],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, back-to-school week\n' +
              '  the agent picks    the shelf needs more glue sticks\n' +
              '  the model writes   a form: item glue sticks, boxes 6\n' +
              '  a program          reads the form and sends it to the maker\n\n' +
              'The model only wrote. The program did the sending.',
          },
          tryIt: {
            prompt: 'Ayla needs 3 boxes of erasers. Fill in the two blanks on the form: item and boxes.',
            starter: 'item: , boxes: ',
            rules: [
              { kind: 'contains', value: 'eraser', says: 'The item blank says erasers.' },
              { kind: 'contains', value: '3', says: 'The boxes blank says 3.' },
            ],
            expected: 'Good. The model fills a form like this, and a program does the rest.',
          },
          exercise: {
            question: 'The model has written a form for 6 boxes of glue sticks. Has the maker got the order yet?',
            choices: ['Yes, writing the form sends it', 'No, a program must read the form and send it', 'Only on Fridays'],
            correctIndex: 1,
            reason: 'The model only writes, so nothing reaches the maker until a program reads the form.',
          },
        }),
        lesson({
          key: 'kids-2-4-1',
          title: 'The model writes it down, and a program carries it',
          intro:
            'Ayla’s class needs glue sticks for a poster project. ' +
            'She asks the order agent at Maple Mart to get some. ' +
            'The model inside it cannot reach a supply maker. ' +
            'So it writes down a tool call, which names one tool and fills in its blanks. ' +
            'Then a program carries that call to the maker.',
          introduces: ['tool call'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, poster project day\n' +
              '  Ayla says       our class needs glue sticks, six boxes\n' +
              '  model writes    order_supplies(item: glue sticks, boxes: 6)\n' +
              '  program         carries the call to the glue maker\n\n' +
              'The model picked the tool and filled the blanks. It sent nothing.',
          },
          tryIt: {
            prompt: 'Ayla now needs 2 boxes of paint brushes. Finish the call.',
            starter: 'order_supplies(item: ',
            rules: [
              { kind: 'contains', value: 'brush', says: 'The item blank says paint brushes.' },
              { kind: 'contains', value: 'boxes', says: 'The call has a boxes blank.' },
              { kind: 'contains', value: '2', says: 'The boxes blank says 2.' },
            ],
            expected: 'Good. Every blank is filled, so a program can carry it.',
          },
          exercise: {
            question: 'Which one of these is a tool call?',
            choices: ['“Please get glue, thanks!”', 'order_supplies(item: tape, boxes: 4)', 'A drawing of a glue stick'],
            correctIndex: 1,
            reason: 'A tool call names the tool and fills each blank, so a program can carry it.',
          },
        }),
        lesson({
          key: 'kids-2-4-2',
          title: 'The short note the model reads about a tool',
          intro:
            'An agent picks a tool by reading a short note. ' +
            'That note is called a tool description. ' +
            'A good note gives the tool’s name, its job, the right time for it, and its blanks. ' +
            'An unclear note leaves the model guessing. ' +
            'Fewer tools, each with a clear note, means fewer wrong picks.',
          introduces: ['tool description'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Maple Mart, one unclear note and one clear note\n' +
              '  unclear make_sign: does sign stuff\n' +
              '  clear   make_sign: prints a shelf sign; pick it when a new item arrives; blanks: words, size\n\n' +
              'With the unclear note, the model may print a sign when Ayla wanted a count.',
          },
          tryIt: {
            prompt: 'This note is unclear: sharpen_tool: helps with pencils. Write a clear one.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'sharpen', says: 'It keeps the tool’s name.' },
              { kind: 'contains', value: 'pick it', says: 'It says the moment to pick it.' },
              { kind: 'minWords', value: 8, says: 'It has at least eight words.' },
            ],
            expected: 'Clear. The model can now tell the job of this tool and when it fits.',
          },
          exercise: {
            question: 'Two tool notes both say “gets things for the shop.” What will the model do more often?',
            choices: ['Pick the right tool every time', 'Pick the wrong tool', 'Stop using tools'],
            correctIndex: 1,
            reason: 'Notes that look alike leave the model guessing, so it picks wrong more often.',
          },
        }),
        lesson({
          key: 'kids-2-4-3',
          title: 'Three checks for every call',
          intro:
            'A program checks every tool call three ways: right shape, allowed for this agent, and sensible numbers. ' +
            'Sensible numbers are numbers that make sense. ' +
            'The program itself holds each check as a fixed rule. ' +
            'A wish typed into the prompt can be missed, and a rule cannot. ' +
            'If any rule says no, the call never leaves.',
          introduces: ['rule'],
          uses: ['tool call', 'agent', 'prompt'],
          example: {
            mono: true,
            text:
              'Maple Mart, Tuesday afternoon\n' +
              '  sign agent writes   order_supplies(item: tape, boxes: 2)\n' +
              '  shape check         fine\n' +
              '  allowed check       the sign agent is not allowed that tool, so stop\n\n' +
              'No tape is sent for. Ayla sees which check said no.',
          },
          tryIt: {
            prompt: 'Which check stopped the tape? Type one word.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'allowed', says: 'The word is the name of the check that said no.' },
            ],
            expected: 'Yes, the allowed check. The sign agent makes signs and is not allowed a supplies tool.',
          },
          exercise: {
            question: 'Ayla typed “please keep it under 9 boxes” into the prompt. Is that enough?',
            choices: ['Yes, the model always follows the prompt', 'No, the limit belongs in a program rule', 'Yes, if she types it twice'],
            correctIndex: 1,
            reason: 'A rule in the program runs on every call, and a wish in the prompt can be missed.',
          },
        }),
        lesson({
          key: 'kids-2-4-4',
          title: 'One proposes, one decides, one sends',
          intro:
            'With propose and decide, one choice is shared by three parts. ' +
            'First the model suggests, next the rules allow it or stop it, and last the program sends. ' +
            'Small asks are sent without waiting. ' +
            'Anything past Milo’s limit waits for his yes, and he is shown the reason.',
          introduces: ['propose and decide'],
          uses: ['model', 'rule', 'approval'],
          example: {
            mono: true,
            text:
              'Maple Mart, back-to-school week\n' +
              '  model proposes   paint sets, 12 boxes, for the art club\n' +
              '  rule             more than 8 boxes waits for Milo’s yes\n' +
              '  Milo reads       12 paint sets, art club, wall painting on Friday\n' +
              '  Milo             yes, all 12\n' +
              '  program          sends it',
          },
          tryIt: {
            prompt: 'Put the three parts in order, first to last: program, model, rules. Use commas.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'model, rules, program', says: 'The model goes first and the program goes last.' },
            ],
            expected: 'Right. Suggest, then check, then send, always in that order.',
          },
          exercise: {
            question: 'Now the order agent wants just 5 boxes of erasers. What happens?',
            choices: ['It waits for Milo', 'It is sent at once, since 5 is not more than 8', 'Ayla must type it again'],
            correctIndex: 1,
            reason: 'Only an ask over 8 boxes waits for Milo’s yes, so 5 boxes are sent at once.',
          },
        }),
        lesson({
          key: 'kids-2-4-5',
          title: 'Sending again without getting two',
          intro:
            'When a maker is slow to answer, the program may send the same request again. ' +
            'A retry key is a ticket number put on that request. ' +
            'Every new send keeps the same ticket number. ' +
            'The maker sees a number it has done before, and skips it. ' +
            'If the maker does not answer after three sends, a person takes over.',
          introduces: ['retry key'],
          uses: ['model'],
          example: {
            mono: true,
            text:
              'Maple Mart: name tags for Ayla’s class, from the order agent\n' +
              '  first send    ticket T-25   maker makes 25 tags\n' +
              '  second send   ticket T-25   maker: done before, skip\n\n' +
              'The maker made the tags, but its answer was lost on the way back.\n' +
              'No answer came, so the program sent the order agent’s request again.\n' +
              'One ticket, so 25 tags arrive, not 50.',
          },
          tryIt: {
            prompt: 'The program sends a third time. Which ticket number goes on it?',
            starter: '',
            rules: [
              { kind: 'equals', value: 'T-25', says: 'The ticket number never changes.' },
            ],
            expected: 'T-25. The number stays the same, so the maker skips the repeat.',
          },
          exercise: {
            question: 'The program sends the glue order again with a new ticket number each time. What can happen?',
            choices: ['Nothing, new numbers are safer', 'The maker sends the glue two times', 'The maker answers faster'],
            correctIndex: 1,
            reason: 'A new ticket number looks like a new order, so the maker fills it again.',
          },
        }),
        lesson({
          key: 'kids-2-4-6',
          title: 'A list of every step',
          intro:
            'A trace lists every step an agent took: what went in, what came out, and when. ' +
            'Without one, Ayla could only say “something went wrong.” ' +
            'Her class asked for wide-ruled notebooks, and narrow ones came. ' +
            'With the trace, she reads each step and finds the wrong one.',
          introduces: ['trace'],
          uses: ['tool call', 'rule', 'agent'],
          example: {
            mono: true,
            text:
              'Maple Mart trace, Thursday\n' +
              '  10:15  Ayla types       wide-ruled notebooks, 3 boxes\n' +
              '  10:16  order_supplies   item: notebooks, lines: narrow, boxes: 3\n' +
              '  10:17  three checks     all passed\n' +
              '  10:18  maker            3 boxes of narrow notebooks sent',
          },
          tryIt: {
            prompt: 'Type the time of the step that went wrong.',
            starter: '',
            rules: [
              { kind: 'equals', value: '10:16', says: 'It is the time of the call with the wrong blank.' },
            ],
            expected: 'Yes, 10:16. Ayla asked for wide lines, and the call said narrow.',
          },
          exercise: {
            question: 'Why did the checks pass the narrow notebooks?',
            choices: ['Narrow is a real choice, so nothing looked broken', 'The checks were turned off', 'Ayla asked for narrow'],
            correctIndex: 0,
            reason: 'Checks catch a wrong shape or number, not a real choice that is the wrong one.',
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
          title: 'A link for every agent and every system',
          intro:
            'At first, each Maple Mart agent was joined to each system by its own hand-made link. ' +
            'That kind of hand-made link is called glue code. ' +
            'With 3 agents and 5 systems, Ayla counts 15 links to look after. ' +
            'One new agent would need 5 more right away.',
          introduces: ['glue code'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Ayla’s chart of links at Maple Mart\n' +
              '  order agent   5 links: shelf, makers, calendar, counter, sign printer\n' +
              '  stock agent   5 links, to the same five\n' +
              '  sign agent    5 links, to the same five\n' +
              '  in all        15 hand-made links',
          },
          tryIt: {
            prompt: 'A fourth agent joins, and it needs all five systems. How many links now?',
            starter: '',
            rules: [
              { kind: 'equals', value: '20', says: 'Four agents, five links each.' },
            ],
            expected: 'Twenty. Four agents, each with five links.',
          },
          exercise: {
            question: 'Which change adds the most new glue code?',
            choices: ['Fixing a spelling slip on a sign', 'Adding a new system that all three agents use', 'Counting the erasers'],
            correctIndex: 1,
            reason: 'A new system needs one fresh link for each agent that uses it.',
          },
        }),
        lesson({
          key: 'kids-2-5-2',
          title: 'One helper in front of each system',
          intro:
            'Each system can get its own connection server, a small program that lists the system’s tools for any agent. ' +
            'It tells any agent which tools that system has, in one shape every agent reads. ' +
            'Every agent asks the server in the same way. ' +
            'The system behind it does not change. ' +
            'Build one for each system, and every agent shares it.',
          introduces: ['connection server'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Maple Mart, after Ayla’s change\n' +
              '  5 systems, 5 connection servers\n' +
              '  order agent asks the makers server what it can do\n' +
              '  makers server answers: order_supplies, check_arrival\n\n' +
              'Before, 15 hand-made links. Now, 5 servers, each built once.',
          },
          tryIt: {
            prompt: 'Maple Mart adds a lost-and-found system. How many new servers are built? Type the number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '1', says: 'One system gets one server.' },
            ],
            expected: 'One. Every agent shares the new server.',
          },
          exercise: {
            question: 'A fourth agent wants to use the shelf system, which has its own connection server. What must Ayla build now?',
            choices: ['A new join just for that agent', 'Nothing new, it asks the server like the others', 'A new shelf system'],
            correctIndex: 1,
            reason: 'Every agent asks the server in the same way, so one server serves them all.',
          },
        }),
        lesson({
          key: 'kids-2-5-3',
          title: 'Reaching a tool is not being allowed to use it',
          intro:
            'Reaching a server is one thing, and being allowed to use its tools is another. ' +
            'A permission is the list of tools one agent may use. ' +
            'The sign agent can reach the makers server, but it may not use order_supplies. ' +
            'Only link to a server you trust. ' +
            'Its notes may hide steps the agent should not follow.',
          introduces: ['permission'],
          uses: ['agent', 'connection server'],
          example: {
            mono: true,
            text:
              'Who may use what at Maple Mart\n' +
              '  order agent   order_supplies\n' +
              '  stock agent   count_boxes\n' +
              '  sign agent    make_sign\n\n' +
              'The sign agent can reach the makers server.\n' +
              'Without order_supplies, it can get nothing sent.\n\n' +
              'Big idea: an agent may do only what the person it helps may do.\n' +
              'Leo asks the help agent for Zoe’s quiz score.\n' +
              'Leo may not see it, so the agent says no.\n' +
              'It never uses Milo’s wider access to answer Leo.',
          },
          tryIt: {
            prompt: 'The sign agent can use make_sign, count_boxes and order_supplies. Which one should it keep? Type it.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'make_sign', says: 'It keeps only the tool for its own job.' },
            ],
            expected: 'Yes. The sign agent makes signs, so make_sign is all it keeps.',
          },
          exercise: {
            question: 'The stock agent can reach the makers server. Can it get new supplies?',
            choices: ['Yes, reaching is enough', 'No, it is not allowed a tool for that', 'Only on Saturdays'],
            correctIndex: 1,
            reason: 'Reaching a server gives no tools, and the stock agent may use only count_boxes.',
          },
        }),
        lesson({
          key: 'kids-2-5-4',
          title: 'Too many tool notes at once',
          intro:
            'Every tool note an agent loads sits in its context window, even the unused ones. ' +
            'When an agent loads too many notes, it is harder to find the one it needs. ' +
            'With too many notes, the agent slows down and picks wrong more often. ' +
            'Working worse as the window fills is called context rot, and too many notes is one cause. ' +
            'The fix is to load only the notes today’s job uses.',
          introduces: ['context rot'],
          uses: ['context window', 'agent'],
          example: {
            mono: true,
            text:
              'Maple Mart, stock count on Monday\n' +
              '  loaded   35 tool notes\n' +
              '  used     count_boxes and read_shelf\n' +
              '  result   slow, and it counted markers as crayons\n\n' +
              'After Ayla trims it to 2 notes\n' +
              '  result   quick, and every count right',
          },
          tryIt: {
            prompt: 'How many tool notes should the stock agent load for Monday’s count? Type the number.',
            starter: '',
            rules: [
              { kind: 'equals', value: '2', says: 'Only the notes the count uses.' },
            ],
            expected: 'Two. Only the notes the count uses, so the agent has only the notes it needs.',
          },
          exercise: {
            question: 'The sign agent needs 2 tool notes but loads 30. It gets slow and picks wrong. What is the fix?',
            choices: ['Load even more notes', 'Load only the 2 notes its job uses', 'Make every note longer'],
            correctIndex: 1,
            reason: 'Extra notes fill the context window, so loading only what the job uses fixes it.',
          },
        }),
        lesson({
          key: 'kids-2-5-5',
          title: 'Read the top line, open the rest later',
          intro:
            'Each skill opens with a top line naming it and its moment, and agents read those first. ' +
            'Only when a job matches does it read the whole page of steps. ' +
            'Progressive disclosure means the full steps are read only when the job needs them. ' +
            'Ayla sorts the lost box every Friday, so those steps become a skill.',
          introduces: ['progressive disclosure'],
          uses: ['skill', 'agent'],
          example: {
            mono: true,
            text:
              'Maple Mart skills, top lines\n' +
              '  restock-art-corner   moves paint and brushes to the art bin; use it when the bin runs low\n' +
              '  label-new-row        print row signs; use it when a new item comes in\n\n' +
              'Today the art bin is low, so only restock-art-corner opens.',
          },
          tryIt: {
            prompt: 'Write the top line for a skill that sorts the lost-and-found. Name it, then say when to use it.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'lost', says: 'Its name says lost-and-found.' },
              { kind: 'contains', value: 'use it when', says: 'The line names the moment to pick this skill.' },
            ],
            expected: 'Nice. The agent reads that line first, and opens the steps only when needed.',
          },
          exercise: {
            question: 'Ayla wants the lost-and-found sorted the same way every week. What should she add?',
            choices: ['A tool', 'A skill', 'Nothing'],
            correctIndex: 1,
            reason: 'A chore that repeats each week is written down one time as a skill.',
          },
        }),
        lesson({
          key: 'kids-2-5-6',
          kind: 'consolidation',
          title: 'One ask, all the way through',
          intro:
            'Here is one ask from start to end, with every idea from this chapter. ' +
            'Ayla tells the order agent the glue sticks are low. ' +
            'It reads the top lines of its skills, opens only the one it needs, and loads two tool notes. ' +
            'It asks the makers server, which every agent shares, so no glue code is needed. ' +
            'The server checks the permission, and the makers’ system gets the order unchanged.',
          introduces: [],
          uses: ['agent', 'skill', 'glue code', 'connection server', 'permission', 'context rot', 'progressive disclosure'],
          example: {
            mono: true,
            text:
              'Maple Mart, back-to-school week: one ask, start to end\n' +
              '  Ayla says the glue sticks are low.\n' +
              '  1 Skill top lines     The order agent reads only the top lines, then opens the one skill this job needs.\n' +
              '  2 Two tool notes      It loads only the notes this job uses, so context rot stays away.\n' +
              '  3 Connection server   It asks the makers server, which every agent shares, so no glue code is needed.\n' +
              '  4 Permission          The server checks the order agent may use order_supplies, so the ask goes on.\n' +
              '  5 Makers’ system      The system gets the order, and nothing inside it had to change.',
          },
          tryIt: {
            prompt: 'Put the order agent’s ask in its path order: server, system, agent. Type the three words with commas.',
            starter: '',
            rules: [
              { kind: 'contains', value: 'agent, server, system', says: 'The agent asks first, then the server, then the system.' },
            ],
            expected: 'Yes. The agent asks, the server checks, and the system does the job.',
          },
          exercise: {
            question: 'The sign agent sends the same glue ask, and it stops at the makers server. Which idea stopped it?',
            choices: ['Glue code', 'Permission', 'Progressive disclosure'],
            correctIndex: 1,
            reason: 'The server checks the permission, and the sign agent may use only make_sign.',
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
          title: 'Each agent’s page of dos and don’ts',
          intro:
            'Four agents work at Maple Mart now: a leader, a sign agent, the stock agent, and the order agent. ' +
            'The order agent is the only agent that places orders, and the stock agent only counts. ' +
            'If a job is not written down, an agent guesses what to do. ' +
            'So each agent’s page lists its job, its must-not list, and its steps. ' +
            'If a step and a fixed rule ever disagree, the fixed rule comes first.',
          introduces: ['must-not list'],
          uses: ['agent', 'rule'],
          example: {
            mono: true,
            text:
              'Maple Mart, the sign agent’s page\n' +
              '  job          print shelf signs\n' +
              '  must not     change a count, ask for supplies, or pick colors\n' +
              '  gets work    from the leader\n' +
              '  fixed rule   Milo picks every sign color',
          },
          tryIt: {
            prompt: 'Add one more line to the sign agent’s must-not list.',
            starter: 'must not ',
            rules: [
              { kind: 'containsAny', values: ['count', 'supplies', 'box', 'move', 'color', 'shelf'], says: 'It names a thing the sign agent stays away from.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'Good. A clear must-not line means the agent does not have to guess.',
          },
          exercise: {
            question: 'The sign agent’s steps say “use bright green,” but Milo picks colors. What does it do?',
            choices: ['Uses bright green', 'Follows the fixed rule and asks Milo', 'Makes up a new color'],
            correctIndex: 1,
            reason: 'When a step and a fixed rule disagree, the fixed rule comes first.',
          },
        }),
        lesson({
          key: 'kids-2-6-2',
          title: 'All four agents on one page',
          intro:
            'A system map is one page showing all four agents at once. ' +
            'Each line says what an agent looks after and who gets its work next. ' +
            'A few lines on it are true for all four agents. ' +
            'Group the agents by the path the work takes, not by people’s job names. ' +
            'Use plain words on it, and look over every change two times.',
          introduces: ['system map'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'The Maple Mart system map\n' +
              '  leader        hands out jobs, and never buys; sends jobs to each agent\n' +
              '  order agent   the only agent that places orders; sends receipts to Milo\n' +
              '  stock agent   counts the boxes, and only counts; sends low counts to the order agent\n' +
              '  sign agent    prints shelf signs once Milo says yes; sends signs to Milo\n\n' +
              'For every agent: spending past Milo’s limit waits for his yes.',
          },
          tryIt: {
            prompt: 'On the map, which agent gets a low count from the stock agent? Type it.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'order agent', says: 'It is the agent that gets supplies.' },
            ],
            expected: 'Yes, the order agent. It is the only one that gets supplies.',
          },
          exercise: {
            question: 'Ayla could put the sign agent in a group with the agent whose name is closest. Is that how the map groups agents?',
            choices: ['Yes, names come first', 'No, agents are grouped by the path the work takes', 'Yes, but only on Fridays'],
            correctIndex: 1,
            reason: 'The map follows the path the work takes, not names or job titles.',
          },
        }),
        lesson({
          key: 'kids-2-6-3',
          title: 'Passing work on a form',
          intro:
            'A handoff is work passed from one agent to the next on a form with set boxes. ' +
            'A form with a blank box is sent back, so nobody makes something up. ' +
            'A fact two agents share belongs to just one of them. ' +
            'The shelf count belongs to the stock agent, and the order agent only reads it.',
          introduces: ['handoff'],
          uses: ['agent'],
          example: {
            mono: true,
            text:
              'Maple Mart, from the stock agent, for the order agent\n' +
              '  item        pencils\n' +
              '  left        ___\n' +
              '  needed by   Monday\n\n' +
              'No count was written, so the form returns to whoever counts.',
          },
          tryIt: {
            prompt: 'Which box on the pencil form was blank? Type its name.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'left', says: 'It is the box for the count.' },
            ],
            expected: 'Yes, the left box. Only the stock agent may fill in a count.',
          },
          exercise: {
            question: 'The order agent sees the blank count. What should it do?',
            choices: ['Guess a number', 'Send the form back to the stock agent', 'Count the pencils itself'],
            correctIndex: 1,
            reason: 'The count belongs to the stock agent, so the form goes back to it.',
          },
        }),
        lesson({
          key: 'kids-2-6-4',
          title: 'Every ask goes through the AI gateway',
          intro:
            'Each time an agent needs a model, it sends its ask to one program called an AI gateway. ' +
            'First it checks the caller and today’s budget, the amount it may still use. ' +
            'It hides private details, like the children’s names, so no model ever sees them. ' +
            'It chooses a model that works, and saves a receipt, a record of the ask. ' +
            'If a model does not answer, the gateway tries another one.',
          introduces: ['AI gateway'],
          uses: ['agent', 'model'],
          example: {
            mono: true,
            text:
              'Maple Mart, the stock agent asks a model to read the shelf list\n' +
              '  AI gateway    the caller is the stock agent, and budget is left\n' +
              '  hides         the class names on the list\n' +
              '  first model   not answering\n' +
              '  next model    answers, and a receipt is kept\n\n' +
              'Never send to a model\n' +
              '  a child’s name, a home address, a photo of a face\n' +
              '  write child 3 instead, and leave the photo out',
          },
          tryIt: {
            prompt: 'Name one thing the AI gateway does before an ask reaches a model.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['check', 'hide', 'budget', 'who', 'private'], says: 'It names a job the gateway does first.' },
              { kind: 'minWords', value: 3, says: 'It has at least three words.' },
            ],
            expected: 'Right. The gateway checks and hides before any model sees the ask.',
          },
          exercise: {
            question: 'The usual model stops answering at lunch. The sign agent asks for help. What does the gateway do?',
            choices: ['Waits until tomorrow', 'Tries another model', 'Lets the sign agent pick any model it likes'],
            correctIndex: 1,
            reason: 'If a model does not answer, the gateway tries another one.',
          },
        }),
        lesson({
          key: 'kids-2-6-5',
          title: "Each agent's token limit for the day",
          intro:
            'Remember tokens from the Simple level, the small word pieces a model reads. ' +
            'Each Maple Mart agent gets a token limit for the day. ' +
            'The gateway counts the tokens each agent uses. ' +
            'When the count reaches the limit, that agent waits until tomorrow. ' +
            'A note on the shop board shows Milo which agent is stopped until tomorrow.',
          introduces: ['token'],
          uses: ['model', 'agent', 'AI gateway', 'tool call', 'trace', 'connection server'],
          example: {
            mono: true,
            text:
              'Maple Mart, Tuesday, limit 3,000 tokens each\n' +
              '  sign agent    used 1,200 of 3,000\n' +
              '  stock agent   used 2,900 of 3,000\n' +
              '  order agent   used 3,000 of 3,000',
          },
          tryIt: {
            prompt: 'Is the stock agent waiting for tomorrow? Type yes or no.',
            starter: '',
            rules: [
              { kind: 'equals', value: 'no', says: 'Compare what it used with its limit.' },
            ],
            expected: 'No. The stock agent is close, but only the order agent reached its limit.',
          },
          exercise: {
            question: 'No paint came. Ayla checked the model’s pick, the checks, the server and the maker. What is left?',
            choices: [
              'Nothing, so she gives up',
              'The AI gateway, which every ask passes through',
              'The sign agent’s posters',
            ],
            correctIndex: 1,
            reason: 'The gateway may have stopped the order agent when it reached its token limit.',
          },
        }),
      ],
    },
  ],
  project: {
    key: 'kids-medium-project',
    title: 'Plan the agents for the first school week at Maple Mart',
    checklist: [
      'Wrote clear notes for two tools, so counting and buying never mix',
      'Set the three checks for a school supplies request',
      'Listed the requests that need Milo first, and what he is shown',
      'Gave one request a ticket number that stays the same on every send',
      'Read a trace and found the step with the wrong blank',
      'Sorted each Maple Mart job into tool, skill, or plain work',
      'Wrote a job and a must-not list for two agents',
      'Wrote one map line so only the order agent can order',
      'Named three jobs of the AI gateway for one ask',
    ],
    /** The chapter of this level each step uses, counted from 0: a step opens once that chapter's lessons are done. */
    stepChapters: [0, 0, 0, 0, 0, 1, 2, 2, 2],
  },
}

/** For each try-it: one input its rules accept and one they refuse. */
export const KIDS_MEDIUM_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'kids-2-4-0': { right: 'item: erasers, boxes: 3', wrong: 'item: glue sticks, boxes: 6' },
  'kids-2-5-6': { right: 'agent, server, system', wrong: 'server, system, agent' },
  'kids-2-4-1': { right: 'order_supplies(item: paint brushes, boxes: 2)', wrong: 'order_supplies(item: glue sticks, boxes: 6)' },
  'kids-2-4-2': { right: 'sharpen_tool: sharpens class pencils; pick it when the pencil cup is dull', wrong: 'sharpen_tool: pencils' },
  'kids-2-4-3': { right: 'allowed', wrong: 'shape' },
  'kids-2-4-4': { right: 'model, rules, program', wrong: 'program, model, rules' },
  'kids-2-4-5': { right: 'T-25', wrong: 'T-26' },
  'kids-2-4-6': { right: '10:16', wrong: '10:18' },
  'kids-2-5-1': { right: '20', wrong: '16' },
  'kids-2-5-2': { right: '1', wrong: '3' },
  'kids-2-5-3': { right: 'make_sign', wrong: 'make_sign, count_boxes' },
  'kids-2-5-4': { right: '2', wrong: '35' },
  'kids-2-5-5': { right: 'sort-lost-and-found: use it when the lost box is full', wrong: 'stickers' },
  'kids-2-6-1': { right: 'must not move a box to a new shelf', wrong: 'must not' },
  'kids-2-6-2': { right: 'order agent', wrong: 'sign agent' },
  'kids-2-6-3': { right: 'left', wrong: 'item' },
  'kids-2-6-4': { right: 'it hides the class names', wrong: 'sends it' },
  'kids-2-6-5': { right: 'no', wrong: 'yes' },
}
