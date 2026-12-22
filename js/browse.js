import { scriptUrl } from '../config.js';
import { h, safeUrl, safeImage, inCreator, tile } from './utils.js';
const app = document.getElementById('browse');
let chars = [], query = '';
const picture = c => safeImage(c.avatar) ? h('img', { src: c.avatar, alt: c.name }) : h('div', { className: 'ph' });
const quote = c => c.line ?? c.detail?.basic?.line ?? '';
const href = c => '#c/' + encodeURIComponent(c.id);
let timer, slides = [];

function shuffle(list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}
function pick() {
  const groups = new Map();
  for (const c of shuffle([...chars])) groups.set(c.group || c.owner || c.id, c);
  return shuffle([...groups.values()]);
}
function slider() {
  if (!slides.length) return '';
  const track = h('div', { className: 'track' }, ...slides.map(c => tile('a', c, quote(c), { href: href(c) })));
  const move = (dir, step) => {
    const max = track.scrollWidth - track.clientWidth;
    if (dir > 0 && track.scrollLeft >= max - 2) track.scrollTo({ left: 0, behavior: 'smooth' });
    else if (dir < 0 && track.scrollLeft <= 2) track.scrollTo({ left: max, behavior: 'smooth' });
    else track.scrollBy({ left: dir * step, behavior: 'smooth' });
  };
  const play = () => {
    clearInterval(timer);
    timer = setInterval(() => move(1, track.firstChild.offsetWidth + 14), 4000);
  };
  const arrow = (dir, text, label, name) => h('button', { type: 'button', className: 'arrow ' + name, textContent: text, ariaLabel: label,
    onclick: () => { move(dir, track.clientWidth + 14); play(); } });
  play();
  return h('div', { className: 'slider' }, track, arrow(-1, '<', '上一頁', 'prev'), arrow(1, '>', '下一頁', 'next'));
}

async function load() {
  if (!scriptUrl) { try { return JSON.parse(localStorage.getItem('demoChars')) || []; } catch { return []; } }
  const res = await fetch(scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'public' }) });
  const out = await res.json();
  if (out.error) throw new Error(out.error);
  return out.list;
}
function render() {
  clearInterval(timer);
  const c = chars.find(x => x.id === location.hash.slice(3));
  scrollTo(0, 0);
  if (c) {
    const url = safeUrl(c.link);
    app.replaceChildren(h('a', { className: 'back', href: '#', textContent: '← 回列表' }),
      h('div', { className: 'profile' }, picture(c), h('div', {},
        h('h2', { textContent: c.name }),
        url ? h('p', {}, h('a', { className: 'btn', href: url, target: '_blank', rel: 'noopener noreferrer', textContent: '開啟角色連結' })) : '',
        quote(c) ? h('p', { className: 'quote', textContent: quote(c) }) : '',
        c.intro ? h('div', { className: 'text', textContent: c.intro }) : '')));
    return;
  }
  const grid = h('div', { className: 'grid' });
  const draw = () => {
    grid.replaceChildren(...chars.filter(x => (x.name + ' ' + x.intro + ' ' + quote(x)).toLowerCase().includes(query.toLowerCase()))
      .map(x => tile('a', x, quote(x), { href: href(x) })));
    if (!grid.children.length) grid.append(h('p', { textContent: '目前沒有角色' }));
  };
  app.replaceChildren(slider(), h('input', { placeholder: '搜尋', value: query, oninput: e => { query = e.target.value; draw(); } }), grid);
  draw();
}
let ready = false, stale = false;
async function show() {
  if (inCreator()) { stale = true; return; }
  if (!ready || stale) {
    stale = false;
    try { chars = await load(); slides = pick(); ready = true; }
    catch (e) { app.textContent = '讀取失敗：' + e.message; return; }
    if (inCreator()) return;
  }
  render();
}
addEventListener('hashchange', show);
stale = inCreator();
load().then(list => { chars = list; slides = pick(); ready = true; if (!inCreator()) render(); })
  .catch(e => { app.textContent = '讀取失敗：' + e.message; });
