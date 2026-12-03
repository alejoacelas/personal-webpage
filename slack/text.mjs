// The Slack page's published feed as data an AI assistant can read: JSON, plain text and an Atom feed.
// Made from slack/feed.publish.js only, so it carries exactly what the page shows: Alejo's posts and replies with
// blurred passages as "[redacted]", his published images as addresses, and other members' posts as counts only.
const BASE = 'https://alejoacelas.com';
const PAGE = `${BASE}/too-much-ai`;

const decode = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
export function plain(html) {
  return decode(String(html || '')
    .replace(/<blockquote class="redacted">.*?<\/blockquote>/g, '\n> [redacted]\n')
    .replace(/<span class="blur">[^<]*<\/span>/g, '[redacted]')
    .replace(/<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/g, (_, url, label) => label.replace(/<[^>]+>/g, '') === url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 48) ? url : `${label} (${url})`)
    .replace(/<li>/g, '\n- ').replace(/<blockquote>/g, '\n> ').replace(/<\/(p|ul|ol|blockquote|pre)>/g, '\n').replace(/<pre>/g, '\n')
    .replace(/<[^>]+>/g, ''))
    .replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}
const iso = ts => new Date(Number(ts) * 1000).toISOString();
const images = m => (m.files || []).filter(f => f.img).map(f => BASE + f.img);
const withheld = m => (m.files || []).filter(f => !f.img).length;

export function feedFiles(feed) {
  const posts = feed.posts.map(p => {
    const theirs = p.hidden && !p.me;
    const base = { id: p.id, url: `${PAGE}#${p.id}`, date: iso(p.ts), author: p.me ? 'Alejo Acelas' : 'another member' };
    const reactions = (p.reactions || []).reduce((n, r) => n + (Array.isArray(r) ? r[1] : r), 0);
    const replies = {
      total: p.replies.length,
      by_alejo: p.replies.filter(r => !r.hidden).map(r => ({ date: iso(r.ts), text: plain(r.html), images: images(r) })),
      not_shown: p.replies.filter(r => r.hidden).length,
    };
    if (p.hidden) return { ...base, text: null, note: theirs ? 'A post by another member; only readable inside the workspace.' : 'A post of Alejo\'s that is not published.', reactions, replies };
    return { ...base, text: plain(p.html), images: images(p), attachments_not_shown: withheld(p), reactions, replies };
  });
  const mine = posts.filter(p => p.text);
  const about = 'Alejo Acelas\'s posts in #too-much-ai, a Slack channel in the AI Uplift for EA workspace where a group of people swap AI tips, questions and hopes. Only Alejo\'s own posts and replies are published; "[redacted]" marks passages about other people that are left out, and other members\' posts appear only as counts.';
  const json = { title: '#too-much-ai · Alejo Acelas', page: PAGE, about, updated: feed.built, how_to_read: 'posts are oldest first. A post with "text": null is by another member (or not published) and has only counts. Each post\'s "url" opens it on the page.', posts };

  const block = p => [`## ${p.date.slice(0, 10)} · ${p.url}`, p.text, ...(p.images.length ? [`Images: ${p.images.join(' ')}`] : []),
    ...p.replies.by_alejo.map(r => `Alejo's reply (${r.date.slice(0, 10)}):\n${r.text}${r.images.length ? `\nImages: ${r.images.join(' ')}` : ''}`),
    `(${p.replies.total} replies in the thread, ${p.replies.not_shown} not shown; ${p.reactions} reactions)`].join('\n\n');
  const txt = `# #too-much-ai · Alejo Acelas\n\n> ${about}\n\nUpdated ${feed.built.slice(0, 10)}. The same as JSON: ${PAGE}/feed.json · Atom: ${PAGE}/feed.xml · The page: ${PAGE}\n\n${mine.length} posts by Alejo, newest first. ${posts.length - mine.length} other posts in the channel are not shown.\n\n${[...mine].reverse().map(block).join('\n\n---\n\n')}\n`;

  const x = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const atom = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>#too-much-ai · Alejo Acelas</title>
  <subtitle>${x(about)}</subtitle>
  <link href="${PAGE}"/>
  <link rel="self" href="${PAGE}/feed.xml"/>
  <id>${PAGE}</id>
  <updated>${feed.built}</updated>
  <author><name>Alejo Acelas</name></author>
${[...mine].reverse().slice(0, 50).map(p => `  <entry>
    <title>${x(p.text.split('\n')[0].slice(0, 90))}</title>
    <link href="${p.url}"/>
    <id>${p.url}</id>
    <updated>${p.date}</updated>
    <content type="text">${x(p.text + (p.images.length ? '\n\nImages: ' + p.images.join(' ') : ''))}</content>
  </entry>`).join('\n')}
</feed>
`;
  return new Map([['too-much-ai/feed.json', JSON.stringify(json, null, 1) + '\n'], ['too-much-ai.txt', txt], ['too-much-ai/feed.xml', atom]]);
}
