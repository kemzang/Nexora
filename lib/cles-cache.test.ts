/**
 * Deux modules ne doivent pas ecrire la meme clef de cache avec deux formes.
 *
 * C'est arrive, et ca a coupe le chat en production le 1er decembre 2026 :
 * `lib/quota.ts` ecrivait `plan:<user>` sous forme de CHAINE, pendant que
 * /chat/completions y ecrivait un OBJET `{plan, periodStart, periodEnd}`.
 * Une requete d'autocompletion posait la chaine, la requete de chat suivante
 * la lisait comme un objet, `shared.plan` valait undefined, et
 * `PLANS[undefined].tokensPerMonth` levait. Reponse : 500, sans explication.
 *
 * Le cache est partage entre toutes les instances et survit au deploiement :
 * une collision de clef n'est donc pas une erreur locale, c'est une panne
 * generale, intermittente et difficile a relier a sa cause.
 *
 * Ce test lit le source parce que c'est la seule facon de voir la collision :
 * chaque module pris isolement est correct.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'

/** Les ecritures de cache du depot : fichier, clef, et ce qu'on y met. */
function ecritures(): { fichier: string; cle: string; valeur: string }[] {
  const sortie = execSync(
    "grep -rn 'cacheSet(`' app lib --include=*.ts || true",
    { cwd: process.cwd(), encoding: 'utf8' },
  )
  const trouvees: { fichier: string; cle: string; valeur: string }[] = []
  for (const ligne of sortie.split('\n')) {
    if (!ligne.trim() || ligne.includes('.test.')) continue
    const m = /^([^:]+):\d+:.*cacheSet\(`([^`]+)`\s*,\s*([^,]+),/.exec(ligne)
    if (!m) continue
    // Le prefixe seul : `plan:${userId}` et `plan:${id}` sont la meme famille.
    trouvees.push({
      fichier: m[1],
      cle: m[2].split('$')[0],
      valeur: m[3].trim(),
    })
  }
  return trouvees
}

describe('clefs du cache partage', () => {
  it('une famille de clef n est ecrite que depuis un seul fichier', () => {
    const parCle = new Map<string, Set<string>>()
    for (const e of ecritures()) {
      if (!parCle.has(e.cle)) parCle.set(e.cle, new Set())
      parCle.get(e.cle)!.add(e.fichier)
    }

    const partagees = [...parCle.entries()]
      .filter(([, fichiers]) => fichiers.size > 1)
      .map(([cle, fichiers]) => `${cle} ecrite depuis ${[...fichiers].join(' et ')}`)

    expect(partagees).toEqual([])
  })

  it('la fenetre de plan et le plan simple ont des clefs distinctes', () => {
    // Le cas precis qui a casse la production, verifie nommement : meme si
    // le test generique ci-dessus etait contourne, celui-ci tient.
    const route = readFileSync(
      'app/api/proxy/model-proxy/v1/chat/completions/route.ts',
      'utf8',
    )
    const quota = readFileSync('lib/quota.ts', 'utf8')

    expect(route).toContain('`planwin:${userId}`')
    expect(route).not.toContain('cacheSet(`plan:${userId}`')
    expect(quota).toContain('cacheSet(`plan:${userId}`')
    expect(quota).not.toContain('planwin:')
  })

  it('les deux lecteurs refusent une valeur de la mauvaise forme', () => {
    // Des valeurs de l'ancienne clef restent en circulation cinq minutes
    // apres le deploiement. Elles doivent couter un aller-retour en base,
    // pas une exception.
    const route = readFileSync(
      'app/api/proxy/model-proxy/v1/chat/completions/route.ts',
      'utf8',
    )
    const quota = readFileSync('lib/quota.ts', 'utf8')
    expect(route).toContain("typeof shared.plan === 'string'")
    expect(quota).toContain("typeof shared === 'string'")
  })
})
