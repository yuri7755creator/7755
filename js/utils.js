export function h(tag, props = {}, ...kids) {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...kids.filter(k => k !== null && k !== false));
  return e;
}
export const safeUrl = s => { try { const u = new URL(s); return /^https?:$/.test(u.protocol) ? u.href : ''; } catch { return ''; } };
export const safeImage = s => typeof s === 'string' && s.startsWith('data:image/jpeg;base64,') ? s : '';
export const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };
export const MIME = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };
export const inCreator = () => /^#creator(\/|$)/.test(location.hash);
export function tile(tag, c, line, props) {
  const image = safeImage(c.avatar) ? h('img', { src: c.avatar, alt: '' }) : h('span', { className: 'ph' });
  return h(tag, { ...props, className: 'card' }, image,
    h('span', { className: 'cap' }, h('b', { textContent: c.name }), h('small', { textContent: line || '' })));
}
