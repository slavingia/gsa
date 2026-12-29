// Runs before anything else in this app, so the code it shares with the others knows which one it is in.
import { nameApp } from '../src/apps/which';
import { dress } from '../src/look';

nameApp('america');
dress();
