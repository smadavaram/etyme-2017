/**
 * Decision 171: the three site doors on etyme.com. One for each party, each
 * a few steps. No promised income, result or speed. Decision 213: one filled
 * "Start free" for the page; each card's own ask is a plain link.
 */

export interface StartDoor {
  key: 'agency' | 'vendor-portal' | 'resume'
  who: string
  title: string
  steps: readonly string[]
  primary: { t: string; href: string }
  secondary?: { t: string; href: string }
}

export const START_DOORS: readonly StartDoor[] = [
  {
    key: 'agency',
    who: 'For a supplier',
    title: 'Start your agency',
    steps: ['Find your niche', 'Work out your costs', 'See how you profit', 'Set up your portal'],
    primary: { t: 'Start free', href: '/signup?type=prime&next=/dashboard/founder' },
    secondary: { t: 'Sign in to the free founder course', href: '/login?next=/dashboard/founder' },
  },
  {
    key: 'vendor-portal',
    who: 'For a client',
    title: 'Start your supplier portal',
    steps: ['Check your suppliers’ papers', 'Put your suppliers on one record', 'Send your first job request', 'See submissions, with your agent on watch'],
    primary: { t: 'Start free', href: '/signup?type=client' },
  },
  {
    key: 'resume',
    who: 'For a worker',
    title: 'Start my resume portal',
    steps: ['Claim your profile', 'Your resume, kept up from your record', 'Choose what shows', 'Share your page'],
    primary: { t: 'Start free', href: '/signup?as=candidate&next=/dashboard/my-page' },
  },
] as const

export const START_WORDS = {
  heading: 'Start where you sit',
  lead: 'Three doors. Each one opens your own branded page on one shared record.',
  /** Decision 213 (item 2): the one free story, word for word. */
  free: 'Free for 60 days. No card, no contract.',
  primary: { t: 'Start free', href: '/signup' },
} as const
