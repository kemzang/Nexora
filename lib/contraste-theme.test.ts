/**
 * Les couleurs d'avertissement doivent etre lisibles DANS LES DEUX THEMES.
 *
 * Le tableau de bord a ete ecrit pour le mode sombre seul : des
 * `text-amber-200` sur fond blanc, invisibles. Bryan l'a vu le 1er decembre
 * 2026 sur l'encart « Automatic renewal is off », dont on ne lisait pas le
 * texte.
 *
 * Un jeton qui bascule avec le theme corrige les 34 usages d'un coup, mais
 * rien ne garantissait que les nouvelles valeurs soient elles-memes
 * lisibles — a l'oeil, un ambre pale sur blanc parait acceptable alors
 * qu'il est a 1,4:1. Ce test calcule le rapport reel.
 *
 * Seuils WCAG 2.1 : 4,5:1 pour du texte courant, 3:1 pour du grand texte.
 * On exige 4,5 partout, parce que ces encarts sont en petit corps.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'

/** oklch(L C H) -> sRGB 0-255. */
function oklchVersRgb(l: number, c: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180
  const a = c * Math.cos(h)
  const b = c * Math.sin(h)

  const l_ = l + 0.3963377774 * a + 0.2158037573 * b
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b
  const s_ = l - 0.0894841775 * a - 1.291485548 * b

  const L = l_ ** 3
  const M = m_ ** 3
  const S = s_ ** 3

  const lin = [
    +4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ]

  return lin.map((v) => {
    const g = v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(Math.max(v, 0), 1 / 2.4) - 0.055
    return Math.round(Math.min(1, Math.max(0, g)) * 255)
  }) as [number, number, number]
}

function luminance([r, g, b]: [number, number, number]): number {
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  })
  return 0.2126 * R + 0.7152 * G + 0.0722 * B
}

function contraste(a: [number, number, number], b: [number, number, number]): number {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}

/** Les jetons d'un bloc CSS (`:root` ou `.dark`). */
function jetons(selecteur: string): Record<string, [number, number, number]> {
  const css = readFileSync('app/globals.css', 'utf8')
  const debut = css.indexOf(`${selecteur} {`)
  expect(debut, `bloc ${selecteur} introuvable`).toBeGreaterThan(-1)
  const bloc = css.slice(debut, css.indexOf('\n}', debut))

  const trouves: Record<string, [number, number, number]> = {}
  for (const m of bloc.matchAll(
    /--([\w-]+):\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)/g,
  )) {
    trouves[m[1]] = oklchVersRgb(Number(m[2]), Number(m[3]), Number(m[4]))
  }
  return trouves
}

const SEUIL = 4.5

describe('lisibilite des avertissements', () => {
  it('la conversion oklch est juste', () => {
    // Garde-fou du garde-fou : une conversion fausse rendrait tous les
    // autres resultats sans valeur. Blanc et noir sont verifiables a l'oeil.
    expect(oklchVersRgb(1, 0, 0)).toEqual([255, 255, 255])
    expect(oklchVersRgb(0, 0, 0)).toEqual([0, 0, 0])
    expect(contraste([255, 255, 255], [0, 0, 0])).toBeCloseTo(21, 0)
  })

  for (const [nom, selecteur] of [
    ['theme clair', ':root'],
    ['theme sombre', '.dark'],
  ] as const) {
    describe(nom, () => {
      it('le texte se lit sur la surface ambre', () => {
        const t = jetons(selecteur)
        expect(contraste(t.warning, t['warning-surface'])).toBeGreaterThanOrEqual(SEUIL)
      })

      it('le texte attenue se lit aussi sur la surface ambre', () => {
        // C'est lui qui portait la phrase « Your Starter access ends on… ».
        const t = jetons(selecteur)
        expect(contraste(t['warning-muted'], t['warning-surface'])).toBeGreaterThanOrEqual(SEUIL)
      })

      it('le texte se lit sur le fond de page', () => {
        // Toutes les icones `text-warning` ne sont pas posees sur un encart.
        const t = jetons(selecteur)
        expect(contraste(t.warning, t.background)).toBeGreaterThanOrEqual(3)
      })
    })
  }
})
