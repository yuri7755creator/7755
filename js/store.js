import { scriptUrl } from '../config.js';

export function demoStore() {
  const KEY = 'demoChars', originals = new Map();
  let list = [];
  try { list = JSON.parse(localStorage.getItem(KEY)) || []; } catch {}
  const flush = () => localStorage.setItem(KEY, JSON.stringify(list));
  const put = c => {
    const old = list;
    list = [c, ...list.filter(x => x.id !== c.id)];
    try { flush(); } catch { list = old; throw new Error('試用模式的瀏覽器空間已滿'); }
  };
  return {
    start(cb) { cb({ uid: 'demo', name: '試用者' }); },
    async list() { return [...list]; },
    async save(id, data) {
      id = id || crypto.randomUUID();
      const { keep, text, ...rest } = data, before = list.find(x => x.id === id);
      const c = { ...rest, id, images: (before?.images || []).filter(i => keep.includes(i.id)) };
      put(c);
      return c;
    },
    async addImage(id, file, meta) {
      const c = { ...list.find(x => x.id === id) }, imageId = crypto.randomUUID();
      originals.set(imageId, new Uint8Array(await file.arrayBuffer()));
      c.images = [...c.images, { id: imageId, ext: meta.ext, thumb: meta.thumb }];
      if (meta.isCover) c.cover = imageId;
      put(c);
      return c;
    },
    async remove(id) { list = list.filter(c => c.id !== id); flush(); },
    async fetchImage(url) { const r = await fetch(url); if (!r.ok) throw new Error('抓取失敗'); const b = await r.blob(); return new File([b], 'image', { type: b.type }); },
    async getImage(c, imageId) { const b = originals.get(imageId); if (!b) throw new Error('試用模式重新整理後不保留原圖'); return b; }
  };
}

const toBase64 = file => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.split(',')[1]); r.onerror = () => no(r.error); r.readAsDataURL(file); });
const fromBase64 = text => Uint8Array.from(atob(text), x => x.charCodeAt(0));

export function driveStore() {
  const KEY = 'session';
  let session = null, notify;
  try { session = JSON.parse(localStorage.getItem(KEY)); } catch {}
  const setSession = s => {
    session = s;
    try { s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); } catch {}
    notify(s && s.user);
  };
  async function call(action, body = {}) {
    const res = await fetch(scriptUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, token: session?.token, ...body }) });
    const out = await res.json();
    if (out.error) { if (out.expired) setSession(null); throw new Error(out.error); }
    return out;
  }
  return {
    start(cb) { notify = cb; cb(session && session.user); },
    async login(account, password) { setSession(await call('login', { account, password })); },
    async register(name, account, password, birthday) { setSession(await call('register', { name, account, password, birthday })); },
    async recover(name, birthday, password) { const out = await call('recover', { name, birthday, password }); setSession({ token: out.token, user: out.user }); return out.account; },
    logout() { setSession(null); },
    async list() { return (await call('list')).list; },
    async save(id, data) { return (await call('save', { id, data })).character; },
    async addImage(id, file, meta) { return (await call('addImage', { id, image: { ...meta, type: file.type, data: await toBase64(file) } })).character; },
    async remove(id) { await call('remove', { id }); },
    async fetchImage(url) {
      try {
        const res = await fetch(url);
        if (!res.ok) throw new Error('HTTP ' + res.status);
        const blob = await res.blob();
        if (!blob.type.startsWith('image/')) throw new Error('不是圖片');
        return new File([blob], 'image', { type: blob.type });
      } catch {
        const out = await call('image', { url });
        const bytes = fromBase64(out.data);
        return new File([bytes], 'image', { type: out.type || 'image/jpeg' });
      }
    },
    async getImage(c, imageId) { return fromBase64((await call('getImage', { id: c.id, imageId })).data); }
  };
}
