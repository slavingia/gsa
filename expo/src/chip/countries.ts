// The three-letter codes a passport's machine readable zone uses for its issuing state (ICAO Doc 9303, Part 3),
// mapped to the two-letter ISO 3166 codes country signing certificates carry. Only the states in the master list
// are here. Most codes are ISO 3166 alpha-3; Germany ("D"), Kosovo ("RKS"), the EU ("EUE") and the UN ("UNO")
// use ICAO's own.
const ALPHA2: Record<string, string> = {
  AND: 'AD', ARE: 'AE', ATG: 'AG', ALB: 'AL', AGO: 'AO', ARG: 'AR', AUT: 'AT', AUS: 'AU', AZE: 'AZ', BIH: 'BA',
  BRB: 'BB', BGD: 'BD', BEL: 'BE', BGR: 'BG', BHR: 'BH', BEN: 'BJ', BMU: 'BM', BRA: 'BR', BHS: 'BS', BWA: 'BW',
  BLR: 'BY', BLZ: 'BZ', CAN: 'CA', CHE: 'CH', CIV: 'CI', CHL: 'CL', CMR: 'CM', CHN: 'CN', COL: 'CO', CRI: 'CR',
  CYP: 'CY', CZE: 'CZ', D: 'DE', DEU: 'DE', DNK: 'DK', DMA: 'DM', DZA: 'DZ', ECU: 'EC', EST: 'EE', ESP: 'ES',
  EUE: 'EU', FIN: 'FI', FJI: 'FJ', FRA: 'FR', GBR: 'GB', GBD: 'GB', GBN: 'GB', GBO: 'GB', GBS: 'GB', GBP: 'GB',
  GEO: 'GE', GRC: 'GR', HRV: 'HR', HUN: 'HU', IDN: 'ID', IRL: 'IE', ISR: 'IL', IND: 'IN', IRQ: 'IQ', ISL: 'IS',
  ITA: 'IT', JAM: 'JM', JPN: 'JP', KEN: 'KE', KNA: 'KN', KOR: 'KR', RKS: 'KS', KWT: 'KW', LBN: 'LB', LIE: 'LI',
  LTU: 'LT', LUX: 'LU', LVA: 'LV', MAR: 'MA', MCO: 'MC', MDA: 'MD', MNE: 'ME', MKD: 'MK', MNG: 'MN', MLT: 'MT',
  MDV: 'MV', MEX: 'MX', MYS: 'MY', MOZ: 'MZ', NAM: 'NA', NLD: 'NL', NOR: 'NO', NPL: 'NP', NZL: 'NZ', OMN: 'OM',
  PAN: 'PA', PER: 'PE', PHL: 'PH', POL: 'PL', PRT: 'PT', QAT: 'QA', ROU: 'RO', SRB: 'RS', RUS: 'RU', RWA: 'RW',
  SAU: 'SA', SYC: 'SC', SWE: 'SE', SGP: 'SG', SVN: 'SI', SVK: 'SK', SMR: 'SM', TGO: 'TG', THA: 'TH', TJK: 'TJ',
  TLS: 'TL', TKM: 'TM', TUR: 'TR', TWN: 'TW', TZA: 'TZ', UKR: 'UA', UGA: 'UG', UNO: 'UN', UNA: 'UN', USA: 'US',
  URY: 'UY', UZB: 'UZ', VAT: 'VA', VCT: 'VC', VNM: 'VN', ZWE: 'ZW',
};

/** The two-letter code for a zone's issuing state, or null for a state not in the table. */
export const alpha2 = (issuingState: string): string | null => ALPHA2[issuingState.replace(/</g, '')] ?? null;
