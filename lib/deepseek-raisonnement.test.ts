import { describe, expect, it } from 'vitest'
import { MODELS } from './models'
import { refusFauteDeReflexion, reglageRaisonnementDeepSeek } from './deepseek-raisonnement'

describe('reflexion de DeepSeek', () => {
  it('la garde en mode agent quand toutes les reflexions du tour sont retrouvees', () => {
    expect(reglageRaisonnementDeepSeek(MODELS['deepseek-chat'], true, true)).toEqual({})
  })

  it('la coupe si une reflexion du tour manque, ou DeepSeek repondrait 400', () => {
    expect(reglageRaisonnementDeepSeek(MODELS['deepseek-chat'], true, false)).toEqual({
      thinking: { type: 'disabled' },
    })
  })

  it('la garde pour une discussion sans outils', () => {
    expect(reglageRaisonnementDeepSeek(MODELS['deepseek-chat'], false, false)).toEqual({})
  })

  it('ne touche pas aux autres fournisseurs', () => {
    expect(reglageRaisonnementDeepSeek(MODELS['claude-haiku'], true, false)).toEqual({})
    expect(reglageRaisonnementDeepSeek(MODELS['gpt-oss'], true, false)).toEqual({})
  })

  it('reconnait le refus de DeepSeek', () => {
    const t = '{"error":{"message":"The `reasoning_content` in the thinking mode must be passed back to the API."}}'
    expect(refusFauteDeReflexion(400, t)).toBe(true)
    expect(refusFauteDeReflexion(400, 'messages.0.content is required')).toBe(false)
  })
})
