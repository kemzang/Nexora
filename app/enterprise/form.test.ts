import { describe, expect, it } from 'vitest'
import { readFileSync } from 'fs'
import { join } from 'path'

const lire = (p: string) => readFileSync(join(process.cwd(), p), 'utf8')
const form = lire('app/enterprise/enterprise-client.tsx')

describe('formulaire Enterprise', () => {
  it('ferme la liste des pays', () => {
    // En champ libre on recevait « cameroun », « Cameroun » et « CMR » pour
    // un meme endroit : impossible a regrouper ou a compter.
    expect(form).toContain('COUNTRIES.map')
    expect(form).not.toMatch(/label="Country"[\s\S]{0,80}TextField/)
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
      const bloc = form.slice(form.indexOf(`value: '${v}'`))
      expect(bloc.slice(0, 400), `${v} sans explication`).toContain('desc:')
    }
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
    for (const champ of ['Company name', 'Company website', 'Company size',
      'Country', 'Work email', 'Developers to equip']) {
      expect(etape1, `${champ} absent de l_etape 1`).toContain(champ)
    }
    for (const champ of ['Your name', 'Your role', 'Which editors',
      'Preferred AI models', 'Timeline', 'Anything else']) {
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
