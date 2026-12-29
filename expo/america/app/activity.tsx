import { Activity } from '../../src/screens/activity';
import { Sessions } from '../components/sessions';

/** What was shared, signed and signed in to, with the sessions that are still open at the top. */
export default function ActivityScreen() {
  return <Activity top={<Sessions />} />;
}
