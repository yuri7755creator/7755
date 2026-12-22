import { scriptUrl } from '../config.js';
import { h, safeUrl, safeImage, inCreator } from './utils.js';
const app = document.getElementById('browse');
let chars = [], query = '';
const picture = (c, cls) => safeImage(c.avatar)
  ? h('img', { src: c.avatar, alt: c.name, className: cls }) : cls === 'big' ? null : h('div', { className: 'ph' });

async function load() {
  if (!scriptUrl) { try { return JSON.parse(localStorage.getItem('demoChars')) || []; } catch { return []; } }
  const res = await fetch(scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'public' }) });
  const out = await res.json();
  if (out.error) throw new Error(out.error);
  return out.list;
}
function render() {
  const c = chars.find(x => x.id === location.hash.slice(3));
  scrollTo(0, 0);
  if (c) {
    const url = safeUrl(c.link);
    app.replaceChildren(...[h('p', {}, h('a', { href: '#', textContent: '← 回列表' })), picture(c, 'big'),
      h('h2', { textContent: c.name }), c.intro && h('div', { className: 'text', textContent: c.intro }),
      url && h('p', {}, h('a', { className: 'btn', href: url, target: '_blank', rel: 'noopener noreferrer', textContent: '開啟角色連結' }))].filter(Boolean));
    return;
  }
  const grid = h('div', { className: 'grid' });
  const draw = () => {
    grid.replaceChildren(...chars.filter(x => (x.name + ' ' + x.intro).toLowerCase().includes(query.toLowerCase()))
      .map(x => h('a', { className: 'card', href: '#c/' + encodeURIComponent(x.id) }, picture(x), h('div', { textContent: x.name }))));
    if (!grid.children.length) grid.append(h('p', { textContent: '目前沒有角色' }));
  };
  app.replaceChildren(h('input', { placeholder: '搜尋', value: query, oninput: e => { query = e.target.value; draw(); } }), grid);
  draw();
}
let ready = false, stale = false;
async function show() {
  if (inCreator()) { stale = true; return; }
  if (!ready || stale) {
    stale = false;
    try { chars = await load(); ready = true; }
    catch (e) { app.textContent = '讀取失敗：' + e.message; return; }
    if (inCreator()) return;
  }
  render();
}
addEventListener('hashchange', show);
stale = inCreator();
load().then(list => { chars = list; ready = true; if (!inCreator()) render(); })
  .catch(e => { app.textContent = '讀取失敗：' + e.message; });
