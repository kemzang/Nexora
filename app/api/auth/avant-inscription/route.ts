import { NextRequest, NextResponse } from 'next/server'
import { estEmailJetable } from '@/lib/emails-jetables'
import { signatureValide } from '@/lib/webhook-supabase'

export const runtime = 'nodejs'

/**
 * Crochet « Before User Created » de Supabase : appele par Supabase avant
 * chaque creation de compte, quel que soit le chemin (formulaire, script qui
 * parle directement a Supabase, Google, GitHub).
 *
 * Le controle du formulaire d'inscription ne tournait que dans le
 * navigateur : un script qui appelait Supabase directement passait a cote.
 *
 * Au moindre doute on laisse passer, comme partout ailleurs : un vrai client
 * refuse coute plus cher qu'un abus de plus, et les credits gratuits restent
 * de toute facon refuses aux adresses jetables (lib/machineAccounts.ts).
 */
export async function POST(req: NextRequest) {
  const corps = await req.text()
  const secret = process.env.SUPABASE_AUTH_HOOK_SECRET
  if (
    !secret ||
    !signatureValide(
      secret,
      {
        id: req.headers.get('webhook-id'),
        horodatage: req.headers.get('webhook-timestamp'),
        signature: req.headers.get('webhook-signature'),
      },
      corps,
    )
  ) {
    return NextResponse.json({ error: { http_code: 401, message: 'Unauthorized' } }, { status: 401 })
  }

  let email: string | undefined
  try {
    email = JSON.parse(corps)?.user?.email
  } catch {
    return NextResponse.json({})
  }

  if (await estEmailJetable(email)) {
    return NextResponse.json(
      {
        error: {
          http_code: 400,
          message: 'Temporary email addresses are not accepted. Please use your regular email.',
        },
      },
      // 200 et non 400 : Supabase lit le refus dans le corps. Une reponse
      // 400 est prise pour une panne du crochet, et la personne voyait
      // « Invalid payload sent to hook » au lieu de ce message.
      { status: 200 },
    )
  }
  return NextResponse.json({})
}
