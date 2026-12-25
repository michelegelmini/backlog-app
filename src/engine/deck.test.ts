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
  it('nota sconosciuta: si legge dal nome', () => {
    expect(deckText('#SteamDeckVerified_TestResult_SomeNewThingIsOK')).toBe('Some new thing is ok')
  })
  it('risposta vuota', () => { expect(parseDeck({})).toBeNull() })
})
