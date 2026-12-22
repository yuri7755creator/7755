export const BASIC = [['name', '姓名'], ['gender', '性別'], ['age', '年齡'], ['job', '職業'], ['line', '來自角色的一句話'], ['tags', '主題標籤']];
export const GROUPS = [['extras', '附加資訊'], ['events', '事件'], ['secrets', '私密物語']];

export function parseCard(raw) {
  const lines = raw.replace(/\r/g, '').split('\n').map(l => l.replace(/^<\/?pasted_content[^>]*>$/, ''));
  const out = { basic: {}, intro: '', prompt: '', likes: '', dislikes: '', extras: [], opening: '', imageUrl: '' };
  const start = lines.findIndex(l => /^\s*(頭像|姓名)[^:：]*[:：]/.test(l));
  if (start < 0) return null;
  let i = start;
  for (; i < lines.length && !/^\s*介紹\s*[:：]/.test(lines[i]); i++) {
    const l = lines[i].trim();
    if (l.startsWith('頭像')) { out.imageUrl = (l.match(/https:\/\/\S+/) || [''])[0]; continue; }
    const hit = BASIC.find(([, label]) => l.startsWith(label + ':') || l.startsWith(label + '：'));
    if (hit) out.basic[hit[0]] = l.slice(hit[1].length + 1).trim();
  }
  const intro = [], prompt = [], likes = [], dislikes = [], opening = [];
  let part = intro, extra = null;
  if (i < lines.length) intro.push(lines[i++].replace(/^\s*介紹\s*[:：]/, ''));
  for (; i < lines.length; i++) {
    const l = lines[i];
    if (part === intro && l.trim() === '---') { part = prompt; continue; }
    if (part !== opening) {
      let m;
      if ((m = l.match(/^喜歡\s*[:：](.*)$/))) { part = likes; part.push(m[1]); continue; }
      if ((m = l.match(/^不喜歡\s*[:：](.*)$/))) { part = dislikes; part.push(m[1]); continue; }
      if ((m = l.match(/^情境腳本\s*:(.*)$/))) { part = opening; part.push(m[1]); continue; }
      const afterLikes = part === likes || part === dislikes || extra;
      if (afterLikes && (m = l.match(/^(?![-*\s])([^:：]{1,30}):(?!\/\/)(.*)$/))) {
        extra = { title: m[1].trim(), lines: [m[2].trim()] };
        out.extras.push(extra); part = extra.lines; continue;
      }
    }
    part.push(l);
  }
  const join = a => a.join('\n').trim();
  Object.assign(out, { intro: join(intro), prompt: join(prompt), likes: join(likes), dislikes: join(dislikes), opening: join(opening) });
  out.extras = out.extras.map(e => ({ title: e.title, content: join(e.lines) }));
  return out;
}

export function toText(c) {
  const d = c.detail || {};
  const parts = [...BASIC.map(([k, label]) => [label, k === 'name' ? c.name : d.basic?.[k]]),
    ['介紹', c.intro], ['連結', c.link], ['提示詞', d.prompt], ['喜歡', d.likes], ['不喜歡', d.dislikes],
    ...GROUPS.flatMap(([k, label]) => (d[k] || []).map(x => [label + '｜' + x.title, x.content])), ['開場', d.opening]];
  return parts.filter(p => p[1]).map(p => '【' + p[0] + '】\n' + p[1]).join('\n\n').replace(/\n/g, '\r\n');
}
