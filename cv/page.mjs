// The CV page (/cv) and its plain-text copy, made from cv/cv.json. `node cv/pull.mjs` writes that file from the Google Doc.
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Text with the Doc's links, kept as [words](address) in cv.json.
const rich = s => esc(s).replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '<a href="$2">$1</a>');
const day = d => new Date(d + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const title = r => `<h2>${esc(r.title)} <span class="org">· ${esc(r.org)}</span></h2>`;
const left = r => `<div><div class="top">${title(r)}<span class="when">${esc(r.when)}</span></div>${r.line ? `<p class="line">${rich(r.line)}</p>` : ''}</div>`;

export function cvPage(cv) {
  const roles = cv.roles.map(r => `<section class="role">${left(r)}<ul>${r.points.map(p => `<li>${rich(p)}</li>`).join('')}</ul></section>`).join('\n');
  const education = cv.education.length ? `<section class="education"><p class="label">Education</p>${cv.education.map(left).join('')}</section>` : '';
  const other = cv.other.length ? `<section class="other"><p class="label">Other</p>${cv.other.map(left).join('')}</section>` : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Curriculum vitae · Alejo Acelas</title>
<meta name="description" content="Alejo Acelas's curriculum vitae.">
<meta property="og:title" content="Curriculum vitae · Alejo Acelas">
<meta property="og:type" content="website">
<meta property="og:url" content="https://alejoacelas.com/cv">
<link rel="icon" href="/favicon.ico?v=2" sizes="48x48">
<link rel="icon" href="/favicon.svg?v=2" type="image/svg+xml">
<link rel="alternate" type="text/plain" href="/cv.txt" title="This CV as plain text">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,200..800&display=swap">
<link rel="stylesheet" href="/cv/cv.css">
</head>
<body>
<main class="cv">
  <header>
    <h1>Alejo Acelas</h1>
    <p class="reach"><a href="mailto:alejoacelas@gmail.com">alejoacelas@gmail.com</a><a href="https://alejoacelas.com/">alejoacelas.com</a><a href="https://www.linkedin.com/in/alejoacelas/">linkedin.com/in/alejoacelas</a><a href="https://calendly.com/alejoacelas/30m">calendly.com/alejoacelas/30m</a></p>
    <a class="pdf" href="/cv/alejo-acelas-cv.pdf" download>Download PDF</a>
  </header>
${roles}
${other}
${education}
${cv.updated ? `<p class="updated">Last updated ${day(cv.updated)}</p>` : ''}
</main>
</body>
</html>
`;
}

export function cvText(cv) {
  const role = r => [`## ${r.title} · ${r.org} (${r.when})`, r.line, ...(r.points || []).map(p => `- ${p}`)].filter(Boolean).join('\n');
  return `# Alejo Acelas: curriculum vitae\n\nalejoacelas@gmail.com · https://alejoacelas.com/ · https://www.linkedin.com/in/alejoacelas/ · https://calendly.com/alejoacelas/30m\n\n${cv.roles.map(role).join('\n\n')}\n\n# Other\n\n${cv.other.map(role).join('\n\n')}\n\n# Education\n\n${cv.education.map(role).join('\n\n')}\n${cv.updated ? `\nLast updated ${day(cv.updated)}\n` : ''}`;
}
