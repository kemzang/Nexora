import { describe, expect, it } from 'vitest'
import { empreinteAppareil } from './cle-appareil'

const MACHINE = 'a1b2c3d4e5f6a7b8c9d0'

describe('empreinteAppareil', () => {
  it("le CLI et l'extension d'une meme machine ne se remplacent pas", () => {
    expect(empreinteAppareil(MACHINE, 'cli')).not.toBe(empreinteAppareil(MACHINE, 'vscode'))
  })

  it('deux machines ne se remplacent pas', () => {
    expect(empreinteAppareil(MACHINE, 'vscode')).not.toBe(
      empreinteAppareil('ffffeeeeddddccccbbbb', 'vscode'),
    )
  })

  it('se reconnecter sur le meme appareil remplace bien la clef', () => {
    expect(empreinteAppareil(MACHINE, 'cli')).toBe(empreinteAppareil(MACHINE, 'CLI'))
  })

  it("l'extension actuelle, qui n'envoie pas d'outil, compte comme vscode", () => {
    expect(empreinteAppareil(MACHINE, undefined)).toBe(empreinteAppareil(MACHINE, 'vscode'))
    expect(empreinteAppareil(MACHINE, 'inconnu')).toBe(empreinteAppareil(MACHINE, 'vscode'))
  })

  it("sans identifiant de machine, pas d'empreinte : aucune clef n'est remplacee", () => {
    expect(empreinteAppareil(undefined, 'cli')).toBeNull()
    expect(empreinteAppareil('', 'vscode')).toBeNull()
    expect(empreinteAppareil('court', 'vscode')).toBeNull()
    expect(empreinteAppareil(42, 'vscode')).toBeNull()
  })

  it("ne stocke pas l'identifiant de machine en clair", () => {
    const e = empreinteAppareil(MACHINE, 'vscode')!
    expect(e).not.toContain(MACHINE)
    expect(e).toMatch(/^[0-9a-f]{32}$/)
  })
})
