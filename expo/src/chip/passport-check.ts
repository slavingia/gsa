// What the sign-up story says about a passport that was really read. The first row is the reader's own verdict.
// The second is honest about the step this concept leaves out: nobody's face is matched to the photo.
import type { Proofing } from './proofing';

export type PassportRow = { title: string; sub: string; icon: 'doc' | 'person'; result: string; tone: 'good' | 'bad' | 'plain' };

export function passportRows(proof: Proofing): PassportRow[] {
  const valid = proof.genuine && proof.current;
  return [
    {
      title: 'Passport book',
      sub: !proof.genuine ? 'The chip’s signed data did not check out' : proof.current ? 'Signed by its country, checked on this phone' : 'Genuine, but past its expiry date',
      icon: 'doc',
      result: valid ? 'Valid' : proof.genuine ? 'Expired' : 'Not valid',
      tone: valid ? 'good' : 'bad',
    },
    {
      title: 'Photo on the chip',
      sub: proof.photo ? 'A face check would match against it. Not done here' : 'The chip gave no photo to match a face against',
      icon: 'person',
      result: proof.photo ? 'Read' : 'Missing',
      tone: proof.photo ? 'plain' : 'bad',
    },
  ];
}
