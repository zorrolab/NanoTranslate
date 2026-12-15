import './ui/appearance.js';
import './ui/illustration.js';
import './ui/dialogs.js';
import { readMode } from './ui/mode.js';
import { checkPair, checkModels } from './ui/models.js';
import { start } from './worker.js';

readMode();
checkPair();
checkModels();
start();
