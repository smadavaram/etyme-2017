/** The consent card's words, safe for the browser (the record side is in ./learnai-consent). */
export const CONSENT_WORDS = {
  ask: (name: string, email: string) => `Continue to LearnAI as ${name} (${email})?`,
  why: 'Your course progress and completions will be saved to your Etyme record.',
  yes: 'Continue',
  no: 'Not now',
  failed: 'That did not go through. Try again in a moment.',
} as const
