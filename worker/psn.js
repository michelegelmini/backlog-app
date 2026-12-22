// Import da PlayStation Network con la libreria non ufficiale psn-api.
// Serve una volta il codice NPSSO (dal login su playstation.com): il Worker lo scambia subito
// e conserva solo il refresh token, rinnovandolo a ogni import.
import {
  exchangeAccessCodeForAuthTokens, exchangeNpssoForAccessCode, exchangeRefreshTokenForAuthTokens,
  getPurchasedGames, getUserPlayedGames,
} from 'psn-api'
import { isoDurationToMinutes } from '../src/engine/merge'

export async function tokensFromNpsso(npsso) {
  const code = await exchangeNpssoForAccessCode(npsso)
  return exchangeAccessCodeForAuthTokens(code)
}
export const refresh = (rt) => exchangeRefreshTokenForAuthTokens(rt)

const plat = (s = '') => (/ps5/i.test(s) ? 'ps5' : /ps4/i.test(s) ? 'ps4' : 'other')
const day = (iso) => (iso ? iso.slice(0, 10) : undefined)
const https = (u) => (u && u.startsWith('https://') ? u : undefined)

export async function psnGames(accessToken) {
  const auth = { accessToken }
  const out = new Map()
  // 1) giochi avviati almeno una volta, con le ore
  for (let offset = 0; offset < 5000;) {
    const r = await getUserPlayedGames(auth, 'me', { limit: 200, offset })
    for (const t of r.titles ?? []) {
      const key = 'psn-' + (t.concept?.id ?? t.titleId)
      const cover = https(t.concept?.media?.images?.find((i) => i.type === 'MASTER')?.url) ?? https(t.imageUrl)
      const prev = out.get(key)
      const minutes = isoDurationToMinutes(t.playDuration) + (prev?.minutes ?? 0)
      out.set(key, {
        id: key, title: t.concept?.name ?? t.name, platform: prev?.platform === 'ps5' ? 'ps5' : plat(t.category), minutes,
        lastPlayed: [prev?.lastPlayed, day(t.lastPlayedDateTime)].filter(Boolean).sort().pop(),
        cover: prev?.cover ?? cover, ext: { psnTitleId: t.titleId, psnConceptId: t.concept?.id },
      })
    }
    if (!r.nextOffset || r.nextOffset <= offset) break
    offset = r.nextOffset
  }
  // 2) libreria acquistata (compresi i giochi mai aperti e quelli riscattati con PS Plus)
  for (let start = 0; start < 5000; start += 100) {
    const r = await getPurchasedGames(auth, { platform: ['ps4', 'ps5'], size: 100, start, sortBy: 'ACTIVE_DATE', sortDirection: 'desc' })
    const games = r.data?.purchasedTitlesRetrieve?.games ?? []
    for (const p of games) {
      if (p.isPreOrder) continue
      const key = 'psn-' + (p.conceptId ?? p.titleId)
      if (out.has(key)) continue
      out.set(key, {
        id: key, title: p.name, platform: plat(p.platform), minutes: 0, cover: https(p.image?.url),
        ext: { psnTitleId: p.titleId, psnConceptId: p.conceptId ? Number(p.conceptId) : undefined, psPlus: p.membership === 'PS_PLUS' || undefined },
      })
    }
    if (games.length < 100) break
  }
  return [...out.values()]
}
