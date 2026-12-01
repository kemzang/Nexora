'use client'

import { useCallback, useEffect, useState } from 'react'
import { ScrollText, Loader2, RefreshCw, Download } from 'lucide-react'
import { supabase } from '@/lib/supabase'
import { GlassCard } from '@/components/ui/glass-card'
import { Button } from '@/components/ui/button'
import { useEquipeChoisie, avecEquipe } from '@/hooks/use-equipe-choisie'

/**
 * Journal d'audit de l'equipe.
 *
 * Reservee aux responsables, comme l'API : le journal dit qui a retire qui,
 * et l'ouvrir a tous transformerait un outil de controle en outil de
 * surveillance entre collegues.
 */

type Entree = {
  id: number
  created_at: string
  action: string
  actor_email: string | null
  target: string | null
  metadata: Record<string, unknown> | null
}

/**
 * Verbe technique -> phrase lisible. Une action inconnue retombe sur son
 * propre nom plutot que de disparaitre : un journal qui masque ce qu'il ne
 * sait pas nommer donne une fausse impression de completude.
 */
const LIBELLES: Record<string, string> = {
  'org.created': 'created the team',
  'member.invited': 'invited',
  'member.invite_revoked': 'cancelled an invitation',
  'member.joined': 'joined the team',
  'member.removed': 'removed',
  'member.role_changed': 'changed the role of',
  'key.created': 'created API key',
  'key.revoked': 'revoked API key',
}

function quand(iso: string): string {
  const d = new Date(iso)
  return d.toLocaleString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function detail(e: Entree): string | null {
  const m = e.metadata ?? {}
  if (e.action === 'member.role_changed' && m.from && m.to) {
    return `${String(m.from)} → ${String(m.to)}`
  }
  if (typeof m.name === 'string') return m.name
  if (typeof m.role === 'string') return `as ${m.role}`
  return null
}

export function AuditSection() {
  const [entrees, setEntrees] = useState<Entree[]>([])
  const [loading, setLoading] = useState(true)
  const [refus, setRefus] = useState<string | null>(null)
  // Le journal est celui d'une equipe donnee, pas du compte.
  const [equipe] = useEquipeChoisie()

  const charger = useCallback(async () => {
    setLoading(true)
    setRefus(null)
    try {
      const { data: { session } } = await supabase.auth.getSession()
      const accessToken = session?.access_token
      if (!accessToken) {
        setRefus('Your session has expired — sign in again.')
        return
      }
      const res = await fetch(avecEquipe('/api/organizations/audit?limit=100', equipe), {
        headers: { Authorization: `Bearer ${accessToken}` },
      })
      if (!res.ok) {
        const corps = await res.json().catch(() => null)
        setRefus(
          res.status === 404
            ? 'no-team'
            : res.status === 403
              ? 'Only team owners and admins can read the audit log.'
              : (corps?.error ?? 'Could not load the log.'),
        )
        return
      }
      const corps = await res.json()
      setEntrees(corps.entries ?? [])
    } catch {
      setRefus('Could not load the log.')
    } finally {
      setLoading(false)
    }
  }, [equipe])

  /**
   * Telechargement du journal.
   *
   * Passe par fetch et non par un lien direct : la route exige un en-tete
   * Authorization, qu'un `<a href>` ne peut pas porter.
   */
  const telecharger = useCallback(async () => {
    const { data: { session } } = await supabase.auth.getSession()
    const t = session?.access_token
    if (!t) return
    const res = await fetch(avecEquipe('/api/organizations/audit?format=csv', equipe), {
      headers: { Authorization: `Bearer ${t}` },
    })
    if (!res.ok) { setRefus('Could not export the log.'); return }
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `nexora-audit-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }, [equipe])

  useEffect(() => {
    void charger()
  }, [charger])

  if (loading) {
    return (
      <GlassCard className="p-6">
        <p className="text-sm text-muted-foreground flex items-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Loading the audit log…
        </p>
      </GlassCard>
    )
  }

  if (refus === 'no-team') {
    return (
      <GlassCard className="p-6">
        <div className="flex items-start gap-3">
          <ScrollText className="w-5 h-5 text-foreground/60 mt-0.5 shrink-0" />
          <div>
            <h3 className="font-semibold text-sm mb-1">No team yet</h3>
            <p className="text-sm text-muted-foreground">
              The audit log records who invited, removed or changed the role of
              whom, and when API keys were created or revoked. It comes with the
              Enterprise plan.{' '}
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

  if (refus) {
    return (
      <GlassCard className="p-6">
        <p className="text-sm text-muted-foreground">{refus}</p>
      </GlassCard>
    )
  }

  return (
    <GlassCard className="p-6">
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className="flex items-center gap-2">
          <ScrollText className="w-5 h-5 text-foreground/60" />
          <div>
            <h3 className="font-semibold text-sm">Audit log</h3>
            <p className="text-xs text-muted-foreground">
              Append-only. Entries cannot be edited or deleted, by anyone.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" onClick={() => void telecharger()}>
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void charger()}>
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </Button>
        </div>
      </div>

      {entrees.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing recorded yet. Invitations, removals, role changes and API key
          activity will appear here.
        </p>
      ) : (
        <ul className="divide-y divide-white/[0.06]">
          {entrees.map(e => {
            const d = detail(e)
            return (
              <li key={e.id} className="py-2.5 flex items-baseline gap-3">
                <span className="text-xs text-muted-foreground/70 font-mono shrink-0 w-40">
                  {quand(e.created_at)}
                </span>
                <span className="text-sm text-foreground min-w-0">
                  <span className="font-medium">{e.actor_email ?? 'A deleted account'}</span>{' '}
                  <span className="text-muted-foreground">
                    {LIBELLES[e.action] ?? e.action}
                  </span>
                  {e.target ? <> <span className="font-medium">{e.target}</span></> : null}
                  {d ? <span className="text-muted-foreground"> · {d}</span> : null}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </GlassCard>
  )
}
