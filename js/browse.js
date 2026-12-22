import { scriptUrl } from '../config.js';
import { h, safeUrl, safeImage, inCreator } from './utils.js';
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
  const stage = h('div'), dots = h('div', { className: 'dots' });
  let index = 0;
  const show = i => {
    index = i;
    const c = slides[i];
    stage.replaceChildren(h('a', { className: 'slide', href: href(c) }, picture(c),
      h('div', {}, h('h2', { textContent: c.name }), h('p', { textContent: quote(c) }))));
    dots.replaceChildren(...slides.map((_, n) => h('button', { type: 'button', ariaLabel: '第 ' + (n + 1) + ' 張', className: n === i ? 'on' : '', onclick: () => { show(n); play(); } })));
  };
  const play = () => {
    clearInterval(timer);
    if (slides.length > 1) timer = setInterval(() => show((index + 1) % slides.length), 4000);
  };
  show(0); play();
  return h('div', { className: 'slider' }, stage, slides.length > 1 ? dots : '');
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
      .map(x => h('a', { className: 'card', href: href(x) }, picture(x), h('b', { textContent: x.name }), h('small', { textContent: quote(x) }))));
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
