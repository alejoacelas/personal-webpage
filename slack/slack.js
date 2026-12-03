// alejoacelas.com/slack: draws window.FEED (written by slack/build.mjs) the way Slack draws a channel.
// Other people's replies arrive as placeholder letters only; the page blurs them.
(() => {
  const F = window.FEED, $ = id => document.getElementById(id);
  const ME = { name: 'Alejandro Acelas', img: '/slack/alejo.jpg' };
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
  const fileName = t => ({ png: 'Image', jpg: 'Image', jpeg: 'Image', gif: 'Image', heic: 'Image', mp4: 'Video', mov: 'Video', pdf: 'PDF', md: 'Markdown file', html: 'Web page' })[t] || 'File';
  const extras = m => (m.files?.length ? `<div class="files">${m.files.map(f => `<span class="file">📎 ${fileName(f)}</span>`).join('')}</div>` : '') +
    (m.reactions?.length ? `<div class="reacts">${m.reactions.map(([e, n]) => `<span class="react">${e}<small>${n}</small></span>`).join('')}</div>` : '');
  const head = (name, ts) => `<div class="who"><b>${name}</b><time title="${esc(full(date(ts)))}">${clock(date(ts))}</time></div>`;

  // ---- The channel.
  $('members').innerHTML = `<img src="${ME.img}" alt="">${F.channel.members || ''}`;
  $('intro').innerHTML = `<h2># too-much-ai</h2>
    <p><b>Alejandro Acelas</b> created this channel on June 7th, 2026. This is the very beginning of the <b>#too-much-ai</b> channel.</p>
    ${F.channel.purpose ? `<p>${esc(F.channel.purpose)}</p>` : ''}
    <p class="small">This copy shows Alejo's own posts and replies, refreshed daily. Replies from other members stay inside the workspace, so they're blurred here.</p>`;

  const byId = new Map(F.posts.map(p => [p.id, p]));
  function facesOf(p) {
    const seen = [], out = [];
    for (const r of p.replies) { const k = r.me ? 'me' : r.who; if (!seen.includes(k)) { seen.push(k); out.push(r.me ? mine : anon(r.who)); } if (out.length === 4) break; }
    return out.join('');
  }
  let html = '', lastDay = '';
  for (const p of F.posts) {
    const d = date(p.ts);
    if (dayKey(d) !== lastDay) { lastDay = dayKey(d); html += `<div class="day" data-day="${esc(lastDay)}"><span>${dayLabel(d)}</span></div>`; }
    const n = p.replies.length, last = n ? date(p.replies[n - 1].ts) : null;
    html += `<div class="msg post" id="${p.id}" data-day="${esc(lastDay)}">${mine}<div class="body">${head(ME.name, p.ts)}<div class="text">${p.html}</div>${extras(p)}
      ${n ? `<button class="replies" data-thread="${p.id}"><span class="faces">${facesOf(p)}</span><b>${n} ${n === 1 ? 'reply' : 'replies'}</b><span class="last">Last reply ${ago(last)}</span><span class="view">View thread</span></button>` : ''}</div></div>`;
  }
  $('feed').innerHTML = html;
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
    const text = r.hidden ? `<div class="text blur" aria-hidden="true">${esc(r.text)}</div>` : `<div class="text">${r.html}</div>${extras(r)}`;
    const name = r.me ? ME.name : `<span class="blur">${'x'.repeat(5 + (r.who * 3) % 5)} ${'x'.repeat(4 + (r.who * 5) % 6)}</span>`;
    const tip = r.hidden ? ` title="${r.me ? 'Not on the site yet' : 'Only readable inside the workspace'}"` : '';
    return `<div class="msg${same ? ' cont' : ''}"${tip}>${same ? gutter : r.me ? mine : anon(r.who)}<div class="body">${same ? '' : head(name, r.ts)}${text}</div></div>`;
  }
  function openThread(id) {
    const p = byId.get(id), pane = $('thread');
    if (!p) return closeThread();
    const others = p.replies.some(r => r.hidden && !r.me);
    pane.innerHTML = `<div class="thead"><div><b>Thread</b><small># too-much-ai</small></div><button id="closeThread" aria-label="Close thread">&times;</button></div>
      <div class="tscroll"><div class="msg">${mine}<div class="body">${head(ME.name, p.ts)}<div class="text">${p.html}</div>${extras(p)}</div></div>
      <div class="tcount">${p.replies.length} ${p.replies.length === 1 ? 'reply' : 'replies'}</div>${p.replies.map(reply).join('')}
      ${others ? `<div class="tjoin">Replies from other members are only readable inside the workspace. <a href="#" class="join-open">Email Alejo to join</a>.</div>` : ''}</div>`;
    pane.hidden = false;
    document.querySelector('.app').classList.add('with-thread');
    $('closeThread').onclick = () => { history.replaceState(null, '', location.pathname); closeThread(); };
    if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id);
  }
  function closeThread() { $('thread').hidden = true; document.querySelector('.app').classList.remove('with-thread'); }
  $('feed').addEventListener('click', e => { const b = e.target.closest('[data-thread]'); if (b) openThread(b.dataset.thread); });
  if (byId.has(location.hash.slice(1))) { openThread(location.hash.slice(1)); document.getElementById(location.hash.slice(1)).scrollIntoView({ block: 'center' }); }

  // ---- Search within Alejo's posts.
  const texts = new Map(F.posts.map(p => [p.id, (p.html + ' ' + p.replies.filter(r => !r.hidden).map(r => r.html).join(' ')).replace(/<[^>]+>/g, ' ').toLowerCase()]));
  $('q').addEventListener('input', e => {
    const q = e.target.value.trim().toLowerCase();
    const shown = new Set();
    for (const el of document.querySelectorAll('.post')) { const ok = !q || q.split(/\s+/).every(w => texts.get(el.id).includes(w)); el.hidden = !ok; el.classList.toggle('hit', !!q && ok); if (ok) shown.add(el.dataset.day); }
    for (const el of document.querySelectorAll('.day')) el.hidden = !shown.has(el.dataset.day);
    $('nomatch').hidden = shown.size > 0;
    $('intro').hidden = !!q;
    if (!q) scroller.scrollTop = scroller.scrollHeight;
  });

  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!dlg.hidden) closeJoin();
    else if (!$('thread').hidden) { history.replaceState(null, '', location.pathname); closeThread(); }
  });
})();
