import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'
import { COMPANY_SIZES, TIMELINES, REQUIREMENTS, IDES, PREFERRED_MODELS } from '@/lib/leads'
import { TEXTES } from './textes'

const lire = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const form = lire('app/enterprise/enterprise-client.tsx')

describe('formulaire Enterprise', () => {
  it('ferme la liste des pays', () => {
    // En champ libre on recevait « cameroun », « Cameroun » et « CMR » pour
    // un meme endroit : impossible a regrouper ou a compter.
    expect(form).toMatch(/COUNTRIES\s*\.map/)
    expect(form).toMatch(/<SelectField label=\{t\.pays\}/)
  })

  it('verifie le numero contre le pays choisi', () => {
    expect(form).toContain('checkPhone(')
    // Et bloque l'envoi plutot que de laisser filer un numero douteux.
    expect(form).toMatch(/if \(phoneError\)/)
  })

  it('enregistre le numero au format international', () => {
    // Sans indicatif, un numero n'est rappelable que depuis son pays.
    expect(form).toContain('toE164(f.phone, f.country)')
  })

  it('refuse un nombre de developpeurs negatif', () => {
    // `min={1}` n'empeche ni la saisie de -87 ni les fleches sous zero :
    // c'est la saisie elle-meme qui est filtree.
    expect(form).toMatch(/replace\(\/\[\^0-9\]\/g, ''\)/)
    // Et le serveur ne fait pas confiance au client.
    expect(lire('app/api/leads/enterprise/route.ts')).toContain('Math.max(1,')
  })

  it('explique ce que chaque exigence engage', () => {
    // « SSO / SAML » ou « Data residency » sont du jargon : sans explication
    // on coche au hasard, ou pas du tout.
    for (const v of ['sso', 'sla', 'invoicing', 'residency', 'zdr', 'onprem']) {
      for (const [lang, t] of Object.entries(TEXTES)) {
        const e = t.exigences[v as keyof typeof t.exigences]
        expect(e.desc.length, `${v} sans explication en ${lang}`).toBeGreaterThan(40)
      }
    }
  })

  it('propose exactement les valeurs que le serveur accepte', () => {
    // Le serveur jette en silence une valeur inconnue : une clef renommee
    // dans les textes ferait perdre la reponse sans aucune erreur.
    for (const t of Object.values(TEXTES)) {
      expect(Object.keys(t.tailles).sort()).toEqual([...COMPANY_SIZES].sort())
      expect(Object.keys(t.delais).sort()).toEqual([...TIMELINES].sort())
      expect(Object.keys(t.exigences).sort()).toEqual([...REQUIREMENTS].sort())
      expect(Object.keys(t.ides).sort()).toEqual([...IDES].sort())
      expect(Object.keys(t.choixModeles).sort()).toEqual([...PREFERRED_MODELS].sort())
    }
  })

  it('traduit chaque erreur du serveur', () => {
    const route = lire('app/api/leads/enterprise/route.ts')
    const codes = [...route.matchAll(/4\d\d, '(\w+)'\)/g)].map((m) => m[1])
    codes.push('email_free', 'email_disposable', 'email_invalid')
    expect(codes).toContain('too_many')
    for (const c of codes) expect(Object.keys(TEXTES.en.erreurs), c).toContain(c)
  })

  it('garde le champ piege', () => {
    // Il est la raison pour laquelle le formulaire n'est pas noye de
    // soumissions automatiques. Le decouper en deux etapes ne devait pas
    // le faire disparaitre : il reste monte sur les deux, en dehors du
    // bloc conditionnel.
    expect(form).toContain('<Honeypot')
    // On part du `<form>` : « etape === 1 » apparait aussi plus haut, dans
    // le titre de la carte, et chercher depuis le debut du fichier donnait
    // une tranche vide.
    const debutForm = form.indexOf('<form onSubmit={submit}')
    const branche = form.indexOf('{etape === 1 ?', debutForm)
    expect(debutForm, '<form introuvable').toBeGreaterThan(-1)
    expect(branche, 'branche d_etape introuvable').toBeGreaterThan(debutForm)
    expect(
      form.slice(debutForm, branche),
      'le piege est passe dans une branche',
    ).toContain('<Honeypot')
  })

  it('n envoie rien au serveur depuis la premiere etape', () => {
    // La touche Entree dans un champ declenche `submit`, pas « Continue ».
    // Sans garde, l'etape 1 partait sans nom de contact et revenait en
    // « Missing field » — une erreur que l'utilisateur ne peut pas corriger
    // puisque le champ n'est pas a l'ecran.
    const corps = form.slice(form.indexOf('async function submit'))
    const garde = corps.indexOf("if (etape === 1)")
    const envoi = corps.indexOf("fetch('/api/leads/enterprise'")
    expect(garde, 'aucune garde d_etape dans submit').toBeGreaterThan(-1)
    expect(garde).toBeLessThan(envoi)
  })

  it('repartit les champs sur les deux etapes', () => {
    const debutForm = form.indexOf('<form onSubmit={submit}')
    const etape1 = form.slice(
      form.indexOf('{etape === 1 ?', debutForm),
      form.indexOf(') : (', debutForm),
    )
    const etape2 = form.slice(form.indexOf(') : (', debutForm))
    expect(etape1.length, 'tranche d_etape 1 vide').toBeGreaterThan(200)
    for (const champ of ['t.entreprise', 't.site', 't.taille',
      't.pays', 't.email', 't.developpeurs']) {
      expect(etape1, `${champ} absent de l_etape 1`).toContain(champ)
    }
    for (const champ of ['t.nom', 't.role', 't.editeurs',
      't.modeles', 't.delai', 't.message']) {
      expect(etape2, `${champ} absent de l_etape 2`).toContain(champ)
    }
    // Le telephone a besoin du pays, choisi a l'etape 1.
    expect(etape2).toContain('<PhoneField')
    expect(etape2).toContain('country={f.country}')
  })

  it('les modeles preferes ne sont pas perdus en route', () => {
    // Un champ affiche mais jamais transmis est pire que pas de champ : il
    // fait croire a l'utilisateur qu'il a repondu.
    expect(form).toContain('preferredModels: models')
    const route = lire('app/api/leads/enterprise/route.ts')
    expect(route).toContain('PREFERRED_MODELS')
    expect(route).toContain('preferred_models: keep(body.preferredModels, PREFERRED_MODELS)')
    // Et la notification doit le montrer, sinon personne ne le lit jamais.
    expect(lire('lib/leadEmails.ts')).toContain('Preferred models')
    // La colonne doit exister en base.
    expect(lire('supabase/migrations/030-modeles-preferes-lead.sql'))
      .toContain('preferred_models')
  })

  it('n utilise plus la boite de dialogue du navigateur', () => {
    // Elle affiche le nom de domaine, ignore le theme et melange les langues.
    expect(lire('app/dashboard/sections/LeadsSection.tsx')).not.toContain('window.confirm')
  })
})
