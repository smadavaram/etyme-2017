import type { Lesson, Level, Track } from './types'

/**
 * Decision 171: "Start Your AI Agency Tonight", the founder course's lessons.
 * Pax approved the list on 2026-12-06 (docs/learnai/founder-course-content-
 * proposal.md): 22 lessons in 8 chapters, 3 graded projects.
 *
 * Text-first workbook lessons in the LearnAI shape (decision 168). Each
 * chapter ends in its workbook section (/dashboard/founder): the section's
 * answers are the chapter's work. Our own example throughout: Dana, a
 * recruiter for nine years, planning a one-person agency. Every figure in an
 * example is labeled as an example; none is a market figure or a promise.
 * Nothing here promises income. "Tonight" means the portal is set up tonight.
 *
 * Its own course, beside the AI tracks: never counted in the AI course's
 * lessons, and never on the "What are you?" question.
 */

export const FOUNDER_TRACK_KEY = 'founder' as const

/** Where each chapter's work is written: its workbook section. */
export const CHAPTER_SECTION: Record<string, string> = {
  'founder-ch1-strengths': 'strengths',
  'founder-ch2-demand': 'market',
  'founder-ch3-freedom': 'freedom',
  'founder-ch4-signals': 'signals',
  'founder-ch5-profit': 'profit',
  'founder-ch6-insurance': 'insurance',
  'founder-ch7-partners': 'partners',
  'founder-ch8-tonight': 'portal',
}

export const FOUNDER_GOOD_AT: string[] = [
  'Name the niche you already sell, with evidence of demand',
  'Work out your freedom number and your true breakeven',
  'Read your margin on your own numbers, with every cost line',
  'Check the five insurance covers a client asks for',
  'Set up your agency portal from your own workbook',
]

const lesson = (l: Lesson): Lesson => ({ ...l, video: null })

const PART_1: Level = {
  key: 'simple',
  title: 'Part 1: Your niche',
  chapters: [
    {
      key: 'founder-ch1-strengths',
      title: 'Strengths',
      lessons: [
        lesson({
          key: 'founder-1-1-1',
          title: 'What you already sell',
          intro:
            'An agency starts with skills a buyer already pays for. ' +
            'You do not need a new skill tonight. ' +
            'List the work people have paid you, or your employer, to do. ' +
            'A strength is a skill with a buyer behind it.',
          introduces: ['strength'],
          uses: [],
          example: {
            mono: true,
            text:
              'Dana, a recruiter for nine years, writes her list\n' +
              '  Find data engineers for banks\n' +
              '  Screen candidates for cloud jobs\n' +
              '  Run interviews for hiring managers\n\n' +
              'Each line is work someone paid for.',
          },
          tryIt: {
            prompt: 'Write one skill a buyer has paid you to do. Start with a doing word, such as find or build.',
            starter: '',
            rules: [
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
              { kind: 'containsAny', values: ['find', 'build', 'run', 'manage', 'screen', 'write', 'fix', 'teach', 'design', 'test', 'sell', 'hire', 'train', 'support', 'place', 'recruit', 'source', 'fill', 'coach', 'review', 'analyze', 'develop', 'prepare', 'lead', 'clean', 'deliver', 'repair', 'install', 'interview', 'create'], says: 'It has a doing word, such as find, build or run.' },
            ],
            expected: 'Yes. That is a strength: a skill with a buyer behind it.',
          },
          exercise: {
            question: 'Which line is a strength Dana can sell?',
            choices: ['I am good with people', 'Fill data jobs for banks', 'I want to work from home'],
            correctIndex: 1,
            reason: 'It names the work and who pays for it.',
            whyNot: ['A trait, not work a buyer pays for.', '', 'A wish, not a skill.'],
          },
        }),
        lesson({
          key: 'founder-1-1-2',
          title: 'Niche, not generalist',
          intro:
            'A niche is the small set of work you sell to one kind of buyer. ' +
            'A buyer remembers a firm that does one thing well. ' +
            'Pick at most three lanes. ' +
            'A lane is one line of work, such as data engineering or nurse staffing.',
          introduces: ['niche', 'lane'],
          uses: ['strength'],
          example: {
            mono: true,
            text:
              'Dana had eight lines on her list.\n' +
              'She keeps three lanes:\n' +
              '  Data engineering\n' +
              '  Cloud jobs\n' +
              '  BI and analytics\n\n' +
              'Her niche: data people for banks.',
          },
          tryIt: {
            prompt: 'Name up to three lanes you will sell. Separate them with commas.',
            starter: '',
            rules: [
              { kind: 'minWords', value: 2, says: 'It names at least one lane in two words or more.' },
              { kind: 'maxWords', value: 20, says: 'It stays short: twenty words or fewer.' },
            ],
            expected: 'Yes. A short list of lanes is a niche a buyer can remember.',
          },
          exercise: {
            question: 'Dana lists eight lanes. What should she do?',
            choices: ['Keep all eight', 'Keep at most three', 'Add two more'],
            correctIndex: 1,
            reason: 'A buyer remembers a firm with a few lanes, done well.',
            whyNot: ['Eight lanes reads as a generalist.', '', 'More lanes blur the niche further.'],
          },
        }),
        lesson({
          key: 'founder-1-1-3',
          title: 'Your positioning line',
          intro:
            'A positioning line is one plain sentence that says who you help and with what. ' +
            'A buyer should be able to repeat it to a colleague. ' +
            'Use the buyer’s words, not yours. ' +
            'Write it in your workbook, section 1, Your strengths and niche.',
          introduces: ['positioning line'],
          uses: ['niche', 'lane'],
          example: {
            mono: true,
            text:
              'Too vague\n' +
              '  We deliver end-to-end talent solutions.\n\n' +
              'Dana’s line\n' +
              '  I find data engineers for banks.',
          },
          tryIt: {
            prompt: 'Write your positioning line: who you help, and with what. One sentence.',
            starter: 'I ',
            rules: [
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
              { kind: 'maxWords', value: 20, says: 'It has twenty words or fewer.' },
              { kind: 'containsAny', values: ['for', 'help', 'helps'], also: ['serve', 'support', 'assist', 'on behalf of'], says: 'It says who you help, for example with "for".', missed: 'Your line does not say who you help. Add the buyer, such as "for banks".' },
            ],
            expected: 'Yes. A buyer can repeat a short line like that.',
          },
          exercise: {
            question: 'Which is a positioning line a buyer can repeat?',
            choices: ['We deliver end-to-end talent solutions', 'I find nurses for small clinics', 'Best agency in the market'],
            correctIndex: 1,
            reason: 'It names the work and the buyer in plain words.',
            whyNot: ['Nobody can repeat what it means.', '', 'A claim nobody can check.'],
          },
        }),
      ],
    },
    {
      key: 'founder-ch2-demand',
      title: 'Demand',
      lessons: [
        lesson({
          key: 'founder-1-2-1',
          title: 'Evidence, not hope',
          intro:
            'A signal is something a buyer did: a job request, a question, an email asking for help. ' +
            'A wish is something you hope a buyer will do. ' +
            'Plan on signals only. ' +
            'Where you have no signal yet, write "no evidence yet". That is honest, and it is useful.',
          introduces: ['signal'],
          uses: ['lane'],
          example: {
            mono: true,
            text:
              'Wish\n' +
              '  Banks must need data engineers.\n\n' +
              'Signal\n' +
              '  A hiring manager emailed Dana last week for two data engineers.',
          },
          tryIt: {
            prompt: 'Write one signal you have seen for your lane, or write "no evidence yet".',
            starter: '',
            rules: [
              { kind: 'minWords', value: 3, says: 'It has at least three words.' },
            ],
            expected: 'Yes. A real signal, or an honest "no evidence yet", is something you can plan on.',
          },
          exercise: {
            question: 'Which is a signal, not a wish?',
            choices: ['Everyone needs AI people', 'A client asked for two data engineers', 'This lane will grow'],
            correctIndex: 1,
            reason: 'A buyer did something you can point to.',
            whyNot: ['A guess about everyone.', '', 'A forecast, not something a buyer did.'],
          },
        }),
        lesson({
          key: 'founder-1-2-2',
          title: 'Read your own record',
          intro:
            'Your own record already holds signals. ' +
            'On Etyme, open job requests, leads and questions in your lanes are counted for you. ' +
            'The workbook reads the count; it never makes one up. ' +
            'Write the count in your workbook, section 2, Is there demand?',
          introduces: [],
          kind: 'consolidation',
          uses: ['signal', 'lane'],
          example: {
            mono: true,
            text:
              'Dana’s workbook, section 2 (example numbers)\n' +
              '  Open job requests in her lanes   3\n' +
              '  Leads                            1\n' +
              '  Questions                        0\n\n' +
              'Verdict: some demand, with the evidence listed.',
          },
          tryIt: {
            prompt: 'How many open job requests are in your lanes? Write the number you counted.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15', '16', '17', '18', '19', '20'], also: ['none', 'nothing', 'no job', 'no open', 'no request'], says: 'It gives a count, even if it is 0 or none.', missed: 'Your text has no number in it. If you counted none, write 0.' },
            ],
            expected: 'Yes. A count from the record is evidence; zero is evidence too.',
          },
          exercise: {
            question: 'Dana’s record shows no job requests in one lane. What does the workbook say?',
            choices: ['It guesses a number', 'No evidence yet', 'Strong demand'],
            correctIndex: 1,
            reason: 'The workbook never invents a number; it says what is missing.',
            whyNot: ['A guessed number would mislead her.', '', 'There is nothing to support that.'],
          },
        }),
        lesson({
          key: 'founder-1-2-3',
          title: 'Talk to three buyers',
          intro:
            'Your record shows what buyers did. A short call shows why. ' +
            'Ask three buyers two questions, and write the answers down word for word. ' +
            'What was hardest last month? What would you pay to stop it? ' +
            'Do not pitch. Listen, and write.',
          introduces: ['buyer call'],
          uses: ['signal'],
          example: {
            mono: true,
            text:
              'Dana calls a hiring manager she has worked with.\n' +
              '  Q: What was hardest last month?\n' +
              '  A: "Two data engineers quit and I had no one to call."\n' +
              'She writes the answer exactly, then calls two more.',
          },
          tryIt: {
            prompt: 'Write one of the two questions you will ask a buyer, as a question.',
            starter: '',
            rules: [
              { kind: 'isQuestion', says: 'It is a question.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. Ask it, then write the answer down word for word.',
          },
          exercise: {
            question: 'On a buyer call, what does Dana do?',
            choices: ['Pitch her agency', 'Ask two questions and write the answers down', 'Quote a price'],
            correctIndex: 1,
            reason: 'The call is for learning the buyer’s words, not selling.',
            whyNot: ['A pitch stops the buyer talking.', '', 'A price before the problem is a guess.'],
          },
        }),
      ],
    },
  ],
  project: {
    key: 'founder-p1-niche',
    title: 'A niche with evidence',
    checklist: [
      'Listed the strengths a buyer has paid you for',
      'Chose at most three lanes and wrote your positioning line',
      'Wrote the signals in your lanes, or "no evidence yet"',
      'Wrote down, word for word, what three buyers told you',
    ],
    stepChapters: [0, 0, 1, 1],
  },
}

const PART_2: Level = {
  key: 'medium',
  title: 'Part 2: Your numbers',
  chapters: [
    {
      key: 'founder-ch3-freedom',
      title: 'Freedom number',
      lessons: [
        lesson({
          key: 'founder-2-3-1',
          title: 'Breakeven on base salary',
          intro:
            'Your freedom number is what your agency must pay you each month to replace your base salary. ' +
            'It is a breakeven, not a goal. ' +
            'Take your yearly base salary and divide it by twelve. ' +
            'Use your own salary, not anyone else’s.',
          introduces: ['freedom number'],
          uses: [],
          example: {
            mono: true,
            text:
              'Example numbers, not a forecast\n' +
              '  Base salary          96,000 dollars a year\n' +
              '  ÷ 12 months\n' +
              '  Freedom number       8,000 dollars a month',
          },
          tryIt: {
            prompt: 'Write your freedom number in words: your yearly base salary, divided by twelve.',
            starter: 'My freedom number is ',
            rules: [
              { kind: 'containsAny', values: ['month', 'monthly', 'a month'], also: ['divided by twelve', 'twelfth', '÷ 12', '÷12'], says: 'It says it is a monthly number.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. That monthly number is the first line on your dashboard.',
          },
          exercise: {
            question: 'Example: a base salary of 60,000 dollars a year. What is the freedom number?',
            choices: ['6,000 dollars a month', '5,000 dollars a month', '60,000 dollars a month'],
            correctIndex: 1,
            reason: '60,000 dollars divided by 12 is 5,000 dollars a month.',
            whyNot: ['That divides by 10, not 12.', '', 'That is the yearly figure, not monthly.'],
          },
        }),
        lesson({
          key: 'founder-2-3-2',
          title: 'True breakeven',
          intro:
            'An employer pays for more than your salary: health cover, retirement, paid days off. ' +
            'When you leave, you pay for those yourself. ' +
            'Your true breakeven adds them: about 25% to 35% on top of the freedom number. ' +
            'The workbook shows both lines, from your own numbers.',
          introduces: ['true breakeven'],
          uses: ['freedom number'],
          example: {
            mono: true,
            text:
              'Example numbers\n' +
              '  Freedom number        8,000 dollars a month\n' +
              '  + 25%                 10,000 dollars a month\n' +
              '  + 35%                 10,800 dollars a month\n' +
              '  True breakeven        10,000 dollars to 10,800 dollars',
          },
          tryIt: {
            prompt: 'Name two benefits your employer pays for that you would pay yourself.',
            starter: '',
            rules: [
              { kind: 'minWords', value: 3, says: 'It has at least three words.' },
              { kind: 'containsAny', values: ['health', 'insurance', 'retirement', '401k', 'pension', 'leave', 'vacation', 'holiday', 'dental', 'vision', 'sick', 'tax', 'disability'], also: ['medical', 'hospital', 'days off', 'time off'], says: 'It names a benefit, such as health cover or retirement.' },
            ],
            expected: 'Yes. Those costs are why the true breakeven sits above the freedom number.',
          },
          exercise: {
            question: 'Example: a freedom number of 5,000 dollars. What is the true breakeven at +30%?',
            choices: ['5,000 dollars', '6,500 dollars', '15,000 dollars'],
            correctIndex: 1,
            reason: '5,000 dollars plus 30% is 6,500 dollars.',
            whyNot: ['That leaves out the benefits.', '', 'That triples it.'],
          },
        }),
        lesson({
          key: 'founder-2-3-3',
          title: 'Runway and the bridge',
          intro:
            'Runway is how many months your savings cover your true breakeven. ' +
            'The bridge is the gap between today and your first revenue. ' +
            'Write both in months. ' +
            'If the bridge is longer than the runway, start part time, or save first.',
          introduces: ['runway', 'bridge'],
          uses: ['true breakeven'],
          example: {
            mono: true,
            text:
              'Example numbers\n' +
              '  Savings                 40,000 dollars\n' +
              '  True breakeven          10,000 dollars a month\n' +
              '  Runway                  4 months\n' +
              '  Months to first revenue 3 (her guess, written as a guess)\n' +
              '  Bridge fits inside the runway.',
          },
          tryIt: {
            prompt: 'Write your runway in months: savings divided by your true breakeven.',
            starter: 'My runway is ',
            rules: [
              { kind: 'containsAny', values: ['month', 'months'], says: 'It is written in months.' },
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'Yes. Compare it with the months to your first revenue.',
          },
          exercise: {
            question: 'Runway 2 months; first revenue expected in 5. What is the safer step?',
            choices: ['Quit tomorrow', 'Start part time or save first', 'Ignore the gap'],
            correctIndex: 1,
            reason: 'The bridge is longer than the runway.',
            whyNot: ['The savings run out before revenue.', '', 'The gap is the risk.'],
          },
        }),
        lesson({
          key: 'founder-2-3-4',
          title: 'Already an owner',
          intro:
            'If you already own a firm, your breakeven is different. ' +
            'It is your firm’s monthly costs plus your draw: what you pay yourself. ' +
            'The workbook asks which you are, employed or owner, and does the right sum. ' +
            'Pick the branch that is true today.',
          introduces: ['draw'],
          uses: ['freedom number'],
          example: {
            mono: true,
            text:
              'Owner branch, example numbers\n' +
              '  Firm costs            4,000 dollars a month\n' +
              '  + Your draw           6,000 dollars a month\n' +
              '  Breakeven             10,000 dollars a month',
          },
          tryIt: {
            prompt: 'Are you employed or already an owner? Answer in one sentence.',
            starter: 'I am ',
            rules: [
              { kind: 'containsAny', values: ['employed', 'owner', 'own'], also: ['salaried', 'an employee', 'on staff', 'founder', 'run a firm', 'run a business'], says: 'It says employed or owner.' },
            ],
            expected: 'Yes. The workbook uses that branch for your breakeven.',
          },
          exercise: {
            question: 'An owner’s breakeven is…',
            choices: ['Base salary ÷ 12', 'Firm costs + draw', 'Revenue ÷ 2'],
            correctIndex: 1,
            reason: 'An owner must cover the firm and pay herself.',
            whyNot: ['That is the employed branch.', '', 'That is not a breakeven.'],
          },
        }),
        lesson({
          key: 'founder-2-3-5',
          title: 'The ladder and service depth',
          intro:
            'The ladder has three steps: reach the freedom number, then scale, then profit. ' +
            'Service depth is how you climb: staffing, then pods, managed services, training, products. ' +
            'Your agent suggests the next step from your record; you say yes or no. ' +
            'Write your next step in section 3, Your freedom number.',
          introduces: ['ladder', 'service depth'],
          uses: ['freedom number'],
          example: {
            mono: true,
            text:
              '① freedom number → ② scale → ③ profit\n\n' +
              'Service depth\n' +
              '  staffing → pods → managed services → training → products\n\n' +
              'Dana’s agent: "Next step: pods." She says yes.',
          },
          tryIt: {
            prompt: 'Name the step of service depth you will offer first.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['staffing', 'pods', 'pod', 'managed', 'training', 'products'], also: ['placing people', 'placements', 'recruiting', 'small teams', 'project teams', 'courses', 'teaching'], says: 'It names a step: staffing, pods, managed services, training or products.' },
            ],
            expected: 'Yes. Start there; the agent suggests the next step when your record shows you are ready.',
          },
          exercise: {
            question: 'What comes first on the ladder?',
            choices: ['Profit', 'The freedom number', 'Scale'],
            correctIndex: 1,
            reason: 'Cover your own breakeven before you scale.',
            whyNot: ['Profit is the third step.', '', 'Scale is the second step.'],
          },
        }),
      ],
    },
    {
      key: 'founder-ch4-signals',
      title: 'Buy signals',
      lessons: [
        lesson({
          key: 'founder-2-4-1',
          title: 'What a buy signal is',
          intro:
            'A buy signal is a signal that is close to money: a job request, a lead asking for a firm like yours, a question about a start date. ' +
            'Name each one by its kind. ' +
            'A kind tells you the next step: a job request needs candidates; a lead needs a call.',
          introduces: ['buy signal'],
          uses: ['signal'],
          example: {
            mono: true,
            text:
              'Job request   "Two data engineers, start in March"  → send candidates\n' +
              'Lead          "Do you supply cloud people?"         → call back\n' +
              'Question      "Can someone start next week?"        → answer today',
          },
          tryIt: {
            prompt: 'Name one buy signal and its next step.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['job request', 'lead', 'question', 'request'], also: ['prospect', 'possible client', 'inquiry', 'job order', 'job opening', 'vacancy'], says: 'It names a kind: a job request, a lead or a question.' },
              { kind: 'minWords', value: 5, says: 'It has at least five words.' },
            ],
            expected: 'Yes. Naming the kind tells you the next step.',
          },
          exercise: {
            question: 'A lead writes: "Do you supply cloud people?" What is the next step?',
            choices: ['Ignore it', 'Call them back', 'Send an invoice'],
            correctIndex: 1,
            reason: 'A lead needs a conversation before anything else.',
            whyNot: ['A lead left waiting goes elsewhere.', '', 'Nothing has been agreed.'],
          },
        }),
        lesson({
          key: 'founder-2-4-2',
          title: 'Your agent on watch',
          intro:
            'Your agent can watch your record and log each new buy signal for you, with its evidence. ' +
            'It runs on your own AI key or on credits you bought. ' +
            'With neither, it says so plainly and nothing runs. ' +
            'Its findings land in section 4, Buy signals; you decide what to do.',
          introduces: ['agent on watch'],
          uses: ['buy signal'],
          example: {
            mono: true,
            text:
              'Section 4, Buy signals\n' +
              '  Agent: off. Add your own AI key or buy credits to turn it on.\n\n' +
              'After Dana buys credits\n' +
              '  Agent: 1 new job request in Data engineering, with its evidence.',
          },
          tryIt: {
            prompt: 'Name the two ways your agent can run.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['key', 'own key'], also: ['own ai', 'own account'], says: 'It names your own AI key.' },
              { kind: 'containsAny', values: ['credit', 'credits'], also: ['package', 'prepaid'], says: 'It names credits.' },
            ],
            expected: 'Yes. Your own key, or credits you bought.',
          },
          exercise: {
            question: 'Dana has no AI key and no credits. What does her agent do?',
            choices: ['Runs for free', 'Says it is off, and how to turn it on', 'Guesses the signals'],
            correctIndex: 1,
            reason: 'No key and no credits means no agent run, said plainly.',
            whyNot: ['An agent run is never free.', '', 'The agent never invents evidence.'],
          },
        }),
      ],
    },
    {
      key: 'founder-ch5-profit',
      title: 'How you profit',
      lessons: [
        lesson({
          key: 'founder-2-5-1',
          title: 'Bill rate minus pay rate',
          intro:
            'Margin is what you keep from each hour. ' +
            'The bill rate is what the client pays you per hour. ' +
            'The pay rate is what you pay the person doing the work. ' +
            'Margin per hour is the bill rate minus the pay rate.',
          introduces: ['bill rate', 'pay rate', 'margin'],
          uses: [],
          example: {
            mono: true,
            text:
              'Example numbers, not a market rate\n' +
              '  Bill rate        90 dollars an hour\n' +
              '  Pay rate         70 dollars an hour\n' +
              '  Margin           20 dollars an hour',
          },
          tryIt: {
            prompt: 'Write how you work out margin per hour, in words.',
            starter: 'Margin is ',
            rules: [
              { kind: 'containsAny', values: ['bill'], also: ['charge', 'client'], says: 'It uses the bill rate.' },
              { kind: 'containsAny', values: ['pay'], also: ['wage', 'worker'], says: 'It uses the pay rate.' },
              { kind: 'containsAny', values: ['minus', 'less', 'subtract', '-'], also: ['take away', 'difference', 'deduct'], says: 'It takes one from the other.' },
            ],
            expected: 'Yes. Bill rate minus pay rate.',
          },
          exercise: {
            question: 'Example: bill 80, dollars pay 65 dollars. What is the margin per hour?',
            choices: ['145 dollars', '15 dollars', '65 dollars'],
            correctIndex: 1,
            reason: '80 dollars minus 65 dollars is 15 dollars.',
            whyNot: ['That adds them.', '', 'That is the pay rate.'],
          },
        }),
        lesson({
          key: 'founder-2-5-2',
          title: 'The honest cost lines',
          intro:
            'Margin is not profit until every cost comes off. ' +
            'Etyme’s own costs are lines too: team seats, the flow charge, and AI credits. ' +
            'The flow charge depends on where the work came from. ' +
            'On work your firm already owns: 3% to the buyer and 1% to the seller. On work Etyme brought you: 2% each.',
          introduces: ['cost line', 'flow charge'],
          uses: ['margin'],
          example: {
            mono: true,
            text:
              'Section 5, How you profit (example numbers)\n' +
              '  Team seats       a monthly charge for each seat, after 60 free days\n' +
              '  Flow charge      your own client: 3% buyer, 1% seller\n' +
              '                   a client Etyme brought: 2% buyer, 2% seller\n' +
              '  AI credits       what your agent used\n' +
              'Every line is shown. None is hidden in the margin.',
          },
          tryIt: {
            prompt: 'Name the three Etyme cost lines.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['seat', 'seats'], also: ['user', 'license'], says: 'It names team seats.' },
              { kind: 'containsAny', values: ['flow', '%', 'percent'], also: ['transaction fee', 'fee on payments'], says: 'It names the flow charge.' },
              { kind: 'containsAny', values: ['credit', 'credits'], also: ['ai usage', 'ai use', 'package'], says: 'It names AI credits.' },
            ],
            expected: 'Yes. Seats, the flow charge, and credits: each one a line on your sheet.',
          },
          exercise: {
            question: 'Dana brings her own long-time client onto Etyme. What is the flow charge on that work?',
            choices: ['2% from her client, 2% from Dana', '3% from her client, 1% from Dana', 'Nothing'],
            correctIndex: 1,
            reason: 'On work the firm already owns, the buyer pays 3% and the seller 1%. Her client is the buyer.',
            whyNot: ['That is for work Etyme brought her.', '', 'Money through Etyme always carries a flow charge.'],
          },
        }),
        lesson({
          key: 'founder-2-5-3',
          title: 'Margin against freedom number',
          intro:
            'The business pays you when monthly margin, after every cost line, reaches your freedom number. ' +
            'Divide your freedom number by your margin per hour to see the hours you need placed. ' +
            'This is arithmetic on your own numbers, not a promise. ' +
            'Write it in section 5, How you profit.',
          introduces: [],
          kind: 'consolidation',
          uses: ['margin', 'freedom number', 'cost line'],
          example: {
            mono: true,
            text:
              'Example numbers, not a forecast\n' +
              '  Freedom number         8,000 dollars a month\n' +
              '  Margin after costs     18 dollars an hour\n' +
              '  Hours needed           about 445 a month\n' +
              '  About 3 people placed full time',
          },
          tryIt: {
            prompt: 'Write how you find the hours you need placed each month.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['freedom'], also: ['breakeven', 'target'], says: 'It uses the freedom number.' },
              { kind: 'containsAny', values: ['margin'], also: ['spread', 'profit per hour', 'keep per hour'], says: 'It uses the margin.' },
              { kind: 'containsAny', values: ['divide', 'divided', '÷', '/'], also: ['split', 'goes into'], says: 'It divides one by the other.' },
            ],
            expected: 'Yes. Freedom number divided by margin per hour.',
          },
          exercise: {
            question: 'Example: freedom number 6,000 dollars; margin 20 dollars an hour. Hours needed a month?',
            choices: ['120', '300', '6,020'],
            correctIndex: 1,
            reason: '6,000 dollars divided by 20 dollars is 300 hours.',
            whyNot: ['That divides by 50.', '', 'That adds them.'],
          },
        }),
      ],
    },
  ],
  project: {
    key: 'founder-p2-numbers',
    title: 'A freedom number and profit sheet',
    checklist: [
      'Wrote your freedom number and your true breakeven, with your own inputs',
      'Wrote your runway and the bridge to first revenue, in months',
      'Wrote the buy signals you have, by kind, or "no evidence yet"',
      'Wrote your margin per hour and every cost line, including the flow charge',
      'Wrote the hours you need placed to reach your freedom number',
    ],
    stepChapters: [0, 0, 1, 2, 2],
  },
}

const PART_3: Level = {
  key: 'complex',
  title: 'Part 3: Your portal',
  chapters: [
    {
      key: 'founder-ch6-insurance',
      title: 'Insurance',
      lessons: [
        lesson({
          key: 'founder-3-6-1',
          title: 'The five covers',
          intro:
            'Insurance protects you when something goes wrong. ' +
            'Five covers come up most: errors and omissions (E&O), general liability (GL), cyber, workers’ compensation, and umbrella. ' +
            'Section 6 lists them as a checklist. ' +
            'Ask a licensed broker which you need; this course does not give insurance advice.',
          introduces: ['cover'],
          uses: [],
          example: {
            mono: true,
            text:
              'Section 6, Insurance\n' +
              '  □ Errors and omissions (E&O)\n' +
              '  □ General liability (GL)\n' +
              '  □ Cyber\n' +
              '  □ Workers’ compensation\n' +
              '  □ Umbrella',
          },
          tryIt: {
            prompt: 'Name three of the five covers.',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['errors and omissions', 'e&o', 'general liability', 'cyber', 'workers compensation', 'umbrella'], also: ['errors', 'omissions', 'liability', 'workers', 'compensation'], says: 'It names one of the five covers, such as cyber or umbrella.', missed: 'Your text names none of the five covers. Read the list in the lesson again.' },
              { kind: 'minWords', value: 3, says: 'It has at least three words.' },
            ],
            expected: 'Yes. Tick each one off in section 6 once a broker has confirmed it.',
          },
          exercise: {
            question: 'Who tells Dana which covers she needs?',
            choices: ['This course', 'A licensed broker', 'Her first client'],
            correctIndex: 1,
            reason: 'Insurance advice comes from a licensed broker.',
            whyNot: ['The course lists covers; it gives no advice.', '', 'A client asks for proof; it does not advise.'],
          },
        }),
        lesson({
          key: 'founder-3-6-2',
          title: 'What a client will ask for',
          intro:
            'Before day one, a client asks for proof of your cover: a certificate of insurance. ' +
            'On Etyme, lapsed insurance stops a start. ' +
            'Have your certificates ready before your first person starts. ' +
            'Upload them during portal setup.',
          introduces: ['certificate of insurance'],
          uses: ['cover'],
          example: {
            mono: true,
            text:
              'Client: "Please send your certificate of insurance before Monday."\n' +
              'Dana uploads it during setup.\n' +
              'Her person starts on Monday.',
          },
          tryIt: {
            prompt: 'When must your certificate of insurance be ready?',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['before'], also: ['ahead of', 'prior to', 'in advance', 'by day one', 'during setup', 'during portal setup'], says: 'It says before, or in advance.', missed: 'Your text does not say before. A client asks for the certificate before your first person starts.' },
            ],
            expected: 'Yes. Before your first person starts.',
          },
          exercise: {
            question: 'Dana’s insurance has lapsed. Can her person start on Etyme?',
            choices: ['Yes, with a warning', 'No, the start is blocked', 'Only on Fridays'],
            correctIndex: 1,
            reason: 'Lapsed insurance blocks a start until it is renewed.',
            whyNot: ['Lapsed insurance blocks; it does not just warn.', '', 'The day of the week changes nothing.'],
          },
        }),
      ],
    },
    {
      key: 'founder-ch7-partners',
      title: 'Partners or solo',
      lessons: [
        lesson({
          key: 'founder-3-7-1',
          title: 'Start solo',
          intro:
            'One person decides fastest. ' +
            'Starting solo means no splits, no meetings about the split, and one voice to clients. ' +
            'Solo is the default in section 7, Partners or solo. ' +
            'You can add a partner later, when a partner passes the one test.',
          introduces: ['solo'],
          uses: [],
          example: {
            mono: true,
            text:
              'Section 7\n' +
              '  Default: solo\n' +
              '  Dana: solo for now. Review when the freedom number is reached.',
          },
          tryIt: {
            prompt: 'Write one reason to start solo.',
            starter: '',
            rules: [
              { kind: 'minWords', value: 4, says: 'It has at least four words.' },
            ],
            expected: 'Yes. Fewer people, faster decisions.',
          },
          exercise: {
            question: 'What is the default in section 7?',
            choices: ['Three partners', 'Solo', 'A board'],
            correctIndex: 1,
            reason: 'One person moves fastest at the start.',
            whyNot: ['Partners are added only when they pass the test.', '', 'Not at the start.'],
          },
        }),
        lesson({
          key: 'founder-3-7-2',
          title: 'When a partner multiplies',
          intro:
            'The one test: a partner must multiply what you own, not split it. ' +
            'A partner who brings clients or a lane you cannot reach passes the test. ' +
            'A partner who does the same work as you does not. ' +
            'Write your answer in section 7.',
          introduces: ['multiply test'],
          uses: ['solo', 'lane'],
          example: {
            mono: true,
            text:
              'Partner A: also a data recruiter      → splits, fails the test\n' +
              'Partner B: runs nurse staffing        → adds a lane, passes the test',
          },
          tryIt: {
            prompt: 'Describe a partner who would pass the multiply test.',
            starter: '',
            rules: [
              { kind: 'minWords', value: 6, says: 'It has at least six words.' },
              { kind: 'containsAny', values: ['client', 'clients', 'lane', 'new', 'brings', 'adds'], also: ['customers', 'buyers', 'line of work', 'contacts'], says: 'It names what the partner adds: clients or a new lane.' },
            ],
            expected: 'Yes. A partner who adds clients or a lane multiplies what you own.',
          },
          exercise: {
            question: 'Which partner passes the multiply test for Dana?',
            choices: ['Another data recruiter', 'Someone who runs nurse staffing', 'A friend with free time'],
            correctIndex: 1,
            reason: 'A new lane multiplies; the same work splits.',
            whyNot: ['Same work: it splits what she owns.', '', 'Time alone adds nothing she can sell.'],
          },
        }),
      ],
    },
    {
      key: 'founder-ch8-tonight',
      title: 'Tonight',
      lessons: [
        lesson({
          key: 'founder-3-8-1',
          title: 'Set up your portal',
          intro:
            'Your workbook answers set up your agency portal. ' +
            'Your lanes become its lanes; your positioning line becomes its tagline; your freedom number goes on your dashboard. ' +
            'Nothing is published until you say yes. ' +
            'Open your workbook and press "Set up my portal".',
          introduces: ['portal'],
          uses: ['lane', 'positioning line', 'freedom number'],
          example: {
            mono: true,
            text:
              'Workbook                         → Portal\n' +
              '  Lanes                          → lanes on her page\n' +
              '  Positioning line               → tagline\n' +
              '  Freedom number                 → target on her dashboard\n' +
              'Dana presses "Set up my portal" and says yes.',
          },
          tryIt: {
            prompt: 'Which workbook answer becomes your portal’s tagline?',
            starter: '',
            rules: [
              { kind: 'containsAny', values: ['positioning', 'line'], also: ['who i help', 'who you help', 'who we help'], says: 'It names the positioning line.' },
            ],
            expected: 'Yes. Your positioning line becomes the tagline, after your yes.',
          },
          exercise: {
            question: 'When does Dana’s portal go public?',
            choices: ['As soon as she types', 'After she says yes', 'Never'],
            correctIndex: 1,
            reason: 'Nothing is published without her yes.',
            whyNot: ['Typing saves her answers; it publishes nothing.', '', 'It goes public on her yes.'],
          },
        }),
        lesson({
          key: 'founder-3-8-2',
          title: 'Your first five steps',
          intro:
            'Your dashboard shows a founder checklist of five steps. ' +
            'Each step ticks itself when the record shows it done. ' +
            'Do them in order; each one makes the next easier. ' +
            'Tonight, the goal is the portal set up, not income.',
          introduces: ['founder checklist'],
          uses: ['portal'],
          example: {
            mono: true,
            text:
              'Founder checklist\n' +
              '  ✓ Workbook done\n' +
              '  ✓ Portal set up\n' +
              '  □ Insurance certificates uploaded\n' +
              '  □ First client invited\n' +
              '  □ First job request on the record',
          },
          tryIt: {
            prompt: 'Name your next step on the founder checklist.',
            starter: '',
            rules: [
              { kind: 'minWords', value: 3, says: 'It has at least three words.' },
            ],
            expected: 'Yes. Do that step next; the checklist ticks it when the record shows it.',
          },
          exercise: {
            question: 'What is the goal for tonight?',
            choices: ['Earn your freedom number', 'Have your portal set up', 'Hire a team'],
            correctIndex: 1,
            reason: '"Tonight" means the portal is set up, nothing more is promised.',
            whyNot: ['Income takes time and is never promised.', '', 'Solo is the default.'],
          },
        }),
      ],
    },
  ],
  project: {
    key: 'founder-p3-portal',
    title: 'A live portal',
    checklist: [
      'Ticked the five covers you have, or have asked a broker about',
      'Wrote your partners-or-solo decision and the reason',
      'Set up your portal from your workbook and said yes to publish it',
      'Wrote your next step on the founder checklist',
    ],
    stepChapters: [0, 1, 2, 2],
  },
}

export const FOUNDER_TRACK: Track = {
  key: FOUNDER_TRACK_KEY,
  title: 'Start Your AI Agency Tonight',
  goodAt: FOUNDER_GOOD_AT,
  levels: [PART_1, PART_2, PART_3],
}

/** For each try-it: one input its rules accept and one they refuse. */
export const FOUNDER_TRY_SAMPLES: Record<string, { right: string; wrong: string }> = {
  'founder-1-1-1': { right: 'Find nurses for small clinics', wrong: 'I am good with people' },
  'founder-1-1-2': { right: 'Nurse staffing, lab staff, home care', wrong: 'Everything' },
  'founder-1-1-3': { right: 'I help clinics with nurse staffing.', wrong: 'We deliver solutions.' },
  'founder-1-2-1': { right: 'A clinic manager asked me for three nurses.', wrong: 'Hope' },
  'founder-1-2-2': { right: '2 open job requests', wrong: 'many' },
  'founder-1-2-3': { right: 'What was hardest for you last month?', wrong: 'Tell me.' },
  'founder-2-3-1': { right: 'My freedom number is 5,500 dollars monthly.', wrong: 'My freedom number is 66,000 dollars a year.' },
  'founder-2-3-2': { right: 'Health cover and sick days', wrong: 'Free coffee and snacks' },
  'founder-2-3-3': { right: 'My runway is 6 months.', wrong: 'My runway is long.' },
  'founder-2-3-4': { right: 'I am employed full time.', wrong: 'I am not sure.' },
  'founder-2-3-5': { right: 'Staffing first.', wrong: 'Consulting first.' },
  'founder-2-4-1': { right: 'A lead wants nurses: I call back today.', wrong: 'Something happened today.' },
  'founder-2-4-2': { right: 'My own key or credits.', wrong: 'It runs for free.' },
  'founder-2-5-1': { right: 'Margin is the bill rate less the pay rate.', wrong: 'Margin is what I earn.' },
  'founder-2-5-2': { right: 'Seats, the flow charge and credits.', wrong: 'Rent and travel.' },
  'founder-2-5-3': { right: 'Divide the freedom number by the margin per hour.', wrong: 'Work harder every month.' },
  'founder-3-6-1': { right: 'General liability, cyber and umbrella', wrong: 'Car, home, pet' },
  'founder-3-6-2': { right: 'Before my first person starts.', wrong: 'After my first person starts.' },
  'founder-3-7-1': { right: 'I can answer a client without asking anyone.', wrong: 'Yes' },
  'founder-3-7-2': { right: 'A partner who sells to clients I cannot reach.', wrong: 'Someone who does my job.' },
  'founder-3-8-1': { right: 'My positioning line', wrong: 'My salary' },
  'founder-3-8-2': { right: 'Upload my insurance certificates.', wrong: 'Next' },
}
