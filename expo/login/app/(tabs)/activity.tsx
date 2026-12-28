import { Activity } from '../../../src/screens/activity';
import { Sessions } from '../../components/sessions';

export default function LoginActivity() {
  return <Activity top={<Sessions />} />;
}
