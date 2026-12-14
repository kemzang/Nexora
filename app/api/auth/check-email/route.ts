import { NextRequest, NextResponse } from 'next/server'

import { estEmailJetable } from '@/lib/emails-jetables'

export const runtime = 'nodejs'

/**
 * POST /api/auth/check-email — l'adresse peut-elle servir a s'inscrire ?
 *
 * Une courtoisie, pas la barriere : l'inscription se fait directement aupres
 * de Supabase, et qui veut peut sauter cette question. La vraie protection
 * est dans `lib/machineAccounts.ts`, qui n'accorde aucun credit gratuit a une
 * adresse jetable.
 */
export async function POST(req: NextRequest) {
  const { email } = await req.json().catch(() => ({}))
  if (typeof email !== 'string' || email.length > 320 || !email.includes('@')) {
    return NextResponse.json({ error: 'Invalid email' }, { status: 400 })
  }
  return NextResponse.json({ allowed: !(await estEmailJetable(email)) })
}
