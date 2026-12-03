/**
 * Pure. What a learner can do after each part of a track (course QA round 1,
 * item 23). A track's own `goodAt` list is what its first level teaches.
 * The Medium and Complex levels teach specifying, governing and running a
 * system of agents, and these lines say so, level by level. They are the
 * same lines the /learnai door prints (`HIGHER_LEVEL_OUTCOMES` in
 * lib/public-site/course-door-page), and a test holds the two equal.
 */
export const FIRST_LEVEL_HEADING = 'After the first level, you can'
export const HIGHER_LEVELS_HEADING = 'The Medium and Complex levels teach you to specify, govern and run a system of agents. After them, you can'

export const HIGHER_GOOD_AT: { level: 'Medium' | 'Complex'; line: string }[] = [
  { level: 'Medium', line: 'Describe a tool so an agent can use it, and check every call before it runs' },
  { level: 'Medium', line: 'Write down what each agent may do alone and what it must never do' },
  { level: 'Medium', line: 'Pass work between agents on set fields, and read the record of every step' },
  { level: 'Medium', line: 'Send every model call through one door and count what each call costs' },
  { level: 'Complex', line: 'Give an agent the right facts to stand on before it answers' },
  { level: 'Complex', line: 'Explain where a model’s habits come from, and what it takes to run one' },
  { level: 'Complex', line: 'Test that a system of agents works, and keeps working week after week' },
]
