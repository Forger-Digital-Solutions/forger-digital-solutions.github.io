import { chromium } from 'playwright';
import fs from 'node:fs';
const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const products = read('content/portfolio.json');
const { entries } = read('content/public-status/registry.json');
const { releases } = read('content/releases/releases.json');
const domain = 'https://forgerdigitalsolutions.com';
const folder = 'public/media';
fs.mkdirSync(folder, { recursive: true });
const asset = file => 'data:image/' + file.split('.').pop() + ';base64,' + fs.readFileSync('public/images/' + file).toString('base64');
const logo = asset('brand/fds-logo-sm.png');
const releaseDate = new Date(releases[0].date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).toUpperCase();
const visuals = {
  'devils-country': ['devils-country.webp', 'Unreal Engine 5 development still · Mounted character study'],
  jaspilite: ['jaspilite-qa.png', 'Earlier Windows QA build · Simulated providers · Prime is now Solo'],
  forgeurworld: ['forgeurworld-terrain.webp', 'Terrain Wand · Low-poly brush test in Roblox Studio'],
  forgerems: [`forgerems/${releases[0].setupKeepsUserFiles ? releases[0].version.slice(1) : '1.3'}/windows-overview.webp`, `Windows desktop · ForgerEMS ${releases[0].version}`]
};
const studies = {
  hackmanite: ['Evaluation design', 'A useful engineering evaluation starts with a versioned engine task, a reference implementation and a test the generated change must pass. The proposed comparison measures build success and behavior separately.'],
  alexandrite: ['Research question', 'Can a coordinator select a specialist for a task and preserve a trace of the sources it used? A useful trial would compare the combined result with each specialist alone on the same held-out tasks.']
};
const link = p => domain + entries.find(e => e.id === p.id).route;
const frame = body => `<section><header><img width="38" src="${logo}">Forger Digital Solutions <small>${releaseDate}</small></header>${body}<footer><a href="mailto:edward@forgerdigitalsolutions.com">edward@forgerdigitalsolutions.com</a><a href="${domain}/partners/">Partnerships ↗</a></footer></section>`;
const overview = frame(`<label>Studio profile &nbsp; / &nbsp; Media kit</label><h1>Forger Digital Solutions</h1>
<p>Founded by independent developer Edward Schmidt, FDS builds technician software, tools for game developers and original games. Its research focuses on how to evaluate AI assistance in real development workflows.</p>
<h2>Product availability</h2>${products.map(p => `<div class="row"><a href="${link(p)}">${p.title}</a><span>${p.category}</span><b>${p.status}</b></div>`).join('')}
<h2>Engineering milestones</h2><p>ForgerEMS moved from the 1.2.4 preview to ${releases[0].version} for Windows and Linux. The published packages include SHA-256 checksums. ${releases[0].setupKeepsUserFiles ? 'The preview includes file preservation and full free-space checks. Earlier Windows previews could delete files.' : 'The unsigned preview can overwrite or delete files during Setup and Update.'} Use a dedicated drive. <a href="${domain}/downloads/">Verify downloads</a></p>
<h2>Working with us</h2><p>We welcome equipment evaluations, GPU or cloud access and production grants. We can agree on a test protocol and share findings with a partner. Any public use of names or results requires separate approval.</p>`);
const pages = products.map(p => {
  const visual = visuals[p.id];
  return frame(`<label>${p.category} &nbsp; / &nbsp; ${p.status}</label><h1>${p.title}</h1><p>${p.summary}</p>
  ${visual ? `<figure><img src="${asset(visual[0])}"><figcaption>${visual[1]}</figcaption></figure>` : `<article><h2>${studies[p.id][0]}</h2><p>${studies[p.id][1]}</p></article>`}
  <h2>Next steps and availability</h2><p>${p.next}</p><h2>Partnership interests</h2><p>${p.needs}.</p><a href="${link(p)}">${link(p)}</a>`);
});
const html = body => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="description" content="Forger Digital Solutions media kit, product briefs, release status and partnership opportunities."><title>Forger Digital Solutions | Media kit</title><style>
@page{size:letter;margin:0}*{box-sizing:border-box}body{margin:0;font:16px/1.45 Arial;color:#223650}section{height:11in;width:8.5in;position:relative;padding:45px 58px;break-after:page;border-top:9px solid #224dc2}section:last-child{break-after:auto}
header,footer{display:flex;align-items:center;gap:12px;font-weight:bold}header{margin-bottom:45px}small,footer a:last-child{margin-left:auto}small,label{font:700 13px monospace;letter-spacing:1px;color:#3155a4;text-transform:uppercase}
h1{font-size:43px;letter-spacing:-1.5px;line-height:1.08;margin:12px 0 20px}h2{font-size:21px;margin:26px 0 6px}p{margin:6px 0 15px}a{color:#204eb2;text-underline-offset:3px}.row{display:grid;grid-template-columns:28% 42% 30%;border-bottom:1px solid #ced7e6;padding:10px 0;font-size:15px}.row b{text-align:right}
figure{margin:20px 0}figure img{display:block;max-height:275px;max-width:100%;margin:auto}figcaption{text-align:center;font-size:13px;margin:6px 0}article{background:#eef4ff;padding:18px 30px;margin:45px 0}article h2{margin-top:6px}footer{position:absolute;bottom:38px;left:58px;right:58px;border-top:1px solid #98adca;padding-top:14px;font-size:14px}</style>${body}</html>`;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  for (const [name, body] of [['fds-kit',overview + pages.join('')], ...products.map((p,i) => [p.id,pages[i]])]) {
    if (process.argv.includes('--forgerems') && !['fds-kit', 'forgerems'].includes(name)) continue;
    await page.setContent(html(body));
    if (await page.evaluate(() => [...document.querySelectorAll('footer')].some(f => f.previousElementSibling.getBoundingClientRect().bottom >= f.getBoundingClientRect().top))) throw Error('Overflow in ' + name);
    await page.pdf({ path: folder + '/' + name + '.pdf', preferCSSPageSize:true, printBackground:true, tagged:true });
  }
  fs.writeFileSync(folder + '/fds-kit.html', html(overview + pages.join('')));
} finally {
  await browser.close();
}
