import { NextRequest, NextResponse } from 'next/server'

import { verifyToken } from '@/lib/auth-verify'
import { linkAccountToMachine } from '@/lib/machineAccounts'
import { captureServerError } from '@/lib/sentry'

export const runtime = 'nodejs'

/**
 * POST /api/auth/link-machine — rattache le compte a l'ordinateur qui l'utilise.
 *
 * `exchange-code` le fait deja a la connexion, mais une clef COLLEE dans
 * l'editeur (c'est la seule voie sous IntelliJ) n'y passait jamais.
 */
export async function POST(req: NextRequest) {
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  const userId = token ? await verifyToken(token) : null
  if (!userId) return NextResponse.json({ error: 'Not signed in' }, { status: 401 })

  const { machineId } = await req.json().catch(() => ({}))
  try {
    await linkAccountToMachine(userId, machineId)
    return NextResponse.json({ success: true })
  } catch (err) {
    captureServerError(err, { route: 'auth/link-machine', userId })
    return NextResponse.json({ error: 'Something went wrong on our side' }, { status: 500 })
  }
}
