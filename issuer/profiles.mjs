import { unb64 } from './bytes.mjs';
import { AAMVA_NS, fullDate, MDL, MDL_NS, MSO_MDOC } from './mdoc.mjs';
import { SD_JWT } from './sdjwt.mjs';

export const PORTRAIT = unb64('/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDABQODxIPDRQSEBIXFRQYHjIhHhwcHj0sLiQySUBMS0dARkVQWnNiUFVtVkVGZIhlbXd7gYKBTmCNl4x9lnN+gXz/wAALCAAeABgBAREA/8QAGQAAAgMBAAAAAAAAAAAAAAAABAUBAgMG/8QAJRABAAEEAAUEAwAAAAAAAAAAAQIAAwQRBRIhMTITFEGRIlGx/9oACAEBAAA/AH9CS4hYjc5fyQdcwdKKEQR2PZKi4SlbnGLqSIP6a59EUTSdxp5iRlDGtxn5a+fiq5eSY1sdbnLxKWSy7krvqMbe9j4H970xw8z3G4yNTOvTslAcRkuXIXpEA+qGrXFkxybSOnmD7r//2Q==');

export const VCT = {
  person: 'urn:login-wallet-concept:verified-person:1',
  sedi: 'urn:login-wallet-concept:state-endorsed-identity:1',
};

export const DEMO_KEY_STORAGE = 'urn:login-wallet-concept:key-storage:browser-not-extractable';
export const HARDWARE_KEY_STORAGE = ['iso_18045_high', 'iso_18045_moderate'];

export const RESIDENT = {
  id: 'riley',
  given_name: 'Riley',
  family_name: 'Okafor',
  birth_date: '1994-04-12',
  california: { document_number: 'I7284519', issue_date: '2023-08-21', expiry_date: '2029-04-12', address: '1180 Marlowe St', city: 'Fresno', postal_code: '93704' },
  utah: { address: '55 Canyon Wren Way', city: 'Lehi', postal_code: '84043' },
  verified_at: '2025-03-02',
};

const years = (birth, now) => {
  const [y, m, d] = birth.split('-').map(Number);
  const age = now.getUTCFullYear() - y - (now.getUTCMonth() + 1 < m || (now.getUTCMonth() + 1 === m && now.getUTCDate() < d) ? 1 : 0);
  return age;
};

const proof = (keyStorage) => ({ jwt: { proof_signing_alg_values_supported: ['ES256'], key_attestations_required: { key_storage: keyStorage } } });

const shown = (name, path) => ({ path, display: [{ name, locale: 'en-US' }] });

function californiaCard(record, now, driving) {
  const c = record.california;
  return {
    [MDL_NS]: {
      family_name: record.family_name,
      given_name: record.given_name,
      birth_date: fullDate(record.birth_date),
      issue_date: fullDate(c.issue_date),
      expiry_date: fullDate(c.expiry_date),
      issuing_country: 'US',
      issuing_authority: 'Stand-in for California DMV',
      issuing_jurisdiction: 'US-CA',
      document_number: c.document_number,
      portrait: PORTRAIT,
      driving_privileges: driving ? [new Map([['vehicle_category_code', 'B'], ['issue_date', fullDate(c.issue_date)], ['expiry_date', fullDate(c.expiry_date)]])] : [],
      un_distinguishing_sign: 'USA',
      resident_address: c.address,
      resident_city: c.city,
      resident_state: 'CA',
      resident_postal_code: c.postal_code,
      resident_country: 'US',
      age_over_18: years(record.birth_date, now) >= 18,
      age_over_21: years(record.birth_date, now) >= 21,
    },
    [AAMVA_NS]: {
      domestic_driving_privileges: driving ? [new Map([['domestic_vehicle_class', new Map([['domestic_vehicle_class_code', 'C'], ['domestic_vehicle_class_description', 'Class C']])]])] : [],
      family_name_truncation: 'N',
      given_name_truncation: 'N',
      sex: 9,
      DHS_compliance: 'F',
    },
  };
}

const ID_CLAIMS = [
  shown('Given name', [MDL_NS, 'given_name']),
  shown('Family name', [MDL_NS, 'family_name']),
  shown('Date of birth', [MDL_NS, 'birth_date']),
  shown('Photo', [MDL_NS, 'portrait']),
  shown('Card number', [MDL_NS, 'document_number']),
  shown('Address', [MDL_NS, 'resident_address']),
  shown('Expires', [MDL_NS, 'expiry_date']),
];

export const TENANTS = {
  login: {
    name: 'Login.gov',
    organization: 'Login.gov (concept, not the real service)',
    grants: ['authorization_code', 'pre-authorized_code'],
    configurations: {
      verified_person: {
        format: SD_JWT,
        vct: VCT.person,
        scope: 'verified_person',
        display: 'Verified person',
        claims: [shown('Given name', ['given_name']), shown('Family name', ['family_name']), shown('Date of birth', ['birthdate']), shown('Current address', ['address']), shown('Verified on', ['verified_at'])],
        days: 90,
        build: (record) => ({
          claims: { vct: VCT.person },
          selective: {
            given_name: record.given_name,
            family_name: record.family_name,
            birthdate: record.birth_date,
            address: { street_address: record.utah.address, locality: record.utah.city, region: 'UT', postal_code: record.utah.postal_code, country: 'US' },
            verified_at: record.verified_at,
          },
        }),
      },
    },
  },
  ca: {
    name: 'California DMV',
    organization: 'Stand-in for California DMV (concept)',
    grants: ['authorization_code'],
    configurations: {
      id_card: {
        format: MSO_MDOC,
        doctype: MDL,
        scope: 'ca_id_card',
        display: 'California ID card',
        claims: ID_CLAIMS,
        days: 30,
        build: (record, now) => ({ namespaces: californiaCard(record, now, false) }),
      },
      driver_license: {
        format: MSO_MDOC,
        doctype: MDL,
        scope: 'ca_driver_license',
        display: 'California driver’s license',
        claims: [...ID_CLAIMS, shown('Driving privileges', [MDL_NS, 'driving_privileges'])],
        days: 30,
        build: (record, now) => ({ namespaces: californiaCard(record, now, true) }),
      },
    },
  },
  ut: {
    name: 'Utah',
    organization: 'Stand-in for Utah’s digital identity program (concept)',
    grants: ['authorization_code'],
    proofing: {
      credentials: [
        { id: 'previous_state', format: MSO_MDOC, doctype: MDL, tenant: 'ca', claims: { [MDL_NS]: ['family_name', 'given_name', 'birth_date', 'document_number', 'issuing_jurisdiction'] } },
        { id: 'verified_person', format: SD_JWT, vct: VCT.person, tenant: 'login', claims: ['given_name', 'family_name', 'birthdate', 'address'] },
      ],
    },
    configurations: {
      state_identity: {
        format: SD_JWT,
        vct: VCT.sedi,
        scope: 'ut_state_identity',
        display: 'Utah digital identity',
        claims: [shown('Given name', ['given_name']), shown('Family name', ['family_name']), shown('Date of birth', ['birthdate']), shown('Utah address', ['address']), shown('Over 18', ['age_over_18']), shown('Over 21', ['age_over_21'])],
        days: 30,
        build: (record, now) => ({
          claims: { vct: VCT.sedi },
          selective: {
            given_name: record.given_name,
            family_name: record.family_name,
            birthdate: record.birth_date,
            address: record.address,
            age_over_18: years(record.birth_date, now) >= 18,
            age_over_21: years(record.birth_date, now) >= 21,
          },
        }),
      },
    },
  },
};

export function metadataFor(tenant, id, issuer, keyStorage) {
  const config = TENANTS[tenant].configurations[id];
  const common = {
    format: config.format,
    scope: config.scope,
    cryptographic_binding_methods_supported: [config.format === MSO_MDOC ? 'cose_key' : 'jwk'],
    credential_signing_alg_values_supported: config.format === MSO_MDOC ? [-7] : ['ES256'],
    proof_types_supported: proof(keyStorage),
    credential_metadata: { display: [{ name: config.display, locale: 'en-US' }], claims: config.claims },
  };
  return config.format === MSO_MDOC ? { ...common, doctype: config.doctype } : { ...common, vct: config.vct };
}
