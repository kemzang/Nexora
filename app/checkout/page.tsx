'use client'

import { useState, Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import Script from 'next/script'
import { useTheme } from 'next-themes'
import { AlertCircle, ArrowLeft, Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { BrandLogo } from '@/components/patterns/brand-logo'
import { LoadingScreen } from '@/components/patterns/loading-screen'
import { useAuth } from '@/hooks/use-auth'
import { supabase } from '@/lib/supabase/client'
import { useTranslation } from '@/lib/i18n/context'
import { LanguageSwitcher } from '@/components/language-switcher'
import { PLANS, type PlanId } from '@/lib/models'
import { FORFAITS_INDIVIDUELS, PADDLE_PRICE_IDS, isPaddleSandbox } from '@/lib/paddle'
import { formaterMontant, lireMontants, prochaineEcheance, type Montants } from '@/lib/caisse'
import { APP_URL } from '@/lib/appUrl'

type EvenementPaddle = { name?: string; data?: unknown }

declare global {
  interface Window {
    Paddle?: {
      Environment: { set: (env: 'sandbox' | 'production') => void }
      Initialize: (opts: { token: string; eventCallback?: (event: EvenementPaddle) => void }) => void
      Checkout: {
        open: (opts: {
          items: { priceId: string; quantity: number }[]
          customer?: { email: string }
          customData?: Record<string, unknown>
          settings?: {
            displayMode?: 'inline' | 'overlay'
            frameTarget?: string
            frameInitialHeight?: string
            frameStyle?: string
            allowLogout?: boolean
            successUrl?: string
            theme?: 'light' | 'dark'
            locale?: string
          }
        }) => void
      }
    }
  }
}

/*
 * Paddle n'accepte d'etre initialise qu'une fois par page chargee, alors que
 * ce composant peut etre monte plusieurs fois (retour arriere, autre forfait).
 * L'ecouteur est donc unique et transmet a celui du moment.
 */
let paddlePret = false
let ecouteur: ((event: EvenementPaddle) => void) | null = null

function preparerPaddle(token: string) {
  if (paddlePret || !window.Paddle) return
  window.Paddle.Environment.set(isPaddleSandbox(token) ? 'sandbox' : 'production')
  window.Paddle.Initialize({ token, eventCallback: (event) => ecouteur?.(event) })
  paddlePret = true
}

const CADRE = 'cadre-paiement'
/** Au-dela, le formulaire ne viendra plus : le dire vaut mieux qu'un rond qui tourne. */
const DELAI_OUVERTURE_MS = 25_000

/* ─── Deja abonne ────────────────────────────────────────────────── */
/** Un nouvel achat remplace le forfait en cours : le dire AVANT de payer. */
function DejaAbonne({ userId, voulu }: { userId: string; voulu: string }) {
  const { t, lang } = useTranslation()
  const [encours, setEncours] = useState<{ slug: string; fin: string } | null>(null)

  useEffect(() => {
    let parti = false
    void (async () => {
      const { data } = (await supabase
        .from('user_subscriptions')
        .select('current_period_end, subscription_plans(slug)')
        .eq('user_id', userId)
        .eq('status', 'active')
        .gt('current_period_end', new Date().toISOString())
        .maybeSingle()) as any
      const slug = data?.subscription_plans?.slug
      if (!parti && slug && slug !== 'free') setEncours({ slug, fin: data.current_period_end })
    })()
    return () => {
      parti = true
    }
  }, [userId])

  if (!encours) return null
  const rang = (slug: string) => (FORFAITS_INDIVIDUELS as readonly string[]).indexOf(slug)
  const textes = t.checkout.dejaAbonne
  const remplir = (texte: string) =>
    texte
      .replaceAll('{actuel}', PLANS[encours.slug as PlanId]?.name ?? encours.slug)
      .replaceAll('{voulu}', PLANS[voulu as PlanId]?.name ?? voulu)
      .replaceAll('{date}', new Date(encours.fin).toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }))
  const plusBas = rang(voulu) >= 0 && rang(voulu) < rang(encours.slug)

  return (
    <div role="status" className="flex items-start gap-3 rounded-xl border border-foreground/25 bg-foreground/[0.06] p-4">
      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-foreground" />
      <div className="space-y-2 text-sm text-foreground leading-relaxed">
        <p>{remplir(encours.slug === voulu ? textes.memePlan : textes.autrePlan)}</p>
        {plusBas && <p>{remplir(textes.plusBas)}</p>}
        <Link href="/dashboard?section=abonnement" className="inline-block font-medium underline underline-offset-4">
          {textes.lien}
        </Link>
      </div>
    </div>
  )
}

/* ─── Recapitulatif ──────────────────────────────────────────────── */
function Ligne({ nom, montant, fort = false }: { nom: string; montant: string; fort?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 py-1.5 text-sm ${fort ? 'font-medium text-foreground' : 'text-muted-foreground'}`}>
      <span>{nom}</span>
      <span className="whitespace-nowrap tabular-nums">{montant}</span>
    </div>
  )
}

function Recapitulatif({ plan, montants }: { plan: PlanId; montants: Montants | null }) {
  const { t, lang } = useTranslation()
  const ch = t.checkout
  const devise = montants?.devise ?? 'USD'
  const ecrire = (n: number) => formaterMontant(n, devise, lang)
  const [echeance, setEcheance] = useState<Date | null>(null)
  // Dans un effet : la date du serveur n'est pas forcement celle du client.
  useEffect(() => setEcheance(prochaineEcheance(new Date())), [])

  let nomTaxe = montants?.pays === 'US' || montants?.pays === 'CA' ? ch.taxe : ch.tva
  if (montants?.pays) {
    const pays = new Intl.DisplayNames([lang], { type: 'region' }).of(montants.pays)
    if (pays) nomTaxe += ` (${pays})`
  }

  return (
    <section className="rounded-2xl border border-border bg-card p-5 sm:p-6 lg:sticky lg:top-20">
      <div className="flex items-center gap-3">
        <BrandLogo size={36} className="rounded-lg shadow-none" />
        <span className="text-lg font-semibold text-foreground">Nexora</span>
      </div>

      <div aria-live="polite">
        <p className="mt-6 text-4xl font-bold tracking-tight text-foreground tabular-nums">
          {ecrire(montants ? montants.total : PLANS[plan].price)}
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          {montants && echeance
            ? ch.aPayer
                .replace('{montant}', ecrire(montants.ensuite))
                .replace('{date}', echeance.toLocaleDateString(lang, { day: 'numeric', month: 'long', year: 'numeric' }))
            : ch.taxeEnPlus}
        </p>
      </div>

      <hr className="my-5 border-border" />
      <Ligne fort nom={`Nexora ${PLANS[plan].name}`} montant={`${ecrire(PLANS[plan].price)} ${ch.parMois}`} />
      {montants && (
        <>
          <Ligne nom={ch.sousTotal} montant={ecrire(montants.sousTotal)} />
          {montants.remise > 0 && <Ligne nom={ch.remise} montant={ecrire(-montants.remise)} />}
          <Ligne nom={nomTaxe} montant={ecrire(montants.taxe)} />
          <hr className="my-4 border-border" />
          <Ligne fort nom={ch.total} montant={ecrire(montants.total)} />
        </>
      )}
      <p className="mt-4 text-xs leading-relaxed text-muted-foreground">
        {ch.annulation}{' '}
        <Link href="/refund" target="_blank" className="underline underline-offset-4 hover:text-foreground">
          {ch.politique}
        </Link>
      </p>
    </section>
  )
}

/* ─── Formulaire de Paddle, dans la page ─────────────────────────── */
/**
 * La carte est saisie dans un cadre heberge par Paddle : rien ne passe par
 * nous. L'abonnement est active par le webhook signe, pas par cette page ;
 * l'evenement `checkout.completed` ne sert qu'a avancer l'affichage.
 */
function Paiement({
  plan,
  userId,
  email,
  surMontants,
}: {
  plan: PlanId
  userId: string
  email: string
  surMontants: (m: Montants | null) => void
}) {
  const router = useRouter()
  const { t, lang } = useTranslation()
  const { resolvedTheme } = useTheme()
  const theme = resolvedTheme === 'light' ? 'light' : 'dark'
  const [scriptPret, setScriptPret] = useState(false)
  const [etat, setEtat] = useState<'ouverture' | 'ouvert' | 'reseau' | 'refus'>('ouverture')
  const ch = t.checkout

  useEffect(() => {
    setEtat('ouverture')
    surMontants(null)
    const tropLong = setTimeout(() => setEtat((e) => (e === 'ouverture' ? 'reseau' : e)), DELAI_OUVERTURE_MS)
    // Un court delai : la langue et le theme enregistres arrivent juste apres
    // le premier rendu, et ouvrir deux caisses creerait deux transactions.
    const depart = setTimeout(() => {
      const token = process.env.NEXT_PUBLIC_PADDLE_CLIENT_TOKEN
      const priceId = PADDLE_PRICE_IDS[plan]
      if (!scriptPret || !window.Paddle) return
      if (!token || !priceId) return setEtat('refus')

      const retour = `/checkout/callback?provider=paddle&plan=${encodeURIComponent(plan)}`
      ecouteur = (event) => {
        if (event.name === 'checkout.completed') return router.push(retour)
        if (event.name === 'checkout.error') return setEtat((e) => (e === 'ouvert' ? e : 'refus'))
        if (event.name === 'checkout.loaded') setEtat('ouvert')
        const montants = lireMontants(event.data)
        if (montants) surMontants(montants)
      }
      try {
        preparerPaddle(token)
        window.Paddle.Checkout.open({
          items: [{ priceId, quantity: 1 }],
          customer: { email },
          customData: { user_id: userId, plan },
          settings: {
            displayMode: 'inline',
            frameTarget: CADRE,
            frameInitialHeight: '450',
            frameStyle: 'width: 100%; min-width: 286px; background-color: transparent; border: none;',
            // Meme adresse que le compte : c'est elle qui permet, au changement
            // de forfait, de reconnaitre le client et d'arreter l'ancien.
            allowLogout: false,
            successUrl: `${APP_URL || window.location.origin}${retour}`,
            theme,
            locale: lang,
          },
        })
      } catch {
        setEtat('refus')
      }
    }, 80)
    return () => {
      clearTimeout(depart)
      clearTimeout(tropLong)
      ecouteur = null
    }
  }, [scriptPret, plan, userId, email, lang, theme, router, surMontants])

  const enErreur = etat === 'reseau' || etat === 'refus'
  return (
    <>
      <Script
        src="https://cdn.paddle.com/paddle/v2/paddle.js"
        strategy="afterInteractive"
        onReady={() => setScriptPret(true)}
        onError={() => setEtat('reseau')}
      />
      {etat === 'ouverture' && (
        <div role="status" className="flex min-h-[450px] flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
          <Loader2 className="h-5 w-5 animate-spin" />
          {ch.chargement}
        </div>
      )}
      {enErreur && (
        <div role="alert" className="flex min-h-[280px] flex-col items-center justify-center gap-5 p-4 text-center">
          <AlertCircle className="h-6 w-6 text-foreground" />
          <p className="max-w-sm text-sm leading-relaxed text-foreground">
            {etat === 'reseau' ? ch.errors.connection : ch.errors.initError}
          </p>
          <Button onClick={() => window.location.reload()}>{ch.recharger}</Button>
        </div>
      )}
      {/*
        Cle : une autre langue ou un autre theme repart d'un cadre vide.

        `color-scheme: light` meme en sombre : la page de Paddle ne declare
        pas de theme au navigateur. Avec un cadre annonce sombre, celui-ci
        peint un fond blanc derriere elle, et ses textes blancs disparaissent.
      */}
      <div
        key={`${plan}-${lang}-${theme}`}
        style={{ colorScheme: 'light' }}
        className={`${CADRE} ${etat === 'ouvert' ? '' : 'h-0 overflow-hidden'}`}
      />
    </>
  )
}

/* ─── Page ───────────────────────────────────────────────────────── */
function Caisse() {
  const demande = useSearchParams().get('plan') ?? 'starter'
  const router = useRouter()
  const { user, loading } = useAuth()
  const { t } = useTranslation()
  const [montants, setMontants] = useState<Montants | null>(null)
  const ch = t.checkout

  // Enterprise part de dix sieges et passe par le formulaire ; le gratuit n'a
  // rien a payer ; tout autre mot ne correspond a aucun forfait.
  const ailleurs = (FORFAITS_INDIVIDUELS as readonly string[]).includes(demande)
    ? null
    : demande === 'enterprise' ? '/enterprise' : demande === 'free' ? '/auth/register' : '/pricing'
  useEffect(() => {
    if (ailleurs) router.replace(ailleurs)
  }, [ailleurs, router])
  if (ailleurs) return <LoadingScreen message={ch.chargement} plein />

  const plan = demande as PlanId
  const retour = `?redirect=${encodeURIComponent(`/checkout?plan=${plan}`)}`

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-50 flex h-14 items-center border-b border-border bg-background/80 px-4 backdrop-blur-xl">
        <Link href="/pricing" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-colors hover:text-foreground">
          <ArrowLeft className="h-4 w-4" />
          {ch.back}
        </Link>
        <div className="ml-auto">
          <LanguageSwitcher compact />
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-3 py-6 sm:px-6 sm:py-10">
        <div className="grid items-start gap-4 lg:grid-cols-[0.8fr_1fr] lg:gap-5">
          <Recapitulatif plan={plan} montants={montants} />
          <div className="space-y-4">
            {user && <DejaAbonne userId={user.id} voulu={plan} />}
            <section className="rounded-2xl border border-border bg-card px-0 py-3 sm:p-5">
              {user ? (
                <Paiement plan={plan} userId={user.id} email={user.email} surMontants={setMontants} />
              ) : loading ? (
                <div className="flex min-h-[450px] items-center justify-center">
                  <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
                </div>
              ) : (
                <div className="space-y-5 p-4 sm:p-2">
                  <div className="space-y-1.5">
                    <h1 className="text-lg font-semibold text-foreground">{ch.connexion.titre}</h1>
                    <p className="text-sm leading-relaxed text-muted-foreground">{ch.connexion.texte}</p>
                  </div>
                  <div className="grid gap-3">
                    <Button className="h-11 w-full" onClick={() => router.push(`/auth/register${retour}`)}>
                      {ch.connexion.creer}
                    </Button>
                    <Button variant="outline" className="h-11 w-full" onClick={() => router.push(`/auth/login${retour}`)}>
                      {ch.connexion.seConnecter}
                    </Button>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  )
}

export default function CheckoutPage() {
  return (
    // Le nom et le logo des l'attente : sur la page ou l'on s'apprete a payer,
    // un ecran vide laisse douter de chez qui l'on est.
    <Suspense fallback={<LoadingScreen message="Preparing your checkout…" plein />}>
      <Caisse />
    </Suspense>
  )
}
