/**
 * @file Pays, indicatifs telephoniques et verification des numeros.
 *
 * Le pays etait un champ libre. On se retrouvait donc avec « cameroun »,
 * « Cameroun », « CMR » et « Cameroon » pour un meme endroit — impossible a
 * regrouper, a filtrer ou a compter. Une liste fermee supprime le probleme
 * a la source.
 *
 * Genere depuis les codes ISO 3166-1 alpha-2 : les noms viennent
 * d'Intl.DisplayNames, les drapeaux des indicateurs regionaux Unicode.
 */

export interface Country {
  /** ISO 3166-1 alpha-2. C'est LUI qu'on stocke, jamais le nom. */
  code: string
  name: string
  /** Indicatif international, sans le « + ». */
  dial: string
  flag: string
  /**
   * Longueur du numero national, quand elle est connue avec certitude.
   * Absente ailleurs : mieux vaut ne rien verifier que refuser un numero
   * valide sur une regle inventee.
   */
  len?: number | [number, number]
}

export const COUNTRIES: Country[] = [
  { code: 'AD', name: "Andorra", dial: '376', flag: '🇦🇩' },
  { code: 'AE', name: "United Arab Emirates", dial: '971', flag: '🇦🇪', len: 9 },
  { code: 'AF', name: "Afghanistan", dial: '93', flag: '🇦🇫' },
  { code: 'AG', name: "Antigua & Barbuda", dial: '1', flag: '🇦🇬' },
  { code: 'AI', name: "Anguilla", dial: '1', flag: '🇦🇮' },
  { code: 'AL', name: "Albania", dial: '355', flag: '🇦🇱' },
  { code: 'AM', name: "Armenia", dial: '374', flag: '🇦🇲' },
  { code: 'AO', name: "Angola", dial: '244', flag: '🇦🇴' },
  { code: 'AR', name: "Argentina", dial: '54', flag: '🇦🇷' },
  { code: 'AS', name: "American Samoa", dial: '1', flag: '🇦🇸' },
  { code: 'AT', name: "Austria", dial: '43', flag: '🇦🇹', len: [10, 11] },
  { code: 'AU', name: "Australia", dial: '61', flag: '🇦🇺', len: 9 },
  { code: 'AW', name: "Aruba", dial: '297', flag: '🇦🇼' },
  { code: 'AX', name: "Åland Islands", dial: '358', flag: '🇦🇽' },
  { code: 'AZ', name: "Azerbaijan", dial: '994', flag: '🇦🇿' },
  { code: 'BA', name: "Bosnia & Herzegovina", dial: '387', flag: '🇧🇦' },
  { code: 'BB', name: "Barbados", dial: '1', flag: '🇧🇧' },
  { code: 'BD', name: "Bangladesh", dial: '880', flag: '🇧🇩' },
  { code: 'BE', name: "Belgium", dial: '32', flag: '🇧🇪', len: 9 },
  { code: 'BF', name: "Burkina Faso", dial: '226', flag: '🇧🇫' },
  { code: 'BG', name: "Bulgaria", dial: '359', flag: '🇧🇬' },
  { code: 'BH', name: "Bahrain", dial: '973', flag: '🇧🇭' },
  { code: 'BI', name: "Burundi", dial: '257', flag: '🇧🇮' },
  { code: 'BJ', name: "Benin", dial: '229', flag: '🇧🇯' },
  { code: 'BL', name: "St. Barthélemy", dial: '590', flag: '🇧🇱' },
  { code: 'BM', name: "Bermuda", dial: '1', flag: '🇧🇲' },
  { code: 'BN', name: "Brunei", dial: '673', flag: '🇧🇳' },
  { code: 'BO', name: "Bolivia", dial: '591', flag: '🇧🇴' },
  { code: 'BQ', name: "Caribbean Netherlands", dial: '599', flag: '🇧🇶' },
  { code: 'BR', name: "Brazil", dial: '55', flag: '🇧🇷', len: 11 },
  { code: 'BS', name: "Bahamas", dial: '1', flag: '🇧🇸' },
  { code: 'BT', name: "Bhutan", dial: '975', flag: '🇧🇹' },
  { code: 'BW', name: "Botswana", dial: '267', flag: '🇧🇼' },
  { code: 'BY', name: "Belarus", dial: '375', flag: '🇧🇾' },
  { code: 'BZ', name: "Belize", dial: '501', flag: '🇧🇿' },
  { code: 'CA', name: "Canada", dial: '1', flag: '🇨🇦', len: 10 },
  { code: 'CD', name: "Congo - Kinshasa", dial: '243', flag: '🇨🇩' },
  { code: 'CF', name: "Central African Republic", dial: '236', flag: '🇨🇫' },
  { code: 'CG', name: "Congo - Brazzaville", dial: '242', flag: '🇨🇬' },
  { code: 'CH', name: "Switzerland", dial: '41', flag: '🇨🇭', len: 9 },
  { code: 'CI', name: "Côte d’Ivoire", dial: '225', flag: '🇨🇮', len: 10 },
  { code: 'CK', name: "Cook Islands", dial: '682', flag: '🇨🇰' },
  { code: 'CL', name: "Chile", dial: '56', flag: '🇨🇱' },
  { code: 'CM', name: "Cameroon", dial: '237', flag: '🇨🇲', len: 9 },
  { code: 'CN', name: "China", dial: '86', flag: '🇨🇳', len: 11 },
  { code: 'CO', name: "Colombia", dial: '57', flag: '🇨🇴' },
  { code: 'CR', name: "Costa Rica", dial: '506', flag: '🇨🇷' },
  { code: 'CU', name: "Cuba", dial: '53', flag: '🇨🇺' },
  { code: 'CV', name: "Cape Verde", dial: '238', flag: '🇨🇻' },
  { code: 'CW', name: "Curaçao", dial: '599', flag: '🇨🇼' },
  { code: 'CY', name: "Cyprus", dial: '357', flag: '🇨🇾' },
  { code: 'CZ', name: "Czechia", dial: '420', flag: '🇨🇿', len: 9 },
  { code: 'DE', name: "Germany", dial: '49', flag: '🇩🇪', len: [10, 11] },
  { code: 'DJ', name: "Djibouti", dial: '253', flag: '🇩🇯' },
  { code: 'DK', name: "Denmark", dial: '45', flag: '🇩🇰', len: 8 },
  { code: 'DM', name: "Dominica", dial: '1', flag: '🇩🇲' },
  { code: 'DO', name: "Dominican Republic", dial: '1', flag: '🇩🇴' },
  { code: 'DZ', name: "Algeria", dial: '213', flag: '🇩🇿', len: 9 },
  { code: 'EC', name: "Ecuador", dial: '593', flag: '🇪🇨' },
  { code: 'EE', name: "Estonia", dial: '372', flag: '🇪🇪' },
  { code: 'EG', name: "Egypt", dial: '20', flag: '🇪🇬', len: 10 },
  { code: 'EH', name: "Western Sahara", dial: '212', flag: '🇪🇭' },
  { code: 'ER', name: "Eritrea", dial: '291', flag: '🇪🇷' },
  { code: 'ES', name: "Spain", dial: '34', flag: '🇪🇸', len: 9 },
  { code: 'ET', name: "Ethiopia", dial: '251', flag: '🇪🇹' },
  { code: 'FI', name: "Finland", dial: '358', flag: '🇫🇮', len: [6, 10] },
  { code: 'FJ', name: "Fiji", dial: '679', flag: '🇫🇯' },
  { code: 'FK', name: "Falkland Islands", dial: '500', flag: '🇫🇰' },
  { code: 'FM', name: "Micronesia", dial: '691', flag: '🇫🇲' },
  { code: 'FO', name: "Faroe Islands", dial: '298', flag: '🇫🇴' },
  { code: 'FR', name: "France", dial: '33', flag: '🇫🇷', len: 9 },
  { code: 'GA', name: "Gabon", dial: '241', flag: '🇬🇦' },
  { code: 'GB', name: "United Kingdom", dial: '44', flag: '🇬🇧', len: 10 },
  { code: 'GD', name: "Grenada", dial: '1', flag: '🇬🇩' },
  { code: 'GE', name: "Georgia", dial: '995', flag: '🇬🇪' },
  { code: 'GF', name: "French Guiana", dial: '594', flag: '🇬🇫' },
  { code: 'GG', name: "Guernsey", dial: '44', flag: '🇬🇬' },
  { code: 'GH', name: "Ghana", dial: '233', flag: '🇬🇭', len: 9 },
  { code: 'GI', name: "Gibraltar", dial: '350', flag: '🇬🇮' },
  { code: 'GL', name: "Greenland", dial: '299', flag: '🇬🇱' },
  { code: 'GM', name: "Gambia", dial: '220', flag: '🇬🇲' },
  { code: 'GN', name: "Guinea", dial: '224', flag: '🇬🇳' },
  { code: 'GP', name: "Guadeloupe", dial: '590', flag: '🇬🇵' },
  { code: 'GQ', name: "Equatorial Guinea", dial: '240', flag: '🇬🇶' },
  { code: 'GR', name: "Greece", dial: '30', flag: '🇬🇷', len: 10 },
  { code: 'GT', name: "Guatemala", dial: '502', flag: '🇬🇹' },
  { code: 'GU', name: "Guam", dial: '1', flag: '🇬🇺' },
  { code: 'GW', name: "Guinea-Bissau", dial: '245', flag: '🇬🇼' },
  { code: 'GY', name: "Guyana", dial: '592', flag: '🇬🇾' },
  { code: 'HK', name: "Hong Kong SAR China", dial: '852', flag: '🇭🇰', len: 8 },
  { code: 'HN', name: "Honduras", dial: '504', flag: '🇭🇳' },
  { code: 'HR', name: "Croatia", dial: '385', flag: '🇭🇷' },
  { code: 'HT', name: "Haiti", dial: '509', flag: '🇭🇹' },
  { code: 'HU', name: "Hungary", dial: '36', flag: '🇭🇺' },
  { code: 'ID', name: "Indonesia", dial: '62', flag: '🇮🇩', len: [9, 12] },
  { code: 'IE', name: "Ireland", dial: '353', flag: '🇮🇪', len: 9 },
  { code: 'IL', name: "Israel", dial: '972', flag: '🇮🇱', len: 9 },
  { code: 'IM', name: "Isle of Man", dial: '44', flag: '🇮🇲' },
  { code: 'IN', name: "India", dial: '91', flag: '🇮🇳', len: 10 },
  { code: 'IO', name: "British Indian Ocean Territory", dial: '246', flag: '🇮🇴' },
  { code: 'IQ', name: "Iraq", dial: '964', flag: '🇮🇶' },
  { code: 'IR', name: "Iran", dial: '98', flag: '🇮🇷' },
  { code: 'IS', name: "Iceland", dial: '354', flag: '🇮🇸' },
  { code: 'IT', name: "Italy", dial: '39', flag: '🇮🇹', len: [9, 10] },
  { code: 'JE', name: "Jersey", dial: '44', flag: '🇯🇪' },
  { code: 'JM', name: "Jamaica", dial: '1', flag: '🇯🇲' },
  { code: 'JO', name: "Jordan", dial: '962', flag: '🇯🇴' },
  { code: 'JP', name: "Japan", dial: '81', flag: '🇯🇵', len: 10 },
  { code: 'KE', name: "Kenya", dial: '254', flag: '🇰🇪', len: 9 },
  { code: 'KG', name: "Kyrgyzstan", dial: '996', flag: '🇰🇬' },
  { code: 'KH', name: "Cambodia", dial: '855', flag: '🇰🇭' },
  { code: 'KI', name: "Kiribati", dial: '686', flag: '🇰🇮' },
  { code: 'KM', name: "Comoros", dial: '269', flag: '🇰🇲' },
  { code: 'KN', name: "St. Kitts & Nevis", dial: '1', flag: '🇰🇳' },
  { code: 'KP', name: "North Korea", dial: '850', flag: '🇰🇵' },
  { code: 'KR', name: "South Korea", dial: '82', flag: '🇰🇷', len: [9, 10] },
  { code: 'KW', name: "Kuwait", dial: '965', flag: '🇰🇼' },
  { code: 'KY', name: "Cayman Islands", dial: '1', flag: '🇰🇾' },
  { code: 'KZ', name: "Kazakhstan", dial: '7', flag: '🇰🇿' },
  { code: 'LA', name: "Laos", dial: '856', flag: '🇱🇦' },
  { code: 'LB', name: "Lebanon", dial: '961', flag: '🇱🇧' },
  { code: 'LC', name: "St. Lucia", dial: '1', flag: '🇱🇨' },
  { code: 'LI', name: "Liechtenstein", dial: '423', flag: '🇱🇮' },
  { code: 'LK', name: "Sri Lanka", dial: '94', flag: '🇱🇰' },
  { code: 'LR', name: "Liberia", dial: '231', flag: '🇱🇷' },
  { code: 'LS', name: "Lesotho", dial: '266', flag: '🇱🇸' },
  { code: 'LT', name: "Lithuania", dial: '370', flag: '🇱🇹' },
  { code: 'LU', name: "Luxembourg", dial: '352', flag: '🇱🇺' },
  { code: 'LV', name: "Latvia", dial: '371', flag: '🇱🇻' },
  { code: 'LY', name: "Libya", dial: '218', flag: '🇱🇾' },
  { code: 'MA', name: "Morocco", dial: '212', flag: '🇲🇦', len: 9 },
  { code: 'MC', name: "Monaco", dial: '377', flag: '🇲🇨' },
  { code: 'MD', name: "Moldova", dial: '373', flag: '🇲🇩' },
  { code: 'ME', name: "Montenegro", dial: '382', flag: '🇲🇪' },
  { code: 'MF', name: "St. Martin", dial: '590', flag: '🇲🇫' },
  { code: 'MG', name: "Madagascar", dial: '261', flag: '🇲🇬' },
  { code: 'MH', name: "Marshall Islands", dial: '692', flag: '🇲🇭' },
  { code: 'MK', name: "North Macedonia", dial: '389', flag: '🇲🇰' },
  { code: 'ML', name: "Mali", dial: '223', flag: '🇲🇱' },
  { code: 'MM', name: "Myanmar (Burma)", dial: '95', flag: '🇲🇲' },
  { code: 'MN', name: "Mongolia", dial: '976', flag: '🇲🇳' },
  { code: 'MO', name: "Macao SAR China", dial: '853', flag: '🇲🇴' },
  { code: 'MP', name: "Northern Mariana Islands", dial: '1', flag: '🇲🇵' },
  { code: 'MQ', name: "Martinique", dial: '596', flag: '🇲🇶' },
  { code: 'MR', name: "Mauritania", dial: '222', flag: '🇲🇷' },
  { code: 'MS', name: "Montserrat", dial: '1', flag: '🇲🇸' },
  { code: 'MT', name: "Malta", dial: '356', flag: '🇲🇹' },
  { code: 'MU', name: "Mauritius", dial: '230', flag: '🇲🇺' },
  { code: 'MV', name: "Maldives", dial: '960', flag: '🇲🇻' },
  { code: 'MW', name: "Malawi", dial: '265', flag: '🇲🇼' },
  { code: 'MX', name: "Mexico", dial: '52', flag: '🇲🇽', len: 10 },
  { code: 'MY', name: "Malaysia", dial: '60', flag: '🇲🇾', len: [9, 10] },
  { code: 'MZ', name: "Mozambique", dial: '258', flag: '🇲🇿' },
  { code: 'NA', name: "Namibia", dial: '264', flag: '🇳🇦' },
  { code: 'NC', name: "New Caledonia", dial: '687', flag: '🇳🇨' },
  { code: 'NE', name: "Niger", dial: '227', flag: '🇳🇪' },
  { code: 'NF', name: "Norfolk Island", dial: '672', flag: '🇳🇫' },
  { code: 'NG', name: "Nigeria", dial: '234', flag: '🇳🇬', len: 10 },
  { code: 'NI', name: "Nicaragua", dial: '505', flag: '🇳🇮' },
  { code: 'NL', name: "Netherlands", dial: '31', flag: '🇳🇱', len: 9 },
  { code: 'NO', name: "Norway", dial: '47', flag: '🇳🇴', len: 8 },
  { code: 'NP', name: "Nepal", dial: '977', flag: '🇳🇵' },
  { code: 'NR', name: "Nauru", dial: '674', flag: '🇳🇷' },
  { code: 'NU', name: "Niue", dial: '683', flag: '🇳🇺' },
  { code: 'NZ', name: "New Zealand", dial: '64', flag: '🇳🇿', len: [8, 9] },
  { code: 'OM', name: "Oman", dial: '968', flag: '🇴🇲' },
  { code: 'PA', name: "Panama", dial: '507', flag: '🇵🇦' },
  { code: 'PE', name: "Peru", dial: '51', flag: '🇵🇪' },
  { code: 'PF', name: "French Polynesia", dial: '689', flag: '🇵🇫' },
  { code: 'PG', name: "Papua New Guinea", dial: '675', flag: '🇵🇬' },
  { code: 'PH', name: "Philippines", dial: '63', flag: '🇵🇭', len: 10 },
  { code: 'PK', name: "Pakistan", dial: '92', flag: '🇵🇰' },
  { code: 'PL', name: "Poland", dial: '48', flag: '🇵🇱', len: 9 },
  { code: 'PM', name: "St. Pierre & Miquelon", dial: '508', flag: '🇵🇲' },
  { code: 'PR', name: "Puerto Rico", dial: '1', flag: '🇵🇷' },
  { code: 'PS', name: "Palestinian Territories", dial: '970', flag: '🇵🇸' },
  { code: 'PT', name: "Portugal", dial: '351', flag: '🇵🇹', len: 9 },
  { code: 'PW', name: "Palau", dial: '680', flag: '🇵🇼' },
  { code: 'PY', name: "Paraguay", dial: '595', flag: '🇵🇾' },
  { code: 'QA', name: "Qatar", dial: '974', flag: '🇶🇦' },
  { code: 'RE', name: "Réunion", dial: '262', flag: '🇷🇪' },
  { code: 'RO', name: "Romania", dial: '40', flag: '🇷🇴', len: 9 },
  { code: 'RS', name: "Serbia", dial: '381', flag: '🇷🇸' },
  { code: 'RU', name: "Russia", dial: '7', flag: '🇷🇺', len: 10 },
  { code: 'RW', name: "Rwanda", dial: '250', flag: '🇷🇼' },
  { code: 'SA', name: "Saudi Arabia", dial: '966', flag: '🇸🇦', len: 9 },
  { code: 'SB', name: "Solomon Islands", dial: '677', flag: '🇸🇧' },
  { code: 'SC', name: "Seychelles", dial: '248', flag: '🇸🇨' },
  { code: 'SD', name: "Sudan", dial: '249', flag: '🇸🇩' },
  { code: 'SE', name: "Sweden", dial: '46', flag: '🇸🇪', len: [7, 9] },
  { code: 'SG', name: "Singapore", dial: '65', flag: '🇸🇬', len: 8 },
  { code: 'SH', name: "St. Helena", dial: '290', flag: '🇸🇭' },
  { code: 'SI', name: "Slovenia", dial: '386', flag: '🇸🇮' },
  { code: 'SJ', name: "Svalbard & Jan Mayen", dial: '47', flag: '🇸🇯' },
  { code: 'SK', name: "Slovakia", dial: '421', flag: '🇸🇰' },
  { code: 'SL', name: "Sierra Leone", dial: '232', flag: '🇸🇱' },
  { code: 'SM', name: "San Marino", dial: '378', flag: '🇸🇲' },
  { code: 'SN', name: "Senegal", dial: '221', flag: '🇸🇳', len: 9 },
  { code: 'SO', name: "Somalia", dial: '252', flag: '🇸🇴' },
  { code: 'SR', name: "Suriname", dial: '597', flag: '🇸🇷' },
  { code: 'SS', name: "South Sudan", dial: '211', flag: '🇸🇸' },
  { code: 'ST', name: "São Tomé & Príncipe", dial: '239', flag: '🇸🇹' },
  { code: 'SV', name: "El Salvador", dial: '503', flag: '🇸🇻' },
  { code: 'SX', name: "Sint Maarten", dial: '1', flag: '🇸🇽' },
  { code: 'SY', name: "Syria", dial: '963', flag: '🇸🇾' },
  { code: 'SZ', name: "Eswatini", dial: '268', flag: '🇸🇿' },
  { code: 'TC', name: "Turks & Caicos Islands", dial: '1', flag: '🇹🇨' },
  { code: 'TD', name: "Chad", dial: '235', flag: '🇹🇩' },
  { code: 'TG', name: "Togo", dial: '228', flag: '🇹🇬' },
  { code: 'TH', name: "Thailand", dial: '66', flag: '🇹🇭', len: 9 },
  { code: 'TJ', name: "Tajikistan", dial: '992', flag: '🇹🇯' },
  { code: 'TK', name: "Tokelau", dial: '690', flag: '🇹🇰' },
  { code: 'TL', name: "Timor-Leste", dial: '670', flag: '🇹🇱' },
  { code: 'TM', name: "Turkmenistan", dial: '993', flag: '🇹🇲' },
  { code: 'TN', name: "Tunisia", dial: '216', flag: '🇹🇳', len: 8 },
  { code: 'TO', name: "Tonga", dial: '676', flag: '🇹🇴' },
  { code: 'TR', name: "Türkiye", dial: '90', flag: '🇹🇷', len: 10 },
  { code: 'TT', name: "Trinidad & Tobago", dial: '1', flag: '🇹🇹' },
  { code: 'TV', name: "Tuvalu", dial: '688', flag: '🇹🇻' },
  { code: 'TW', name: "Taiwan", dial: '886', flag: '🇹🇼', len: 9 },
  { code: 'TZ', name: "Tanzania", dial: '255', flag: '🇹🇿' },
  { code: 'UA', name: "Ukraine", dial: '380', flag: '🇺🇦', len: 9 },
  { code: 'UG', name: "Uganda", dial: '256', flag: '🇺🇬' },
  { code: 'US', name: "United States", dial: '1', flag: '🇺🇸', len: 10 },
  { code: 'UY', name: "Uruguay", dial: '598', flag: '🇺🇾' },
  { code: 'UZ', name: "Uzbekistan", dial: '998', flag: '🇺🇿' },
  { code: 'VA', name: "Vatican City", dial: '39', flag: '🇻🇦' },
  { code: 'VC', name: "St. Vincent & Grenadines", dial: '1', flag: '🇻🇨' },
  { code: 'VE', name: "Venezuela", dial: '58', flag: '🇻🇪' },
  { code: 'VG', name: "British Virgin Islands", dial: '1', flag: '🇻🇬' },
  { code: 'VI', name: "U.S. Virgin Islands", dial: '1', flag: '🇻🇮' },
  { code: 'VN', name: "Vietnam", dial: '84', flag: '🇻🇳', len: 9 },
  { code: 'VU', name: "Vanuatu", dial: '678', flag: '🇻🇺' },
  { code: 'WF', name: "Wallis & Futuna", dial: '681', flag: '🇼🇫' },
  { code: 'WS', name: "Samoa", dial: '685', flag: '🇼🇸' },
  { code: 'YE', name: "Yemen", dial: '967', flag: '🇾🇪' },
  { code: 'YT', name: "Mayotte", dial: '262', flag: '🇾🇹' },
  { code: 'ZA', name: "South Africa", dial: '27', flag: '🇿🇦', len: 9 },
  { code: 'ZM', name: "Zambia", dial: '260', flag: '🇿🇲' },
  { code: 'ZW', name: "Zimbabwe", dial: '263', flag: '🇿🇼' },
]

export function findCountry(code: string): Country | undefined {
  return COUNTRIES.find((c) => c.code === code)
}

/**
 * Verifie un numero pour un pays donne.
 *
 * Ce que ca attrape : un indicatif qui ne correspond pas au pays choisi, et
 * un nombre de chiffres aberrant. C'est l'essentiel des fautes de frappe.
 *
 * Ce que ca n'attrape PAS : un numero bien forme mais attribue a personne,
 * ou un prefixe d'operateur inexistant. Le verifier demanderait d'embarquer
 * la base complete des plans de numerotation — plusieurs centaines de
 * kilo-octets sur une page publique, pour un formulaire de prise de contact.
 * Le jeu n'en vaut pas la chandelle : un commercial rappelle, il verra bien.
 */
export function checkPhone(
  raw: string,
  countryCode: string,
): { ok: true } | {
  ok: false
  /** En anglais. Pour un texte traduit, partir de `code`. */
  reason: string
  code: 'country' | 'short' | 'long' | 'length'
  /** Nombre de chiffres attendu, avec `length` seulement. */
  attendu?: string
} {
  const country = findCountry(countryCode)
  if (!country) return { ok: false, reason: 'Select a country first', code: 'country' }

  const digits = raw.replace(/\D/g, '')
  if (!digits) return { ok: true } // Le telephone reste facultatif.

  const national = toNational(digits, country.dial)

  if (national.length < 4) {
    return { ok: false, reason: 'This number looks too short', code: 'short' }
  }
  // E.164 plafonne a 15 chiffres, indicatif compris.
  if (country.dial.length + national.length > 15) {
    return { ok: false, reason: 'This number looks too long', code: 'long' }
  }

  if (country.len !== undefined) {
    const [min, max] = Array.isArray(country.len)
      ? country.len
      : [country.len, country.len]
    if (national.length < min || national.length > max) {
      const attendu = min === max ? `${min}` : `${min}–${max}`
      return {
        ok: false,
        reason: `${country.name} numbers have ${attendu} digits`,
        code: 'length',
        attendu,
      }
    }
  }

  return { ok: true }
}

/**
 * Ramene une saisie au numero national.
 *
 * Trois facons d'ecrire le meme numero camerounais : « 691234567 »,
 * « +237691234567 » et « 00237691234567 ». Le prefixe « 00 » est la forme
 * composee depuis un fixe en Europe et en Afrique — sans le retirer, on le
 * prenait pour le debut du numero et on rajoutait l'indicatif par-dessus.
 */
function toNational(digits: string, dial: string): string {
  const sansPrefixe = digits.startsWith('00') ? digits.slice(2) : digits
  return sansPrefixe.startsWith(dial) ? sansPrefixe.slice(dial.length) : sansPrefixe
}

/** Mise en forme E.164 pour l'enregistrement : « +237691234567 ». */
export function toE164(raw: string, countryCode: string): string {
  const country = findCountry(countryCode)
  if (!country) return raw.trim()
  const digits = raw.replace(/\D/g, '')
  if (!digits) return ''
  return `+${country.dial}${toNational(digits, country.dial)}`
}
