// Builds the site Vercel serves from `main`: the wiki page, the files it loads, and the published data.
// It needs no installed packages. `wiki/data.publish.js` is written only by `node wiki/build.mjs --release`,
// after every sharing check has passed, so nothing unchecked can reach `dist/`.
import { cp, mkdir, readFile, writeFile, rm, access } from 'node:fs/promises';
import path from 'node:path';
import { textFiles } from '../wiki/text.mjs';

const page = await readFile('wiki/index.html', 'utf8');
// Every local file the page names: scripts and stylesheets beside it. `data.js` is the published data.
const local = [...page.matchAll(/(?:src|href)="([^"#?:]+\.(?:js|css))"/g)].map(m => m[1]).filter(f => !f.includes('/'));
const data = 'wiki/data.publish.js';
try { await access(data); } catch { throw new Error(`${data} is missing: run \`node wiki/build.mjs --release\` first`); }
if (!(await readFile(data, 'utf8')).startsWith('window.DATA = ')) throw new Error(`${data} is not a data file`);

await rm('dist', { recursive: true, force: true });
await mkdir('dist', { recursive: true });
await cp('public', 'dist', { recursive: true });          // favicon, robots.txt, sitemap.xml
await cp('wiki/index.html', 'dist/index.html');
for (const f of local) await cp(f === 'data.js' ? data : `wiki/${f}`, `dist/${f}`);

// The same works as plain text, for AI assistants and anything else that cannot run the map (wiki/text.mjs).
const published = JSON.parse((await readFile(data, 'utf8')).replace(/^window\.DATA = /, '').replace(/;\s*$/, ''));
const text = textFiles(published);
for (const [name, content] of text.files) { await mkdir(path.dirname(`dist/${name}`), { recursive: true }); await writeFile(`dist/${name}`, content); }
await writeFile('dist/index.html', page.replace(/<!-- as-text:[^>]*-->/, text.html));

// The Slack page (/too-much-ai; /slack redirects there): its files, and the published feed that `node slack/build.mjs --release` wrote after its checks.
const feed = 'slack/feed.publish.js';
try { await access(feed); } catch { throw new Error(`${feed} is missing: run \`node slack/build.mjs --release\` first`); }
if (!(await readFile(feed, 'utf8')).startsWith('window.FEED = ')) throw new Error(`${feed} is not a feed file`);
await mkdir('dist/too-much-ai', { recursive: true });
for (const f of ['index.html', 'slack.css', 'slack.js', 'team.png', 'alejo.jpg']) await cp(`slack/${f}`, `dist/too-much-ai/${f}`);
await cp(feed, 'dist/too-much-ai/feed.js');
await cp('slack/files', 'dist/too-much-ai/files', { recursive: true }).catch(e => { if (e.code !== 'ENOENT') throw e; });   // the images the feed shows
console.log(`dist/: index.html, ${local.join(', ')}, public/, too-much-ai/ and ${text.files.size} text files`);
