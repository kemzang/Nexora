/**
 * Tout appel d'equipe doit dire DE QUELLE equipe il parle.
 *
 * Un compte peut appartenir a plusieurs equipes, et l'API retombe sur la
 * plus ancienne quand `orgId` manque. Un appel qui l'oublie est donc muet :
 * il reussit, il n'affiche aucune erreur, et il agit sur une autre equipe
 * que celle affichee a l'ecran. C'est arrive — le selecteur existait, les
 * invitations partaient dans l'equipe par defaut.
 *
 * Ce test lit le code source plutot que de rendre les composants : ce qu'on
 * veut empecher, c'est qu'un appel ECRIT PLUS TARD oublie l'equipe, et un
 * test de rendu ne couvre que les chemins qu'il traverse.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const DOSSIER = join(process.cwd(), 'app/dashboard/sections')

/**
 * Routes qui n'ont pas besoin de `orgId`, avec la raison.
 *
 * `invites/accept` porte un jeton d'invitation : c'est LUI qui designe
 * l'equipe, et accepter ne doit surtout pas dependre d'un choix stocke dans
 * le navigateur de l'invite.
 */
const SANS_EQUIPE = ['/api/organizations/invites/accept']

function fichiers(): string[] {
  return readdirSync(DOSSIER)
    .filter((f) => f.endsWith('.tsx'))
    .map((f) => join(DOSSIER, f))
}

/** Les appels `fetch` vers l'API d'equipe, avec leur numero de ligne. */
function appelsBruts(source: string): { ligne: number; texte: string }[] {
  const trouves: { ligne: number; texte: string }[] = []
  source.split('\n').forEach((ligne, i) => {
    // `fetch(` suivi, dans les ~120 caracteres, d'une route d'equipe.
    const m = /fetch\(([^\n]{0,120})/.exec(ligne)
    if (!m) return
    if (!m[1].includes('/api/organizations/')) return
    if (SANS_EQUIPE.some((r) => m[1].includes(r))) return
    trouves.push({ ligne: i + 1, texte: ligne.trim() })
  })
  return trouves
}

describe("l'equipe regardee suit chaque appel", () => {
  it('aucun fetch vers /api/organizations/ ne part sans avecEquipe', () => {
    const fautifs: string[] = []
    for (const f of fichiers()) {
      for (const a of appelsBruts(readFileSync(f, 'utf8'))) {
        if (!a.texte.includes('avecEquipe')) {
          fautifs.push(`${f.split('/').pop()}:${a.ligne} — ${a.texte}`)
        }
      }
    }
    expect(fautifs).toEqual([])
  })

  it("le helper call() de TeamSection ajoute l'equipe", () => {
    // Les invitations, retraits et changements de role passent par lui : si
    // lui l'oublie, ils l'oublient tous en silence.
    const s = readFileSync(join(DOSSIER, 'TeamSection.tsx'), 'utf8')
    expect(s).toContain('fetch(avecEquipe(path, equipeVue)')
  })

  it('le choix est partage, pas recopie ecran par ecran', () => {
    // Trois ecrans lisent les credits d'une equipe. S'ils tenaient chacun
    // leur propre selection, on lirait le pot de l'une en croyant voir
    // celui de l'autre.
    for (const nom of ['TeamSection', 'OverviewSection', 'SubscriptionSection']) {
      const s = readFileSync(join(DOSSIER, `${nom}.tsx`), 'utf8')
      expect(s, nom).toContain('useEquipeChoisie()')
    }
  })
})
