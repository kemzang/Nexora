/**
 * Relit a intervalle regulier, seulement si la page est visible, et aussitot
 * qu'elle le redevient. Un onglet oublie ne coute donc rien a la base.
 * Deux lectures ne se chevauchent jamais. Rend la fonction d'arret.
 */
export function relireSiVisible(
  lire: () => Promise<unknown>,
  ms: number,
  doc: Pick<Document, 'hidden' | 'addEventListener' | 'removeEventListener'> = document,
): () => void {
  let enCours = false
  const passer = async () => {
    if (enCours || doc.hidden) return
    enCours = true
    try {
      await lire()
    } catch {
      // Reseau coupe : la prochaine lecture reessaiera.
    } finally {
      enCours = false
    }
  }
  const surVisibilite = () => void passer()
  const minuterie = setInterval(surVisibilite, ms)
  doc.addEventListener('visibilitychange', surVisibilite)
  return () => {
    clearInterval(minuterie)
    doc.removeEventListener('visibilitychange', surVisibilite)
  }
}
