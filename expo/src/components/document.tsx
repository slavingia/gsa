import { BadgeFace, VeteranFace } from './faces/badge';
import type { Print } from './faces/geometry';
import { LicenseFace } from './faces/license';
import { StateIdFace } from './faces/stateid';
import { PaperFace } from './faces/paper';
import { ParksFace } from './faces/parks';
import { PassportFace } from './faces/passport';
import { StatementFace } from './faces/statement';

export function CardFace(props: Print) {
  switch (props.design) {
    case 'license': return <LicenseFace {...props} />;
    case 'calid':
    case 'sedi': return <StateIdFace {...props} design={props.design} />;
    case 'passport': return <PassportFace {...props} />;
    case 'ssn': return <PaperFace {...props} />;
    case 'cac':
    case 'employee': return <BadgeFace {...props} />;
    case 'veteran': return <VeteranFace {...props} />;
    case 'parks': return <ParksFace {...props} />;
    default: return <StatementFace {...props} design={props.design} />;
  }
}
