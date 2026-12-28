import { look } from '../look';
import { BadgeFace, VeteranFace } from './faces/badge';
import { CertificateFace } from './faces/certificate';
import type { Print } from './faces/geometry';
import { LicenseFace } from './faces/license';
import { PaperFace } from './faces/paper';
import { ParksFace } from './faces/parks';
import { PassportFace } from './faces/passport';
import { StatementFace } from './faces/statement';

export function CardFace(props: Print) {
  switch (props.design) {
    case 'license': return <LicenseFace {...props} />;
    case 'passport': return <PassportFace {...props} />;
    case 'ssn': return <PaperFace {...props} />;
    case 'cac':
    case 'employee': return <BadgeFace {...props} />;
    case 'veteran': return <VeteranFace {...props} />;
    case 'parks': return <ParksFace {...props} />;
    // Login's own card is Login's everywhere. The rest are America's, and America prints them as certificates.
    case 'person': return <StatementFace {...props} design="person" />;
    default: return look().paper ? <CertificateFace {...props} design={props.design} /> : <StatementFace {...props} design={props.design} />;
  }
}
