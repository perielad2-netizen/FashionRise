import { describe, expect, it } from 'vitest'
import {
  APP_STORE_LISTING_URL,
  FASHIONRISE_ASC_APPLE_ID,
  FASHIONRISE_PLAY_PACKAGE_ID,
  getAppStoreListingUrl,
  isGooglePlayListingPublic,
  MOBILE_STORE_LINKS,
  PLAY_STORE_LISTING_URL,
  storeListingUrlForPlatform,
} from './mobileStoreLinks'

describe('mobileStoreLinks', () => {
  it('exposes the verified ASC Apple ID and App Store listing URL', () => {
    expect(FASHIONRISE_ASC_APPLE_ID).toBe('6832116469')
    expect(APP_STORE_LISTING_URL).toBe('https://apps.apple.com/app/id6832116469')
    expect(getAppStoreListingUrl()).toBe(APP_STORE_LISTING_URL)
  })

  it('keeps Google Play as coming soon without a public listing href', () => {
    const play = MOBILE_STORE_LINKS.find((s) => s.id === 'google_play')
    expect(play?.availability).toBe('coming_soon')
    expect(play?.href).toBeNull()
    expect(isGooglePlayListingPublic()).toBe(false)
  })

  it('marks App Store available with a verified href', () => {
    const apple = MOBILE_STORE_LINKS.find((s) => s.id === 'app_store')
    expect(apple?.availability).toBe('available')
    expect(apple?.href).toBe(APP_STORE_LISTING_URL)
  })

  it('exposes package Play URL for Rate / Share on Android', () => {
    expect(FASHIONRISE_PLAY_PACKAGE_ID).toBe('app.fashionrise.studio')
    expect(PLAY_STORE_LISTING_URL).toBe(
      'https://play.google.com/store/apps/details?id=app.fashionrise.studio',
    )
    expect(storeListingUrlForPlatform('android')).toBe(PLAY_STORE_LISTING_URL)
    expect(storeListingUrlForPlatform('ios')).toBe(APP_STORE_LISTING_URL)
    expect(storeListingUrlForPlatform('web')).toBe(APP_STORE_LISTING_URL)
  })
})

