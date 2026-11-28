import { describe, expect, it, vi } from 'vitest'

// `organizations` construit son client Supabase au chargement : sans ce
// doublon, l'import echoue avec « supabaseUrl is required ».
vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({}) }),
}))

const { enregistrerAudit, nettoyerMetadata } = await import('./audit')

function base() {
  const lignes: Array<Record<string, unknown>> = []
  const chaine: any = {
    insert: (v: Record<string, unknown>) => {
      lignes.push(v)
      return Promise.resolve({ error: null })
    },
  }
  return { db: { from: () => chaine }, lignes }
}

describe('journal d’audit', () => {
  it('consigne l’action, l’acteur et la cible', async () => {
    const { db, lignes } = base()
    await enregistrerAudit(
      {
        action: 'member.removed',
        organizationId: 'org-1',
        actorId: 'user-1',
        actorEmail: 'admin@acme.com',
        target: 'parti@acme.com',
      },
      db,
    )
    expect(lignes).toHaveLength(1)
    expect(lignes[0]).toMatchObject({
      action: 'member.removed',
      organization_id: 'org-1',
      actor_id: 'user-1',
      actor_email: 'admin@acme.com',
      target: 'parti@acme.com',
    })
  })

  /**
   * L'adresse est figee dans la ligne, pas jointe depuis auth.users.
   * Un journal qui perd l'identite de l'acteur quand son compte est supprime
   * est inutile — et c'est precisement sur les partants qu'on enquete.
   */
  it('fige l’adresse de l’acteur au lieu de la joindre', async () => {
    const { db, lignes } = base()
    await enregistrerAudit(
      { action: 'key.revoked', actorId: 'user-1', actorEmail: 'parti@acme.com' },
      db,
    )
    expect(lignes[0].actor_email).toBe('parti@acme.com')
  })

  describe('secrets', () => {
    it('masque les champs sensibles par leur nom', () => {
      const sortie = nettoyerMetadata({
        api_key: 'nxr_abcdefghijklmnop',
        token: 'eyJhbGciOi',
        Authorization: 'Bearer xyz',
        name: 'Clef CI',
      })
      expect(sortie.api_key).toBe('[masque]')
      expect(sortie.token).toBe('[masque]')
      expect(sortie.Authorization).toBe('[masque]')
      expect(sortie.name).toBe('Clef CI')
    })

    it('masque une clef Nexora meme sous un nom anodin', () => {
      // Le nom du champ ne suffit pas : `{ note: "la clef est nxr_..." }`
      // passerait le filtre par nom et fuirait quand meme.
      const sortie = nettoyerMetadata({ note: 'clef nxr_abcdefghijklmnop creee' })
      expect(sortie.note).toBe('[masque]')
    })

    it('descend dans les objets imbriques', () => {
      const sortie = nettoyerMetadata({ detail: { secret: 'abc', ok: 'oui' } })
      expect(sortie.detail).toEqual({ secret: '[masque]', ok: 'oui' })
    })

    it('applique le nettoyage a l’ecriture, pas seulement sur demande', async () => {
      const { db, lignes } = base()
      await enregistrerAudit(
        { action: 'key.created', metadata: { api_key: 'nxr_abcdefghijklmnop' } },
        db,
      )
      expect((lignes[0].metadata as Record<string, unknown>).api_key).toBe('[masque]')
    })
  })

  it('reste silencieux si la base refuse', async () => {
    const db = {
      from: () => {
        throw new Error('base indisponible')
      },
    }
    // Une panne du journal ne doit pas empecher de retirer un membre.
    await expect(enregistrerAudit({ action: 'org.created' }, db)).resolves.toBeUndefined()
  })
})
