import { h, safeImage, MIME } from './utils.js';
import { toText } from './parser.js';

const crcTable = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc = b => { let c = ~0; for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
function zip(files) {
  const enc = new TextEncoder(), parts = [], central = [];
  const rec = (...f) => { const a = []; for (const [v, n] of f) for (let i = 0; i < n; i++) a.push((v >>> (8 * i)) & 255); return new Uint8Array(a); };
  let offset = 0;
  for (const [path, data] of files) {
    const name = enc.encode(path), sum = crc(data);
    const common = [[20, 2], [0x0800, 2], [0, 2], [0, 2], [0x21, 2], [sum, 4], [data.length, 4], [data.length, 4], [name.length, 2], [0, 2]];
    const local = rec([0x04034b50, 4], ...common);
    central.push(rec([0x02014b50, 4], [20, 2], ...common, [0, 2], [0, 2], [0, 2], [0, 4], [offset, 4]), name);
    parts.push(local, name, data);
    offset += local.length + name.length + data.length;
  }
  const size = central.reduce((s, a) => s + a.length, 0);
  return new Blob([...parts, ...central, rec([0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [offset, 4], [0, 2])], { type: 'application/zip' });
}
export async function downloadZip(list, store) {
  const enc = new TextEncoder(), files = [];
  for (const [i, c] of list.entries()) {
    const dir = String(i + 1).padStart(3, '0') + '_' + (c.name.replace(/[\\/:*?"<>|.\x00-\x1f]/g, '_').slice(0, 40)) + '/';
    files.push([dir + '資料.txt', enc.encode('\ufeff' + toText(c))]);
    for (const [n, p] of (c.images || []).entries()) files.push([dir + '圖片_' + (n + 1) + '.' + (MIME[p.ext] ? p.ext : 'img'), await store.getImage(c, p.id)]);
    if (safeImage(c.avatar)) files.push([dir + '頭像.jpg', Uint8Array.from(atob(c.avatar.split(',')[1]), x => x.charCodeAt(0))]);
    files.push([dir + '備份.json', enc.encode(JSON.stringify(c, null, 2))]);
  }
  const a = h('a', { href: URL.createObjectURL(zip(files)), download: '角色備份.zip' });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
