import { NextResponse } from 'next/server'

/**
 * Ancien relais de chat, ferme.
 *
 * Il appelait le fournisseur avec notre clef sans verifier NI le quota
 * mensuel, NI la limite par jour, NI celle des comptes par machine : un
 * compte gratuit y disposait de l'IA sans fin. Plus aucun client ne
 * l'utilise ; tous passent par /api/proxy/model-proxy/v1/chat/completions.
 */
export function POST() {
  return NextResponse.json(
    {
      error: 'This endpoint was removed. Update Nexora to continue.',
      code: 'ENDPOINT_REMOVED',
    },
    { status: 410 },
  )
}
