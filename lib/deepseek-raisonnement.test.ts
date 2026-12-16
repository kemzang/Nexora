import { describe, expect, it } from 'vitest'
import { MODELS } from './models'
import { reglageRaisonnementDeepSeek } from './deepseek-raisonnement'

describe('raisonnement de DeepSeek', () => {
  it('le coupe en mode agent, ou DeepSeek exigerait de le renvoyer', () => {
    expect(reglageRaisonnementDeepSeek(MODELS['deepseek-chat'], true)).toEqual({
      thinking: { type: 'disabled' },
    })
  })

  it('le garde pour une discussion sans outils', () => {
    expect(reglageRaisonnementDeepSeek(MODELS['deepseek-chat'], false)).toEqual({})
  })

  it('ne touche pas aux autres fournisseurs', () => {
    expect(reglageRaisonnementDeepSeek(MODELS['claude-haiku'], true)).toEqual({})
    expect(reglageRaisonnementDeepSeek(MODELS['gpt-oss'], true)).toEqual({})
  })
})
