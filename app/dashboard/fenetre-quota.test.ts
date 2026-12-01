/**
 * Le tableau de bord et le serveur comptent la MEME fenetre.
 *
 * Ils ne le faisaient pas. Le proxy decompte depuis le debut de la periode
 * de facturation (`getQuotaWindow` -> `quotaWindow`), le tableau de bord
 * comptait depuis le 1er du mois civil. Pour un abonnement du 8 au 8, le
 * 1er decembre affichait « 0 / 4 000 000 » alors que le serveur avait deja
 * decompte trois semaines de consommation.
 *
 * Le symptome est trompeur : l'ecran montre un solde plein, l'utilisateur
 * se croit tranquille, et le serveur le refuse. Bryan l'a repere sur son
 * propre compte le 1er decembre 2026.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { quotaWindow } from '../../lib/billingWindow'

const DOSSIER = join(process.cwd(), 'app/dashboard/sections')

describe('fenetre de consommation', () => {
  it('aucun ecran ne repart du 1er du mois civil', () => {
    const fautifs: string[] = []
    for (const f of readdirSync(DOSSIER).filter((x) => x.endsWith('.tsx'))) {
      const s = readFileSync(join(DOSSIER, f), 'utf8')
      s.split('\n').forEach((ligne, i) => {
        // `new Date(annee, mois, 1)` : le 1er du mois civil, ecrit a la
        // main. Le motif doit franchir les parentheses internes :
        // OverviewSection ecrivait `new Date(new Date().getFullYear(), …)`,
        // et une classe [^)] s'arretait au premier `)` de `new Date()`.
        if (/getFullYear\(\)[\s\S]{0,60}getMonth\(\)[\s\S]{0,20},\s*1\s*\)/.test(ligne)) {
          fautifs.push(`${f}:${i + 1}`)
        }
      })
    }
    expect(fautifs).toEqual([])
  })

  it('les deux ecrans de credits passent par quotaWindow', () => {
    for (const nom of ['OverviewSection', 'SubscriptionSection']) {
      const s = readFileSync(join(DOSSIER, `${nom}.tsx`), 'utf8')
      expect(s, nom).toContain('quotaWindow(')
      expect(s, nom).toContain('fenetre.start.toISOString()')
    }
  })

  it('quotaWindow suit la periode de facturation quand elle existe', () => {
    // Le comportement sur lequel tout repose : avec des bornes
    // d'abonnement, la fenetre est CELLE-LA et pas le mois civil.
    const w = quotaWindow({
      periodStart: '2026-11-08T15:39:39Z',
      periodEnd: '2026-12-08T15:39:39Z',
    }, new Date('2026-12-01T10:00:00Z'))

    expect(w.fromSubscription).toBe(true)
    expect(w.start.toISOString()).toBe('2026-11-08T15:39:39.000Z')
    // Et surtout : PAS le 1er decembre.
    expect(w.start.getUTCMonth()).toBe(10) // novembre
  })

  it('sans periode d abonnement, elle retombe sur la date de creation', () => {
    const w = quotaWindow({ createdAt: '2026-03-17T08:00:00Z' }, new Date('2026-12-01T10:00:00Z'))
    expect(w.fromSubscription).toBe(false)
    expect(w.start.getTime()).toBeLessThanOrEqual(new Date('2026-12-01T10:00:00Z').getTime())
  })
})
