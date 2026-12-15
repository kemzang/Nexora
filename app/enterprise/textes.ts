import type { Lang } from '@/lib/i18n/translations'

/**
 * @file Les textes de la page Enterprise, dans les quatre langues du site.
 *
 * A part de `lib/i18n/translations.ts`, qui est charge sur toutes les pages :
 * ceux-ci ne servent qu'ici.
 *
 * `piliers` et `intro` sont des PROMESSES et doivent rester vrais dans chaque
 * langue. Il n'y a ni SAML, ni OIDC, ni provisioning : ce qui existe est le
 * rattachement par domaine. Un service securite verifie cette ligne en
 * premier, et s'y faire prendre coute la vente autant que la credibilite. Le
 * SSO n'apparait donc que dans `exigences`, comme un besoin a exprimer.
 */
const en = {
  ongletTitre: 'Nexora for Enterprise',
  badge: 'Enterprise',
  titre: 'Nexora for your whole engineering team',
  intro:
    'Beyond the self-serve plans: a contractual SLA, invoice billing, pooled credits and a named contact. We shape the terms around how your team actually works.',
  piliers: {
    securite: {
      titre: 'Security & zero data retention',
      desc: 'Prompts reach the model through our proxy and are never written to our database or our logs. No copy to retain, to leak, or to hand over.',
    },
    clefs: {
      titre: 'Your own keys, and an audit log',
      desc: 'Bring your Anthropic, Google, DeepSeek or OpenRouter key — billed by your provider, encrypted at rest. Every access change is logged, append-only, exportable.',
    },
    equipe: {
      titre: 'Centralized team control',
      desc: 'Anyone signing up with your domain joins automatically. Pooled credits, per-person usage, and a monthly spend cap so one seat cannot drain the budget.',
    },
    facture: {
      titre: 'Invoice billing & dedicated SLA',
      desc: 'Annual invoicing, purchase orders and bank transfer — no card. A named contact and a contractual response time when something breaks.',
    },
  },
  reponse: 'A real person reads every request and replies within one business day.',
  libreService: 'Looking for individual or small team plans?',
  voirTarifs: 'View self-serve pricing',

  etape: 'Step {n} of 2',
  titreEtape1: 'Tell us about your team',
  titreEtape2: 'How can we reach you?',
  choisir: 'Select…',
  entreprise: 'Company name',
  site: 'Company website',
  taille: 'Company size',
  pays: 'Country',
  email: 'Work email',
  emailAide: 'Your company address — personal mailboxes are not accepted.',
  developpeurs: 'Developers to equip',
  continuer: 'Continue',
  nom: 'Your name',
  role: 'Your role',
  roleExemple: 'Head of Engineering',
  telephone: 'Phone',
  telephoneExemple: 'Phone number',
  telephonePays: 'Select a country first',
  editeurs: 'Which editors does your team use?',
  modeles: 'Preferred AI models',
  besoins: 'Any specific requirements?',
  delai: 'Timeline',
  message: 'Anything else we should know?',
  messageExemple: 'Your current setup, what you are trying to solve, constraints…',
  retour: 'Back',
  envoi: 'Sending…',
  envoyer: 'Talk to us',
  merciTitre: 'Thank you — we have your request',
  merciTexte:
    'We reply within one business day, from a real person who has read what you wrote. Check your spam folder if nothing arrives.',

  tailles: {
    '1-10': '1–10 employees',
    '11-50': '11–50',
    '51-200': '51–200',
    '201-1000': '201–1000',
    '1000+': 'More than 1000',
  },
  delais: {
    immediate: 'Right away',
    '1-3m': 'Within 1–3 months',
    '3-6m': 'Within 3–6 months',
    exploring: 'Just exploring',
  },
  ides: { vscode: 'VS Code', jetbrains: 'JetBrains IDEs', cli: 'Command line' },
  choixModeles: {
    claude: { label: 'Claude', desc: 'Anthropic — the strongest at agent work on existing code.' },
    gemini: { label: 'Gemini', desc: 'Google — a very large context window, to query an entire repository.' },
    deepseek: { label: 'DeepSeek', desc: 'The best value in our catalog for everyday volume.' },
    byok: {
      label: 'Bring your own key',
      desc: 'Your own Anthropic, Google, DeepSeek or OpenRouter keys. Your provider bills these calls, and they do not use your Nexora credits.',
    },
  },
  exigences: {
    sso: {
      label: 'SSO / SAML',
      desc: 'Your team signs in with your company identity provider (Okta, Entra ID, Google Workspace) instead of a separate Nexora password. New hires get access automatically, departures lose it.',
    },
    sla: {
      label: 'Contractual SLA',
      desc: 'A written uptime and support-response commitment, with agreed consequences if we miss it.',
    },
    invoicing: {
      label: 'Invoice & PO billing',
      desc: 'Pay by bank transfer against an invoice and a purchase order, instead of a card charged monthly.',
    },
    residency: {
      label: 'Data residency',
      desc: 'Your requests are processed in a region you choose — typically the EU — rather than wherever capacity is available.',
    },
    zdr: {
      label: 'Zero data retention',
      desc: 'Prompts pass through our proxy to reach the model and are never written to our database or our logs. There is no copy to retain, to leak, or to hand over.',
    },
    onprem: {
      label: 'Self-hosted',
      desc: 'Nexora runs inside your own infrastructure, so no code or prompt leaves your network.',
    },
  },

  /** Les clefs sont les `code` renvoyes par `/api/leads/enterprise`. */
  erreurs: {
    nom: 'Please tell us your name.',
    reseau: 'Network error. Please try again.',
    inconnue: 'Something went wrong. Please try again.',
    too_many: 'Too many requests. Please try again later.',
    missing_field: 'A required field is missing or too short. Please check your answers.',
    email_free: 'Please use your work email address, not a personal one.',
    email_disposable: 'Disposable email addresses are not accepted.',
    email_invalid: 'This email address is not valid.',
    website_invalid: 'Please enter a valid company website.',
  },
  /** Les clefs sont les `code` renvoyes par `checkPhone`. */
  erreursTelephone: {
    country: 'Select a country first',
    short: 'This number looks too short',
    long: 'This number looks too long',
    length: 'Numbers in this country have {n} digits',
  },
}

export type TextesEnterprise = typeof en

const fr: TextesEnterprise = {
  ongletTitre: 'Nexora pour les entreprises',
  badge: 'Entreprise',
  titre: "Nexora pour toute votre équipe d'ingénierie",
  intro:
    "Au-delà des offres en libre-service : un SLA contractuel, le paiement sur facture, des crédits mutualisés et un interlocuteur dédié. Nous adaptons les conditions au fonctionnement réel de votre équipe.",
  piliers: {
    securite: {
      titre: 'Sécurité et zéro conservation',
      desc: "Vos prompts passent par notre proxy pour atteindre le modèle, sans jamais être écrits dans notre base ni dans nos journaux. Aucune copie à conserver, à divulguer ou à remettre.",
    },
    clefs: {
      titre: "Vos propres clés, et un journal d'audit",
      desc: "Apportez votre clé Anthropic, Google, DeepSeek ou OpenRouter : facturée par votre fournisseur, chiffrée au repos. Chaque changement d'accès est consigné, non modifiable et exportable.",
    },
    equipe: {
      titre: "Gestion centralisée de l'équipe",
      desc: "Toute personne inscrite avec votre domaine rejoint l'équipe automatiquement. Crédits mutualisés, usage par personne et plafond mensuel, pour qu'un seul siège n'épuise pas le budget.",
    },
    facture: {
      titre: 'Facturation et SLA dédié',
      desc: "Facture annuelle, bon de commande et virement bancaire, sans carte. Un interlocuteur dédié et un délai de réponse contractuel en cas de problème.",
    },
  },
  reponse: 'Une vraie personne lit chaque demande et répond sous un jour ouvré.',
  libreService: 'Une offre individuelle ou pour petite équipe ?',
  voirTarifs: 'Voir les tarifs',

  etape: 'Étape {n} sur 2',
  titreEtape1: 'Parlez-nous de votre équipe',
  titreEtape2: 'Comment vous joindre ?',
  choisir: 'Choisir…',
  entreprise: "Nom de l'entreprise",
  site: "Site de l'entreprise",
  taille: 'Effectif',
  pays: 'Pays',
  email: 'E-mail professionnel',
  emailAide: "L'adresse de votre entreprise : les messageries personnelles ne sont pas acceptées.",
  developpeurs: 'Développeurs à équiper',
  continuer: 'Continuer',
  nom: 'Votre nom',
  role: 'Votre fonction',
  roleExemple: 'Responsable technique',
  telephone: 'Téléphone',
  telephoneExemple: 'Numéro de téléphone',
  telephonePays: "Choisissez d'abord un pays",
  editeurs: 'Quels éditeurs votre équipe utilise-t-elle ?',
  modeles: "Modèles d'IA préférés",
  besoins: 'Des exigences particulières ?',
  delai: 'Échéance',
  message: 'Autre chose à nous dire ?',
  messageExemple: 'Vos outils actuels, ce que vous cherchez à résoudre, vos contraintes…',
  retour: 'Retour',
  envoi: 'Envoi…',
  envoyer: 'Nous contacter',
  merciTitre: 'Merci, nous avons bien reçu votre demande',
  merciTexte:
    "Une vraie personne, qui aura lu votre message, vous répond sous un jour ouvré. Si rien n'arrive, vérifiez vos courriers indésirables.",

  tailles: {
    '1-10': '1 à 10 salariés',
    '11-50': '11 à 50',
    '51-200': '51 à 200',
    '201-1000': '201 à 1 000',
    '1000+': 'Plus de 1 000',
  },
  delais: {
    immediate: 'Dès maintenant',
    '1-3m': "D'ici 1 à 3 mois",
    '3-6m': "D'ici 3 à 6 mois",
    exploring: 'Simple exploration',
  },
  ides: { vscode: 'VS Code', jetbrains: 'IDE JetBrains', cli: 'Ligne de commande' },
  choixModeles: {
    claude: { label: 'Claude', desc: 'Anthropic : le plus fort en mode agent sur du code existant.' },
    gemini: { label: 'Gemini', desc: 'Google : une très grande fenêtre de contexte, pour interroger un dépôt entier.' },
    deepseek: { label: 'DeepSeek', desc: 'Le meilleur rapport qualité-prix de notre catalogue pour le volume courant.' },
    byok: {
      label: 'Vos propres clés',
      desc: 'Vos clés Anthropic, Google, DeepSeek ou OpenRouter. Ces appels sont facturés par votre fournisseur et ne consomment pas vos crédits Nexora.',
    },
  },
  exigences: {
    sso: {
      label: 'SSO / SAML',
      desc: "Votre équipe se connecte avec le fournisseur d'identité de l'entreprise (Okta, Entra ID, Google Workspace) au lieu d'un mot de passe Nexora séparé. Les arrivants ont accès automatiquement, les partants le perdent.",
    },
    sla: {
      label: 'SLA contractuel',
      desc: 'Un engagement écrit sur la disponibilité et le délai de réponse du support, avec des conséquences convenues si nous ne le tenons pas.',
    },
    invoicing: {
      label: 'Facture et bon de commande',
      desc: "Payez par virement, sur facture et bon de commande, plutôt que par un prélèvement mensuel sur carte.",
    },
    residency: {
      label: 'Localisation des données',
      desc: "Vos requêtes sont traitées dans la région de votre choix, en général l'UE, plutôt que là où il reste de la capacité.",
    },
    zdr: {
      label: 'Zéro conservation des données',
      desc: 'Vos prompts passent par notre proxy pour atteindre le modèle, sans jamais être écrits dans notre base ni dans nos journaux. Aucune copie à conserver, à divulguer ou à remettre.',
    },
    onprem: {
      label: 'Auto-hébergé',
      desc: 'Nexora tourne dans votre propre infrastructure : aucun code ni prompt ne quitte votre réseau.',
    },
  },

  erreurs: {
    nom: 'Indiquez votre nom.',
    reseau: 'Erreur réseau. Veuillez réessayer.',
    inconnue: "Une erreur s'est produite. Veuillez réessayer.",
    too_many: 'Trop de demandes. Veuillez réessayer plus tard.',
    missing_field: 'Un champ obligatoire est vide ou trop court. Vérifiez vos réponses.',
    email_free: 'Utilisez votre adresse professionnelle, pas une adresse personnelle.',
    email_disposable: 'Les adresses e-mail jetables ne sont pas acceptées.',
    email_invalid: "Cette adresse e-mail n'est pas valide.",
    website_invalid: "Indiquez un site d'entreprise valide.",
  },
  erreursTelephone: {
    country: "Choisissez d'abord un pays",
    short: 'Ce numéro semble trop court',
    long: 'Ce numéro semble trop long',
    length: 'Les numéros de ce pays ont {n} chiffres',
  },
}

const es: TextesEnterprise = {
  ongletTitre: 'Nexora para empresas',
  badge: 'Empresas',
  titre: 'Nexora para todo tu equipo de ingeniería',
  intro:
    'Más allá de los planes de autoservicio: un SLA contractual, pago con factura, créditos compartidos y un contacto dedicado. Adaptamos las condiciones a la forma real de trabajar de tu equipo.',
  piliers: {
    securite: {
      titre: 'Seguridad y cero retención de datos',
      desc: 'Los prompts llegan al modelo a través de nuestro proxy y nunca se escriben en nuestra base de datos ni en nuestros registros. Ninguna copia que conservar, filtrar o entregar.',
    },
    clefs: {
      titre: 'Tus propias claves y un registro de auditoría',
      desc: 'Usa tu clave de Anthropic, Google, DeepSeek u OpenRouter: la factura tu proveedor y se guarda cifrada. Cada cambio de acceso queda registrado, es inalterable y exportable.',
    },
    equipe: {
      titre: 'Control centralizado del equipo',
      desc: 'Quien se registra con tu dominio se une automáticamente. Créditos compartidos, uso por persona y un límite mensual de gasto para que un solo asiento no agote el presupuesto.',
    },
    facture: {
      titre: 'Pago con factura y SLA dedicado',
      desc: 'Factura anual, órdenes de compra y transferencia bancaria, sin tarjeta. Un contacto dedicado y un tiempo de respuesta contractual cuando algo falla.',
    },
  },
  reponse: 'Una persona real lee cada solicitud y responde en un día hábil.',
  libreService: '¿Buscas un plan individual o para un equipo pequeño?',
  voirTarifs: 'Ver precios',

  etape: 'Paso {n} de 2',
  titreEtape1: 'Háblanos de tu equipo',
  titreEtape2: '¿Cómo te contactamos?',
  choisir: 'Seleccionar…',
  entreprise: 'Nombre de la empresa',
  site: 'Web de la empresa',
  taille: 'Tamaño de la empresa',
  pays: 'País',
  email: 'Correo profesional',
  emailAide: 'El correo de tu empresa: no se aceptan buzones personales.',
  developpeurs: 'Número de desarrolladores',
  continuer: 'Continuar',
  nom: 'Tu nombre',
  role: 'Tu cargo',
  roleExemple: 'Responsable de ingeniería',
  telephone: 'Teléfono',
  telephoneExemple: 'Número de teléfono',
  telephonePays: 'Selecciona primero un país',
  editeurs: '¿Qué editores usa tu equipo?',
  modeles: 'Modelos de IA preferidos',
  besoins: '¿Algún requisito específico?',
  delai: 'Plazo',
  message: '¿Algo más que debamos saber?',
  messageExemple: 'Tus herramientas actuales, lo que intentas resolver, tus limitaciones…',
  retour: 'Atrás',
  envoi: 'Enviando…',
  envoyer: 'Contáctanos',
  merciTitre: 'Gracias, hemos recibido tu solicitud',
  merciTexte:
    'Te responderá en un día hábil una persona real que habrá leído tu mensaje. Si no llega nada, revisa la carpeta de spam.',

  tailles: {
    '1-10': '1–10 empleados',
    '11-50': '11–50',
    '51-200': '51–200',
    '201-1000': '201–1000',
    '1000+': 'Más de 1000',
  },
  delais: {
    immediate: 'De inmediato',
    '1-3m': 'En 1–3 meses',
    '3-6m': 'En 3–6 meses',
    exploring: 'Solo estoy explorando',
  },
  ides: { vscode: 'VS Code', jetbrains: 'IDE de JetBrains', cli: 'Línea de comandos' },
  choixModeles: {
    claude: { label: 'Claude', desc: 'Anthropic: el más fuerte en modo agente sobre código existente.' },
    gemini: { label: 'Gemini', desc: 'Google: una ventana de contexto muy amplia, para consultar un repositorio entero.' },
    deepseek: { label: 'DeepSeek', desc: 'La mejor relación calidad-precio de nuestro catálogo para el volumen diario.' },
    byok: {
      label: 'Tus propias claves',
      desc: 'Tus claves de Anthropic, Google, DeepSeek u OpenRouter. Tu proveedor factura estas llamadas y no consumen tus créditos de Nexora.',
    },
  },
  exigences: {
    sso: {
      label: 'SSO / SAML',
      desc: 'Tu equipo inicia sesión con el proveedor de identidad de la empresa (Okta, Entra ID, Google Workspace) en lugar de una contraseña de Nexora aparte. Quien entra obtiene acceso automáticamente y quien se va lo pierde.',
    },
    sla: {
      label: 'SLA contractual',
      desc: 'Un compromiso escrito de disponibilidad y de respuesta del soporte, con consecuencias acordadas si no lo cumplimos.',
    },
    invoicing: {
      label: 'Factura y orden de compra',
      desc: 'Paga por transferencia con factura y orden de compra, en lugar de un cargo mensual en tarjeta.',
    },
    residency: {
      label: 'Residencia de datos',
      desc: 'Tus solicitudes se procesan en la región que elijas, normalmente la UE, y no donde haya capacidad disponible.',
    },
    zdr: {
      label: 'Cero retención de datos',
      desc: 'Los prompts pasan por nuestro proxy para llegar al modelo y nunca se escriben en nuestra base de datos ni en nuestros registros. Ninguna copia que conservar, filtrar o entregar.',
    },
    onprem: {
      label: 'Autoalojado',
      desc: 'Nexora funciona dentro de tu propia infraestructura: ningún código ni prompt sale de tu red.',
    },
  },

  erreurs: {
    nom: 'Indícanos tu nombre.',
    reseau: 'Error de red. Inténtalo de nuevo.',
    inconnue: 'Algo salió mal. Inténtalo de nuevo.',
    too_many: 'Demasiadas solicitudes. Inténtalo más tarde.',
    missing_field: 'Falta un campo obligatorio o es demasiado corto. Revisa tus respuestas.',
    email_free: 'Usa tu correo profesional, no uno personal.',
    email_disposable: 'No se aceptan correos desechables.',
    email_invalid: 'Este correo no es válido.',
    website_invalid: 'Introduce una web de empresa válida.',
  },
  erreursTelephone: {
    country: 'Selecciona primero un país',
    short: 'Este número parece demasiado corto',
    long: 'Este número parece demasiado largo',
    length: 'Los números de este país tienen {n} dígitos',
  },
}

const pt: TextesEnterprise = {
  ongletTitre: 'Nexora para empresas',
  badge: 'Empresas',
  titre: 'Nexora para toda a sua equipe de engenharia',
  intro:
    'Além dos planos de autoatendimento: um SLA contratual, pagamento por fatura, créditos compartilhados e um contato dedicado. Adaptamos as condições à forma como a sua equipe realmente trabalha.',
  piliers: {
    securite: {
      titre: 'Segurança e zero retenção de dados',
      desc: 'Os prompts chegam ao modelo pelo nosso proxy e nunca são gravados no nosso banco de dados nem nos nossos logs. Nenhuma cópia para guardar, vazar ou entregar.',
    },
    clefs: {
      titre: 'Suas próprias chaves e um log de auditoria',
      desc: 'Use sua chave da Anthropic, Google, DeepSeek ou OpenRouter: cobrada pelo seu provedor e armazenada com criptografia. Cada mudança de acesso é registrada, inalterável e exportável.',
    },
    equipe: {
      titre: 'Controle centralizado da equipe',
      desc: 'Quem se cadastra com o seu domínio entra automaticamente. Créditos compartilhados, uso por pessoa e um limite mensal de gastos para que um único assento não esgote o orçamento.',
    },
    facture: {
      titre: 'Pagamento por fatura e SLA dedicado',
      desc: 'Fatura anual, ordem de compra e transferência bancária, sem cartão. Um contato dedicado e um tempo de resposta contratual quando algo falha.',
    },
  },
  reponse: 'Uma pessoa real lê cada pedido e responde em um dia útil.',
  libreService: 'Procura um plano individual ou para equipe pequena?',
  voirTarifs: 'Ver preços',

  etape: 'Etapa {n} de 2',
  titreEtape1: 'Fale sobre a sua equipe',
  titreEtape2: 'Como podemos contatar você?',
  choisir: 'Selecionar…',
  entreprise: 'Nome da empresa',
  site: 'Site da empresa',
  taille: 'Tamanho da empresa',
  pays: 'País',
  email: 'E-mail profissional',
  emailAide: 'O e-mail da sua empresa: contas pessoais não são aceitas.',
  developpeurs: 'Número de desenvolvedores',
  continuer: 'Continuar',
  nom: 'Seu nome',
  role: 'Seu cargo',
  roleExemple: 'Líder de engenharia',
  telephone: 'Telefone',
  telephoneExemple: 'Número de telefone',
  telephonePays: 'Selecione primeiro um país',
  editeurs: 'Quais editores a sua equipe usa?',
  modeles: 'Modelos de IA preferidos',
  besoins: 'Algum requisito específico?',
  delai: 'Prazo',
  message: 'Algo mais que devemos saber?',
  messageExemple: 'Suas ferramentas atuais, o que você quer resolver, suas restrições…',
  retour: 'Voltar',
  envoi: 'Enviando…',
  envoyer: 'Fale conosco',
  merciTitre: 'Obrigado, recebemos o seu pedido',
  merciTexte:
    'Uma pessoa real, que terá lido a sua mensagem, responde em um dia útil. Se nada chegar, verifique a pasta de spam.',

  tailles: {
    '1-10': '1–10 funcionários',
    '11-50': '11–50',
    '51-200': '51–200',
    '201-1000': '201–1000',
    '1000+': 'Mais de 1000',
  },
  delais: {
    immediate: 'Imediatamente',
    '1-3m': 'Em 1–3 meses',
    '3-6m': 'Em 3–6 meses',
    exploring: 'Só estou explorando',
  },
  ides: { vscode: 'VS Code', jetbrains: 'IDEs da JetBrains', cli: 'Linha de comando' },
  choixModeles: {
    claude: { label: 'Claude', desc: 'Anthropic: o mais forte no modo agente em código existente.' },
    gemini: { label: 'Gemini', desc: 'Google: uma janela de contexto muito grande, para consultar um repositório inteiro.' },
    deepseek: { label: 'DeepSeek', desc: 'O melhor custo-benefício do nosso catálogo para o volume do dia a dia.' },
    byok: {
      label: 'Suas próprias chaves',
      desc: 'Suas chaves da Anthropic, Google, DeepSeek ou OpenRouter. Seu provedor cobra essas chamadas e elas não consomem seus créditos Nexora.',
    },
  },
  exigences: {
    sso: {
      label: 'SSO / SAML',
      desc: 'Sua equipe entra com o provedor de identidade da empresa (Okta, Entra ID, Google Workspace) em vez de uma senha separada da Nexora. Quem chega recebe acesso automaticamente e quem sai o perde.',
    },
    sla: {
      label: 'SLA contratual',
      desc: 'Um compromisso escrito de disponibilidade e de resposta do suporte, com consequências acordadas se não o cumprirmos.',
    },
    invoicing: {
      label: 'Fatura e ordem de compra',
      desc: 'Pague por transferência com fatura e ordem de compra, em vez de uma cobrança mensal no cartão.',
    },
    residency: {
      label: 'Residência de dados',
      desc: 'Seus pedidos são processados na região que você escolher, normalmente a UE, e não onde houver capacidade disponível.',
    },
    zdr: {
      label: 'Zero retenção de dados',
      desc: 'Os prompts passam pelo nosso proxy para chegar ao modelo e nunca são gravados no nosso banco de dados nem nos nossos logs. Nenhuma cópia para guardar, vazar ou entregar.',
    },
    onprem: {
      label: 'Auto-hospedado',
      desc: 'A Nexora funciona dentro da sua própria infraestrutura: nenhum código ou prompt sai da sua rede.',
    },
  },

  erreurs: {
    nom: 'Informe o seu nome.',
    reseau: 'Erro de rede. Tente novamente.',
    inconnue: 'Algo deu errado. Tente novamente.',
    too_many: 'Muitos pedidos. Tente novamente mais tarde.',
    missing_field: 'Falta um campo obrigatório ou ele é curto demais. Verifique as respostas.',
    email_free: 'Use o seu e-mail profissional, não um pessoal.',
    email_disposable: 'E-mails descartáveis não são aceitos.',
    email_invalid: 'Este e-mail não é válido.',
    website_invalid: 'Informe um site de empresa válido.',
  },
  erreursTelephone: {
    country: 'Selecione primeiro um país',
    short: 'Este número parece curto demais',
    long: 'Este número parece longo demais',
    length: 'Os números deste país têm {n} dígitos',
  },
}

export const TEXTES: Record<Lang, TextesEnterprise> = { en, fr, es, pt }
