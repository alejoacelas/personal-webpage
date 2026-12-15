// Only the reviewed share record can attach material to a published work.
// Copy the public fields explicitly. Evidence, source threads and review notes stay private.
export function projectOf(record) {
  if (!record?.project) return;
  const { resources = [], paragraphs = [] } = record.project;
  if (!Array.isArray(paragraphs) || paragraphs.some(p => typeof p !== 'string' || !p.trim()))
    throw Error(record.id + ': invalid project text');
  const seen = new Set();
  const links = resources.map(({ label, url }) => {
    const target = new URL(url);
    if (target.protocol !== 'https:' || target.username || target.password ||
        typeof label !== 'string' || !label.trim() || seen.has(target.href))
      throw Error(record.id + ': invalid or repeated project resource');
    seen.add(target.href);
    return { label, url: target.href };
  });
  if ('takeaways' in record.project || 'conversationWith' in record.project)
    throw Error(record.id + ': use the original post or a verbatim call quote');
  const { generated = false } = record.project;
  if (typeof generated !== 'boolean') throw Error(record.id + ': invalid AI attribution');
  return { resources: links, paragraphs, generated };
}

export function mergeCrossposts(works, share) {
  const aliases = new Map();
  const ids = new Set(works.map(w => w.id));
  for (const w of works) {
    const to = share.get(w.id)?.mergeInto;
    if (!to) continue;
    if (!ids.has(to) || share.get(to)?.mergeInto) throw Error(w.id + ': missing or nested merge target');
    aliases.set(w.id, to);
  }
  for (let i = works.length - 1; i >= 0; i--) {
    if (aliases.has(works[i].id)) works.splice(i, 1);
    else for (const l of works[i].links) l.to = aliases.get(l.to) || l.to;
  }
  return aliases;
}
