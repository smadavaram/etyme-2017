import { describe, it, expect } from 'vitest'
import { execSync } from 'node:child_process'

/** Record 158: nothing but her own page's route writes her yes to be named or pictured on a firm's page. */
describe('only her own page writes her name and photo consent', () => {
  it('a firm, an Admin or the Owner cannot set her consent: no other route writes the two columns', () => {
    const hits = execSync("grep -rlE 'showNameOnPageAt|showPhotoOnPageAt' src/app/api || true", { encoding: 'utf8' })
      .split('\n').filter(Boolean)
    expect(hits).toEqual(['src/app/api/me/show-on-page/route.ts'])
  })
})
