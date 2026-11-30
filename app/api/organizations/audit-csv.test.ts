import { describe, expect, it, vi } from 'vitest'

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({ from: () => ({}) }),
}))

const { champCsv } = await import('./audit/route')

describe('echappement CSV du journal', () => {
  it('laisse passer un champ ordinaire', () => {
    expect(champCsv('member.removed')).toBe('member.removed')
  })

  describe('alignement des colonnes', () => {
    it('entoure un champ contenant une virgule', () => {
      // Sans cela, un libelle avec une virgule decale toutes les colonnes
      // suivantes — et un journal d'audit mal aligne est un journal faux.
      expect(champCsv('equipe data, Paris')).toBe('"equipe data, Paris"')
    })

    it('double les guillemets', () => {
      expect(champCsv('clef "prod"')).toBe('"clef ""prod"""')
    })

    it('entoure un champ contenant un saut de ligne', () => {
      expect(champCsv('ligne1\nligne2')).toBe('"ligne1\nligne2"')
    })
  })

  describe('injection de formule', () => {
    /**
     * Un tableur execute `=...` a l'ouverture du fichier. Nos champs
     * contiennent des adresses et des libelles saisis par des utilisateurs :
     * sans neutralisation, exporter son propre journal d'audit pourrait
     * executer quelque chose sur le poste de l'auditeur.
     */
    it.each(['=cmd()', '+1+1', '-1+1', '@SUM(A1)'])('neutralise %s', (dangereux) => {
      expect(champCsv(dangereux).startsWith("'")).toBe(true)
    })

    it('neutralise ET entoure quand les deux s’appliquent', () => {
      expect(champCsv('=cmd(),x')).toBe('"\'=cmd(),x"')
    })

    it('ne touche pas a une valeur qui commence par une lettre', () => {
      expect(champCsv('admin@acme.com')).toBe('admin@acme.com')
    })
  })
})
