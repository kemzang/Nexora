import { describe, expect, it } from 'vitest'
import { adresseAutorisee, adresseDuClient } from './ip-autorisees'

describe('adresses autorisees par clef', () => {
  describe('absence de restriction', () => {
    it('laisse tout passer quand la liste est nulle', () => {
      expect(adresseAutorisee('203.0.113.7', null)).toBe(true)
    })

    it('laisse tout passer quand la liste est vide', () => {
      // La contrainte SQL l'interdit, mais une donnee venue d'ailleurs ne
      // doit pas couper l'acces de quelqu'un qui n'a rien demande.
      expect(adresseAutorisee('203.0.113.7', [])).toBe(true)
    })
  })

  /**
   * Le choix le plus important du module. Une restriction qu'on ne peut PAS
   * appliquer — adresse illisible, en-tete absent — ne doit jamais devenir
   * une autorisation. Sinon il suffirait de masquer son adresse pour
   * contourner exactement la protection qu'on vient de poser.
   */
  it('refuse quand la restriction existe mais l’adresse est inconnue', () => {
    expect(adresseAutorisee(null, ['203.0.113.7'])).toBe(false)
    expect(adresseAutorisee('pas-une-adresse', ['203.0.113.7'])).toBe(false)
  })

  describe('IPv4', () => {
    it('accepte une adresse exacte et refuse les autres', () => {
      expect(adresseAutorisee('203.0.113.7', ['203.0.113.7'])).toBe(true)
      expect(adresseAutorisee('203.0.113.8', ['203.0.113.7'])).toBe(false)
    })

    it('comprend un prefixe CIDR', () => {
      expect(adresseAutorisee('203.0.113.42', ['203.0.113.0/24'])).toBe(true)
      expect(adresseAutorisee('203.0.114.42', ['203.0.113.0/24'])).toBe(false)
    })

    it('comprend un masque qui ne tombe pas sur un octet', () => {
      // /28 = 16 adresses : .16 a .31
      expect(adresseAutorisee('203.0.113.20', ['203.0.113.16/28'])).toBe(true)
      expect(adresseAutorisee('203.0.113.32', ['203.0.113.16/28'])).toBe(false)
    })

    it('ignore le port', () => {
      expect(adresseAutorisee('203.0.113.7:51234', ['203.0.113.7'])).toBe(true)
    })

    it('accepte si UNE des regles correspond', () => {
      expect(adresseAutorisee('198.51.100.3', ['203.0.113.0/24', '198.51.100.0/24'])).toBe(true)
    })

    it('refuse une adresse malformee au lieu de l’accepter', () => {
      expect(adresseAutorisee('203.0.113.999', ['203.0.113.0/24'])).toBe(false)
    })
  })

  describe('IPv6', () => {
    it('accepte une adresse exacte', () => {
      expect(adresseAutorisee('2001:db8::1', ['2001:db8::1'])).toBe(true)
      expect(adresseAutorisee('2001:db8::2', ['2001:db8::1'])).toBe(false)
    })

    it('comprend un prefixe', () => {
      expect(adresseAutorisee('2001:db8:1234::9', ['2001:db8::/32'])).toBe(true)
      expect(adresseAutorisee('2001:db9::9', ['2001:db8::/32'])).toBe(false)
    })

    it('traite une IPv4 mappee comme de l’IPv4', () => {
      // Un proxy peut rendre ::ffff:203.0.113.7. Sans cela, une regle IPv4
      // parfaitement correcte ne correspondrait jamais.
      expect(adresseAutorisee('::ffff:203.0.113.7', ['203.0.113.0/24'])).toBe(true)
    })

    it('retire les crochets', () => {
      expect(adresseAutorisee('[2001:db8::1]', ['2001:db8::1'])).toBe(true)
    })
  })

  describe('adresse du client', () => {
    it('prend la PREMIERE de x-forwarded-for', () => {
      // Les suivantes sont les proxys traverses. Prendre la derniere
      // donnerait l'adresse du proxy — la meme pour tout le monde — et la
      // restriction ne filtrerait plus rien.
      const h = new Headers({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1, 10.0.0.2' })
      expect(adresseDuClient(h)).toBe('203.0.113.7')
    })

    it('prefere x-real-ip quand il existe', () => {
      const h = new Headers({ 'x-real-ip': '198.51.100.3', 'x-forwarded-for': '203.0.113.7' })
      expect(adresseDuClient(h)).toBe('198.51.100.3')
    })

    it('rend null quand aucun en-tete ne porte l’adresse', () => {
      expect(adresseDuClient(new Headers())).toBeNull()
    })
  })
})
