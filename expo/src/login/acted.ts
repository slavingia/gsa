import { buildMrz } from '../chip/mrz';
import { SAMPLE_KEY } from '../chip/sample';

export const PERSON = { surname: 'LIMA', givenNames: 'ANA', state: 'BRA', born: '17 FEB 1991', number: SAMPLE_KEY.documentNumber };

export const ZONE = buildMrz({ issuingState: PERSON.state, surname: PERSON.surname, givenNames: PERSON.givenNames, nationality: PERSON.state, sex: '<', ...SAMPLE_KEY });
