// Slack's own markup turned into HTML, shared by the wiki build and the Slack page build (slack/build.mjs).
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const EMOJI = { '+1': '👍', eyes: '👀', raised_hands: '🙌', pray: '🙏', heart: '❤️', heavy_plus_sign: '➕', rocket: '🚀', fire: '🔥', white_check_mark: '✅', joy: '😂', thinking_face: '🤔', 100: '💯', raising_hand: '🙋', sweat_smile: '😅', open_mouth: '😮', grin: '😁', grinning: '😀', ok_hand: '👌', green_heart: '💚', bulb: '💡', thought_balloon: '💭', fireworks: '🎆', thread: '🧵', saluting_face: '🫡', one: '1️⃣', two: '2️⃣', three: '3️⃣', four: '4️⃣', top: '🔝', cool: '🆒', tada: '🎉', sparkles: '✨', smile: '😄', slightly_smiling_face: '🙂', wave: '👋', point_up: '☝️', warning: '⚠️', star: '⭐', clap: '👏', muscle: '💪', laughing: '😆', sob: '😭', exploding_head: '🤯', robot_face: '🤖', brain: '🧠' };
export const emoji = name => EMOJI[name.replace(/::skin-tone-\d/, '')];
export function slackInline(s) {
  let out = esc(s);
  const codes = [];
  out = out.replace(/`([^`\n]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  out = out.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (_, label, url) => `<a href="${url}" target="_blank" rel="noopener">${label}</a>`);
  out = out.replace(/(^|[\s(])(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, (_, pre, url) => `${pre}<a href="${url}" target="_blank" rel="noopener">${url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48)}</a>`);
  out = out.replace(/(^|[\s(>])\*([^*\n]+)\*(?=[\s.,;:!?)]|$)/g, '$1<b>$2</b>');
  out = out.replace(/(^|[\s(>])_([^_\n]+)_(?=[\s.,;:!?)]|$)/g, '$1<i>$2</i>');
  out = out.replace(/(^|[\s(>])~([^~\n]+)~(?=[\s.,;:!?)]|$)/g, '$1<s>$2</s>');
  out = out.replace(/(^|\s)@([A-Z][\w'’-]+(?: [A-Z][\w'’-]+)?|channel|here)/g, '$1<span class="mention">@$2</span>');
  out = out.replace(/:([a-z0-9_+-]+):/g, (m, n) => emoji(n) || m);
  return out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[i]}</code>`);
}
export function slackHtml(text) {
  const blocks = [];
  let list = null;
  const flush = () => { if (list) { blocks.push(list.html + '</li>'.repeat(list.open ? 1 : 0) + `</${list.tag}>`.repeat(list.depth)); list = null; } };
  const parts = String(text).split(/```/);
  parts.forEach((part, n) => {
    if (n % 2) { flush(); blocks.push(`<pre>${esc(part.trim())}</pre>`); return; }
    for (const line of part.split('\n')) {
      const m = line.match(/^(\s*)(?:([•◦▪▫\-])|(\d+)[.)]|([a-z])\.)\s+(.*)$/);
      if (m && (m[2] !== '-' || /^\s*-\s/.test(line))) {
        const depth = 1 + Math.min(2, Math.floor(m[1].replace(/\t/g, '    ').length / 4));
        const tag = m[3] || m[4] ? 'ol' : 'ul';
        if (!list) list = { html: '', depth: 0, open: false, tag };
        if (depth > list.depth) { list.html += `<${tag}>`.repeat(depth - list.depth); }
        else { list.html += '</li>'; if (depth < list.depth) list.html += `</${list.tag}></li>`.repeat(list.depth - depth); }
        list.depth = depth; list.open = true; list.html += `<li>${slackInline(m[5])}`;
      } else if (line.startsWith('>') || line.startsWith('&gt;')) { flush(); blocks.push(`<blockquote>${slackInline(line.replace(/^(>|&gt;)\s?/, ''))}</blockquote>`); }
      else if (line.trim()) { flush(); blocks.push(`<p>${slackInline(line)}</p>`); }
      else flush();
    }
  });
  flush();
  return blocks.join('');
}
