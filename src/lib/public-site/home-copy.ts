/**
 * Every word the home page shows between its header and its footer, as
 * the guards read it: the page's own lines (`./home-page-words`) and the
 * Ask Etyme sample's (`./home-sample`). The sample is read from Tapin's
 * record when the page renders, so a guard passes the sample it wants to
 * read; with none it reads every question and answer drawn over empty
 * counts, which holds all of the sample's words and no figure.
 */

import type { Copy } from '@/lib/positioning'
import { homeHeroLines, homeBodyLines } from './home-page-words'
import { homeSampleFrom, homeSampleLines, type HomeSample } from './home-sample'

export function copyOfHome(sample: HomeSample = homeSampleFrom({ bench: {}, contracts: {}, timesheets: {}, jobs: {} })): Copy {
  return { hero: homeHeroLines(), body: homeBodyLines(homeSampleLines(sample)) }
}

/** The same, as one list of lines in the order a reader meets them. */
export function homeLines(sample?: HomeSample): string[] {
  const c = copyOfHome(sample)
  return [...c.hero, ...c.body]
}
