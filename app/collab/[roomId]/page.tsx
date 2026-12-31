'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { useParams, useSearchParams, useRouter } from 'next/navigation'
import { useAuth } from '@/hooks/use-auth'
import { supabase } from '@/lib/supabase/client'
import { relireSiVisible } from '@/lib/relecture'
import { EVENEMENT_SALON, sujetDuSalon, type Nouveaute } from '@/lib/signal-salon'
import { Send, Users, Wifi, WifiOff, ExternalLink, Copy, Check, LogIn, MessageCircle } from 'lucide-react'
import { BrandLogo } from '@/components/patterns/brand-logo'

const PRESENCE_TIMEOUT_MS = 30_000
const HEARTBEAT_INTERVAL_MS = 10_000

// ── Types ──────────────────────────────────────────────────────────────────────

interface CollabMessage {
  id: string
  sender_id: string
  sender_name: string
  role: 'user' | 'assistant' | 'agent_status'
  content: string
  model_id: string | null
  created_at: string
}

interface CollabMember {
  user_id: string
  display_name: string
  last_seen_at: string
}

interface Annotation {
  id: string
  message_id: string
  author_id: string
  author_name: string
  content: string
  created_at: string
}

// ── Logo ───────────────────────────────────────────────────────────────────────

function NexoraLogo() {
  return (
    <BrandLogo size={32} className="rounded-xl flex-shrink-0 shadow-none" />
  )
}

// ── Agent activity line (statut discret, pas une vraie bulle de chat) ──────────

function AgentActivityLine({ msg }: { msg: CollabMessage }) {
  const time = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  return (
    <div className="flex justify-center mb-2">
      <span className="text-xs text-muted-foreground bg-muted rounded-full px-3 py-1">
        {msg.content} · {time}
      </span>
    </div>
  )
}

// ── Message bubble ─────────────────────────────────────────────────────────────

function MessageBubble({
  msg, myUserId, annotations, roomActive, onAddAnnotation,
}: {
  msg: CollabMessage
  myUserId: string
  annotations: Annotation[]
  roomActive: boolean
  onAddAnnotation: (content: string) => Promise<void>
}) {
  const isMe = msg.sender_id === myUserId
  const isAI = msg.role === 'assistant'
  const time = new Date(msg.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

  const [expanded, setExpanded] = useState(false)
  const [draft, setDraft] = useState('')
  const [posting, setPosting] = useState(false)

  const handlePost = async () => {
    const content = draft.trim()
    if (!content || posting) return
    setPosting(true)
    try {
      await onAddAnnotation(content)
      setDraft('')
    } finally {
      setPosting(false)
    }
  }

  return (
    <div className={`flex gap-2 ${isMe ? 'flex-row-reverse' : 'flex-row'} mb-3`}>
      <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold flex-shrink-0 mt-1 ${
        isAI ? 'bg-primary text-primary-foreground'
        : isMe ? 'bg-foreground text-background'
        : 'bg-muted text-muted-foreground'
      }`}>
        {isAI ? 'AI' : msg.sender_name[0]?.toUpperCase() ?? '?'}
      </div>
      <div className={`max-w-[75%] flex flex-col gap-0.5 ${isMe ? 'items-end' : 'items-start'}`}>
        <span className="text-xs text-muted-foreground px-1">
          {isMe ? 'Vous' : msg.sender_name} · {time}
        </span>
        <div className={`px-3 py-2 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap break-words ${
          isAI ? 'bg-muted text-foreground border border-border'
          : isMe ? 'bg-foreground text-background rounded-tr-sm'
          : 'bg-card text-foreground border border-border rounded-tl-sm'
        }`}>
          {isAI && (
            <span className="block text-xs font-semibold text-foreground/70 mb-1 uppercase tracking-wider">
              {msg.model_id ?? 'AI'}
            </span>
          )}
          {msg.content}
        </div>

        <button
          onClick={() => setExpanded(v => !v)}
          className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground px-1 mt-0.5 transition-colors"
        >
          <MessageCircle className="w-3 h-3" />
          {annotations.length > 0 ? annotations.length : 'Comment'}
        </button>

        {expanded && (
          <div className="w-full max-w-xs bg-muted border border-border rounded-xl p-2.5 mt-1 space-y-2">
            {annotations.map(a => (
              <div key={a.id} className="text-xs">
                <span className="font-semibold text-foreground/80">{a.author_name}</span>{' '}
                <span className="text-muted-foreground">
                  {new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
                <p className="text-foreground/85 leading-relaxed">{a.content}</p>
              </div>
            ))}
            {annotations.length === 0 && (
              <p className="text-xs text-muted-foreground">No comments yet.</p>
            )}
            {roomActive && (
              <div className="flex gap-1.5 pt-1">
                <input
                  type="text"
                  value={draft}
                  onChange={e => setDraft(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && void handlePost()}
                  placeholder="Add a comment…"
                  className="flex-1 px-2 py-1.5 rounded-lg border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-foreground/20"
                />
                <button
                  onClick={() => void handlePost()}
                  disabled={!draft.trim() || posting}
                  className="px-2 py-1.5 rounded-lg bg-primary text-primary-foreground text-xs disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Send className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main page ──────────────────────────────────────────────────────────────────

export default function CollabRoomPage() {
  const { roomId } = useParams<{ roomId: string }>()
  const searchParams = useSearchParams()
  const router = useRouter()
  // Le jeton n'est lu qu'UNE fois, puis efface de l'URL ci-dessous. Le relire
  // a chaque rendu renverrait une chaine vide apres ce nettoyage.
  const [inviteToken, setInviteToken] = useState(() => searchParams.get('token') ?? '')

  // ── Retire le jeton d'invitation de la barre d'adresse ───────────────────
  //
  // Il y figurait en clair. Un secret dans une URL fuit par des chemins qu'on
  // ne controle pas : historique du navigateur, en-tete Referer vers tout site
  // ouvert depuis cette page, journaux des serveurs et du CDN traverses — et
  // la moindre capture d'ecran.
  //
  // Le jeton est deja capture dans l'etat ci-dessus, donc l'effacer ici ne
  // casse rien. Ce qui reste, `/collab/<id>`, n'est qu'un pointeur : lire un
  // salon exige d'etre authentifie ET d'y etre inscrit, l'identifiant seul
  // n'ouvre rien.
  //
  // `replaceState` plutot que `push` : on ne veut pas laisser dans l'historique
  // une entree qui contiendrait encore le jeton.
  useEffect(() => {
    if (!inviteToken || typeof window === 'undefined') return
    const url = new URL(window.location.href)
    if (!url.searchParams.has('token')) return
    url.searchParams.delete('token')
    window.history.replaceState(null, '', url.pathname + url.search + url.hash)
  }, [inviteToken])

  const { user, token: authToken, loading: authLoading } = useAuth()

  const [joined, setJoined] = useState(false)
  const [checkingMembership, setCheckingMembership] = useState(true)
  const [displayName, setDisplayName] = useState('')
  const [joinError, setJoinError] = useState('')
  const [roomName, setRoomName] = useState('Session Nexora')
  const [roomActive, setRoomActive] = useState(true)
  const [joining, setJoining] = useState(false)

  const [messages, setMessages] = useState<CollabMessage[]>([])
  const [members, setMembers] = useState<CollabMember[]>([])
  const [annotations, setAnnotations] = useState<Annotation[]>([])
  const [connected, setConnected] = useState(false)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const [sendFailed, setSendFailed] = useState(false)
  const [copied, setCopied] = useState(false)

  const bottomRef = useRef<HTMLDivElement>(null)

  // Pré-remplir le displayName depuis le profil Supabase
  useEffect(() => {
    if (user?.firstName) setDisplayName(user.firstName)
    else if (user?.email) setDisplayName(user.email.split('@')[0])
  }, [user])

  // ── Reprise directe pour un membre déjà connu du salon (ex: lien depuis
  // l'historique) — évite de redemander le token d'invitation, et permet de
  // rouvrir un salon fermé (is_active=false) en lecture seule.
  useEffect(() => {
    if (!roomId || !authToken) {
      if (!authLoading && !authToken) setCheckingMembership(false)
      return
    }
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/collab/rooms/${roomId}`, {
          headers: { Authorization: `Bearer ${authToken}` },
        })
        if (!cancelled && res.ok) {
          const data = await res.json()
          setRoomName(data.room.name)
          setRoomActive(data.room.is_active)
          // Membre revenu sans lien : il doit pouvoir inviter quand meme.
          if (data.room.invite_token) setInviteToken(data.room.invite_token)
          setJoined(true)
        }
      } finally {
        if (!cancelled) setCheckingMembership(false)
      }
    })()
    return () => { cancelled = true }
  }, [roomId, authToken, authLoading])

  // ── Présence : snapshot des membres actifs (last_seen_at < 30s) ──
  const refreshMembers = useCallback(async () => {
    if (!roomId) return
    const cutoff = new Date(Date.now() - PRESENCE_TIMEOUT_MS).toISOString()
    const { data } = await (supabase.from('room_members') as any)
      .select('user_id, display_name, last_seen_at')
      .eq('room_id', roomId)
      .gte('last_seen_at', cutoff)
    if (data) setMembers(data as CollabMember[])
  }, [roomId])

  /** Les derniers messages, ou seulement ceux d'apres le dernier affiche. */
  const dernierMessage = useRef<string | null>(null)
  const refreshMessages = useCallback(async () => {
    if (!roomId) return
    let requete = (supabase.from('collab_messages') as any)
      .select('id, sender_id, sender_name, role, content, model_id, created_at')
      .eq('room_id', roomId)
      .order('created_at', { ascending: false })
      .limit(200)
    // Cinq secondes de recouvrement : deux messages envoyes ensemble peuvent
    // etre enregistres dans le desordre. Les doublons sont ecartes.
    if (dernierMessage.current) {
      requete = requete.gte(
        'created_at',
        new Date(Date.parse(dernierMessage.current) - 5_000).toISOString(),
      )
    }
    const { data } = await requete
    const recus = ((data ?? []) as CollabMessage[]).reverse()
    if (recus.length === 0) return
    dernierMessage.current = recus[recus.length - 1].created_at
    setMessages(prev => {
      const connus = new Set(prev.map(m => m.id))
      const neufs = recus.filter(m => !connus.has(m.id))
      if (neufs.length === 0) return prev
      return [...prev, ...neufs].sort(
        (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
      )
    })
  }, [roomId])

  const refreshAnnotations = useCallback(async () => {
    if (!roomId || !authToken) return
    const res = await fetch(`/api/collab/rooms/${roomId}/annotations`, {
      headers: { Authorization: `Bearer ${authToken}` },
    }).catch(() => null)
    const data = await res?.json().catch(() => null)
    if (data?.annotations) setAnnotations(data.annotations as Annotation[])
  }, [roomId, authToken])

  // ── Temps réel : le serveur signale qu'il y a du nouveau, la page relit.
  // Ni abonnement aux changements de la base, ni sondage serré : voir
  // lib/signal-salon.ts. La relecture periodique rattrape un signal perdu.
  useEffect(() => {
    if (!joined || !roomId) return
    const toutRelire = () =>
      Promise.all([refreshMessages(), refreshMembers(), refreshAnnotations()])
    void toutRelire()

    const lectures: Record<Nouveaute, () => Promise<void>> = {
      messages: refreshMessages,
      membres: refreshMembers,
      commentaires: refreshAnnotations,
    }
    // N'importe qui connaissant le salon peut envoyer un signal : au plus une
    // relecture par demi-seconde et par sorte.
    const attentes = new Map<Nouveaute, ReturnType<typeof setTimeout>>()
    const aRelire = new Set<Nouveaute>()
    const channel = supabase
      .channel(sujetDuSalon(roomId))
      .on('broadcast', { event: EVENEMENT_SALON }, ({ payload }) => {
        const quoi = payload?.quoi as Nouveaute
        if (!Object.hasOwn(lectures, quoi)) return
        if (attentes.has(quoi)) {
          aRelire.add(quoi)
          return
        }
        const lire = () => {
          void lectures[quoi]()
          attentes.set(
            quoi,
            setTimeout(() => {
              attentes.delete(quoi)
              if (aRelire.delete(quoi)) lire()
            }, 500),
          )
        }
        lire()
      })
      .subscribe((status: string) => {
        setConnected(status === 'SUBSCRIBED')
        // Ce qui est arrive pendant la connexion, ou une coupure.
        if (status === 'SUBSCRIBED') void refreshMessages()
      })

    const arreter = relireSiVisible(toutRelire, 15_000)
    return () => {
      arreter()
      attentes.forEach(t => clearTimeout(t))
      void supabase.removeChannel(channel)
    }
  }, [joined, roomId, refreshMessages, refreshMembers, refreshAnnotations])

  // ── Heartbeat : signale qu'on est toujours actif (comme le fait déjà
  // l'extension VS Code côté client desktop) — sans ça, un participant qui
  // rejoint depuis le web disparaissait de la liste "en ligne" au bout de 30s.
  // Inutile (et trompeur) sur un salon fermé consulté en lecture seule.
  useEffect(() => {
    if (!joined || !roomId || !authToken || !roomActive) return

    const beat = () => {
      fetch(`/api/collab/rooms/${roomId}/heartbeat`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => {})
    }
    beat()
    const t = setInterval(beat, HEARTBEAT_INTERVAL_MS)
    return () => clearInterval(t)
  }, [joined, roomId, authToken, roomActive])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // ── Join ──
  const handleJoin = async () => {
    if (!displayName.trim() || !authToken) return
    setJoining(true)
    setJoinError('')
    try {
      const res = await fetch(`/api/collab/rooms/${roomId}/join`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ inviteToken, displayName: displayName.trim() }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Could not join')
      setRoomName(data.room.name)
      setJoined(true)
    } catch (e: unknown) {
      setJoinError(e instanceof Error ? e.message : 'Unknown error')
    } finally {
      setJoining(false)
    }
  }

  // ── Send ──
  const handleSend = async () => {
    if (!input.trim() || sending || !authToken) return
    const content = input.trim()
    setInput('')
    setSending(true)
    try {
      const res = await fetch(`/api/collab/rooms/${roomId}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ content, role: 'user', senderName: displayName }),
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      setSendFailed(false)
    } catch {
      setInput(content)
      setSendFailed(true)
    } finally {
      setSending(false)
    }
  }

  const handleAddAnnotation = async (messageId: string, content: string) => {
    if (!authToken) return
    const res = await fetch(`/api/collab/rooms/${roomId}/annotations`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ messageId, content, authorName: displayName }),
    })
    const data = await res.json().catch(() => null)
    if (res.ok && data?.annotation) {
      setAnnotations(prev => (prev.some(a => a.id === data.annotation.id) ? prev : [...prev, data.annotation]))
    }
  }

  const copyLink = () => {
    // Pas l'adresse affichee : le jeton en a ete retire, le lien serait mort.
    const url = new URL(`/collab/${roomId}`, window.location.origin)
    if (inviteToken) url.searchParams.set('token', inviteToken)
    navigator.clipboard.writeText(url.toString()).then(() => {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    })
  }

  // ── Loading auth ──
  if (authLoading) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="relative w-6 h-6 rounded-full border-2 border-foreground/30 border-t-transparent animate-spin" />
      </div>
    )
  }

  // ── Not logged in ──
  if (!user) {
    const returnUrl = encodeURIComponent(`/collab/${roomId}?token=${inviteToken}`)
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="relative glass rounded-2xl p-8 w-full max-w-md text-center">
          <NexoraLogo />
          <h1 className="font-bold text-foreground text-lg mt-4 mb-2">Sign in required</h1>
          <p className="text-muted-foreground text-sm mb-6">
            You need a Nexora account to join this collaboration session.
          </p>
          <button
            onClick={() => router.push(`/auth/login?return=${returnUrl}`)}
            className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition flex items-center justify-center gap-2"
          >
            <LogIn className="w-4 h-4" />
            Sign in
          </button>
          <p className="text-xs text-muted-foreground mt-4">
            No account yet?{' '}
            <a href={`/auth/register?return=${returnUrl}`} className="text-foreground/80 hover:underline">
              Create an account
            </a>
          </p>
        </div>
      </div>
    )
  }

  // ── Vérification d'appartenance en cours ──
  if (checkingMembership) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="relative w-6 h-6 rounded-full border-2 border-foreground/30 border-t-transparent animate-spin" />
      </div>
    )
  }

  // ── Join screen ──
  if (!joined) {
    return (
      <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4">
        <div className="absolute inset-0 bg-brand-radial pointer-events-none" />
        <div className="relative glass rounded-2xl p-8 w-full max-w-md">
          <div className="flex items-center gap-3 mb-6">
            <NexoraLogo />
            <div>
              <h1 className="font-bold text-foreground text-lg">Nexora Collaboration</h1>
              <p className="text-muted-foreground text-sm">Shared session, in real time</p>
            </div>
          </div>

          {inviteToken ? (
            <>
              <p className="text-sm text-muted-foreground mb-5">
                You were invited to a shared session. Confirm your name to continue.
              </p>
              <div className="space-y-3">
                <input
                  type="text"
                  placeholder="Your name or nickname"
                  value={displayName}
                  onChange={e => setDisplayName(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && void handleJoin()}
                  className="w-full px-4 py-3 rounded-xl border border-border bg-background text-foreground text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-foreground/30"
                  autoFocus
                />
                {joinError && <p className="text-red-400 text-sm px-1">{joinError}</p>}
                <button
                  onClick={() => void handleJoin()}
                  disabled={!displayName.trim() || joining}
                  className="w-full py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-sm hover:opacity-90 transition disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {joining ? 'Joining…' : 'Join the session'}
                </button>
              </div>
              <div className="mt-6 pt-5 border-t border-border text-center">
                <p className="text-xs text-muted-foreground mb-2">Prefer to use VS Code?</p>
                <a
                  href={`vscode://nexoracoding.nexora-ai/collab?room=${roomId}&token=${inviteToken}`}
                  className="inline-flex items-center gap-1.5 text-xs text-foreground/80 hover:text-foreground font-medium"
                >
                  <ExternalLink className="w-3 h-3" />
                  Open in VS Code with Nexora
                </a>
              </div>
            </>
          ) : (
            <p className="text-muted-foreground text-sm text-center py-4">This invite link is invalid or has expired.</p>
          )}
        </div>
      </div>
    )
  }

  // ── Session screen ──
  const vscodeLink = `vscode://nexoracoding.nexora-ai/collab?room=${roomId}&token=${inviteToken}`

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="bg-background/80 backdrop-blur-xl border-b border-border px-4 py-3 flex items-center gap-3 sticky top-0 z-10">
        <NexoraLogo />
        <div className="flex-1 min-w-0">
          <h1 className="font-semibold text-foreground text-sm truncate">{roomName}</h1>
          <div className="flex items-center gap-1.5 mt-0.5">
            {roomActive ? (
              <>
                {connected
                  ? <Wifi className="w-3 h-3 text-emerald-500" />
                  : <WifiOff className="w-3 h-3 text-muted-foreground/60 animate-pulse" />}
                <span className={`text-xs ${connected ? 'text-emerald-500' : 'text-muted-foreground'}`}>
                  {connected ? 'Connected' : 'Reconnecting…'}
                </span>
              </>
            ) : (
              <span className="text-xs text-muted-foreground">Session closed · read only</span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-1.5 text-muted-foreground">
          <Users className="w-4 h-4" />
          <span className="text-xs font-medium">{members.length}</span>
        </div>
        <button
          onClick={copyLink}
          title="Copy the invite link"
          className="p-2 rounded-lg hover:bg-muted text-muted-foreground hover:text-foreground transition"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4" />}
        </button>
      </header>

      <div className="flex flex-1 overflow-hidden max-h-[calc(100vh-60px)]">
        {/* Members sidebar */}
        <aside className="hidden md:flex flex-col w-44 border-r border-border bg-card overflow-y-auto">
          <div className="px-3 py-2.5 border-b border-border/60">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Online</p>
          </div>
          {members.map(m => (
            <div key={m.user_id} className="flex items-center gap-2 px-3 py-2">
              <div className={`w-2 h-2 rounded-full flex-shrink-0 ${m.user_id === user.id ? 'bg-foreground' : 'bg-emerald-400'}`} />
              <span className="text-xs text-foreground/80 truncate">
                {m.display_name}{m.user_id === user.id ? ' (you)' : ''}
              </span>
            </div>
          ))}
          {members.length === 0 && (
            <p className="text-xs text-muted-foreground px-3 py-3">Nobody online</p>
          )}
          <div className="mt-auto border-t border-border p-3">
            <a href={vscodeLink} className="flex items-center gap-1.5 text-xs text-foreground/80 hover:text-foreground font-medium">
              <ExternalLink className="w-3 h-3" />
              Open in VS Code
            </a>
          </div>
        </aside>

        {/* Chat */}
        <main className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-4 py-4">
            {messages.length === 0 && (
              <div className="flex items-center justify-center h-full">
                <div className="text-center">
                  <BrandLogo size={48} className="rounded-2xl mx-auto mb-3 opacity-30 shadow-none" />
                  <p className="text-muted-foreground text-sm">No messages yet.</p>
                  <p className="text-muted-foreground/60 text-xs mt-1">Messages from the VS Code session will appear here.</p>
                </div>
              </div>
            )}
            {messages.map(msg => (
              msg.role === 'agent_status'
                ? <AgentActivityLine key={msg.id} msg={msg} />
                : (
                  <MessageBubble
                    key={msg.id}
                    msg={msg}
                    myUserId={user.id}
                    roomActive={roomActive}
                    annotations={annotations.filter(a => a.message_id === msg.id)}
                    onAddAnnotation={(content) => handleAddAnnotation(msg.id, content)}
                  />
                )
            ))}
            <div ref={bottomRef} />
          </div>

          {roomActive ? (
            <div className="border-t border-border bg-card px-4 py-3">
              <div className="flex gap-2 items-end">
                <textarea
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void handleSend() }
                  }}
                  placeholder="Message… (Enter to send)"
                  rows={1}
                  className="flex-1 resize-none px-4 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-foreground/30 max-h-32 leading-relaxed"
                />
                <button
                  onClick={() => void handleSend()}
                  disabled={!input.trim() || sending}
                  className="p-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 transition disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground mt-1.5 px-1">
                {sendFailed ? 'Message not sent. Try again.' : 'Messages and agent activity from VS Code appear here live'}
              </p>
            </div>
          ) : (
            <div className="border-t border-border bg-muted px-4 py-3 text-center">
              <p className="text-xs text-muted-foreground">
                This session is closed. You can still read it.
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}
