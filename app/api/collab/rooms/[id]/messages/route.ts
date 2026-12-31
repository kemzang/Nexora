import { after, NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyToken } from '@/lib/auth-verify'
import { captureServerError } from '@/lib/sentry'
import { signalerSalon } from '@/lib/signaler-salon'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const ROLES = ['user', 'assistant', 'agent_status']

async function assertMember(roomId: string, userId: string): Promise<boolean> {
  const { data } = await supabase
    .from('room_members')
    .select('id')
    .eq('room_id', roomId)
    .eq('user_id', userId)
    .single()
  return !!data
}

async function resolveUser(req: NextRequest): Promise<string | null> {
  const auth = req.headers.get('Authorization')
  if (auth?.startsWith('Bearer ')) return verifyToken(auth.split(' ')[1])
  return null
}

/**
 * GET /api/collab/rooms/[id]/messages?since=<ISO8601>
 * Retourne les messages depuis un timestamp donné (polling côté extension)
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await resolveUser(req)
    if (!userId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

    const { id: roomId } = await params
    if (!(await assertMember(roomId, userId))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const since = req.nextUrl.searchParams.get('since')
    let query = supabase
      .from('collab_messages')
      .select('id, sender_id, sender_name, role, content, model_id, created_at')
      .eq('room_id', roomId)
      // Sans curseur, on veut les DERNIERS messages : l'ordre croissant
      // rendait les cinquante plus anciens du salon.
      .order('created_at', { ascending: Boolean(since) })
      .limit(50)

    if (since) query = query.gt('created_at', since)

    const { data: messages, error } = await query
    if (error) {
      captureServerError(error, { route: 'collab/messages', method: 'GET', roomId })
      return NextResponse.json({ error: 'Could not load the messages' }, { status: 500 })
    }

    const liste = messages ?? []
    return NextResponse.json({ messages: since ? liste : liste.reverse() })
  } catch (err) {
    captureServerError(err, { route: 'collab/messages', method: 'GET' })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

/**
 * POST /api/collab/rooms/[id]/messages
 * Envoyer un message dans le room
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await resolveUser(req)
    if (!userId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

    const { id: roomId } = await params
    if (!(await assertMember(roomId, userId))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const { content, role, senderName, modelId } = await req.json()
    if (typeof content !== 'string' || !content.trim()) {
      return NextResponse.json({ error: 'Message content required' }, { status: 400 })
    }
    if (role && !ROLES.includes(role)) {
      return NextResponse.json({ error: 'Invalid role' }, { status: 400 })
    }

    const { data: room } = await supabase
      .from('collaboration_rooms')
      .select('is_active')
      .eq('id', roomId)
      .single()
    if (!room?.is_active) {
      return NextResponse.json({ error: 'This session is closed' }, { status: 410 })
    }

    const { data: message, error } = await supabase
      .from('collab_messages')
      .insert({
        room_id: roomId,
        sender_id: userId,
        sender_name: String(senderName ?? '').trim().slice(0, 100) || 'Developer',
        role: role || 'user',
        content: content.trim(),
        model_id: modelId || null,
      })
      .select()
      .single()

    if (error || !message) {
      captureServerError(error, { route: 'collab/messages', method: 'POST', roomId })
      return NextResponse.json({ error: 'Could not send the message' }, { status: 500 })
    }

    after(() => signalerSalon(roomId, 'messages'))
    return NextResponse.json({ message }, { status: 201 })
  } catch (err) {
    captureServerError(err, { route: 'collab/messages', method: 'POST' })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
