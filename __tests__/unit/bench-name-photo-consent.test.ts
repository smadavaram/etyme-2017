import { describe, it, expect } from 'vitest'
import { cardIdentity, mayChangeShow, photoAddress } from '@/lib/consultant-portfolio/show-on-page'

/**
 * Her name and photo on a firm's bench card (record 158, "Also ruled").
 * The card is anonymous unless her own, live yes for that firm is on the
 * listing.
 */

const her = { name: 'Rosa Ibarra', photoUrl: 'https://photos.example/rosa.jpg' }
const listing = (o: Partial<Parameters<typeof cardIdentity>[1]> = {}) => ({
  companyId: 'firm-a', state: 'GRANTED', revokedAt: null, showNameOnPageAt: null, showPhotoOnPageAt: null, ...o,
})
const yes = new Date('2026-12-05T10:00:00Z')

describe('a bench card shows her name or photo only with her own yes', () => {
  it('a bench card shows a name only with her own yes for that firm', () => {
    expect(cardIdentity('firm-a', listing(), her)).toEqual({ name: null, photoUrl: null })
    expect(cardIdentity('firm-a', listing({ showNameOnPageAt: yes }), her)).toEqual({ name: 'Rosa Ibarra', photoUrl: null })
  })

  it('a photo shows only with its own yes', () => {
    expect(cardIdentity('firm-a', listing({ showNameOnPageAt: yes }), her).photoUrl).toBeNull()
    expect(cardIdentity('firm-a', listing({ showPhotoOnPageAt: yes }), her)).toEqual({ name: null, photoUrl: her.photoUrl })
  })

  it('a yes to her photo shows nothing while she has no photo on her record', () => {
    expect(cardIdentity('firm-a', listing({ showPhotoOnPageAt: yes }), { ...her, photoUrl: null }).photoUrl).toBeNull()
  })

  it('withdrawing her yes removes the name from the page', () => {
    expect(cardIdentity('firm-a', listing({ showNameOnPageAt: null }), her).name).toBeNull()
  })

  it('her consent for one firm shows nothing on another firm’s page', () => {
    expect(cardIdentity('firm-b', listing({ showNameOnPageAt: yes, showPhotoOnPageAt: yes }), her)).toEqual({ name: null, photoUrl: null })
  })

  it('a listing she has not said yes to, or has left, shows nothing whatever the switches say', () => {
    expect(cardIdentity('firm-a', listing({ state: 'INVITED', showNameOnPageAt: yes }), her).name).toBeNull()
    expect(cardIdentity('firm-a', listing({ revokedAt: yes, showNameOnPageAt: yes }), her).name).toBeNull()
  })

  it('she can turn on her photo only once a photo is on her record, and only on a bench she said yes to', () => {
    expect(mayChangeShow('PHOTO', true, { state: 'GRANTED', revokedAt: null }, false).ok).toBe(false)
    expect(mayChangeShow('PHOTO', false, { state: 'GRANTED', revokedAt: null }, false).ok).toBe(true)
    expect(mayChangeShow('NAME', true, { state: 'INVITED', revokedAt: null }, true).ok).toBe(false)
  })

  it('a photo address is kept only when it starts with https', () => {
    expect(photoAddress('https://photos.example/a.jpg')).toBe('https://photos.example/a.jpg')
    expect(photoAddress('http://photos.example/a.jpg')).toBeNull()
    expect(photoAddress('javascript:alert(1)')).toBeNull()
    expect(photoAddress('')).toBeNull()
  })
})
