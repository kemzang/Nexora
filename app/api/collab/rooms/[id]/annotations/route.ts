import { after, NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyToken } from '@/lib/auth-verify'
import { captureServerError } from '@/lib/sentry'
import { signalerSalon } from '@/lib/signaler-salon'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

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
 * GET /api/collab/rooms/[id]/annotations
 * Toutes les annotations du salon (le client les regroupe par message_id) —
 * même pattern qu'un chargement complet des messages, pas de pagination par
 * message pour rester simple côté client.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: roomId } = await params
  try {
    const userId = await resolveUser(req)
    if (!userId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    if (!(await assertMember(roomId, userId))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const { data: annotations, error } = await supabase
      .from('collab_annotations')
      .select('id, message_id, author_id, author_name, content, created_at')
      .eq('room_id', roomId)
      .order('created_at', { ascending: true })

    if (error) {
      captureServerError(error, { route: 'collab/annotations/GET', roomId })
      return NextResponse.json({ error: 'Could not load the comments' }, { status: 500 })
    }

    return NextResponse.json({ annotations: annotations ?? [] })
  } catch (err) {
    captureServerError(err, { route: 'collab/annotations/GET', roomId })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

/**
 * POST /api/collab/rooms/[id]/annotations
 * Ajoute un commentaire sur un message précis du salon.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: roomId } = await params
  try {
    const userId = await resolveUser(req)
    if (!userId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    if (!(await assertMember(roomId, userId))) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const { messageId, content, authorName } = await req.json()
    if (!messageId || !content?.trim()) {
      return NextResponse.json({ error: 'messageId and content required' }, { status: 400 })
    }

    const { data: message } = await supabase
      .from('collab_messages')
      .select('id')
      .eq('id', messageId)
      .eq('room_id', roomId)
      .single()
    if (!message) {
      return NextResponse.json({ error: 'Message not found in this session' }, { status: 404 })
    }

    const { data: annotation, error } = await supabase
      .from('collab_annotations')
      .insert({
        message_id: messageId,
        room_id: roomId,
        author_id: userId,
        author_name: authorName?.trim() || 'Developer',
        content: content.trim(),
      })
      .select()
      .single()

    if (error || !annotation) {
      captureServerError(error, { route: 'collab/annotations/POST', roomId })
      return NextResponse.json({ error: 'Could not add the comment' }, { status: 500 })
    }

    after(() => signalerSalon(roomId, 'commentaires'))
    return NextResponse.json({ annotation }, { status: 201 })
  } catch (err) {
    captureServerError(err, { route: 'collab/annotations/POST', roomId })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
