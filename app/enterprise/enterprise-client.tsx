'use client'

import { useMemo, useState } from 'react'
import { CheckCircle, Loader2, ArrowRight, ArrowLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { GlassCard } from '@/components/ui/glass-card'
import {
  TextField, SelectField, TextArea, CheckGroup, Honeypot, PhoneField,
} from '@/components/patterns/lead-form-fields'
import { COUNTRIES, checkPhone, toE164 } from '@/lib/countries'
import { useTranslation } from '@/lib/i18n/context'
import { TEXTES } from './textes'

/** `{ valeur: texte }` ou `{ valeur: { label, desc } }` vers les options d'un champ. */
const options = (o: Record<string, string | { label: string; desc: string }>) =>
  Object.entries(o).map(([value, v]) =>
    typeof v === 'string' ? { value, label: v } : { value, ...v })

/** Les champs que l'etape 1 doit avoir remplis avant de laisser passer. */
const ETAPE_1_REQUIS = [
  'companyName', 'companyWebsite', 'companySize', 'country', 'workEmail', 'developers',
] as const

export function EnterpriseForm() {
  const { lang } = useTranslation()
  const t = TEXTES[lang]

  // Les noms viennent du navigateur dans la langue du visiteur, puis sont
  // retries : « Allemagne » ne doit pas rester a la place de « Germany ».
  const pays = useMemo(() => {
    const noms = lang === 'en' ? null : new Intl.DisplayNames([lang], { type: 'region' })
    return COUNTRIES
      .map((c) => ({ code: c.code, flag: c.flag, nom: noms?.of(c.code) ?? c.name }))
      .sort((a, b) => a.nom.localeCompare(b.nom, lang))
      .map((c) => ({ value: c.code, label: `${c.flag}  ${c.nom}` }))
  }, [lang])

  const [f, setF] = useState({
    companyName: '', companyWebsite: '', companySize: '', country: '',
    contactName: '', contactRole: '', workEmail: '', phone: '',
    developers: '', timeline: '', message: '',
  })
  const [ides, setIdes] = useState<string[]>([])
  const [reqs, setReqs] = useState<string[]>([])
  const [models, setModels] = useState<string[]>([])
  const [trap, setTrap] = useState('')
  const [state, setState] = useState<'idle' | 'sending' | 'sent'>('idle')
  // La clef et non le texte : l'erreur suit un changement de langue.
  const [error, setError] = useState<keyof typeof t.erreurs | null>(null)
  const [etape, setEtape] = useState<1 | 2>(1)

  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))

  // Le numero n'est verifie qu'une fois le pays choisi : sans lui on ne sait
  // ni quel indicatif attendre, ni combien de chiffres.
  const phone = f.country ? checkPhone(f.phone, f.country) : { ok: true as const }
  const phoneError = phone.ok
    ? null
    : t.erreursTelephone[phone.code].replace('{n}', phone.attendu ?? '')
  const toggle = (list: string[], setList: (v: string[]) => void) => (v: string) =>
    setList(list.includes(v) ? list.filter((x) => x !== v) : [...list, v])

  const etape1Complete = ETAPE_1_REQUIS.every((k) => f[k].trim().length > 0)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)

    /*
     * Un formulaire en deux ecrans peut etre envoye depuis le premier : la
     * touche Entree dans un champ declenche `submit`, pas « Continue ».
     * Sans cette garde, l'etape 1 partait au serveur sans nom de contact et
     * revenait en erreur « Missing field », ce que l'utilisateur ne peut pas
     * corriger puisque le champ n'est pas a l'ecran.
     */
    if (etape === 1) {
      if (etape1Complete) setEtape(2)
      return
    }

    if (!f.contactName.trim()) {
      setError('nom')
      return
    }
    if (phoneError) {
      // Deja affichee sous le champ.
      return
    }
    setState('sending')
    try {
      const res = await fetch('/api/leads/enterprise', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...f,
          // Enregistre au format international : un numero sans indicatif
          // n'est rappelable que depuis le pays d'origine.
          phone: toE164(f.phone, f.country),
          ides,
          requirements: reqs,
          preferredModels: models,
          website_url: trap,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.code in t.erreurs ? data.code : 'inconnue')
        setState('idle')
        return
      }
      setState('sent')
    } catch {
      setError('reseau')
      setState('idle')
    }
  }

  if (state === 'sent') {
    return (
      <GlassCard className="flex flex-1 flex-col justify-center p-8 text-center">
        <div className="w-12 h-12 rounded-full bg-emerald-500/10 border border-emerald-500/20
                        flex items-center justify-center mx-auto mb-4">
          <CheckCircle className="w-6 h-6 text-emerald-400" />
        </div>
        <h3 className="text-lg font-semibold mb-2">{t.merciTitre}</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          {t.merciTexte}
        </p>
      </GlassCard>
    )
  }

  return (
    <GlassCard className="flex flex-1 flex-col p-6 sm:p-7">
      <div className="mb-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-lg font-semibold tracking-tight">
            {etape === 1 ? t.titreEtape1 : t.titreEtape2}
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums shrink-0 ml-3">
            {t.etape.replace('{n}', String(etape))}
          </span>
        </div>
        {/* Deux segments plutot qu'une barre continue : a deux etapes, un
            pourcentage ne dit rien de plus que « la premiere ou la seconde ». */}
        <div className="flex gap-1.5" role="presentation">
          <span className="h-1 flex-1 rounded-full bg-foreground/70" />
          <span className={`h-1 flex-1 rounded-full transition-colors ${
            etape === 2 ? 'bg-foreground/70' : 'bg-border'
          }`} />
        </div>
      </div>

      <form onSubmit={submit} className="relative flex flex-1 flex-col gap-5">
        <Honeypot value={trap} onChange={setTrap} />

        {etape === 1 ? (
          <>
            <div className="grid sm:grid-cols-2 gap-4">
              <TextField label={t.entreprise} required value={f.companyName}
                onChange={(e) => set('companyName')(e.target.value)} placeholder="Acme Inc." />
              <TextField label={t.site} required value={f.companyWebsite}
                onChange={(e) => set('companyWebsite')(e.target.value)} placeholder="acme.com" />
              <SelectField label={t.taille} placeholder={t.choisir} required value={f.companySize}
                onChange={set('companySize')} options={options(t.tailles)} />
              {/* Liste fermee : en champ libre on recevait « cameroun »,
                  « Cameroun » et « CMR » pour un meme endroit. On stocke le
                  code ISO, jamais le nom saisi. */}
              <SelectField label={t.pays} placeholder={t.choisir} required value={f.country}
                onChange={set('country')}
                options={pays} />
              <TextField label={t.email} type="email" required value={f.workEmail}
                hint={t.emailAide}
                onChange={(e) => set('workEmail')(e.target.value)} placeholder="you@acme.com" />
              {/* `min` n'est qu'une indication : le navigateur laisse taper
                  -87, et les fleches du champ descendent sous zero. On filtre
                  donc la saisie plutot que de faire confiance a l'attribut. */}
              <TextField label={t.developpeurs} type="number" min={1} step={1} required
                value={f.developers}
                onChange={(e) => {
                  const n = e.target.value.replace(/[^0-9]/g, '')
                  set('developers')(n.replace(/^0+(?=\d)/, ''))
                }}
                placeholder="25" />
            </div>

            <Button type="submit" className="w-full lg:mt-auto" disabled={!etape1Complete}>
              {t.continuer} <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </>
        ) : (
          <>
            <div className="grid sm:grid-cols-2 gap-4">
              <TextField label={t.nom} required value={f.contactName}
                onChange={(e) => set('contactName')(e.target.value)} />
              <TextField label={t.role} value={f.contactRole}
                onChange={(e) => set('contactRole')(e.target.value)} placeholder={t.roleExemple} />
            </div>

            <PhoneField label={t.telephone} placeholder={t.telephoneExemple}
              sansPays={t.telephonePays} country={f.country} value={f.phone}
              onChange={set('phone')} error={phoneError} />

            <CheckGroup label={t.editeurs} options={options(t.ides)}
              selected={ides} onToggle={toggle(ides, setIdes)} />
            <CheckGroup label={t.modeles} options={options(t.choixModeles)}
              selected={models} onToggle={toggle(models, setModels)} />
            <CheckGroup label={t.besoins} options={options(t.exigences)}
              selected={reqs} onToggle={toggle(reqs, setReqs)} />

            <SelectField label={t.delai} placeholder={t.choisir} value={f.timeline}
              onChange={set('timeline')} options={options(t.delais)} />

            <TextArea label={t.message} value={f.message}
              onChange={set('message')}
              placeholder={t.messageExemple} />

            {error && (
              <p className="text-sm text-red-400 bg-red-500/10 border border-red-500/20
                            rounded-lg px-3 py-2">{t.erreurs[error]}</p>
            )}

            <div className="flex gap-3">
              <Button type="button" variant="outline" className="shrink-0"
                onClick={() => { setError(null); setEtape(1) }}
                disabled={state === 'sending'}>
                <ArrowLeft className="w-4 h-4 mr-1.5" /> {t.retour}
              </Button>
              <Button type="submit" className="flex-1" disabled={state === 'sending'}>
                {state === 'sending'
                  ? <><Loader2 className="w-4 h-4 animate-spin mr-2" /> {t.envoi}</>
                  : <>{t.envoyer} <ArrowRight className="w-4 h-4 ml-1.5" /></>}
              </Button>
            </div>
          </>
        )}
      </form>
    </GlassCard>
  )
}
