import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyToken } from '@/lib/auth-verify'
import { captureServerError } from '@/lib/sentry'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!,
)

/**
 * GET /api/collab/rooms/[id]
 * Infos d'un salon pour un membre existant — permet de rouvrir une session
 * (notamment fermée, is_active=false) sans repasser par le lien d'invitation,
 * par exemple depuis un résultat de recherche dans l'historique.
 */
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: roomId } = await params
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    }
    const userId = await verifyToken(authHeader.slice(7))
    if (!userId) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 })
    }

    const { data: membership } = await supabase
      .from('room_members')
      .select('id')
      .eq('room_id', roomId)
      .eq('user_id', userId)
      .single()

    if (!membership) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 })
    }

    const { data: room, error } = await supabase
      .from('collaboration_rooms')
      .select('id, name, is_active, created_at, invite_token')
      .eq('id', roomId)
      .single()

    if (error || !room) {
      return NextResponse.json({ error: 'Session not found' }, { status: 404 })
    }

    return NextResponse.json({ room })
  } catch (err) {
    captureServerError(err, { route: 'collab/rooms/[id]', roomId })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

/**
 * DELETE /api/collab/rooms/[id]
 * Ferme le salon pour tout le monde (proprietaire seulement). L'historique
 * reste lisible par ses membres ; le lien d'invitation ne marche plus.
 */
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id: roomId } = await params
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    }
    const userId = await verifyToken(authHeader.slice(7))
    if (!userId) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 })
    }

    const { data: room, error } = await supabase
      .from('collaboration_rooms')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', roomId)
      .eq('owner_id', userId)
      .select('id')
      .maybeSingle()

    if (error) {
      captureServerError(error, { route: 'collab/rooms/[id]/DELETE', roomId })
      return NextResponse.json({ error: 'Could not close the session' }, { status: 500 })
    }
    if (!room) {
      return NextResponse.json({ error: 'Only the owner can close this session' }, { status: 403 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    captureServerError(err, { route: 'collab/rooms/[id]/DELETE', roomId })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
