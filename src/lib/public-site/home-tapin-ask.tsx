import { prisma } from '@/lib/db'
import { HomeAsk } from './home-ask'
import { homeSampleFrom, readTapinCounts } from './home-sample'

/**
 * The home page's Ask Etyme panel, drawn over Tapin's counts read from
 * the database when the page renders (Sharath's order, 2026-12-02). A
 * missing tenant or a failed read draws the "sample not available" line.
 * Server only.
 */
export async function TapinAsk() {
  return <HomeAsk sample={homeSampleFrom(await readTapinCounts(prisma))} />
}
