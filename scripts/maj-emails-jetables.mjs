/**
 * Met a jour la liste des domaines d'adresses jetables.
 *
 *   npm run maj:jetables
 *
 * Source : disposable-email-domains (domaine public, CC0).
 */
import { writeFileSync } from 'node:fs'

const SOURCE =
  'https://raw.githubusercontent.com/disposable-email-domains/disposable-email-domains/main/disposable_email_blocklist.conf'

const reponse = await fetch(SOURCE)
if (!reponse.ok) throw new Error(`HTTP ${reponse.status}`)
const domaines = [
  ...new Set(
    (await reponse.text())
      .split('\n')
      .map((l) => l.trim().toLowerCase())
      .filter((l) => /^[a-z0-9.-]+\.[a-z0-9-]+$/.test(l)),
  ),
].sort()
// Une reponse tronquee ne doit pas vider la protection.
if (domaines.length < 5000) throw new Error(`Liste suspecte : ${domaines.length} domaines`)
writeFileSync(
  new URL('../lib/domaines-jetables.json', import.meta.url),
  JSON.stringify(domaines, null, 0).replaceAll('","', '",\n"') + '\n',
)
console.log(`${domaines.length} domaines`)
