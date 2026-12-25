import { describe, expect, it } from 'vitest'
// @ts-expect-error modulo JS del Worker
import { deckText, parseDeck } from '../../worker/deck.js'

describe('Steam Deck', () => {
  it('legge verdetto e note', () => {
    const d = parseDeck({ success: 1, results: { resolved_category: 2, resolved_items: [
      { display_type: 3, loc_token: '#SteamDeckVerified_TestResult_InterfaceTextIsNotLegible' },
      { display_type: 4, loc_token: '#SteamDeckVerified_TestResult_DefaultControllerConfigFullyFunctional' },
    ] } })
    expect(d.cat).toBe(2)
    expect(d.notes[0].t).toMatch(/small/)
    expect(d.notes[1].k).toBe(4)
  })
  it('blocco (2) e informazione (1), come nello Store', () => {
    const d = parseDeck({ success: 1, results: { resolved_category: 1, resolved_items: [
      { display_type: 2, loc_token: '#SteamDeckVerified_TestResult_UnsupportedAntiCheat_Other' },
      { display_type: 1, loc_token: '#SteamDeckVerified_TestResult_ExternalControllersNotSupportedPrimaryPlayer' },
    ] } })
    expect(d.cat).toBe(1)
    expect(d.notes.map((n: { k: number }) => n.k)).toEqual([2, 1])
    expect(d.notes[0].t).toBe('This game is unsupported on Steam Deck due to use of an unsupported anti-cheat or multiplayer service')
    expect(d.notes[1].t).toMatch(/^This game does not default to external/)
  })
  it('nota sconosciuta: si legge dal nome', () => {
    expect(deckText('#SteamDeckVerified_TestResult_SomeNewThingIsOK')).toBe('Some new thing is ok')
  })
  it('risposta vuota', () => { expect(parseDeck({})).toBeNull() })
})
