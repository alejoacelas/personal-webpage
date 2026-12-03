// alejoacelas.com/too-much-ai: draws window.FEED (written by slack/build.mjs) the way Slack draws a channel.
// Other people's replies arrive as placeholder letters only; the page blurs them.
(() => {
  const F = window.FEED, $ = id => document.getElementById(id);
  const ME = { name: 'Alejandro Acelas', img: '/too-much-ai/alejo.jpg' };
  const COLORS = ['#e8912d', '#2bac76', '#1d9bd1', '#e01e5a', '#ecb22e', '#9b59b6', '#4d7ea8', '#c0617b'];
  const date = ts => new Date(Number(ts) * 1000);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const nth = d => d + (d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th');
  const dayKey = d => d.toDateString();
  const dayLabel = d => {
    const now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
    if (dayKey(d) === dayKey(now)) return 'Today';
    if (dayKey(d) === dayKey(y)) return 'Yesterday';
    return d.toLocaleDateString('en-US', { weekday: 'long' }) + ', ' + d.toLocaleDateString('en-US', { month: 'long' }) + ' ' + nth(d.getDate()) + (d.getFullYear() !== now.getFullYear() ? ', ' + d.getFullYear() : '');
  };
  const clock = d => d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const full = d => d.toLocaleString('en-US', { dateStyle: 'full', timeStyle: 'short' });
  const ago = d => {
    const days = Math.floor((Date.now() - d) / 864e5);
    return days < 1 ? 'today' : days < 2 ? 'yesterday' : days < 31 ? days + ' days ago' : d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: d.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined });
  };
  const anon = (who, size = '') => `<span class="av anon ${size}" style="background:${COLORS[(who - 1) % COLORS.length]}"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4.2" fill="#fff" opacity=".92"/><path d="M4 21c.8-4.4 4-6.6 8-6.6s7.2 2.2 8 6.6z" fill="#fff" opacity=".92"/></svg></span>`;
  const mine = `<img class="av" src="${ME.img}" alt="">`;
  // Attachments: Alejo's images that passed the check, otherwise a blurred tile with no real pixels or names in it.
  const file = f => f.img
    ? `<button class="att" data-full="${esc(f.img)}" aria-label="View image larger"><img src="${esc(f.img)}" width="${f.w}" height="${f.h}" loading="lazy" alt="Image attached by Alejo"></button>`
    : f.tile === 'image' ? `<span class="att tile" style="aspect-ratio:${(1 / f.aspect).toFixed(3)}" title="Not shown outside the workspace" aria-label="Image not shown"></span>`
    : `<span class="filecard" title="Not shown outside the workspace" aria-label="Attachment not shown"><span class="ficon"></span><span class="blur">xxxxxxx xxxx<br>xxxxx</span></span>`;
  // Reactions: emoji and count on what is shown; only the count on what is blurred.
  const react = r => Array.isArray(r) ? `<span class="react">${r[0]}<small>${r[1]}</small></span>` : `<span class="react"><span class="blur dot">●</span><small>${r}</small></span>`;
  const extras = m => (m.files?.length ? `<div class="files">${m.files.map(file).join('')}</div>` : '') +
    (m.reactions?.length ? `<div class="reacts">${m.reactions.map(react).join('')}</div>` : '');
  const blurName = who => `<span class="blur">${'x'.repeat(5 + (who * 3) % 5)} ${'x'.repeat(4 + (who * 5) % 6)}</span>`;
  const face = m => m.me ? mine : anon(m.who);
  const nameOf = m => m.me ? ME.name : blurName(m.who);
  const textOf = m => m.hidden ? `<div class="text blur" aria-hidden="true">${esc(m.text)}</div>` : `<div class="text">${m.html}</div>`;
  const head = (name, ts) => `<div class="who"><b>${name}</b><time title="${esc(full(date(ts)))}">${clock(date(ts))}</time></div>`;

  // ---- The channel.
  $('members').innerHTML = `<img src="${ME.img}" alt="">${F.channel.members || ''}`;
  $('intro').innerHTML = `<h2># too-much-ai</h2>
    <p><b>Alejandro Acelas</b> created this channel on June 7th, 2026. This is the very beginning of the <b>#too-much-ai</b> channel.</p>
    ${F.channel.purpose ? `<p>${esc(F.channel.purpose)}</p>` : ''}
    <p class="small">This copy shows Alejo's own posts and replies, refreshed daily. Everything else stays inside the workspace, so it's blurred here.</p>`;

  const byId = new Map(F.posts.map(p => [p.id, p]));
  function facesOf(p) {
    const seen = [], out = [];
    for (const r of p.replies) { const k = r.me ? 'me' : r.who; if (!seen.includes(k)) { seen.push(k); out.push(r.me ? mine : anon(r.who)); } if (out.length === 4) break; }
    return out.join('');
  }
  // Each day is its own section, so its date pill sticks only while that day is on screen and the next one pushes it away.
  let html = '', lastDay = '';
  for (const p of F.posts) {
    const d = date(p.ts);
    if (dayKey(d) !== lastDay) { html += (lastDay ? '</section>' : '') + `<section class="dayblock" data-day="${esc(dayKey(d))}"><div class="day"><span>${dayLabel(d)}</span></div>`; lastDay = dayKey(d); }
    const n = p.replies.length, last = n ? date(p.replies[n - 1].ts) : null;
    html += `<div class="msg post${p.hidden ? ' hiddenpost' : ''}" id="${p.id}"${p.hidden ? ` title="${p.me ? 'Not on the site' : 'Only readable inside the workspace'}"` : ''}>${face(p)}<div class="body">${head(nameOf(p), p.ts)}${textOf(p)}${extras(p)}
      ${n ? `<button class="replies" data-thread="${p.id}"><span class="faces">${facesOf(p)}</span><b>${n} ${n === 1 ? 'reply' : 'replies'}</b><span class="last">Last reply ${ago(last)}</span><span class="view">View thread</span></button>` : ''}</div></div>`;
  }
  $('feed').innerHTML = html + (lastDay ? '</section>' : '');
  const scroller = $('scroller');
  scroller.scrollTop = scroller.scrollHeight;
  // ---- Joining: every join link opens a dialog in the middle of the screen with Alejo's address and a copy button.
  const dlg = $('joinDialog'), copyBtn = $('copyEmail');
  function openJoin(e) { e.preventDefault(); copyBtn.textContent = 'Copy'; dlg.hidden = false; copyBtn.focus(); }
  const closeJoin = () => { dlg.hidden = true; };
  document.addEventListener('click', e => { if (e.target.closest('.join-open')) openJoin(e); });
  dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('.jd-x')) closeJoin(); });
  copyBtn.onclick = async () => {
    const email = $('joinEmail').textContent;
    try { await navigator.clipboard.writeText(email); }
    catch { const r = document.createRange(); r.selectNodeContents($('joinEmail')); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('copy'); }
    copyBtn.textContent = 'Copied';
  };

  // ---- Threads, in the right-hand pane like Slack's.
  // Like Slack, a message from the same person within five minutes of their last one goes under it without a header.
  function reply(r, i, all) {
    const prev = all[i - 1], same = prev && prev.me === r.me && prev.who === r.who && r.ts - prev.ts < 300;
    const gutter = same ? `<time class="gutter" title="${esc(full(date(r.ts)))}">${clock(date(r.ts)).replace(/ [AP]M$/, '')}</time>` : '';
    const tip = r.hidden ? ` title="${r.me ? 'Not on the site' : 'Only readable inside the workspace'}"` : '';
    return `<div class="msg${same ? ' cont' : ''}"${tip}>${same ? gutter : face(r)}<div class="body">${same ? '' : head(nameOf(r), r.ts)}${textOf(r)}${extras(r)}</div></div>`;
  }
  function openThread(id) {
    const p = byId.get(id), pane = $('thread');
    if (!p) return closeThread();
    const others = p.hidden || p.replies.some(r => r.hidden && !r.me);
    pane.innerHTML = `<div class="thead"><div><b>Thread</b><small># too-much-ai</small></div><button id="closeThread" aria-label="Close thread">&times;</button></div>
      <div class="tscroll"><div class="msg">${face(p)}<div class="body">${head(nameOf(p), p.ts)}${textOf(p)}${extras(p)}</div></div>
      <div class="tcount">${p.replies.length} ${p.replies.length === 1 ? 'reply' : 'replies'}</div>${p.replies.map(reply).join('')}
      ${others ? `<div class="tjoin">${p.hidden && !p.me ? 'Posts and replies' : 'Replies'} from other members are only readable inside the workspace.</div>` : ''}</div>`;
    pane.hidden = false;
    document.querySelector('.app').classList.add('with-thread');
    $('closeThread').onclick = leaveThread;
    // Opening a thread is a step the browser's back button undoes.
    if (location.hash !== '#' + id) history.pushState({ thread: id }, '', '#' + id);
  }
  function closeThread() { $('thread').hidden = true; document.querySelector('.app').classList.remove('with-thread'); }
  // Closing goes back to the step before the thread when there is one, so back and close agree.
  function leaveThread() { if (history.state?.thread) history.back(); else { history.replaceState(null, '', location.pathname); closeThread(); } }
  window.addEventListener('popstate', () => { const id = location.hash.slice(1); if (byId.has(id)) openThread(id); else closeThread(); });
  document.querySelector('.chan').addEventListener('click', e => { e.preventDefault(); $('q').value = ''; $('q').dispatchEvent(new Event('input')); if (!$('thread').hidden) leaveThread(); scroller.scrollTop = scroller.scrollHeight; });
  $('feed').addEventListener('click', e => { const b = e.target.closest('[data-thread]'); if (b) openThread(b.dataset.thread); });
  if (byId.has(location.hash.slice(1))) { openThread(location.hash.slice(1)); document.getElementById(location.hash.slice(1)).scrollIntoView({ block: 'center' }); }

  // ---- Search within Alejo's posts.
  const texts = new Map(F.posts.map(p => [p.id, ((p.hidden ? '' : p.html) + ' ' + p.replies.filter(r => !r.hidden).map(r => r.html).join(' ')).replace(/<[^>]+>/g, ' ').toLowerCase()]));
  $('q').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    const shown = new Set();
    for (const el of document.querySelectorAll('.post')) { const ok = !q || q.split(/\s+/).every(w => texts.get(el.id).includes(w)); el.hidden = !ok; el.classList.toggle('hit', !!q && ok); if (ok) shown.add(el.closest('.dayblock').dataset.day); }
    for (const el of document.querySelectorAll('.dayblock')) el.hidden = !shown.has(el.dataset.day);
    $('nomatch').hidden = shown.size > 0;
    $('intro').hidden = !!q;
    if (!q) scroller.scrollTop = scroller.scrollHeight;
  });

  // ---- "Use with your AI": a prompt to paste into the visitor's assistant, pointing it at the feed made for AI.
  const ai = $('aiDialog'), FEED_URL = 'https://alejoacelas.com/too-much-ai/feed.json', TXT_URL = 'https://alejoacelas.com/too-much-ai.txt';
  const BASE_PROMPT = `Alejo Acelas publishes his posts from #too-much-ai, a Slack channel where a group of people swap AI tips, questions and hopes, at ${FEED_URL} (JSON; the same as plain text, newest first, at ${TXT_URL}). In the JSON, "posts" are oldest first; each has "date", "url", "text" and "replies" (his own replies are in "by_alejo"). Posts with "text": null are by other members and are not shown, and "[redacted]" marks passages about other people that are left out, so don't guess at them.`;
  const ASK = {
    tell: 'Fetch it and tell me what\'s there: the main tips and ideas from the most recent posts, newest first, a line or two each with its link. Then ask me which I want to dig into.',
    email: 'Every week, fetch it again and email me the posts dated after your last check, each as a two-line summary with its link. Set this up with the tools you have; if you can\'t send email or run weekly, tell me what I need to connect.',
    routine: 'Set this up as a scheduled routine (for example a Claude Code routine, a scheduled task or a cron job) that runs every morning, fetches it, and tells me about posts dated after the last run, one line each with its link. Tell me what you set up.',
  };
  const promptFor = mode => `${BASE_PROMPT}\n\n${ASK[mode] || ASK.tell}`;
  const showPrompt = () => { $('aiPrompt').textContent = promptFor(ai.querySelector('input[name=aiMode]:checked').value); $('copyPrompt').textContent = 'Copy'; };
  $('aiBtn').onclick = () => { showPrompt(); ai.hidden = false; $('copyPrompt').focus(); };
  ai.addEventListener('change', showPrompt);
  ai.addEventListener('click', e => { if (e.target === ai || e.target.closest('.jd-x')) ai.hidden = true; });
  $('copyPrompt').onclick = async () => {
    const text = $('aiPrompt').textContent;
    try { await navigator.clipboard.writeText(text); }
    catch { const r = document.createRange(); r.selectNodeContents($('aiPrompt')); getSelection().removeAllRanges(); getSelection().addRange(r); document.execCommand('copy'); }
    $('copyPrompt').textContent = 'Copied';
  };

  // ---- An image opens larger over the page, as in Slack.
  const lb = $('lightbox');
  document.addEventListener('click', e => {
    const a = e.target.closest('.att[data-full]');
    if (a) { $('lightboxImg').src = a.dataset.full; lb.hidden = false; $('lightboxClose').focus(); }
  });
  const closeLightbox = () => { lb.hidden = true; $('lightboxImg').removeAttribute('src'); };
  lb.addEventListener('click', e => { if (e.target === lb || e.target.closest('#lightboxClose')) closeLightbox(); });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!lb.hidden) closeLightbox();
    else if (!ai.hidden) ai.hidden = true;
    else if (!dlg.hidden) closeJoin();
    else if (!$('thread').hidden) leaveThread();
  });
})();
