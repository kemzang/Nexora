import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { verifyToken } from '@/lib/auth-verify'
import { PLANS, type PlanId } from '@/lib/models'
import { captureServerError } from '@/lib/sentry'
import { appUrlFromRequest } from '@/lib/appUrl'
import { getUserPlan } from '@/lib/quota'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// zod etait une dependance jamais utilisee : cette route validait `name`/
// `displayName` a la main (juste un `?.trim()`), donc un payload malforme
// (ex. name: 123 au lieu d'une string) faisait planter `.trim()` avec une
// TypeError rattrapee par le catch generique — 500 au lieu d'un 400 clair.
const createRoomSchema = z.object({
  name: z.string().trim().max(100).optional(),
  displayName: z.string().trim().max(100).optional(),
})

/** Plan actif de l'utilisateur (défaut: free). Détermine la limite de collaborateurs. */
/*
 * Le plan se lit dans `lib/quota.ts`, et nulle part ailleurs.
 *
 * Quatre copies de cette fonction coexistaient, chacune ecrite un peu
 * differemment, et toutes ne verifiaient pas `current_period_end` : un
 * abonnement termine mais pas encore bascule restait servi comme payant.
 * On corrige une copie, les autres restent fausses — c'est pour cela
 * qu'il n'y en a plus qu'une.
 */

/** POST /api/collab/rooms — Créer un room de collaboration */
export async function POST(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    }
    const userId = await verifyToken(authHeader.split(' ')[1])
    if (!userId) return NextResponse.json({ error: 'Invalid token' }, { status: 401 })

    const body = await req.json().catch(() => ({}))
    const parsed = createRoomSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid request', details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      )
    }
    const { name, displayName } = parsed.data

    const inviteToken = Array.from(crypto.getRandomValues(new Uint8Array(24)))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')

    // Limite de collaborateurs selon le plan du propriétaire.
    const plan = await getUserPlan(userId)
    const maxMembers = PLANS[plan].maxCollaborators

    // La collaboration est une fonctionnalité payante : le plan Free (ou tout
    // plan ne permettant qu'une seule personne) ne peut pas créer de session.
    if (maxMembers < 2) {
      return NextResponse.json(
        {
          error: 'Shared sessions need a paid plan. Upgrade to invite your colleagues.',
          code: 'UPGRADE_REQUIRED',
        },
        { status: 403 }
      )
    }

    const { data: room, error } = await supabase
      .from('collaboration_rooms')
      .insert({
        owner_id: userId,
        name: name?.trim() || 'Shared session',
        invite_token: inviteToken,
        max_members: maxMembers,
      })
      .select()
      .single()

    if (error || !room) {
      return NextResponse.json({ error: 'Could not create the session' }, { status: 500 })
    }

    // L'owner rejoint automatiquement son room
    const { error: memberError } = await supabase.from('room_members').insert({
      room_id: room.id,
      user_id: userId,
      display_name: displayName?.trim() || 'Owner',
    })
    // Un salon dont le proprietaire n'est pas membre lui refuserait tout.
    if (memberError) {
      captureServerError(memberError, { route: 'collab/rooms', method: 'POST' })
      await supabase.from('collaboration_rooms').delete().eq('id', room.id)
      return NextResponse.json({ error: 'Could not create the session' }, { status: 500 })
    }

    const baseUrl = appUrlFromRequest(req)
    const inviteLink = `vscode://nexoracoding.nexora-ai/collab?room=${room.id}&token=${inviteToken}`
    const webLink = `${baseUrl}/collab/${room.id}?token=${inviteToken}`

    return NextResponse.json({ room, inviteLink, webLink }, { status: 201 })
  } catch (err) {
    console.error('[collab/rooms] POST error:', err)
    captureServerError(err, { route: 'collab/rooms', method: 'POST' })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

/** GET /api/collab/rooms — Lister les rooms de l'utilisateur */
export async function GET(req: NextRequest) {
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader?.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Not signed in' }, { status: 401 })
    }
    const userId = await verifyToken(authHeader.split(' ')[1])
    if (!userId) return NextResponse.json({ error: 'Invalid token' }, { status: 401 })

    const { data: ownedRooms } = await supabase
      .from('collaboration_rooms')
      .select('*')
      .eq('owner_id', userId)
      .eq('is_active', true)
      .order('created_at', { ascending: false })
      .limit(10)

    return NextResponse.json({ owned: ownedRooms ?? [] })
  } catch (err) {
    console.error('[collab/rooms] GET error:', err)
    captureServerError(err, { route: 'collab/rooms', method: 'GET' })
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}
