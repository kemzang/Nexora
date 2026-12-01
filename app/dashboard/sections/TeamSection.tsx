'use client'

import { useCallback, useEffect, useState } from 'react'
import {
  Key,
  Loader2,
  Mail,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { GlassCard } from '@/components/ui/glass-card'
import { Button } from '@/components/ui/button'
import { useEquipeChoisie, avecEquipe } from '@/hooks/use-equipe-choisie'

/**
 * Gestion de l'equipe : membres, invitations, consommation du pot commun.
 *
 * La section ne s'affiche que pour les membres d'une organisation. Les
 * actions de gestion ne sont proposees qu'aux responsables — et l'API
 * refuse de toute facon les autres : masquer un bouton n'est pas une
 * protection, c'est du confort.
 */

type Member = {
  id: string
  role: 'owner' | 'admin' | 'member'
  joinedAt: string
  name: string | null
  avatarUrl: string | null
  isYou: boolean
  creditsUsed?: number
  /** Plafond mensuel individuel. `null` = aucun, `0` = acces coupe. */
  cap?: number | null
}

type Invite = {
  id: string
  email: string
  role: string
  expires_at: string
  created_at: string
}

type Org = {
  id: string
  name: string
  seats: number
  role: Member['role']
  credits: { used: number; limit: number; remaining: number }
}

const fmt = (n: number) => new Intl.NumberFormat('en-US').format(n)

export function TeamSection() {
  const [org, setOrg] = useState<Org | null>(null)
  /**
   * Un compte peut appartenir a plusieurs equipes. `equipeVue` dit laquelle
   * on regarde ; vide = celle par defaut, c'est-a-dire la plus ancienne.
   *
   * Le choix est partage avec l'Apercu et l'Abonnement : ces trois ecrans
   * parlent de la meme equipe, sinon on lit les credits de l'une en croyant
   * voir ceux de l'autre.
   */
  const [equipes, setEquipes] = useState<{ orgId: string; name: string }[]>([])
  const [equipeVue, setEquipeVue] = useEquipeChoisie()
  const [members, setMembers] = useState<Member[]>([])
  const [invites, setInvites] = useState<Invite[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'member' | 'admin'>('member')
  const [message, setMessage] = useState<string | null>(null)

  const token = useCallback(async () => {
    const {
      data: { session },
    } = await supabase.auth.getSession()
    return session?.access_token
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const t = await token()
      if (!t) return
      const res = await fetch(avecEquipe('/api/organizations/me', equipeVue), {
        headers: { Authorization: `Bearer ${t}` },
      })
      const body = await res.json()
      setOrg(body.organization)
      setEquipes(body.teams ?? [])
      setMembers(body.members ?? [])
      setInvites(body.invites ?? [])
    } finally {
      setLoading(false)
    }
  }, [token, equipeVue])

  useEffect(() => {
    void load()
  }, [load])

  /**
   * Appel a l'API d'equipe.
   *
   * L'equipe regardee est ajoutee ICI et nulle part ailleurs : sinon un
   * appel ecrit qui l'oublie agirait sur l'equipe par defaut alors que
   * l'ecran en montre une autre — on inviterait dans la mauvaise.
   */
  async function call(
    path: string,
    init: RequestInit,
  ): Promise<{ ok: boolean; body: Record<string, unknown> }> {
    const t = await token()
    const res = await fetch(avecEquipe(path, equipeVue), {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${t}`,
        ...(init.headers ?? {}),
      },
    })
    return { ok: res.ok, body: await res.json().catch(() => ({})) }
  }

  async function invite() {
    setBusy(true)
    setMessage(null)
    const { ok, body } = await call('/api/organizations/invites', {
      method: 'POST',
      body: JSON.stringify({ email, role }),
    })
    setBusy(false)
    if (!ok) {
      setMessage((body.error as string) ?? 'Could not send the invitation')
      return
    }
    setMessage(
      body.emailSent === false
        ? 'Invitation created, but the email could not be sent.'
        : `Invitation sent to ${email}.`,
    )
    setEmail('')
    void load()
  }

  async function revoke(id: string) {
    setBusy(true)
    await call(`/api/organizations/invites?id=${encodeURIComponent(id)}`, {
      method: 'DELETE',
    })
    setBusy(false)
    void load()
  }

  async function remove(memberId: string) {
    setBusy(true)
    const { ok, body } = await call(
      `/api/organizations/members?id=${encodeURIComponent(memberId)}`,
      { method: 'DELETE' },
    )
    setBusy(false)
    if (!ok) setMessage((body.error as string) ?? 'Could not remove this member')
    void load()
  }

  /** Fixe le plafond mensuel d'un membre. Champ vide = aucun plafond. */
  async function changerPlafond(memberId: string, cap: number | null) {
    setBusy(true)
    const { ok, body } = await call('/api/organizations/members', {
      method: 'PUT',
      body: JSON.stringify({ memberId, cap }),
    })
    setBusy(false)
    if (!ok) setMessage((body.error as string) ?? 'Could not save this limit')
    void load()
  }


  async function changeRole(memberId: string, next: Member['role']) {
    setBusy(true)
    const { ok, body } = await call('/api/organizations/members', {
      method: 'PATCH',
      body: JSON.stringify({ memberId, role: next }),
    })
    setBusy(false)
    if (!ok) setMessage((body.error as string) ?? 'Could not change this role')
    void load()
  }

  if (loading) {
    return (
      <GlassCard className="p-6">
        <p className="text-sm text-muted-foreground flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading your team…
        </p>
      </GlassCard>
    )
  }

  if (!org) {
    return (
      <GlassCard className="p-6">
        <div className="flex items-start gap-3">
          <Users className="w-5 h-5 text-foreground/60 mt-0.5 shrink-0" />
          <div>
            <h3 className="font-semibold text-sm mb-1">No team yet</h3>
            <p className="text-sm text-muted-foreground">
              Teams come with the Enterprise plan: shared credits, central
              member management and per-person usage reporting.{' '}
              <a href="/enterprise" className="underline underline-offset-4">
                Talk to us
              </a>{' '}
              to set one up.
            </p>
          </div>
        </div>
      </GlassCard>
    )
  }

  const manager = org.role === 'owner' || org.role === 'admin'
  const seatsUsed = members.length + invites.length
  const pct = org.credits.limit
    ? Math.min(100, (org.credits.used / org.credits.limit) * 100)
    : 0

  return (
    <div className="space-y-4">
      <GlassCard className="p-6">
        {equipes.length > 1 && (
          // Affiche seulement s'il y a un choix a faire : un selecteur a une
          // seule option n'est pas une option, c'est du bruit.
          <select
            value={equipeVue || equipes[0].orgId}
            onChange={e => setEquipeVue(e.target.value)}
            aria-label="Team to manage"
            className="mb-4 bg-transparent border border-white/[0.08] rounded px-2 py-1 text-sm"
          >
            {equipes.map(t => (
              <option key={t.orgId} value={t.orgId} className="bg-background">{t.name}</option>
            ))}
          </select>
        )}
        <div className="flex items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg font-bold">{org.name}</h2>
            <p className="text-sm text-muted-foreground">
              {seatsUsed} of {org.seats} seats used
            </p>
          </div>
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="w-3.5 h-3.5" />
          </Button>
        </div>

        <div className="mb-1 flex items-baseline justify-between text-sm">
          <span className="text-muted-foreground">Shared credits</span>
          <span className="font-mono">
            {fmt(org.credits.used)} / {fmt(org.credits.limit)}
          </span>
        </div>
        <div className="h-2 rounded-full bg-white/[0.06] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-violet-500 to-blue-500"
            style={{ width: `${pct}%` }}
          />
        </div>
        <p className="text-xs text-muted-foreground mt-2">
          {fmt(org.credits.remaining)} credits left this period, shared across
          the whole team.
        </p>
      </GlassCard>

      {manager && (
        <GlassCard className="p-6">
          <h3 className="font-semibold text-sm mb-3">Invite someone</h3>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="flex-1 bg-white/[0.04] border border-border/60 rounded-xl px-3 py-2 text-sm outline-none focus:border-foreground/30"
            />
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as 'member' | 'admin')}
              className="bg-white/[0.04] border border-border/60 rounded-xl px-3 py-2 text-sm outline-none"
            >
              <option value="member">Member</option>
              <option value="admin">Administrator</option>
            </select>
            <Button
              onClick={() => void invite()}
              disabled={busy || seatsUsed >= org.seats || !email}
            >
              <Mail className="w-3.5 h-3.5 mr-1.5" />
              Invite
            </Button>
          </div>
          {seatsUsed >= org.seats && (
            <p className="text-xs text-amber-400 mt-2">
              All seats are taken. Remove a member or ask us to add seats.
            </p>
          )}
          {message && (
            <p className="text-xs text-muted-foreground mt-2">{message}</p>
          )}
        </GlassCard>
      )}

      <GlassCard className="p-6">
        <h3 className="font-semibold text-sm mb-4">Members</h3>
        <div className="space-y-2">
          {members.map((m) => (
            <div
              key={m.id}
              className="flex items-center gap-3 py-2 border-b border-border/40 last:border-0"
            >
              <div className="w-8 h-8 rounded-full bg-muted border border-border flex items-center justify-center shrink-0 text-xs">
                {(m.name ?? '?').slice(0, 1).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-sm truncate">
                  {m.name ?? 'Unnamed'}
                  {m.isYou && (
                    <span className="text-muted-foreground"> · you</span>
                  )}
                </p>
                {m.creditsUsed !== undefined && (
                  <p className="text-xs text-muted-foreground font-mono">
                    {fmt(m.creditsUsed)} credits
                    {m.cap != null && <> / {fmt(m.cap)} allowed</>}
                  </p>
                )}
                {/*
                  Visible par tout le monde, modifiable par les responsables :
                  un membre doit pouvoir comprendre pourquoi il est coupe. Le
                  champ vide signifie « aucun plafond » — distinct de 0, qui
                  coupe l'acces sans retirer le siege.
                */}
                {manager && (
                  <div className="flex items-center gap-1.5 mt-1">
                    <input
                      type="number"
                      min={0}
                      step={100000}
                      defaultValue={m.cap ?? ''}
                      placeholder="no limit"
                      aria-label={`Monthly credit limit for ${m.name ?? 'this member'}`}
                      onBlur={(e) => {
                        const v = e.target.value.trim()
                        const suivant = v === '' ? null : Number(v)
                        if (suivant === (m.cap ?? null)) return
                        void changerPlafond(m.id, suivant)
                      }}
                      className="w-28 bg-transparent border border-white/[0.08] rounded px-1.5 py-0.5 text-xs font-mono"
                    />
                    <span className="text-xs text-muted-foreground">credits / month</span>
                  </div>
                )}
              </div>

              {manager && !m.isYou ? (
                <select
                  value={m.role}
                  onChange={(e) =>
                    void changeRole(m.id, e.target.value as Member['role'])
                  }
                  disabled={busy || (m.role === 'owner' && org.role !== 'owner')}
                  className="bg-white/[0.04] border border-border/60 rounded-lg px-2 py-1 text-xs outline-none"
                >
                  <option value="member">Member</option>
                  <option value="admin">Administrator</option>
                  {org.role === 'owner' && <option value="owner">Owner</option>}
                </select>
              ) : (
                <span className="text-xs text-muted-foreground flex items-center gap-1">
                  {m.role === 'owner' && <ShieldCheck className="w-3 h-3" />}
                  {m.role}
                </span>
              )}

              {manager && !m.isYou && (
                <button
                  onClick={() => void remove(m.id)}
                  disabled={busy}
                  aria-label={`Remove ${m.name ?? 'this member'}`}
                  className="text-muted-foreground hover:text-foreground p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>
      </GlassCard>

      {manager && invites.length > 0 && (
        <GlassCard className="p-6">
          <h3 className="font-semibold text-sm mb-4">Pending invitations</h3>
          <div className="space-y-2">
            {invites.map((i) => (
              <div
                key={i.id}
                className="flex items-center gap-3 py-2 border-b border-border/40 last:border-0"
              >
                <Mail className="w-4 h-4 text-muted-foreground shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm truncate">{i.email}</p>
                  <p className="text-xs text-muted-foreground">
                    {i.role} · expires{' '}
                    {new Date(i.expires_at).toLocaleDateString('en-GB')}
                  </p>
                </div>
                <button
                  onClick={() => void revoke(i.id)}
                  disabled={busy}
                  aria-label={`Revoke the invitation sent to ${i.email}`}
                  className="text-muted-foreground hover:text-foreground p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      <ModelesAutorises manager={manager} />
      {manager && <ClefsFournisseur />}
    </div>
  )
}

/**
 * Modeles que l'equipe autorise — « centralised model access ».
 *
 * Visible par tous les membres, modifiable par les seuls responsables : un
 * membre a le droit de savoir pourquoi un modele ne lui est pas propose,
 * sinon il croit a une panne. L'API refuse de toute facon les autres.
 */
function ModelesAutorises({ manager }: { manager: boolean }) {
  // Meme equipe que celle choisie plus haut : la politique de modeles et
  // les clefs appartiennent a une equipe precise, pas au compte.
  const [equipe] = useEquipeChoisie()
  const [dispo, setDispo] = useState<{ id: string; name: string; provider: string }[]>([])
  const [choisis, setChoisis] = useState<string[] | null>(null)
  const [chargement, setChargement] = useState(true)
  const [envoi, setEnvoi] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    const t = session?.access_token
    if (!t) return
    const res = await fetch(avecEquipe('/api/organizations/models', equipe), {
      headers: { Authorization: `Bearer ${t}` },
    })
    if (res.ok) {
      const c = await res.json()
      setDispo(c.available ?? [])
      setChoisis(c.allowed ?? null)
    }
    setChargement(false)
  }, [equipe])

  useEffect(() => { void charger() }, [charger])

  async function enregistrer(allowed: string[] | null) {
    setEnvoi(true)
    setErreur(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const t = session?.access_token
      if (!t) return
      const res = await fetch(avecEquipe('/api/organizations/models', equipe), {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
        body: JSON.stringify({ allowed }),
      })
      const corps = await res.json().catch(() => null)
      if (!res.ok) { setErreur(corps?.error ?? 'Could not save'); return }
      setChoisis(corps.allowed ?? null)
    } finally {
      setEnvoi(false)
    }
  }

  function basculer(id: string) {
    // Partir de « tout autorise » revient a cocher tout puis decocher celui-ci.
    const base = choisis ?? dispo.map((m) => m.id)
    const suivant = base.includes(id) ? base.filter((x) => x !== id) : [...base, id]
    void enregistrer(suivant.length === dispo.length ? null : suivant)
  }

  if (chargement) return null

  return (
    <GlassCard className="p-6">
      <div className="flex items-start gap-2 mb-4">
        <ShieldCheck className="w-5 h-5 text-foreground/60 mt-0.5" />
        <div>
          <h3 className="font-semibold text-sm">Models your team can use</h3>
          <p className="text-xs text-muted-foreground">
            {choisis === null
              ? 'Every model in your plan is available.'
              : `${choisis.length} of ${dispo.length} models allowed.`}
            {manager ? ' Untick a model to stop your team using it.' : ''}
          </p>
        </div>
      </div>

      {erreur && <p className="text-xs text-red-400 mb-3">{erreur}</p>}

      <div className="grid gap-2 sm:grid-cols-2">
        {dispo.map((m) => {
          const actif = choisis === null || choisis.includes(m.id)
          return (
            <label
              key={m.id}
              className={`flex items-center gap-2.5 rounded-lg border px-3 py-2 ${
                manager ? 'cursor-pointer' : 'opacity-80'
              } ${actif ? 'border-white/[0.12]' : 'border-white/[0.05]'}`}
            >
              <input
                type="checkbox"
                checked={actif}
                disabled={!manager || envoi}
                onChange={() => basculer(m.id)}
                className="accent-current"
              />
              <span className="min-w-0">
                <span className="text-sm block truncate">{m.name}</span>
                <span className="text-xs text-muted-foreground">{m.provider}</span>
              </span>
            </label>
          )
        })}
      </div>

      {manager && choisis !== null && (
        <Button
          variant="ghost"
          size="sm"
          className="mt-3"
          disabled={envoi}
          onClick={() => void enregistrer(null)}
        >
          Allow every model again
        </Button>
      )}
    </GlassCard>
  )
}

/**
 * Clefs fournisseur apportees par l'equipe (BYOK).
 *
 * Reservee aux responsables, y compris a l'affichage : contrairement aux
 * modeles ou au plafond, il n'y a rien ici qu'un membre ait besoin de
 * comprendre, et la liste revele avec quels fournisseurs l'entreprise a un
 * contrat.
 *
 * Le secret entre une fois et ne ressort jamais. L'ecran n'en montre que
 * les quatre derniers caracteres.
 */
function ClefsFournisseur() {
  // Meme equipe que celle choisie plus haut : la politique de modeles et
  // les clefs appartiennent a une equipe precise, pas au compte.
  const [equipe] = useEquipeChoisie()
  const [fournisseurs, setFournisseurs] = useState<string[]>([])
  const [clefs, setClefs] = useState<
    { id: string; provider: string; label: string | null; last4: string }[]
  >([])
  const [choisi, setChoisi] = useState('')
  const [secret, setSecret] = useState('')
  const [label, setLabel] = useState('')
  const [busy, setBusy] = useState(false)
  const [erreur, setErreur] = useState<string | null>(null)

  const charger = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    const t = session?.access_token
    if (!t) return
    const res = await fetch(avecEquipe('/api/organizations/provider-keys', equipe), {
      headers: { Authorization: `Bearer ${t}` },
    })
    if (!res.ok) return
    const c = await res.json()
    setFournisseurs(c.providers ?? [])
    setClefs(c.keys ?? [])
    if (!choisi && c.providers?.length) setChoisi(c.providers[0])
  }, [choisi, equipe])

  useEffect(() => { void charger() }, [charger])

  async function envoyer(method: 'POST' | 'DELETE', corps?: unknown, provider?: string) {
    setBusy(true)
    setErreur(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const t = session?.access_token
      if (!t) return
      const url = avecEquipe(
        method === 'DELETE'
          ? `/api/organizations/provider-keys?provider=${encodeURIComponent(provider ?? '')}`
          : '/api/organizations/provider-keys',
        equipe,
      )
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${t}` },
        ...(corps ? { body: JSON.stringify(corps) } : {}),
      })
      const b = await res.json().catch(() => null)
      if (!res.ok) { setErreur(b?.error ?? 'Could not save'); return }
      setSecret('')
      setLabel('')
      await charger()
    } finally {
      setBusy(false)
    }
  }

  return (
    <GlassCard className="p-6">
      <div className="flex items-start gap-2 mb-4">
        <Key className="w-5 h-5 text-foreground/60 mt-0.5" />
        <div>
          <h3 className="font-semibold text-sm">Use your own provider keys</h3>
          <p className="text-xs text-muted-foreground">
            Calls made with your key are billed by your provider, not by us — they
            do not use your Nexora credits. Keys are encrypted and never shown
            again.
          </p>
        </div>
      </div>

      {erreur && <p className="text-xs text-red-400 mb-3">{erreur}</p>}

      {clefs.length > 0 && (
        <ul className="mb-4 divide-y divide-white/[0.06]">
          {clefs.map(k => (
            <li key={k.id} className="py-2 flex items-center gap-3 text-sm">
              <span className="font-medium w-28">{k.provider}</span>
              <code className="text-xs text-muted-foreground font-mono">••••{k.last4}</code>
              {k.label && <span className="text-xs text-muted-foreground">{k.label}</span>}
              <button
                onClick={() => void envoyer('DELETE', undefined, k.provider)}
                disabled={busy}
                className="ml-auto text-muted-foreground hover:text-foreground"
                aria-label={`Remove the ${k.provider} key`}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={choisi}
          onChange={e => setChoisi(e.target.value)}
          className="bg-transparent border border-white/[0.08] rounded px-2 py-1 text-sm"
        >
          {fournisseurs.map(f => (
            <option key={f} value={f} className="bg-background">{f}</option>
          ))}
        </select>
        <input
          type="password"
          value={secret}
          onChange={e => setSecret(e.target.value)}
          placeholder="Paste the API key"
          autoComplete="off"
          className="flex-1 min-w-48 bg-transparent border border-white/[0.08] rounded px-2 py-1 text-sm font-mono"
        />
        <input
          value={label}
          onChange={e => setLabel(e.target.value)}
          placeholder="Label (optional)"
          className="w-36 bg-transparent border border-white/[0.08] rounded px-2 py-1 text-sm"
        />
        <Button
          size="sm"
          disabled={busy || secret.trim().length < 16}
          onClick={() => void envoyer('POST', { provider: choisi, secret, label })}
        >
          Save key
        </Button>
      </div>
    </GlassCard>
  )
}
