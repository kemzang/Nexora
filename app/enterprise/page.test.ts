import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { TEXTES, type TextesEnterprise } from './textes'

const lire = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
/**
 * Le code sans ses commentaires, sauts de ligne conserves.
 *
 * Les commentaires de ce depot sont en francais et citent ce qu'ils
 * interdisent — « il n'y a ni SAML, ni OIDC » est ecrit juste au-dessus de
 * la table des piliers, pour expliquer pourquoi le mot ne doit pas
 * apparaitre. Les lire ferait echouer l'assertion sur sa propre
 * documentation. Le piege s'est deja referme plusieurs fois dans ce depot.
 */
function sansCommentaires(src: string): string {
  const vide = (m: string) => m.replace(/[^\n]/g, ' ')
  return src
    .replace(/\/\*[\s\S]*?\*\//g, vide)
    .replace(/(^|[^:])\/\/.*$/gm, (_m, p1: string) => p1)
}

const brut =
  lire('app/enterprise/page.tsx') + lire('app/enterprise/enterprise-contenu.tsx')
const page = sansCommentaires(brut)
/** Ce que la page PROMET, par langue : tout sauf les cases a cocher du formulaire. */
const promesses = Object.entries(TEXTES).map(([lang, t]) =>
  [lang, JSON.stringify({ ...t, exigences: null })] as const)

/** Toutes les clefs d'un texte, avec leur valeur. */
function feuilles(o: object, chemin = ''): [string, string][] {
  return Object.entries(o).flatMap(([k, v]) =>
    typeof v === 'string' ? [[`${chemin}${k}`, v] as [string, string]] : feuilles(v, `${chemin}${k}.`))
}

/**
 * La page /enterprise met le formulaire a hauteur d'oeil.
 *
 * Elle empilait huit cartes sur trois rangees, dont une de cinq lignes,
 * avant d'arriver au formulaire : un acheteur devait franchir un ecran et
 * demi pour voir ce qu'on lui demande de faire. Les huit sujets sont
 * conserves, regroupes en quatre piliers a gauche ; le formulaire occupe la
 * colonne de droite, alignee sur eux en haut comme en bas.
 */
describe('page Enterprise', () => {
  it('pose deux colonnes 55/45, repliees en une seule sur petit ecran', () => {
    expect(page).toContain('lg:grid-cols-[55fr_45fr]')
    expect(page).toContain('grid-cols-1')
  })

  it('garde les piliers a l ecran sans decaler les colonnes', () => {
    // Sans la marge haute, la colonne vient se coller sous la barre fixe.
    expect(page).toMatch(/lg:sticky[^"]*lg:top-\d+/)
    // `overflow-hidden` cree une zone de defilement : la colonne collante
    // etait poussee de 96 px sous le titre, et la page paraissait de travers.
    expect(page).not.toMatch(/overflow-(x-)?hidden/)
  })

  it('tient en quatre piliers, en grille 2x2', () => {
    const table = page.slice(page.indexOf('const PILIERS'), page.indexOf('] as const'))
    expect(table.match(/id: '/g) ?? []).toHaveLength(4)
    expect(page).toContain('sm:grid-cols-2')
  })

  it('ne promet pas le SSO, qui n existe pas', () => {
    /*
     * Il n'y a ni SAML, ni OIDC, ni provisioning : ce qui existe est le
     * rattachement par domaine. L'ancienne accroche annoncait pourtant
     * « single sign-on », en contradiction avec le commentaire pose juste
     * au-dessus pour l'interdire. Un service securite verifie cette ligne
     * en premier.
     *
     * La mention reste legitime dans le FORMULAIRE, ou elle est une case a
     * cocher — un besoin que le prospect exprime, pas une promesse.
     */
    const interdit = /single sign-on|\bSSO\b|\bSAML\b|\bSCIM\b|authentification unique|inicio de sesión único|login único/i
    expect(page).not.toMatch(interdit)
    for (const [lang, texte] of promesses) expect(texte, lang).not.toMatch(interdit)
  })

  it('le filtre a commentaires marche, sinon tout passerait', () => {
    // Sans cette verification, une expression cassee rendrait les
    // assertions ci-dessus vertes pour toujours.
    expect(sansCommentaires('/* SAML */ const a = 1').includes('SAML')).toBe(false)
    expect(sansCommentaires('const sso = "single sign-on"')).toContain('single sign-on')
    // et les numeros de ligne ne bougent pas
    expect(sansCommentaires('/* a\nb */\nx').split('\n')).toHaveLength(3)
  })

  it('renvoie vers les offres en libre-service par un vrai lien', () => {
    // La phrase etait coupee en plein milieu : « Running a young company
    // instead? . » — un point seul, sans lien ni fin de phrase.
    expect(page).toContain('{t.libreService}')
    expect(page).toContain('{t.voirTarifs}')
    expect(brut).toMatch(/href="\/pricing"/)
    expect(page).not.toContain('Running a young company')
  })

  it('est traduite en entier dans chaque langue', () => {
    // TypeScript garantit que les clefs existent, pas qu'elles sont
    // traduites : un texte anglais copie tel quel passerait inapercu.
    const identiques = /^(choixModeles\.\w+\.label|ides\.\w+|tailles\..*|exigences\.sso\.label)$/
    const anglais = new Map(feuilles(TEXTES.en))
    for (const [lang, t] of Object.entries(TEXTES) as [string, TextesEnterprise][]) {
      if (lang === 'en') continue
      for (const [clef, texte] of feuilles(t)) {
        expect(texte.trim(), `${lang}.${clef} vide`).not.toBe('')
        if (!identiques.test(clef)) {
          expect(texte, `${lang}.${clef} pas traduit`).not.toBe(anglais.get(clef))
        }
        expect(texte.includes('{n}'), `${lang}.${clef} : {n}`)
          .toBe(anglais.get(clef)!.includes('{n}'))
      }
    }
  })

  it('n a plus de programme start-up sur cette page', () => {
    expect(page).not.toMatch(/startup|start-up/i)
  })
})
