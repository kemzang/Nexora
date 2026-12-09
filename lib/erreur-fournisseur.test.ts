import { describe, expect, it } from 'vitest'
import { messageDuFournisseur } from './erreur-fournisseur'

describe('messageDuFournisseur', () => {
  it("garde le message et retire les identifiants de compte", () => {
    const brut = JSON.stringify({
      error: { message: 'Context too long for this model.', metadata: { x: 1 } },
      user_id: 'user_33NfBwJN3KuySUdExClGjC7vmyP',
    })
    expect(messageDuFournisseur(brut)).toBe('Context too long for this model.')
  })

  it('efface un user_ cite dans le texte', () => {
    expect(messageDuFournisseur('bad request for user_33NfBwJN3KuySUdEx')).toBe(
      'bad request for',
    )
  })

  it('borne un texte trop long', () => {
    expect(messageDuFournisseur('a'.repeat(1000)).length).toBe(300)
  })
})

/**
 * Le 402 recu par Bryan le 9 decembre 2026, mot pour mot.
 *
 * Il s'affichait tel quel dans une notification de VS Code : JSON echappe,
 * metadonnees, identifiant de compte, et une consigne d'aller recharger un
 * compte OpenRouter que le client n'a pas.
 */
const QUOTA_EN_VOL = JSON.stringify({
  error: {
    message:
      'This request would exceed your available credits given your current in-flight requests. Retry after in-flight requests settle, or add credits.',
    code: 402,
    metadata: {
      reason: 'in_flight_budget_exhausted',
      limit_source: 'openrouter_in_flight_budget',
      remedy_hint:
        'Retry after your in-flight requests settle (see the Retry-After header). Adding credits at https://openrouter.ai/settings/credits raises your in-flight budget, up to a capped ceiling.',
      headers: { 'Retry-After': '120' },
      provider_name: null,
    },
  },
  user_id: 'user_33NfBwJN3KuySUdExClGjC7vmyP',
})

describe('ce que le client ne doit jamais lire', () => {
  it('ne nomme pas notre fournisseur', () => {
    expect(messageDuFournisseur(QUOTA_EN_VOL)).not.toMatch(/openrouter/i)
  })

  it('ne renvoie vers aucun portail de facturation', () => {
    const lu = messageDuFournisseur(QUOTA_EN_VOL)
    expect(lu).not.toMatch(/https?:\/\//)
    expect(lu).not.toMatch(/adding credits/i)
  })

  it('ne laisse pas d_identifiant de compte', () => {
    expect(messageDuFournisseur(QUOTA_EN_VOL)).not.toMatch(/user_[A-Za-z0-9]{10,}/)
  })

  it('garde la phrase qui, elle, concerne la requete', () => {
    // Tout jeter serait aussi mauvais : l'utilisateur a besoin de savoir
    // que sa demande a bute sur une limite, pas sur un bogue.
    expect(messageDuFournisseur(QUOTA_EN_VOL)).toMatch(/exceed your available credits/i)
  })

  it('jette la phrase entiere, pas seulement l_adresse', () => {
    // Masquer l'URL laisserait « Adding credits at  raises your budget » :
    // une consigne tronquee, inapplicable, qui a l'air d'un bogue.
    const brut = JSON.stringify({
      error: {
        message:
          'Out of credits. Adding credits at https://openrouter.ai/settings/credits raises your budget. Try another model.',
      },
    })
    const lu = messageDuFournisseur(brut)
    expect(lu).toContain('Out of credits.')
    expect(lu).toContain('Try another model.')
    expect(lu).not.toMatch(/raises your budget/i)
  })

  it('remplace un nom de fournisseur isole plutot que de vider la phrase', () => {
    const lu = messageDuFournisseur(JSON.stringify({ error: 'Anthropic is overloaded' }))
    expect(lu).not.toMatch(/anthropic/i)
    expect(lu).toContain('the model provider')
  })

  it('ne rend jamais une chaine vide', () => {
    for (const entree of ['', '{}', '{"error":{}}', 'https://openrouter.ai/x']) {
      expect(messageDuFournisseur(entree).length).toBeGreaterThan(0)
    }
  })
})
