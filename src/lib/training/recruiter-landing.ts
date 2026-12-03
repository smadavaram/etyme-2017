/**
 * Pure. The recruiter's landing on a firm's learning site (course QA round 1,
 * item 25). The door's "Recruiter" answer opens this page before the Entry
 * Level track, so a recruiter reads what a finished course shows about a
 * candidate and how to send the course to one, not the learner's own opening.
 * Every word here describes what the site already does; nothing is promised.
 */
export const RECRUITER_TRACK_KEY = 'entry' as const

/** Where the page lives on a firm's learning site. The door's Recruiter answer points here. */
export const recruiterLandingPath = (tenant: string): string => `/learn/${tenant}/recruiters`

export const RECRUITER_WORDS = {
  heading: 'For recruiters',
  lead: 'Use the course to see how a candidate works with AI, and to send it to the people you place.',
  showsHeading: 'What a finished course shows',
  shows: [
    'She finished every lesson, and answered the exercise at the end of each one.',
    'She ticked off the project at the end of each level, step by step.',
    'Once she signs in, she gets a badge and a credential page with the course title. She chooses whether to share it.',
  ],
  notShowsHeading: 'What it does not show',
  notShows: [
    'It is not an exam taken under watch. Read it as proof of study, then ask about her projects in the interview.',
    'It says nothing about her right to work. That is checked on its own papers, never from a course.',
  ],
  sendHeading: 'How to send the course to a candidate',
  send: [
    'Send her the course link. She picks her own track and signs up with her own email and her own yes.',
    'Nothing is signed up for her, and she can stop the emails at any time.',
    'For a person already on your firm’s record, propose a learning path from your firm’s training page. It goes live only after the mentor you name says yes.',
  ],
  start: 'Look through the Entry Level track',
  startNote: 'This is the track most candidates start on. Read it the way she will.',
} as const
