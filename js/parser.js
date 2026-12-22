export const BASIC = [['name', '姓名'], ['gender', '性別'], ['age', '年齡'], ['job', '職業'], ['line', '來自角色的一句話']];
export const GROUPS = [['extras', '附加資訊'], ['events', '事件'], ['secrets', '私密物語']];

export function parseExtrasByHash(raw) {
  const text = String(raw || '').replace(/\r/g, '').replace(/^\uFEFF/, '').trim();
  if (!text) return [];
  const lines = text.split('\n');
  const items = [];
  let cur = null;

  for (const line of lines) {
    const m = line.match(/^\s*#\s*(.+?)\s*$/);
    if (m) {
      cur = { title: m[1].trim(), lines: [] };
      items.push(cur);
    } else if (cur) {
      cur.lines.push(line);
    }
  }

  return items
    .map(x => ({ title: x.title, content: x.lines.join('\n').trim() }))
    .filter(x => x.title || x.content);
}

export function parseCard(raw, { skipExtras = false } = {}) {
  const text = raw.replace(/\r/g, '').replace(/^\uFEFF/, '');
  if (/^------[ \t]*$/m.test(text) && /^(姓名：|\[介紹\])/m.test(text)) return parseExport(text);
  const lines = raw.replace(/\r/g, '').split('\n').map(l => l.replace(/^<\/?pasted_content[^>]*>$/, ''));
  const out = { basic: {}, intro: '', prompt: '', likes: '', dislikes: '', extras: [], opening: '', dialogue: '', imageUrl: '' };
  const start = lines.findIndex(l => /^\s*(頭像|姓名)[^:：]*[:：]/.test(l));
  if (start < 0) return null;
  let i = start;
  for (; i < lines.length && !/^\s*介紹\s*[:：]/.test(lines[i]); i++) {
    const l = lines[i].trim();
    if (l.startsWith('頭像')) { out.imageUrl = (l.match(/https:\/\/\S+/) || [''])[0]; continue; }
    const hit = BASIC.find(([, label]) => l.startsWith(label + ':') || l.startsWith(label + '：'));
    if (hit) out.basic[hit[0]] = l.slice(hit[1].length + 1).trim();
  }
  const intro = [], prompt = [], likes = [], dislikes = [], opening = [], dialogue = [];
  let part = intro, extra = null;
  const end = /^\s*請輸入.*等\s*[:：]\s*$/, marked = lines.some(l => end.test(l));
  if (i < lines.length) intro.push(lines[i++].replace(/^\s*介紹\s*[:：]/, ''));
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (part === intro && marked && end.test(l)) { part = prompt; continue; }
    if (part === intro && !marked && l.trim() === '---') { part = prompt; continue; }
    const talk = l.match(/^\s*(?:(?:角色|開場)對話\s*[:：]|對話\s*:)(.*)$/);
    if (talk) { part = dialogue; extra = null; part.push(talk[1]); continue; }
    if (part !== opening && part !== dialogue) {
      let m;
      if ((m = l.match(/^喜歡\s*[:：](.*)$/))) { part = likes; extra = null; part.push(m[1]); continue; }
      if ((m = l.match(/^不喜歡\s*[:：](.*)$/))) { part = dislikes; extra = null; part.push(m[1]); continue; }
      if ((m = l.match(/^情境腳本\s*:(.*)$/))) { part = opening; extra = null; part.push(m[1]); continue; }
      if (!skipExtras) {
        const afterLikes = part === likes || part === dislikes || extra;
        if (afterLikes && (m = l.match(/^(?![-*\s])([^:：]{1,30}):(?!\/\/)(.*)$/))) {
          extra = { title: m[1].trim(), lines: [m[2].trim()] };
          out.extras.push(extra); part = extra.lines; continue;
        }
      }
    }
    part.push(l);
  }
  const join = a => a.join('\n').trim();
  Object.assign(out, { intro: join(intro), prompt: join(prompt), likes: join(likes), dislikes: join(dislikes), opening: join(opening), dialogue: join(dialogue) });
  out.extras = out.extras.map(e => ({ title: e.title, content: join(e.lines) }));
  return out;
}

export function toText(c) {
  const d = c.detail || {};
  const titled = (head, text) => text ? head + '\n\n' + text : '';
  const basic = BASIC.map(([k, label]) => [label, k === 'name' ? c.name : d.basic?.[k]])
    .filter(x => x[1]).map(x => x[0] + '：' + x[1]).join('\n');
  const talk = [titled('[情境]', d.opening), titled('[對話]', d.dialogue)].filter(Boolean).join('\n\n');
  const likes = [['喜歡', d.likes], ['不喜歡', d.dislikes]].filter(x => x[1]).map(x => x[0] + '：' + x[1]).join('\n');
  const groups = GROUPS.map(([k, label]) => (d[k] || []).map(x => '[' + label + '｜' + x.title + ']\n\n' + x.content).join('\n\n---\n\n'));
  return [titled('連結', c.link), basic, titled('[介紹]', c.intro), talk, titled('[提示詞]', d.prompt), likes, ...groups]
    .filter(Boolean).join('\n\n------\n\n').replace(/\r?\n/g, '\r\n');
}

function parseExport(text) {
  const out = { basic: {}, link: '', intro: '', prompt: '', likes: '', dislikes: '', opening: '', dialogue: '', extras: [], events: [], secrets: [], imageUrl: '' };
  let last = 'intro';
  for (const block of text.split(/^------[ \t]*$/m).map(b => b.trim()).filter(Boolean)) {
    const rest = block.slice(block.indexOf('\n') + 1).trim(), first = block.split('\n')[0].trim();
    let m;
    if (first === '連結') out.link = rest;
    else if (first === '[介紹]') out[last = 'intro'] = rest;
    else if (first === '[提示詞]') out[last = 'prompt'] = rest;
    else if (/^\[?(情境|對話)\]?$/.test(first)) {
      const [scene, ...talk] = ('\n' + block).split(/\n\[?對話\]?[ \t]*\n/);
      out.opening = scene.replace(/^\n\[?情境\]?/, '').trim();
      out.dialogue = talk.join('\n[對話]\n').trim();
      last = 'dialogue';
    } else if (/^\[(附加資訊|事件|私密物語)｜/.test(first)) {
      for (const item of block.split(/^(?=\[(?:附加資訊|事件|私密物語)｜)/m)) {
        if (!(m = item.match(/^\[(附加資訊|事件|私密物語)｜(.*)\][ \t]*\n?([\s\S]*)$/))) continue;
        const key = GROUPS.find(g => g[1] === m[1])[0];
        out[key].push({ title: m[2], content: m[3].replace(/\n---\s*$/, '').trim() });
      }
    } else if (/^(喜歡|不喜歡)：/.test(first)) {
      const [likes, ...dis] = ('\n' + block).split(/\n不喜歡：/);
      out.likes = likes.replace(/^\n喜歡：/, '').trim();
      out.dislikes = dis.join('\n不喜歡：').trim();
    } else if (BASIC.some(([, label]) => first.startsWith(label + '：'))) {
      for (const line of block.split('\n')) {
        const hit = BASIC.find(([, label]) => line.startsWith(label + '：'));
        if (hit) out.basic[hit[0]] = line.slice(hit[1].length + 1).trim();
      }
    } else out[last] += '\n------\n' + block;
  }
  return out;
}
