// Copies the CV from its Google Doc into cv/cv.json and prints it as cv/alejo-acelas-cv.pdf.
// The Doc is the source: edit it there, run `node cv/pull.mjs`, then commit both files.
// A role is a line "Title — Organisation (dates)"; the next line is its one-line description and the lines after it its points.
// Links in the Doc are kept in descriptions and points, written as [words](address).
// Roles after a line "Other" are listed without points. Lines after "Education" are degrees: "Degree — University, Country (dates)".
import { execFileSync } from 'node:child_process';
import { writeFile, mkdtemp, cp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { cvPage } from './page.mjs';

const DOC = '1EFC7WBrTLzJMMDOH3GN-Yn9csh633oIIK7AR1Q5xDTM';
// Read the Doc with its links: each linked run becomes [words](address) in the line it belongs to.
const raw = JSON.parse(execFileSync('gog', ['docs', 'cat', DOC, '--raw', '-a', 'alejoacelas@gmail.com'], { encoding: 'utf8', maxBuffer: 1 << 26 }));
const body = (raw.tabs?.[0]?.documentTab ?? raw).body.content;
const text = body.filter(e => e.paragraph).map(e => e.paragraph.elements.map(x => {
  const t = x.textRun?.content ?? '', url = x.textRun?.textStyle?.link?.url;
  return url && t.trim() ? t.replace(/^(\s*)(.*?)(\s*)$/s, (_, a, b, c) => `${a}[${b}](${url})${c}`) : t;
}).join('')).join('');
const plain = s => s.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
// The date shown as "Last updated" is when the Doc was last changed.
const updated = JSON.parse(execFileSync('gog', ['drive', 'get', DOC, '--json', '-a', 'alejoacelas@gmail.com'], { encoding: 'utf8' })).file.modifiedTime;
if (!/^\d{4}-\d\d-\d\d/.test(updated || '')) throw new Error('Could not read when the Doc was last changed');
const cv = { updated: updated.slice(0, 10), roles: [], other: [], education: [] };
let list = cv.roles, role = null;
for (const raw of text.split('\n')) {
  const line = raw.trim();
  if (!line) continue;
  if (/^other:?$/i.test(line)) { list = cv.other; role = null; continue; }
  if (/^education:?$/i.test(line)) { list = cv.education; role = null; continue; }
  const m = plain(line).match(/^(.+?)\s+[—–|-]\s+(.+?)\s*\(([^()]+)\)$/);   // titles carry no links
  if (m) { role = { title: m[1], org: m[2], when: m[3], line: '', points: [] }; list.push(role); continue; }
  if (!role) throw new Error(`This line comes before any role: "${line}"`);
  if (!role.line) role.line = line; else role.points.push(line);
}
if (!cv.roles.length) throw new Error('No roles found in the Doc');
for (const r of [...cv.roles, ...cv.other, ...cv.education]) {
  if (!r.line && !cv.education.includes(r)) throw new Error(`"${r.title}" has no description line`);
  if (/\bdates?\b/i.test(r.when)) throw new Error(`"${r.title}" still has a placeholder for its dates`);
}
for (const r of cv.other) if (r.points.length) throw new Error(`"${r.title}" is under Other but has points; the page shows none there`);
await writeFile(new URL('cv.json', import.meta.url), JSON.stringify(cv, null, 2) + '\n');

// Print the page to PDF from a folder laid out like the site, so /cv/cv.css resolves.
const { chromium } = await import('playwright');
const dir = await mkdtemp(path.join(tmpdir(), 'cv-'));
await cp(new URL('cv.css', import.meta.url), path.join(dir, 'cv.css'));
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route('**/cv/cv.css', r => r.fulfill({ path: path.join(dir, 'cv.css'), contentType: 'text/css' }));
await page.route('https://alejoacelas.com/cv', r => r.fulfill({ body: cvPage(cv), contentType: 'text/html' }));
await page.goto('https://alejoacelas.com/cv', { waitUntil: 'networkidle' });
await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: new URL('alejo-acelas-cv.pdf', import.meta.url).pathname, format: 'A4', preferCSSPageSize: true, printBackground: false });
await browser.close();
console.log(`cv/cv.json: ${cv.roles.length} roles and ${cv.other.length} under Other, ${cv.education.length} under Education. cv/alejo-acelas-cv.pdf written.`);
