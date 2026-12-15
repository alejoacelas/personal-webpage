import { mkdir, copyFile, readFile, writeFile } from 'node:fs/promises';

export async function buildLinks() {
  const { from, through, links } = JSON.parse(await readFile('links/data.json', 'utf8'));
  const day = d => /^\d{4}-\d\d-\d\d$/.test(d) && new Date(d).toISOString().slice(0,10) === d;
  if (!day(from) || !day(through) || Date.parse(through)-Date.parse(from) !== 41*86400000)
    throw Error('Expected six complete weeks of link history');
  const seen = new Set();
  const topics = new Map();
  for (const item of links) {
    const { title, description, url, topic, days, conversations, dates } = item;
    if (Object.keys(item).sort().join() !== 'conversations,dates,days,description,title,topic,url' ||
        ![title, description, topic].every(x => typeof x === 'string' && x.trim() && !/[\r\n]/.test(x)) ||
        !/^https:\/\//.test(url) || new URL(url).username || new URL(url).password || seen.has(url) ||
        !Number.isInteger(conversations) || conversations < 1 || !days || days !== dates.length ||
        Math.max(days, conversations) < 2 ||
        !dates.every((d,i) => day(d) && from <= d && d <= through && (!i || dates[i-1] < d)))
      throw Error('Invalid or duplicate shared link');
    seen.add(url);
    if (!topics.has(topic)) topics.set(topic, []);
    topics.get(topic).push(item);
  }
  const lines = [
    '# Links Alejo Acelas shared more than once', '',
    from + ' through ' + through + ' inclusive (UTC). Source: https://alejoacelas.com/links.json',
    'Public resources shared on at least two days or in at least two conversations. Each Slack channel, DM, email thread or messaging chat counts as one conversation. Counts reflect available records and may miss shares.',
    'Days and conversations overlap. Neither measures audience size. The dates are sharing dates, not creation dates.',
  ];
  for (const [topic, group] of topics) {
    lines.push('', '## ' + topic);
    for (const l of group.sort((a,b) => b.days-a.days || b.conversations-a.conversations || b.dates.at(-1).localeCompare(a.dates.at(-1)) || a.title.localeCompare(b.title)))
      lines.push('', l.title, l.url, l.description, 'Days: ' + l.days + ' | Conversations: ' + l.conversations + ' | Dates: ' + l.dates.join(', '));
  }
  await mkdir('dist/links', {recursive:true});
  await copyFile('links/index.html', 'dist/links/index.html');
  await writeFile('dist/links.json', JSON.stringify({from, through, links}, null, 2)+'\n');
  await writeFile('dist/links.txt', lines.join('\n')+'\n');
}
