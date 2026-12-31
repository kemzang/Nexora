import { EVENEMENT_SALON, sujetDuSalon, type Nouveaute } from './signal-salon'

/** Cote serveur (clef de service). Voir signal-salon.ts. Ne leve jamais : les pages relisent aussi d'elles-memes. */
export async function signalerSalon(roomId: string, quoi: Nouveaute): Promise<void> {
  const cle = process.env.SUPABASE_SERVICE_ROLE_KEY ?? ''
  try {
    await fetch(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: cle,
        Authorization: `Bearer ${cle}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            topic: sujetDuSalon(roomId),
            event: EVENEMENT_SALON,
            payload: { quoi },
            private: false,
          },
        ],
      }),
      signal: AbortSignal.timeout(2_000),
    })
  } catch {
    // La relecture periodique des pages prend le relais.
  }
}
