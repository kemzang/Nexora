import { messagePaddle, paddleApiBaseUrl } from '@/lib/paddle'

const DELAI_MS = 8_000
const ESSAIS = 2

/** Appelle Paddle et rend `data`. Une seconde tentative couvre une coupure. */
export async function appelerPaddle(
  methode: 'GET' | 'POST' | 'PATCH',
  chemin: string,
  corps?: unknown,
): Promise<any> {
  for (let essai = 1; ; essai++) {
    try {
      const r = await fetch(`${paddleApiBaseUrl()}${chemin}`, {
        method: methode,
        headers: {
          Authorization: `Bearer ${process.env.PADDLE_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: corps ? JSON.stringify(corps) : undefined,
        signal: AbortSignal.timeout(DELAI_MS),
      })
      if (r.ok) return (await r.json()).data
      throw new Error(messagePaddle(r.status, await r.text().catch(() => '')))
    } catch (err) {
      if (essai >= ESSAIS) throw err
    }
  }
}
