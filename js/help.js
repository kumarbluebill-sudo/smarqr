import { guideHtml } from './guide.js';
import { ICONS } from './icons.js';

document.getElementById('mark').innerHTML = ICONS.logo;
document.getElementById('guide').innerHTML = guideHtml();
