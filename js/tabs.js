import { inCreator } from './utils.js';

function show() {
  const creator = inCreator();
  for (const [name, on] of [['browse', !creator], ['creator', creator]]) {
    document.getElementById('view-' + name).hidden = !on;
    document.getElementById('tab-' + name).className = on ? 'on' : '';
  }
}
addEventListener('hashchange', show);
show();
