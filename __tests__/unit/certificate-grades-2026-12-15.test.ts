/**
 * Pax's two paperwork rulings (2026-12-15), on the claimed / evidenced /
 * proven grades: an Etyme-issued certificate is proven; a typed one is
 * claimed until she uploads its paper (evidenced), and proven only once a
 * person examines it. Each sentence fails if its rule is undone.
 */
import { describe, it, expect } from 'vitest'
import { certificationGrade, publicCertifications } from '@/lib/public-profile-link'

describe('certificate grades', () => {
  it('a certificate Etyme issued is proven, never claimed', () => {
    expect(certificationGrade({ issuedByEtyme: true })).toBe('Proven')
    expect(publicCertifications({ issued: ['AI from Zero'], typedByHer: [] })).toEqual([{ name: 'AI from Zero', standing: 'Proven' }])
  })
  it('a typed certification with no paper is claimed', () => {
    expect(publicCertifications({ issued: [], typedByHer: [{ name: 'AWS Solutions Architect' }] })).toEqual([{ name: 'AWS Solutions Architect', standing: 'Claimed' }])
  })
  it('her uploaded paper makes it evidenced; a person examining it makes it proven', () => {
    const typed = [{ name: 'AWS Solutions Architect', documentId: 'd1' }]
    expect(publicCertifications({ issued: [], typedByHer: typed, papers: { d1: { status: 'UPLOADED', examinedAt: null } } }))
      .toEqual([{ name: 'AWS Solutions Architect', standing: 'Evidenced' }])
    expect(publicCertifications({ issued: [], typedByHer: typed, papers: { d1: { status: 'UPLOADED', examinedAt: '2026-12-15T00:00:00Z' } } }))
      .toEqual([{ name: 'AWS Solutions Architect', standing: 'Proven' }])
  })
  it('a paper asked for and not yet sent leaves it claimed, and a line pointing at a paper not hers stays claimed', () => {
    expect(certificationGrade({ issuedByEtyme: false, paper: { status: 'PENDING', examinedAt: null } })).toBe('Claimed')
    expect(publicCertifications({ issued: [], typedByHer: [{ name: 'CKA', documentId: 'not-hers' }], papers: {} })).toEqual([{ name: 'CKA', standing: 'Claimed' }])
  })
  it('one name is listed once, at its higher grade', () => {
    expect(publicCertifications({ issued: ['CKA'], typedByHer: [{ name: 'CKA' }] })).toEqual([{ name: 'CKA', standing: 'Proven' }])
  })
})
