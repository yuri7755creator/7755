import { scriptUrl } from '../config.js';
import { h, safeUrl, safeImage, EXT, MIME, inCreator, tile } from './utils.js';
import { BASIC, GROUPS, parseCard, parseExtrasByHash, toText } from './parser.js';
import { demoStore, driveStore } from './store.js';
import { downloadZip } from './zip.js';

const app = document.getElementById('app'), top_ = document.getElementById('top');
const demo = !scriptUrl;
let store, user = null, chars = [], query = '', dirty = false;
const button = (text, onclick, cls = '') => h('button', { type: 'button', textContent: text, onclick, className: cls });
const field = (label, input) => h('label', {}, label, input);
const picture = (c, cls) => safeImage(c.avatar) ? h('img', { src: c.avatar, alt: c.name, className: cls }) : h('div', { className: cls === 'big' ? '' : 'ph' });

function showError(e) { alert('發生錯誤：' + e.message); }
async function run(btn, fn) {
  btn.disabled = true;
  try { await fn(); } catch (e) { showError(e); }
  btn.disabled = false;
}

function header() {
  top_.replaceChildren();
  if (user) top_.append(button('我的角色', () => go(''), 'sub'), button('＋ 新增角色', () => go('new')));
  if (user && !demo) top_.append(button('登出', () => store.logout(), 'sub'));
}

let mode = 'login';
function loginView() {
  const reg = mode === 'register', forgot = mode === 'recover';
  const name = h('input', { maxLength: 20 });
  const account = h('input', { autocomplete: 'username', maxLength: 20, autocapitalize: 'none' });
  const pass = h('input', { type: 'password', autocomplete: mode === 'login' ? 'current-password' : 'new-password' });
  const birthday = h('input', { type: 'date' });
  const title = reg ? '申請帳號' : forgot ? '找回帳號／重設密碼' : '登入';
  const ok = button(reg ? '申請帳號' : forgot ? '重設密碼' : '登入', () => run(ok, async () => {
    if (reg) await store.register(name.value.trim(), account.value.trim(), pass.value, birthday.value);
    else if (forgot) alert('密碼已更新。你的帳號是：' + await store.recover(name.value.trim(), birthday.value, pass.value));
    else await store.login(account.value.trim(), pass.value);
  }));
  const to = (m, text) => button(text, () => { mode = m; loginView(); }, 'sub');
  app.replaceChildren(h('h2', { textContent: title }),
    reg ? field('名稱', name) : forgot ? field('名稱', name) : '',
    forgot ? '' : field('帳號', account),
    reg || forgot ? field('生日', birthday) : '',
    field(forgot ? '新密碼' : '密碼', pass),
    h('div', { className: 'row' }, ok,
      mode === 'login' ? to('register', '申請帳號') : to('login', '回登入'),
      mode === 'login' ? to('recover', '忘記帳號密碼') : ''));
}

function homeView() {
  const grid = h('div', { className: 'grid' });
  const visible = () => chars.filter(c => (c.name + ' ' + c.intro).toLowerCase().includes(query.toLowerCase()));
  const draw = () => {
    grid.replaceChildren(...visible().map(c => tile('button', c, c.detail?.basic?.line, { type: 'button', onclick: () => go('c/' + c.id) })));
    if (!grid.children.length) grid.append(h('p', { textContent: '目前沒有角色' }));
  };
  const search = h('input', { placeholder: '搜尋', value: query, oninput: e => { query = e.target.value; draw(); } });
  const pack = button('打包下載（ZIP）', () => run(pack, async () => {
    const list = visible();
    if (!list.length) return alert('沒有可下載的角色');
    await downloadZip(list, store);
  }), 'sub');
  app.replaceChildren(search, h('div', { className: 'row' }, pack), grid);
  draw();
}

function copyButton(text) {
  const b = button('複製', async () => {
    try { await navigator.clipboard.writeText(text); b.textContent = '已複製'; } catch { alert('複製失敗，請長按文字複製'); }
  }, 'sub');
  return b;
}
function detailView(c) {
  const d = c.detail || {};
  const content = text => [h('div', { className: 'text', textContent: text }), h('div', { className: 'row' }, copyButton(text))];
  const block = (title, text) => text ? h('section', {}, h('h3', { textContent: title }), ...content(text)) : null;
  const fold = (title, text) => text ? h('details', {}, h('summary', { textContent: title }), ...content(text)) : null;
  const url = safeUrl(c.link);
  const zip = button('下載這個角色', () => run(zip, () => downloadZip([c], store)), 'sub');
  const del = button('刪除', () => confirm('確定刪除「' + c.name + '」？無法復原') && run(del, async () => {
    await store.remove(c.id); chars = chars.filter(x => x.id !== c.id); go('');
  }), 'sub');
  const actions = h('div', { className: 'row' },
    url ? h('a', { className: 'btn', href: url, target: '_blank', rel: 'noopener noreferrer', textContent: '角色連結' }) : '',
    zip,
    button('編輯', () => go('e/' + c.id)),
    del
  );
  app.replaceChildren(
    safeImage(c.avatar) ? picture(c, 'big') : '',
    h('h2', { textContent: c.name }),
    actions,
    ...[block('基本設定', BASIC.slice(1).filter(([k]) => d.basic?.[k]).map(([k, label]) => label + '：' + d.basic[k]).join('\n')),
      block('介紹', c.intro),
      fold('情境', d.opening), fold('對話', d.dialogue),
      fold('提示詞', d.prompt), fold('喜歡', d.likes), fold('不喜歡', d.dislikes),
      ...GROUPS.flatMap(([k, label]) => (d[k] || []).map(x => fold(label + '｜' + x.title, x.content)))].filter(Boolean)
  );
}

async function shrink(file, sizes = [[480, .75], [400, .7], [320, .65]], limit = 60000) {
  const img = await createImageBitmap(file);
  for (const [max, q] of sizes) {
    const r = Math.min(1, max / Math.max(img.width, img.height));
    const cv = h('canvas', { width: Math.round(img.width * r), height: Math.round(img.height * r) });
    const g = cv.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height);
    g.drawImage(img, 0, 0, cv.width, cv.height);
    const out = cv.toDataURL('image/jpeg', q);
    if (out.length < limit) return out;
  }
  throw new Error('圖片太大，請換一張');
}

function formView(c) {
  const pics = (c?.images || []).map(i => ({ ...i }));
  let cover = pics.find(p => p.id === c?.cover) || pics[0] || null;
  const d = c?.detail || {};
  const counted = (tag, value, max) => {
    const input = h(tag, { value: value || '' }), count = h('small', { className: 'count' });
    const update = () => { count.textContent = input.value.length + (max ? ' / ' + max : ' 字'); count.classList.toggle('over', !!max && input.value.length > max); };
    input.addEventListener('input', update); update();
    return { input, nodes: [input, count], set: v => { input.value = v || ''; update(); } };
  };
  const one = (tag, value) => counted(tag, value);
  const basic = Object.fromEntries(BASIC.map(([k]) => [k, one('input', k === 'name' ? c?.name : d.basic?.[k])]));
  const intro = one('textarea', c?.intro), prompt = one('textarea', d.prompt), likes = one('textarea', d.likes),
    dislikes = one('textarea', d.dislikes), opening = one('textarea', d.opening), dialogue = one('textarea', d.dialogue);
  const link = h('input', { type: 'url', placeholder: 'https://', value: c?.link || '' });
  const groups = Object.fromEntries(GROUPS.map(([k, label]) => {
    const list = h('div');
    const add = (title, content) => {
      const t = counted('input', title, 0), v = counted('textarea', content, 0);
      t.input.placeholder = '標題'; v.input.placeholder = '內容'; t.input.className = 'st'; v.input.className = 'sc';
      const sec = h('div', { className: 'sec' }, ...t.nodes, ...v.nodes);
      sec.append(button('移除', () => { sec.remove(); dirty = true; }, 'sub'));
      list.append(sec);
    };
    (d[k] || []).forEach(x => add(x.title, x.content));
    if (k !== 'extras' && !list.children.length) add();
    return [k, { list, add, node: h('section', {}, h('h3', { textContent: label }), list, h('div', { className: 'row' }, button('＋ 新增一組', () => add(), 'sub'))) }];
  }));
  const read = k => [...groups[k].list.children].map(s => ({ title: s.querySelector('.st').value.trim(), content: s.querySelector('.sc').value })).filter(x => x.title || x.content);
  const gallery = h('div', { className: 'pics' });
  const drawPics = () => gallery.replaceChildren(...pics.map(p => h('div', {},
    h('img', { src: safeImage(p.thumb), alt: '點選設為頭像', className: p === cover ? 'on' : '', onclick: () => { cover = p; dirty = true; drawPics(); } }),
    h('small', { textContent: p === cover ? '頭像' : '設為頭像' }),
    button('移除', () => { pics.splice(pics.indexOf(p), 1); if (cover === p) cover = pics[0] || null; dirty = true; drawPics(); }, 'sub'))));
  const addPicture = async f => {
    if (f.size > 8 * 1024 * 1024) throw new Error(f.name + ' 超過 8 MB');
    const p = { file: f, ext: EXT[f.type] || 'img', thumb: await shrink(f, [[160, .7], [120, .65]], 12000) };
    pics.push(p); cover = cover || p; dirty = true; drawPics();
  };
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, onchange: async () => {
    for (const f of file.files) try { await addPicture(f); } catch (e) { showError(e); }
    file.value = '';
  } });
  const imgUrl = h('input', { type: 'url', placeholder: 'https://...（貼上圖片網址）', style: 'flex:1;margin:0' });
  const addUrlBtn = button('加入網址圖片', () => run(addUrlBtn, async () => {
    const u = imgUrl.value.trim();
    if (!u) return alert('請貼上圖片網址');
    if (!safeUrl(u)) return alert('網址要以 http:// 或 https:// 開頭');
    try {
      await addPicture(await store.fetchImage(u));
      imgUrl.value = '';
    } catch {
      alert('無法抓取這張圖片（可能被網站防盜連或網址不是圖片），請手動下載後上傳。');
    }
  }), 'sub');
  addUrlBtn.style.whiteSpace = 'nowrap';
  const imgUrlRow = h('div', { className: 'row', style: 'margin-top:6px;flex-wrap:nowrap;align-items:center' }, imgUrl, addUrlBtn);
  drawPics();
  const paste = h('textarea', { placeholder: '貼上角色文檔' });
  const extraPaste = h('textarea', { placeholder: '# 標題\n內容\n\n# 另一個標題\n內容' });
  const splitExtraFlag = h('input', { type: 'checkbox', style: 'width:auto;margin:0' });
  const extraBox = h('label', { hidden: true }, '自訂附加資訊（用 # 分項）', extraPaste);
  const pasteGrid = h('div', { className: 'panel' }, h('label', {}, '角色文檔', paste), extraBox);
  splitExtraFlag.onchange = () => {
    extraBox.hidden = !splitExtraFlag.checked;
    pasteGrid.className = splitExtraFlag.checked ? 'panel two' : 'panel';
  };
  const split = button('自動分欄', () => run(split, async () => {
    const useExtra = splitExtraFlag.checked;
    const r = parseCard(paste.value, { skipExtras: useExtra });
    if (!r) return alert('找不到「姓名:」，請確認貼上的內容');
    const extraList = useExtra ? parseExtrasByHash(extraPaste.value) : r.extras;
    const filled = basic.name.input.value || prompt.input.value || opening.input.value || dialogue.input.value;
    if (filled && !confirm('會覆蓋目前欄位，確定嗎？')) return;
    BASIC.forEach(([k]) => basic[k].set(r.basic[k]));
    intro.set(r.intro); prompt.set(r.prompt); likes.set(r.likes); dislikes.set(r.dislikes); opening.set(r.opening); dialogue.set(r.dialogue);
    groups.extras.list.replaceChildren();
    extraList.forEach(x => groups.extras.add(x.title, x.content));
    if (r.link !== undefined) {
      link.value = r.link;
      for (const k of ['events', 'secrets']) {
        groups[k].list.replaceChildren();
        r[k].forEach(x => groups[k].add(x.title, x.content));
        if (!r[k].length) groups[k].add();
      }
    }
    dirty = true;
    let note = '已分欄，附加資訊 ' + extraList.length + ' 組';
    if (r.imageUrl) {
      try { await addPicture(await store.fetchImage(r.imageUrl)); } catch { note += '\n圖片無法自動抓取，請手動上傳。'; }
    }
    alert(note);
  }), 'sub');
  const save = button('儲存到雲端', () => run(save, async () => {
    if (!basic.name.input.value.trim()) { openTab(0); return alert('請填姓名'); }
    if (link.value.trim() && !safeUrl(link.value.trim())) return alert('連結要以 http:// 或 https:// 開頭');
    let avatar = '';
    if (cover) {
      if (cover.file) avatar = await shrink(cover.file);
      else if (cover.id === c?.cover) avatar = c.avatar;
      else avatar = await shrink(new File([await store.getImage(c, cover.id)], 'image', { type: MIME[cover.ext] || '' }));
    }
    const data = {
      owner: user.uid, ownerName: user.name, name: basic.name.input.value.trim(), intro: intro.input.value,
      link: link.value.trim(), avatar, cover: cover?.id || '', keep: pics.filter(p => p.id).map(p => p.id), updatedAt: Date.now(),
      detail: {
        basic: Object.fromEntries(BASIC.slice(1).map(([k]) => [k, basic[k].input.value])),
        prompt: prompt.input.value, likes: likes.input.value, dislikes: dislikes.input.value, opening: opening.input.value, dialogue: dialogue.input.value,
        extras: read('extras'), events: read('events'), secrets: read('secrets')
      }
    };
    data.text = toText(data);
    let saved = await store.save(c?.id, data);
    const id = saved.id;
    const remember = () => { chars = [saved, ...chars.filter(x => x.id !== id)]; };
    remember();
    c = saved;
    for (const p of pics.filter(p => !p.id)) {
      saved = await store.addImage(id, p.file, { ext: p.ext, thumb: p.thumb, isCover: p === cover });
      p.id = saved.images[saved.images.length - 1].id;
      delete p.file;
      c = saved; remember();
    }
    dirty = false;
    go('c/' + id);
  }));
  const row = (label, f) => h('label', {}, label, ...f.nodes);
  const box = (...kids) => h('div', { className: 'box' }, ...kids);
  const boxed = (label, f) => box(row(label, f));
  const pages = [
    ['基本', [h('div', { className: 'box wide' }, field('上傳圖片', file), h('label', { style: 'margin-top:10px' }, '或貼上圖片網址', imgUrlRow), gallery), ...BASIC.map(([k, label]) => boxed(label, basic[k]))]],
    ['介紹', [box(field('連結', link)), boxed('敘述', intro)]],
    ['開場', [boxed('情境', opening), boxed('對話', dialogue)]],
    ['提示詞', [boxed('提示詞', prompt)]],
    ['喜好', [boxed('喜歡', likes), boxed('不喜歡', dislikes)]],
    ...GROUPS.map(([k, label]) => [label, [groups[k].node]])
  ];
  const panels = pages.map(([, nodes], i) => h('div', { className: i ? 'panel' : 'panel two', hidden: i > 0 }, ...nodes));
  const tabs = pages.map(([label], i) => button(label, () => openTab(i), i ? '' : 'on'));
  function openTab(i) {
    panels.forEach((p, n) => { p.hidden = n !== i; tabs[n].className = n === i ? 'on' : ''; });
  }
  const extraToggle = h('label', { style: 'display:inline-flex;align-items:center;gap:6px;cursor:pointer' }, splitExtraFlag, '自訂附加資訊');
  app.replaceChildren(h('h2', { textContent: c ? '編輯角色' : '新增角色' }),
    h('details', { open: !c }, h('summary', { textContent: '自動分欄' }), pasteGrid, h('div', { className: 'row', style: 'align-items:center' }, split, extraToggle)),
    h('div', { className: 'tabs' }, ...tabs), ...panels,
    h('div', { className: 'savebar' }, save));
  app.oninput = () => { dirty = true; };
}

let current = location.hash.slice(1);
function go(path) {
  const next = path ? 'creator/' + path : 'creator';
  if (location.hash.slice(1) === next) render(); else location.hash = next;
}
function render() {
  header();
  app.oninput = null;
  if (!user) return loginView();
  const [kind, id] = current.split('/').slice(1);
  const c = chars.find(x => x.id === id);
  if (kind === 'new') formView();
  else if (kind === 'c' && c) detailView(c);
  else if (kind === 'e' && c) formView(c);
  else homeView();
  if (demo) app.prepend(h('p', { className: 'note', textContent: '試用模式' }));
}
addEventListener('hashchange', () => {
  const next = location.hash.slice(1);
  if (next === current) return;
  if (dirty && !confirm('尚未儲存，確定離開？')) { location.hash = current; return; }
  dirty = false; current = next;
  if (inCreator()) { render(); scrollTo(0, 0); }
});
addEventListener('beforeunload', e => { if (dirty) e.preventDefault(); });

try {
  store = demo ? demoStore() : driveStore();
  store.start(async u => {
    user = u; chars = []; dirty = false;
    if (u) mode = 'login';
    if (u) app.textContent = '讀取中…';
    try { if (u) chars = (await store.list()).sort((a, b) => b.updatedAt - a.updatedAt); }
    catch (e) { showError(e); }
    render();
  });
} catch (e) { app.textContent = '無法連接雲端服務：' + e.message; }
