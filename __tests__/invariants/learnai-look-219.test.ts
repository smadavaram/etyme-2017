import { describe, it, expect } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const door = readFileSync(join(__dirname, '../../src/app/(site)/learnai/door.module.css'), 'utf8')
const learn = readFileSync(join(__dirname, '../../src/app/learn/learn.css'), 'utf8')

describe('the LearnAI look (decision 219)', () => {
  it('a syllabus track row puts its chevron beside the title, never a lone marker above it', () => {
    expect(door).toMatch(/\.track summary \{[^}]*display: grid/)
    expect(door).toMatch(/\.track summary::-webkit-details-marker \{ display: none; \}/)
  })
  it('the syllabus and the "What are you?" panel sit centered like the course directory above them', () => {
    expect(door).toMatch(/\.syllabus \{ margin-inline: auto;/)
    expect(door).toMatch(/\.panel \{ margin-inline: auto; \}/)
  })
  it('a path card on the opening screen names its path in the serif headline face', () => {
    expect(learn).toMatch(/\.learn-card > span:first-child \{ font-family: var\(--serif\)/)
  })
})
