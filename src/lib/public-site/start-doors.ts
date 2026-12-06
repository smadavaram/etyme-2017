/**
 * Decision 171: the three site doors on etyme.com. One for each party, each
 * a few steps and one action. No promised income or result: "tonight" means
 * the portal is set up tonight. The resume door is the worker's own choice.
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
    steps: ['Find your niche', 'Set your freedom number', 'See how you profit', 'Set up your portal tonight'],
    primary: { t: 'Start your agency', href: '/signup?type=prime&next=/dashboard/founder' },
    secondary: { t: 'Sign in to the free founder course', href: '/login?next=/dashboard/founder' },
  },
  {
    key: 'vendor-portal',
    who: 'For a client',
    title: 'Start your vendor portal',
    steps: ['Run the free compliance check', 'Put your suppliers on one record', 'Send your first job request', 'See submissions, with your agent on watch'],
    primary: { t: 'Start your vendor portal', href: '/signup?type=client' },
  },
  {
    key: 'resume',
    who: 'For a worker',
    title: 'Start my resume portal',
    steps: ['Claim your profile', 'Your resume, kept up from your record', 'Choose what shows', 'Share your page'],
    primary: { t: 'Start my resume portal', href: '/signup?as=candidate&next=/dashboard/my-page' },
  },
] as const

export const START_WORDS = {
  heading: 'Start where you sit',
  lead: 'Three doors. Each one opens your own branded page on one shared record.',
} as const
