// Saved screen walk (decision 187) for decision 211 addition 2 and 3: onboarding is the hub.
// A supplier requests a candidate's onboarding; she accepts, completes her profile, submits
// I-9 Section 1, background-check consent and a paper, and each shows on her record; the
// recruiter opens her profile from a submission; she says yes to public and the public page
// shows only name, title, skills, experience, education and certifications.
// A field or button the screen lacks is a gap, never a shortcut. No database client.
//   WALK_OWNER_*, WALK_WORKER_*, WALK_PERSON_ID, WALK_SUBMISSION_ID, WALK_WORKER_NAME
export const ROUTES = ['/dashboard/consultants', '/dashboard/my-page', '/dashboard/submissions/[id]', '/c/[slug]']
import { startWalk } from './walk-lib.mjs'

const w = await startWalk('walk-candidate-onboarding')
const { p, r, a } = w
const name = process.env.WALK_WORKER_NAME ?? ''
const submissionId = w.target('SUBMISSION_ID')

async function button(re) { const b = p.getByRole('button', { name: re }).first(); return (await b.count()) ? b : null }

// 1. The supplier asks for her onboarding, from her record.
if (await w.signIn('OWNER') && await w.open('/dashboard/consultants')) {
  if (name) await p.getByText(name).first().click().catch(() => {})
  await p.waitForTimeout(1500)
  await w.shot()
  if (await button(/request onboarding|start onboarding|ask .*onboard/i)) await w.save(/request onboarding|start onboarding|ask .*onboard/i, /onboarding|asked/i)
  else w.gap('the supplier can request her onboarding from her record', 'no Request onboarding button on the record')

  // 4. The recruiter opens her profile from a submission.
  if (submissionId && await w.open(`/dashboard/submissions/${submissionId}`)) {
    const link = p.getByRole('link', { name: /profile|open .*record/i }).first()
    if (await link.count()) {
      await link.click()
      await p.waitForLoadState('load')
      await w.shot()
      r.ok('the submission opens the one candidate profile', /consultants|candidates|profile/.test(p.url()), p.url().replace(a.base, ''))
    } else w.gap('every submission links to the one candidate profile', 'no profile link on the submission')
  }
}

// 2-3. She accepts, completes her profile and submits her papers, on her own page.
await p.context().clearCookies()
const q = p
if (await w.signIn('WORKER') && await w.open('/dashboard/my-page')) {
  if (await button(/accept|start onboarding/i)) await w.save(/accept|start onboarding/i, /onboarding|accepted/i)
  else w.gap('she accepts the onboarding request', 'no Accept on her page')
  for (const f of ['Phone', 'Title', 'Work authorization']) await w.fill(f, f === 'Phone' ? '+1 555 0101' : f === 'Title' ? 'Data Engineer' : 'US citizen')
  for (const [label, why] of [
    [/I-9 Section 1/i, 'I-9 Section 1 is filled by her on her page'],
    [/background.check consent|consent to a background check/i, 'background-check consent is given on her page'],
    [/upload a paper|add a document|upload/i, 'a paper is uploaded from her page'],
  ]) {
    const there = await q.getByText(label).first().count()
    r.ok(why, there > 0, there ? '' : 'gap: not on her page')
  }
  // 5. Her yes to the public profile, then the public page.
  const yes = q.getByRole('button', { name: /make .*public|turn on .*public|share my profile|yes.*public/i }).first()
  if (await yes.count()) {
    await w.save(/make .*public|turn on .*public|share my profile|yes.*public/i, /public|on/i)
    const href = await q.getByRole('link', { name: /\/c\// }).first().getAttribute('href').catch(() => null)
    if (href) {
      await q.goto(href.startsWith('http') ? href : `${a.base}${href}`, { waitUntil: 'load' })
      r.screen(); await w.shot()
      const body = await q.locator('body').innerText()
      r.ok('the public page shows her name', body.includes(name), '')
      r.ok('the public page carries no email, phone, rate or work authorization', !/@|\+1 555|\$\d|\/h(ou)?r|work authori[sz]ation|H-1B|citizen/i.test(body), '')
    } else w.gap('her page shows the public link once she says yes', 'no /c/ link')
  } else w.gap('she says yes to the public profile on her own record', 'no such switch on her page')
}
await w.done()
