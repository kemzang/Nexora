import { after, NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { verifyToken } from '@/lib/auth-verify'
import { captureServerError } from '@/lib/sentry'
import { signalerSalon } from '@/lib/signaler-salon'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

/** POST /api/collab/rooms/[id]/join — Rejoindre un room avec le token d'invitation */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    }
    const userId = await verifyToken(authHeader.split(' ')[1])
    if (!userId) return NextResponse.json({ error: 'Invalid token' }, { status: 401 })

    const { id: roomId } = await params
    const { inviteToken, displayName } = await req.json().catch(() => ({}))

    if (!inviteToken) {
      return NextResponse.json({ error: 'Invite token required' }, { status: 400 })
    }

    const { data: room, error: roomError } = await supabase
      .from('collaboration_rooms')
      .select('*')
      .eq('id', roomId)
      .eq('invite_token', inviteToken)
      .eq('is_active', true)
      .single()

    if (roomError || !room) {
      return NextResponse.json({ error: 'This session is closed, or the link is invalid' }, { status: 404 })
    }

    // Un membre qui REVIENT n'occupe pas une place de plus : sans cela, un
    // salon complet refusait ses propres participants, proprietaire compris.
    const { data: dejaMembre } = await supabase
      .from('room_members')
      .select('id')
      .eq('room_id', roomId)
      .eq('user_id', userId)
      .maybeSingle()

    const { count } = await supabase
      .from('room_members')
      .select('*', { count: 'exact', head: true })
      .eq('room_id', roomId)

    if (!dejaMembre && (count ?? 0) >= room.max_members) {
      return NextResponse.json(
        { error: `This session is full (${room.max_members} people on the owner's plan). The owner needs a higher plan to invite more.`, code: 'ROOM_FULL' },
        { status: 403 }
      )
    }

    const { error: joinError } = await supabase.from('room_members').upsert(
      {
        room_id: roomId,
        user_id: userId,
        display_name: String(displayName ?? '').trim().slice(0, 100) || 'Developer',
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'room_id,user_id' }
    )
    // Sans ce controle on annoncait « joined » a quelqu'un qui ne l'etait pas.
    if (joinError) {
      captureServerError(joinError, { route: 'collab/join', roomId })
      return NextResponse.json({ error: 'Could not join the session' }, { status: 500 })
    }

    after(() => signalerSalon(roomId, 'membres'))

    const { data: members } = await supabase
      .from('room_members')
      .select('user_id, display_name, joined_at, last_seen_at')
      .eq('room_id', roomId)

    return NextResponse.json({ room, members: members ?? [], joined: true, userId })
  } catch (err) {
    captureServerError(err, { route: 'collab/join' })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
