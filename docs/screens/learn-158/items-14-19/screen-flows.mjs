import { chromium } from 'playwright'
import { readFileSync } from 'node:fs'
const keys = JSON.parse(readFileSync(process.argv[2], 'utf8'))
const OUT = process.argv[3]
const B = 'http://localhost:3419/learn/world-aptiva'
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {})
const log = []
for (const w of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w > 500 ? 1000 : 844 } })
  const p = await ctx.newPage()
  const go = async (u) => { await p.goto(B + u, { waitUntil: 'networkidle', timeout: 180000 }) }
  // 1. a paraphrase passes
  await go('/it-upgrade/it-1-1-6')
  const ta = p.locator('textarea[aria-label="Your text"]')
  await ta.fill('Unlike a reply, an agent takes action after action until the errand is finished.')
  await p.locator('button.learn-run').first().click(); await p.waitForTimeout(700)
  log.push(`${w} paraphrase: ` + (await p.locator('.learn-out').innerText()).replace(/\n/g, ' | '))
  await p.locator('.learn-try').screenshot({ path: `${OUT}/${w}-paraphrase-passes.png` })
  // the done rule after the try-it half
  await p.locator('[data-lesson-done]').scrollIntoViewIfNeeded()
  log.push(`${w} parts after try: ` + (await p.locator('[data-lesson-done]').innerText()).replace(/\n/g, ' | '))
  // 2. wrong answer feedback
  await ta.fill('An agent does steps')
  await p.locator('button.learn-run').first().click(); await p.waitForTimeout(700)
  log.push(`${w} wrong try: ` + (await p.locator('.learn-out').innerText()).replace(/\n/g, ' | '))
  await p.locator('.learn-try').screenshot({ path: `${OUT}/${w}-wrong-try-feedback.png` })
  await p.locator('button.learn-choice').first().click(); await p.waitForTimeout(300)
  const ex = p.locator('[role="group"]').last().locator('xpath=..')
  log.push(`${w} wrong pick: ` + (await p.locator('.learn-choice[data-state="wrong"]').innerText()) + ' -> ' + (await p.locator('p.learn-no').last().innerText()))
  await p.locator('.learn-choice').first().scrollIntoViewIfNeeded()
  await p.screenshot({ path: `${OUT}/${w}-wrong-pick-feedback.png` })
  // right pick finishes the lesson (both halves now in? the try passed earlier)
  await p.locator('button.learn-choice').nth(1).click(); await p.waitForTimeout(300)
  log.push(`${w} after right pick: ` + (await p.locator('[data-lesson-done]').innerText()).replace(/\n/g, ' | '))
  await p.locator('[data-lesson-done]').screenshot({ path: `${OUT}/${w}-lesson-done.png` })
  // 3. project page
  await go('/it-upgrade/it-simple-project')
  log.push(`${w} project: ` + await p.locator('[data-project="honest"]').innerText())
  await p.screenshot({ path: `${OUT}/${w}-project.png`, fullPage: true })
  // 4. complete page, as a visitor who finished every lesson
  await p.evaluate((ks) => localStorage.setItem('learn:world-aptiva:it-upgrade', JSON.stringify({ done: ks, ticks: {} })), keys['it-upgrade'])
  await go('/it-upgrade/complete'); await p.waitForTimeout(800)
  log.push(`${w} complete: ` + (await p.locator('[data-on-record]').innerText()).replace(/\n/g, ' | '))
  await p.screenshot({ path: `${OUT}/${w}-complete-visitor.png`, fullPage: true })
  // 5. Kids chapter 4 numbering
  for (const k of ['kids-2-4-0', 'kids-2-4-1']) {
    await go(`/kids/${k}`)
    log.push(`${w} ${k}: ` + await p.locator('article p.text-sm').first().innerText())
    if (w < 500) await p.locator('button.learn-toggle').click()
    await p.screenshot({ path: `${OUT}/${w}-${k}.png` })
  }
  // 6. home hub
  await go('/home'); await p.waitForTimeout(1500)
  log.push(`${w} home: ` + (await p.locator('main').innerText()).replace(/\n/g, ' | ').slice(0, 400))
  await p.screenshot({ path: `${OUT}/${w}-home.png`, fullPage: true })
  await ctx.close()
}
await browser.close()
console.log(log.join('\n'))
