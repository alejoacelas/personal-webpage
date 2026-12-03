// Builds the data for alejoacelas.com/too-much-ai: Alejo's own top-level posts in #too-much-ai (AI Uplift for EA),
// shown the way Slack shows them. Other people's replies are only counted and drawn as blurred placeholder
// text made here, so none of their words, names or pictures reach the page. Alejo's own replies are shown, with
// anything he quotes replaced by a placeholder.
//
// Which posts go out follows the site's sharing marks (desk share/*.json, the same records the wiki uses) and the
// Slack page's own marks (desk slack-page/marks/*.json), whichever is newer. A post with no mark, or with a reply
// of Alejo's that no mark covers yet, is listed as "to mark" for the daily run's marking agent.
//
//   node slack/build.mjs                    build slack/feed.js for looking at locally (ignored by git)
//   node slack/build.mjs --release          also write slack/feed.publish.js, the copy the site deploys
//   node slack/build.mjs --todo <dir>       write <dir>/todo.txt (what to mark, with context) and <dir>/todo.json
//   node slack/build.mjs --show <id> [...]  what a visitor sees for these posts, as plain text
//   node slack/build.mjs --record <file>    write which posts went out, are held and are left out
// Nothing is written if a check finds another person's name, words, email address or a private link.
import { readFile, writeFile, readdir, mkdir, rm, copyFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { loadShare, markOf, applyEdits, problems, privatePeople } from '../wiki/share.mjs';
import { emoji, slackHtml } from '../wiki/slack-markup.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const src = process.env.WIKI_DATA || path.join(os.homedir(), 'best/systems/desk/requested/2026-11/2026-11-21-website-wiki');
const page = path.join(src, 'slack-page');
const ME = 'U0957U3CJMV';
const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const json = async p => JSON.parse(await readFile(p, 'utf8'));

// ---- Load.
const raw = await json(path.join(page, 'raw.json'));
const users = await json(path.join(page, 'users.json'));
const nameOf = u => users[u]?.name || 'someone';
const items = new Map((await readFile(path.join(src, 'corpus/items.jsonl'), 'utf8')).trim().split('\n').map(l => JSON.parse(l)).map(i => [i.id, i]));
const anns = new Map();
for (const f of (await readdir(path.join(src, 'annotations'))).filter(f => f.endsWith('.json')).sort()) for (const a of await json(path.join(src, 'annotations', f))) anns.set(a.id, a);
const share = await loadShare(src);
const own = new Map();     // the Slack page's marks; a later file replaces an earlier record
for (const f of (await readdir(path.join(page, 'marks'))).filter(f => f.endsWith('.json')).sort()) for (const r of await json(path.join(page, 'marks', f))) own.set(r.id, { ...r, file: f });

// Slack's markup as the wiki's collection writes it (build_corpus.py), so marks read the same text.
const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
const mrkdwn = t => decode(String(t || '')
  .replace(/<@([A-Z0-9]+)(?:\|[^>]+)?>/g, (_, u) => '@' + nameOf(u))
  .replace(/<#[A-Z0-9]+\|([^>]*)>/g, '#$1')
  .replace(/<!(channel|here|everyone)>/g, '@$1')
  .replace(/<(https?:\/\/[^|>]+)\|([^>]+)>/g, '[$2]($1)')
  .replace(/<(https?:\/\/[^>]+)>/g, '$1'));
const utc = ts => new Date(Number(ts) * 1000).toISOString().slice(0, 16).replace('T', ' ');
const idOf = ts => 's-' + ts.replace('.', '-');
const fileDate = f => (f || '').slice(0, 10);

// Alejo's top-level posts, each with his own messages in the thread (the post first) and everyone's replies.
const posts = raw.filter(m => m.user === ME && !m.subtype && !m.parent_user_id).map(m => {
  const replies = (m.replies || []).filter(r => r.ts !== m.ts).sort((a, b) => a.ts - b.ts);
  const mine = [m, ...replies.filter(r => r.user === ME && (r.text || '').trim())];
  return { id: idOf(m.ts), ts: m.ts, top: m, replies, mine };
});

// The record that decides a post and the messages it was written against.
function decide(p) {
  const fresh = p.mine.map(m => ({ ts: m.ts, time: utc(m.ts), text: mrkdwn(m.text), reactions: (m.reactions || []).map(r => ({ name: r.name, count: r.count })), files: (m.files || []).map(f => ({ name: f.name, type: f.filetype })) }));
  const s = share.get(p.id), a = anns.get(p.id), corpus = items.get(p.id);
  const sMark = corpus ? markOf(a, s) : 'none';
  const sDate = s ? fileDate(s.file) : sMark === 'none' ? '' : '2026-11-21';
  const o = own.get(p.id);
  if (o && fileDate(o.file) >= sDate) {
    // A record covers the messages it was written against. One just written has no `covers` yet: the run adds it, and until then it covers today's.
    const covered = new Set(o.covers || fresh.map(m => m.ts));
    const item = { id: p.id, kind: 'slack', messages: fresh.filter(m => covered.has(m.ts)).map(m => ({ ...m })) };
    return { rec: o, mark: o.share, item, ann: {}, from: `slack-page/marks/${o.file}`, uncovered: fresh.filter(m => !covered.has(m.ts)).map(m => m.ts) };
  }
  if (sMark === 'none') return { rec: null, mark: 'none', uncovered: fresh.map(m => m.ts) };
  // The wiki's copy of the thread was fetched once; match its messages to today's by minute, in order.
  const pool = [...fresh];
  const msgs = corpus.messages.map(cm => { const k = pool.findIndex(f => f.time === cm.time); if (k < 0) return null; const f = pool.splice(k, 1)[0]; return { ...cm, ts: f.ts, reactions: f.reactions }; }).filter(Boolean);
  return { rec: s || { id: p.id, share: sMark }, mark: sMark, item: { ...corpus, messages: msgs }, ann: a || {}, from: s ? `share/${s.file}` : 'annotations (first pass)', uncovered: pool.map(m => m.ts), corpusMessages: corpus.messages.length };
}

// ---- Placeholder text for anything hidden: letters in word shapes, made from the message's timestamp alone.
function placeholder(seed, chars) {
  let h = createHash('sha256').update(String(seed)).digest();
  let n = 0, out = [];
  const byte = () => { if (n >= h.length) { h = createHash('sha256').update(h).digest(); n = 0; } return h[n++]; };
  const target = Math.max(12, Math.min(chars, 420));
  let len = 0;
  while (len < target) { const w = 2 + byte() % 8; out.push('x'.repeat(w)); len += w + 1; }
  return out.join(' ');
}
const QUOTE = /^(>|&gt;)/;
const words = s => String(s).toLowerCase().replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/g, ' ').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const grams = (s, n = 8) => { const w = words(s), g = new Set(); for (let i = 0; i + n <= w.length; i++) g.add(w.slice(i, i + n).join(' ')); return g; };
const all = raw.flatMap(m => [m, ...(m.replies || [])]);
// A quote is someone else's when at least half its four-word runs appear in another person's message earlier than in
// any of Alejo's (a short quote: all of it). Those quotes become a blurred placeholder; his own (prompts he shares, mostly) stay.
const firstSaid = who => { const at = new Map(); for (const m of all.filter(who)) for (const g of grams(mrkdwn(m.text), 4)) if (!(Number(m.ts) >= (at.get(g) ?? Infinity))) at.set(g, Number(m.ts)); return at; };
const hisAt = firstSaid(m => m.user === ME), theirAt = firstSaid(m => m.user !== ME);
const their4 = new Set([...theirAt].filter(([g, t]) => !(hisAt.get(g) < t)).map(([g]) => g));
const theirText = all.filter(m => m.user !== ME).map(m => words(mrkdwn(m.text)).join(' ')).join(' | ');
const isTheirs = q => { const w = words(q), g = [...grams(q, 4)]; return w.length < 6 ? w.length > 0 && theirText.includes(w.join(' ')) : g.filter(x => their4.has(x)).length * 2 >= g.length; };

// ---- Build each post.
const people = [...new Set([...(await privatePeople(src)), ...Object.entries(users).filter(([u]) => u !== ME).map(([, v]) => v.name).filter(n => /\s/.test(n))])];
const shortNames = [...new Set(Object.entries(users).filter(([u]) => u !== ME).flatMap(([, v]) => [v.name, v.display]).filter(n => n && n !== 'someone' && !/^Alej/.test(n)))];
const todo = [], out = [], status = [], problemsFound = [];
const shownById = new Map();
const hashOf = (x, n = 10) => createHash('sha256').update(x).digest('hex').slice(0, n);

// ---- Attachments. An image on a message of Alejo's that is shown goes out as a cleaned copy (slack-page/images.py) once an image
// mark (slack-page/image-marks/*.json) says "show". Everything else is a blurred tile of its rough shape: no real pixels.
const rawByTs = new Map(all.map(m => [m.ts, m]));
const fileIndex = existsSync(path.join(page, 'files/index.json')) ? await json(path.join(page, 'files/index.json')) : {};
const imageMarks = new Map();
if (existsSync(path.join(page, 'image-marks'))) for (const f of (await readdir(path.join(page, 'image-marks'))).filter(f => f.endsWith('.json')).sort()) for (const r of await json(path.join(page, 'image-marks', f))) imageMarks.set(r.file, { ...r, from: f });
const imgTodo = [], imgStatus = [], publishFiles = new Map();
const isImage = f => (f.mimetype || '').startsWith('image/');
const tile = (f, ix) => isImage(f) ? { tile: 'image', aspect: Math.min(1.25, Math.max(0.3, +((ix?.h || f.original_h || 2) / (ix?.w || f.original_w || 3)).toFixed(2))) } : { tile: 'file' };
function filesOf(ts, shown, post) {
  return (rawByTs.get(ts)?.files || []).filter(f => f.mode !== 'tombstone').map(f => {
    if (!shown || !isImage(f) || f.mode !== 'hosted') return tile(f);
    const ix = fileIndex[f.id], mk = imageMarks.get(f.id);
    if (!ix) { imgStatus.push({ file: f.id, post, state: 'not downloaded' }); return tile(f); }
    if (!mk) { imgTodo.push({ file: f.id, post, ts, image: path.join(page, ix.clean) }); imgStatus.push({ file: f.id, post, state: 'unmarked' }); return tile(f, ix); }
    if (mk.share !== 'show') { imgStatus.push({ file: f.id, post, state: 'held', why: mk.reason || '' }); return tile(f, ix); }
    // Regions with other people's details are published only from the redacted copy (images.py), never the clean one.
    if (mk.regions?.length && !ix.redacted) { imgStatus.push({ file: f.id, post, state: 'not redacted yet' }); return tile(f, ix); }
    const name = 'i' + hashOf(f.id + (mk.regions?.length ? JSON.stringify(mk.regions) : ''), 12) + '.webp';
    publishFiles.set(name, path.join(page, mk.regions?.length ? ix.redacted : ix.clean));
    imgStatus.push({ file: f.id, post, state: 'shown', ...(mk.regions?.length ? { regions_blurred: mk.regions.length, why: mk.reason || '' } : {}) });
    return { img: `/too-much-ai/files/${name}`, w: ix.w, h: ix.h };
  });
}
// A message that isn't shown: placeholder letters of about its length, its reaction counts and blurred attachments.
const hiddenMsg = (m, who) => ({ hidden: true, me: m.user === ME, who: m.user === ME ? 0 : who, ts: m.ts, text: placeholder(m.ts, (m.text || '').length), reactions: (m.reactions || []).map(r => r.count), files: filesOf(m.ts, false) });
function threadOf(replies, shownTs, msg) {
  const others = new Map();
  return replies.map(r => {
    if (r.user === ME && shownTs.has(r.ts)) return { me: true, ...msg(shownTs.get(r.ts)) };
    if (r.user !== ME && !others.has(r.user)) others.set(r.user, others.size + 1);
    return hiddenMsg(r, others.get(r.user));
  });
}
const hiddenPost = (m, who) => ({ id: 'p' + hashOf(idOf(m.ts)), ...hiddenMsg(m, who), replies: threadOf((m.replies || []).filter(r => r.ts !== m.ts).sort((a, b) => a.ts - b.ts), new Map()) });

for (const p of posts) {
  const d = decide(p);
  const title = (p.top.text || '').replace(/\s+/g, ' ').slice(0, 90);
  const needsMark = d.mark === 'none' || ((d.mark === 'ok' || d.mark === 'edit') && d.uncovered.length > 0);
  if (needsMark) todo.push({ p, d });
  if (d.mark !== 'ok' && d.mark !== 'edit') { out.push(hiddenPost(p.top)); status.push({ id: p.id, title, state: d.mark === 'none' ? 'unmarked' : d.mark === 'ask' ? 'held' : 'left out', why: d.rec ? `${d.rec.rule || ''}: ${d.rec.reason || d.rec.ask?.question || ''}`.trim() : 'not marked yet', from: d.from || '' }); continue; }
  let work;
  try {
    d.item.messages.forEach((m, i) => { m.n = i; });
    // `blur` (the Slack page's own edit): exact passages about other people, shown as placeholder letters instead.
    const { blur = [], ...edits } = d.rec.edits || {};
    work = applyEdits({ item: d.item, ann: d.ann, repo: null, excerpt: null }, { ...d.rec, edits });
    for (const b of blur) {
      if (!b || b.includes('\n')) throw new Error(`${p.id}: a blur passage must be one line of text`);
      if (!d.item.messages.some(m => m.text.includes(b))) throw new Error(`${p.id}: text to blur not found: ${JSON.stringify(b.slice(0, 80))}`);
      for (const m of work.item.messages) m.text = m.text.split(b).join(`\u0002${b.length}\u0002`);
    }
  } catch (err) { todo.push({ p, d, error: err.message }); out.push(hiddenPost(p.top)); status.push({ id: p.id, title, state: 'unmarked', why: `its mark no longer fits the text: ${err.message}`, from: d.from }); continue; }
  const shownByTs = new Map(work.item.messages.map(m => [m.ts, m]));
  const top = shownByTs.get(p.ts);
  if (!top) { out.push(hiddenPost(p.top)); status.push({ id: p.id, title, state: 'left out', why: 'its mark drops the post itself', from: d.from }); continue; }
  const msg = m => {
    const lines = m.text.split('\n'), keep = [];
    for (let i = 0; i < lines.length;) {
      if (!QUOTE.test(lines[i]) && !/^>/.test(lines[i])) { keep.push(lines[i++]); continue; }
      let j = i; while (j < lines.length && /^(>|&gt;)/.test(lines[j])) j++;
      const block = lines.slice(i, j);
      if (isTheirs(block.map(l => l.replace(/^(>|&gt;)\s?/, '')).join(' '))) keep.push('\u0001'); else keep.push(...block);
      i = j;
    }
    // A channel link without its name: this channel by name, any other as a generic one (channel names can name clients).
    const text = keep.join('\n').replace(/<#C0B9PH0TA7J>/g, '#too-much-ai').replace(/<#[A-Z0-9]+>/g, '#a-channel');
    let k = 0;
    const html = slackHtml(text).replace(/\u0002(\d+)\u0002/g, (_, n) => `<span class="blur">${placeholder(m.ts + 'b' + k++, Number(n))}</span>`).replace(/<p>\u0001<\/p>/g, '\u0001').replace(/\u0001+/g, () => `<blockquote class="redacted"><span class="blur">${placeholder(m.ts + 'q', 60)}</span></blockquote>`);
    return { ts: m.ts, html, reactions: (m.reactions || []).map(r => [emoji(r.name), r.count]).filter(r => r[0]), files: filesOf(m.ts, true, p.id) };
  };
  const post = { id: 'p' + hashOf(p.id), me: true, ...msg(top), edited: d.mark === 'edit', replies: threadOf(p.replies, shownByTs, msg) };
  out.push(post); shownById.set(p.id, post);
  status.push({ id: p.id, title, state: 'out', rec: d.rec, why: d.mark === 'edit' ? `edited: ${d.rec.reason || ''}` : '', from: d.from, hidden_replies_of_his: d.uncovered.length });
  // Each post is checked with its own record's names.
  for (const pr of problems(post, d.rec, people)) problemsFound.push(`${p.id}: ${pr}`);
}
// Everyone else's top-level posts, as blurred placeholders among his, so the page shows how busy the channel is.
const posters = new Map();
const theirPosts = raw.filter(m => m.user && m.user !== ME && !m.subtype && !m.bot_id && !m.parent_user_id);
for (const m of theirPosts) { if (!posters.has(m.user)) posters.set(m.user, posters.size + 1); out.push(hiddenPost(m, posters.get(m.user))); }
out.sort((a, b) => a.ts - b.ts);

// ---- Checks on everything a visitor can load. The page and its data must not carry anyone else's words or names.
// Alejo's own words, as typed and as the page renders them (list markers dropped), are his whoever quotes them.
const his = new Set(all.filter(m => m.user === ME).flatMap(m => [...grams(mrkdwn(m.text)), ...grams(slackHtml(mrkdwn(m.text)))]));
const theirs = new Map();
for (const m of all) if (m.user !== ME) for (const g of grams(mrkdwn(m.text))) if (!his.has(g)) theirs.set(g, m.ts);
const feedText = JSON.stringify(out);
for (const g of grams(feedText)) if (theirs.has(g)) problemsFound.push(`someone else's words are on the page: "${g}"`);
for (const n of shortNames) if (new RegExp(`@${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{N}])`, 'u').test(feedText)) problemsFound.push(`a mention of ${n}`);
for (const u of Object.keys(users)) if (u !== ME && feedText.includes(u)) problemsFound.push(`a Slack id of someone else (${u})`);
// Names a post's record keeps on purpose (people credited for what they published) pass in that post, checked above.
const kept = new Set(status.filter(s => s.state === 'out').flatMap(s => [...(s.rec?.keep_names || []), ...(s.rec?.allow || [])]));
for (const pr of problems(out, { keep_names: [...kept] }, people)) problemsFound.push(`page: ${pr}`);

// ---- Outputs.
const plain = h => String(h || '').replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g, '$2 ($1)').replace(/<blockquote class="redacted">.*?<\/blockquote>/g, '[quoted text hidden]\n').replace(/<span class="blur">[^<]*<\/span>/g, '[blurred]').replace(/<\/(p|li|blockquote|pre)>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
const show = id => {
  const post = shownById.get(id);
  if (!post) return `${'='.repeat(80)}\nPOST ${id}\nnot on the page (${status.find(s => s.id === id)?.state || 'not found'})`;
  return [`${'='.repeat(80)}\nPOST ${id} · ${utc(post.ts)}${post.edited ? ' · edited' : ''}`, plain(post.html),
    ...post.replies.map(r => r.hidden ? `  [reply ${r.me ? 'by Alejo, hidden until marked' : 'by someone else'}: blurred placeholder]` : `  [Alejo's reply, ${utc(r.ts)}]\n  ${plain(r.html).replace(/\n/g, '\n  ')}`)].join('\n');
};

if (arg('--todo')) {
  const dir = arg('--todo'), lines = [], covers = {};
  for (const { p, d, error } of todo) {
    covers[p.id] = p.mine.map(m => m.ts);
    lines.push('='.repeat(90), `POST ${p.id} · ${utc(p.ts)} · ${p.replies.length} replies`);
    if (d.rec) lines.push(`Earlier record (${d.from}), written against the thread as it was then:\n${JSON.stringify({ ...d.rec, file: undefined })}`);
    if (error) lines.push(`That record no longer applies: ${error}`);
    lines.push('', "Alejo's messages, numbered as drop_messages counts them:");
    p.mine.forEach((m, i) => lines.push(`--- [${i}] ${i ? 'reply' : 'the post'} · ${utc(m.ts)}\n${mrkdwn(m.text)}`));
    if (p.replies.some(r => r.user !== ME)) {
      lines.push('', 'Context, never shown: the whole thread in order');
      for (const r of p.replies) lines.push(`  ${r.user === ME ? 'ALEJO' : nameOf(r.user)} · ${utc(r.ts)}: ${mrkdwn(r.text).replace(/\n/g, ' ').slice(0, 600)}`);
    }
    lines.push('');
  }
  await writeFile(path.join(dir, 'todo.txt'), lines.join('\n'));
  await writeFile(path.join(dir, 'todo.json'), JSON.stringify(covers, null, 1));
  console.log(`${todo.length} posts to mark`);
}
if (arg('--todo-images')) {
  const dir = arg('--todo-images');
  const rows = imgTodo.map(t => ({ ...t, message: mrkdwn(rawByTs.get(t.ts)?.text || ''), post_text: mrkdwn(rawByTs.get(t.post.slice(2).replace('-', '.'))?.text || '') }));
  await writeFile(path.join(dir, 'images-todo.json'), JSON.stringify(rows, null, 1));
  console.log(`${rows.length} images to mark`);
}
if (process.argv.includes('--show')) {
  const ids = process.argv.slice(process.argv.indexOf('--show') + 1).filter(a => !a.startsWith('--'));
  console.log(ids.map(show).join('\n'));
}

const tally = status.reduce((t, s) => (t[s.state] = (t[s.state] || 0) + 1, t), {});
console.log(`${posts.length} posts by Alejo in #too-much-ai: ${Object.entries(tally).map(([k, v]) => `${v} ${k}`).join(', ')} · ${theirPosts.length} posts by others, blurred`);
const imgTally = imgStatus.reduce((t, s) => (t[s.state] = (t[s.state] || 0) + 1, t), {});
console.log(`images on his shown messages: ${Object.entries(imgTally).map(([k, v]) => `${v} ${k}`).join(', ') || 'none'}`);
if (problemsFound.length) { console.error(problemsFound.join('\n') + `\n${problemsFound.length} problems. Nothing written.`); process.exit(1); }

const channel = existsSync(path.join(page, 'channel.json')) ? await json(path.join(page, 'channel.json')) : {};
const feed = { built: new Date().toISOString(), channel: { name: 'too-much-ai', members: channel.members || 0, purpose: channel.purpose || '' }, posts: out };
const body = 'window.FEED = ' + JSON.stringify(feed) + ';\n';
await writeFile(path.join(here, 'feed.js'), body);
if (process.argv.includes('--release')) {
  // The published images: exactly the ones the feed links, nothing left over from earlier runs.
  const dir = path.join(here, 'files');
  await mkdir(dir, { recursive: true });
  for (const f of await readdir(dir)) if (!publishFiles.has(f)) await rm(path.join(dir, f));
  for (const [name, from] of publishFiles) await copyFile(from, path.join(dir, name));
  await writeFile(path.join(here, 'feed.publish.js'), body);
}
if (arg('--record')) {
  const statePath = path.join(page, 'state.json');
  const before = existsSync(statePath) ? await json(statePath) : null;
  const pick = st => status.filter(s => s.state === st).map(({ id, title, why, from }) => ({ id, title, why, from }));
  const record = {
    date: new Date().toISOString().slice(0, 10), published: tally.out || 0,
    went_out: before ? status.filter(s => s.state === 'out' && before[s.id] !== 'out').map(s => ({ id: s.id, title: s.title })) : [],
    taken_down: before ? status.filter(s => s.state !== 'out' && before[s.id] === 'out').map(s => ({ id: s.id, title: s.title, why: s.why })) : [],
    held: pick('held'), unmarked: pick('unmarked'), left_out: pick('left out'),
    posts_by_others_shown_blurred: theirPosts.length,
    images: { shown: imgStatus.filter(i => i.state === 'shown').length, shown_with_regions_blurred: imgStatus.filter(i => i.regions_blurred), held: imgStatus.filter(i => i.state === 'held'), unmarked: imgStatus.filter(i => i.state !== 'shown' && i.state !== 'held') },
    his_replies_hidden_until_marked: status.filter(s => s.hidden_replies_of_his).map(s => ({ id: s.id, count: s.hidden_replies_of_his })),
  };
  await writeFile(arg('--record'), JSON.stringify(record, null, 1) + '\n');
  if (process.argv.includes('--release')) await writeFile(statePath, JSON.stringify(Object.fromEntries(status.map(s => [s.id, s.state]))) + '\n');
}
console.log(`slack/feed.js${process.argv.includes('--release') ? ' and slack/feed.publish.js' : ''}: ${out.length} posts`);
