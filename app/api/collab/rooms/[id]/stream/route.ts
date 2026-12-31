import { NextRequest } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { delaiDeLecture } from '@/lib/signal-salon'

// Edge runtime : pas de timeout Node.js, compatible streaming long
export const runtime = 'edge'

// Vercel Hobby → 25s max ; Pro → 90s. On ferme à 20s et le client reconnecte.
const SSE_MAX_MS = 20_000
const PRESENCE_INTERVAL_MS = 10_000
const PRESENCE_TIMEOUT_S = 30

// ── Rate limiting (in-memory, par edge instance, fenêtre glissante 60s) ──────

const rateMap = new Map<string, { count: number; resetAt: number }>()
const RATE_LIMIT = 10
const RATE_WINDOW_MS = 60_000

function isRateLimited(userId: string): boolean {
  const now = Date.now()
  const entry = rateMap.get(userId) ?? { count: 0, resetAt: now + RATE_WINDOW_MS }
  if (now > entry.resetAt) {
    entry.count = 0
    entry.resetAt = now + RATE_WINDOW_MS
  }
  entry.count++
  rateMap.set(userId, entry)
  return entry.count > RATE_LIMIT
}

// ── Auth edge-compatible ───────────────────────────────────────────────────────

async function sha256hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('')
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function verifyTokenEdge(token: string, supabase: any): Promise<string | null> {
  if (token.startsWith('nxr_')) {
    const hash = await sha256hex(token)
    const { data } = await supabase
      .from('api_keys')
      .select('user_id, expires_at, is_active')
      .eq('key_hash', hash)
      .eq('is_active', true)
      .single()
    const row = data as { user_id: string; expires_at: string | null; is_active: boolean } | null
    if (!row) return null
    if (row.expires_at && new Date(row.expires_at) < new Date()) return null
    return row.user_id
  }
  const { data: { user } } = await supabase.auth.getUser(token)
  return (user as { id: string } | null)?.id ?? null
}

// ── SSE helpers ───────────────────────────────────────────────────────────────

function sseChunk(event: string, data: unknown): Uint8Array {
  return new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

function sseComment(text: string): Uint8Array {
  return new TextEncoder().encode(`: ${text}\n\n`)
}

// ── Route principale ──────────────────────────────────────────────────────────

/**
 * GET /api/collab/rooms/[id]/stream?since=<ISO8601>
 *
 * Flux SSE qui pousse les nouveaux messages en temps quasi-réel.
 * La connexion se ferme après SSE_MAX_MS et envoie `event: reconnect`
 * avec le curseur `since` mis à jour pour que le client reconnecte
 * sans perdre de messages.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader?.startsWith('Bearer ')) {
    return new Response('Not signed in', { status: 401 })
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  )

  const userId = await verifyTokenEdge(authHeader.slice(7), supabase)
  if (!userId) return new Response('Invalid token', { status: 401 })

  if (isRateLimited(userId)) {
    return new Response('Too many connections, try again in 60s', { status: 429 })
  }

  const { id: roomId } = await params

  // Vérifier que le room existe et est actif
  const { data: room } = await supabase
    .from('collaboration_rooms')
    .select('id, is_active')
    .eq('id', roomId)
    .single()

  if (!room) {
    return new Response(JSON.stringify({ error: 'room_not_found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json' },
    })
  }

  if (!room.is_active) {
    const errChunk = new TextEncoder().encode(
      `event: error\ndata: ${JSON.stringify({ code: 'room_inactive' })}\n\n`,
    )
    return new Response(
      new ReadableStream({ start(c) { c.enqueue(errChunk); c.close() } }),
      { headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } },
    )
  }

  // Vérifier que l'user est membre du room
  const { data: member } = await supabase
    .from('room_members')
    .select('id')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .single()

  if (!member) return new Response('Access denied', { status: 403 })

  let since =
    req.nextUrl.searchParams.get('since') ??
    new Date(Date.now() - 5_000).toISOString()

  // ── Flux SSE ──────────────────────────────────────────────────────────────
  const stream = new ReadableStream({
    async start(controller) {
      let closed = false

      const enqueue = (chunk: Uint8Array) => {
        if (!closed) controller.enqueue(chunk)
      }

      enqueue(sseComment('stream connected'))
      enqueue(new TextEncoder().encode('retry: 3000\n\n'))

      const poll = async () => {
        if (closed) return
        try {
          const { data: messages } = await supabase
            .from('collab_messages')
            .select('id, sender_id, sender_name, role, content, model_id, created_at')
            .eq('room_id', roomId)
            .gt('created_at', since)
            .order('created_at', { ascending: true })
            .limit(20)

          if (messages?.length) {
            since = messages[messages.length - 1].created_at
            enqueue(sseChunk('messages', messages))
          }
        } catch {
          // Erreur Supabase transitoire — on continue
        }
      }

      const presencePoll = async () => {
        if (closed) return
        try {
          const cutoff = new Date(Date.now() - PRESENCE_TIMEOUT_S * 1000).toISOString()
          const { data: members } = await supabase
            .from('room_members')
            .select('user_id, display_name, last_seen_at')
            .eq('room_id', roomId)
            .gte('last_seen_at', cutoff)
          enqueue(sseChunk('presence', members ?? []))
        } catch {
          // Erreur transitoire — on ignore
        }
      }

      // Une lecture n'est programmee qu'apres la precedente : sur une base
      // lente, un rythme fixe empilait les requetes et l'aggravait.
      let prochaine: ReturnType<typeof setTimeout> | undefined
      const programmer = () => {
        if (closed) return
        prochaine = setTimeout(async () => {
          await poll()
          programmer()
        }, delaiDeLecture(since))
      }
      void poll().then(programmer)
      void presencePoll()
      const presenceInterval = setInterval(() => void presencePoll(), PRESENCE_INTERVAL_MS)

      const maxTimer = setTimeout(() => {
        clearTimeout(prochaine)
        clearInterval(presenceInterval)
        // AVANT `closed` : enqueue n'ecrit plus rien ensuite, et le curseur
        // de reprise n'arrivait donc jamais au client.
        enqueue(sseChunk('reconnect', { since }))
        closed = true
        try { controller.close() } catch { /* déjà fermé */ }
      }, SSE_MAX_MS)

      req.signal.addEventListener('abort', () => {
        closed = true
        clearTimeout(prochaine)
        clearInterval(presenceInterval)
        clearTimeout(maxTimer)
        try { controller.close() } catch { /* déjà fermé */ }
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  })
}
