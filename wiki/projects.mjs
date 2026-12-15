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
  const { takeaways = [], generated = false } = record.project;
  if (!Array.isArray(takeaways) || takeaways.some(p => typeof p !== 'string' || !p.trim()) ||
      typeof generated !== 'boolean') throw Error(record.id + ': invalid attribution or takeaways');
  const { conversationWith } = record.project;
  if (conversationWith !== undefined &&
      (!takeaways.length || typeof conversationWith !== 'string' || !conversationWith.trim() ||
       !record.attributionApproval?.trim() || !record.keep_names?.includes(conversationWith)))
    throw Error(record.id + ': named context needs explicit attribution approval');
  if (takeaways.length && (!generated || takeaways.some(t => /\b(?:I|me|my|mine|we|us|our|ours)\b/i.test(t))))
    throw Error(record.id + ': label generated takeaways and use neutral phrasing');
  return { resources: links, paragraphs, takeaways, generated, ...(conversationWith ? {conversationWith} : {}) };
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
