import { describe, expect, it } from 'vitest'
import { OUTIL_SANS_REPONSE, reparerMessages } from './reparer-messages'

const u = (content: string) => ({ role: 'user', content })
const a = (...ids: string[]) => ({
  role: 'assistant',
  content: '',
  tool_calls: ids.map((id) => ({ id, type: 'function', function: { name: 'f', arguments: '{}' } })),
})
const t = (id: string, content = 'ok') => ({ role: 'tool', tool_call_id: id, content })

describe('reparerMessages', () => {
  it('rend un historique sain tel quel, meme reference', () => {
    const sain = [u('a'), a('1', '2'), t('2'), t('1'), u('b')]
    expect(reparerMessages(sain)).toBe(sain)
  })

  it('repond a un appel reste sans reponse', () => {
    // Vu en production : refuse par Claude ET par DeepSeek, a chaque essai.
    expect(reparerMessages([u('lis'), a('1', '2'), t('1'), u('continue')])).toEqual([
      u('lis'), a('1', '2'), t('1'), t('2', OUTIL_SANS_REPONSE), u('continue'),
    ])
  })

  it('retire les orphelines et garde la derniere des doublons', () => {
    expect(reparerMessages([t('0'), u('q'), a('1'), t('1', 'vieux'), t('1', 'neuf'), t('9'), u('x'), t('1')])).toEqual([
      u('q'), a('1'), t('1', 'neuf'), u('x'),
    ])
  })
})
