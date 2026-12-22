#!/usr/bin/env node
// UI check for the food diary (index.html). Run before committing any UI change:
//
//   node scripts/check_ui.js            serves the repo itself on a free port
//   node scripts/check_ui.js --url URL  checks a page that is already served
//   node scripts/check_ui.js --root DIR checks another copy of the site (index.html + data/)
//
// Exit code 0 = pass, 1 = a rule failed (each failure says where and why).
// The rules are the ones in DESIGN.md. Two parts:
//   1. CSS: a class styled on its own (a "global" rule) must not also be a part of
//      another component (".colchart .bar"); the global rule's box styles leak in.
//   2. Rendered pages at phone and desktop sizes, light and dark: no JS errors,
//      no sideways scroll, nothing sticking out of a card, chart bars stay in their day and never overlap,
//      labels never collide, controls are big enough to tap.
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const args = process.argv.slice(2);
const ROOT = args.includes('--root') ? path.resolve(args[args.indexOf('--root') + 1]) : path.resolve(__dirname, '..');
const urlArg = args.includes('--url') ? args[args.indexOf('--url') + 1] : null;
const failures = [];
const fail = (where, why) => failures.push(where + ': ' + why);

// ---------- 1. CSS: global classes that leak into components ----------
// Box and layout properties: a global rule that sets these changes the shape of
// any element that happens to share the class name.
const BOX = /^(position|top|right|bottom|left|inset|margin|padding|width|height|min-|max-|display|flex|grid|float|transform|z-index|overflow|border(?!-color)|background(?!-color)?)/;

function cssRules(css) {
  const rules = [];
  css = css.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  const re = /([^{}@]+)\{([^{}]*)\}/g;
  let m;
  while ((m = re.exec(css))) {
    const line = css.slice(0, m.index + m[1].search(/\S/)).split('\n').length;
    rules.push({ selectors: m[1].trim().split(',').map(x => x.trim()).filter(Boolean), body: m[2], line });
  }
  return rules;
}

function checkCss(file) {
  const html = fs.readFileSync(file, 'utf8');
  const styleAt = html.indexOf('<style>');
  const css = (html.match(/<style>([\s\S]*?)<\/style>/) || [, ''])[1];
  const offset = html.slice(0, styleAt).split('\n').length - 1;
  const global = new Map(), parts = new Map();
  for (const r of cssRules(css)) {
    const props = r.body.split(';').map(d => d.split(':')[0].trim()).filter(Boolean);
    for (const sel of r.selectors) {
      const steps = sel.replace(/::?[\w-]+(\([^)]*\))?/g, '').replace(/\[[^\]]*\]/g, '').trim().split(/\s*[\s>+~]\s*/).filter(Boolean);
      if (!steps.length) continue;
      const last = steps[steps.length - 1], classes = (last.match(/\.[\w-]+/g) || []).map(c => c.slice(1));
      if (!classes.length) continue;
      if (steps.length === 1 && !/^[a-z]/i.test(last)) {
        // A global rule: ".bar", ".bar.stuck". Only box styles can break a component.
        if (props.some(p => BOX.test(p))) for (const c of classes.slice(0, 1)) if (!global.has(c)) global.set(c, r.line + offset);
      } else if (steps.length > 1) {
        const scope = (steps[0].match(/\.[\w-]+/) || [steps[0]])[0];
        for (const c of classes) if (!parts.has(c)) parts.set(c, { scope, line: r.line + offset });
      }
    }
  }
  for (const [c, line] of global) {
    const p = parts.get(c);
    if (p && p.scope !== '.' + c) fail(path.basename(file) + ':' + line,
      `class ".${c}" is styled globally here and is also a part of ${p.scope} (line ${p.line}); the global box styles leak into ${p.scope}. Give one of them a distinct name.`);
  }
}

// ---------- 2. Rendered pages ----------
// The page's clock is pinned to 9 pm on the latest logged day, so "today" (drawn bold,
// partly logged) is always in the latest week and month, whenever the check runs.
const VIEWS = [
  ['day (today)', null],
  ['empty day', null],         // the day before the first entry: nothing logged
  ['latest week', null],       // filled in from the log: the week of its latest entry
  ['busiest week', null],      // the week with the most days that have eaten AND burned bars
  ['latest month', null],
];
const SIZES = [
  ['phone 360', { width: 360, height: 780 }],
  // Fonts differ by phone and machine. This run draws everything in DejaVu Sans, a wide
  // font that Linux machines and CI have, so a layout that only just fits fails here too.
  ['phone 360, wide font', { width: 360, height: 780 }, 'body, body * { font-family: "DejaVu Sans", Verdana, sans-serif !important; }'],
  ['phone 390', { width: 390, height: 844 }],
  ['desktop', { width: 1100, height: 900 }],
];

function serve() {
  const types = { '.html': 'text/html', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml' };
  const server = http.createServer((req, res) => {
    const file = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok(server)));
}

// Runs in the page: collects rule breaks as strings.
function inspect() {
  const out = [], vis = el => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[hidden]'); };
  const name = el => el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '');
  const doc = document.documentElement;
  if (doc.scrollWidth > doc.clientWidth + 1) {
    const wide = [...document.querySelectorAll('body *')].filter(e => vis(e) && e.getBoundingClientRect().right > doc.clientWidth + 1).slice(0, 3).map(name);
    out.push(`page scrolls sideways (${doc.scrollWidth}px wide in ${doc.clientWidth}px), widest: ${wide.join(', ')}`);
  }
  // Chart bars: inside their day's slot, inside the plot, never overlapping each other.
  // (The pale "burned" column behind the bars is a backdrop, not a bar.)
  document.querySelectorAll('.colchart .slot').forEach((slot, i) => {
    const s = slot.getBoundingClientRect(), bars = [...slot.querySelectorAll('.bar, .over')].filter(vis).map(b => b.getBoundingClientRect());
    bars.forEach(b => { if (b.left < s.left - 1 || b.right > s.right + 1 || b.top < s.top - 1 || b.bottom > s.bottom + 1) out.push(`chart day ${i + 1}: a bar reaches outside its day (bar ${Math.round(b.left)}–${Math.round(b.right)}, day ${Math.round(s.left)}–${Math.round(s.right)})`); });
    for (let a = 0; a < bars.length; a++) for (let b = a + 1; b < bars.length; b++)
      if (Math.min(bars[a].right, bars[b].right) - Math.max(bars[a].left, bars[b].left) > 0.5 &&
          Math.min(bars[a].bottom, bars[b].bottom) - Math.max(bars[a].top, bars[b].top) > 0.5) out.push(`chart day ${i + 1}: two bars overlap and hide each other`);
  });
  // The part of an element that can show: its box, cut by every ancestor that clips (overflow other than visible).
  const clipOf = el => {
    let c = { left: -1e9, right: 1e9, top: -1e9, bottom: 1e9 };
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
        const r = e.getBoundingClientRect();
        c = { left: Math.max(c.left, r.left), right: Math.min(c.right, r.right), top: Math.max(c.top, r.top), bottom: Math.min(c.bottom, r.bottom) };
      }
    }
    return c;
  };
  // Cards: nothing sticks out sideways past a card's padding (a table or row too wide
  // for a phone). It shows long before the page itself scrolls sideways.
  document.querySelectorAll('.card').forEach(card => {
    if (!vis(card)) return;
    const c = card.getBoundingClientRect(), cs = getComputedStyle(card);
    const inL = c.left + parseFloat(cs.paddingLeft) + parseFloat(cs.borderLeftWidth), inR = c.right - parseFloat(cs.paddingRight) - parseFloat(cs.borderRightWidth);
    const over = [...card.querySelectorAll('*')].filter(vis).map(e => {
      const r = e.getBoundingClientRect(), k = clipOf(e), l = Math.max(r.left, k.left), rt = Math.min(r.right, k.right);
      return { e, over: Math.max(inL - l, rt - inR) };
    }).filter(x => x.over > 1);
    if (over.length) {
      const worst = over.sort((a, b) => b.over - a.over)[0];
      out.push(`${name(worst.e)} sticks out of its card by ${Math.round(worst.over)}px (card "${(card.querySelector('h2, h3, summary') || card).textContent.trim().slice(0, 30)}")`);
    }
  });
  // Chart axes: each date label stays on one line, and the plot ends above the labels.
  document.querySelectorAll('.colchart, .run').forEach(chart => {
    const xl = chart.querySelector('.xl'), plot = chart.querySelector('.plot');
    if (!xl || !plot || !vis(chart)) return;
    // Each line of a label is its own element (a two-line label stacks spans): none may wrap.
    [...xl.querySelectorAll('span')].filter(sp => vis(sp) && !sp.querySelector('span')).forEach(sp => {
      const r = document.createRange(); r.selectNodeContents(sp);
      const lines = new Set([...r.getClientRects()].map(q => Math.round(q.top)));
      if (lines.size > 1) out.push(`chart date "${sp.textContent}" wraps onto ${lines.size} lines`);
    });
    const labelsTop = Math.min(...[...xl.children].filter(vis).map(sp => { const r = document.createRange(); r.selectNodeContents(sp); return Math.min(...[...r.getClientRects()].map(q => q.top)); }));
    if (plot.getBoundingClientRect().bottom > labelsTop + 0.5) out.push(`chart plot runs into its date labels (plot ends at ${Math.round(plot.getBoundingClientRect().bottom)}, labels start at ${Math.round(labelsTop)})`);
  });
  // Labels: no two pieces of text overlap in the chrome and the charts.
  const AREAS = '.topbar, .period, .chips, .chart-key, .colchart, .run, .total-head, .cal, .stats, .meal-head, .hbars';
  const texts = [];
  document.querySelectorAll(AREAS).forEach(area => {
    const walker = document.createTreeWalker(area, NodeFilter.SHOW_TEXT);
    for (let n; (n = walker.nextNode());) {
      if (!n.textContent.trim() || !vis(n.parentElement)) continue;
      const range = document.createRange(); range.selectNodeContents(n);
      const clip = clipOf(n.parentElement);
      for (const raw of range.getClientRects()) {
        const r = { left: Math.max(raw.left, clip.left), right: Math.min(raw.right, clip.right), top: Math.max(raw.top, clip.top), bottom: Math.min(raw.bottom, clip.bottom) };
        if (r.right - r.left > 1 && r.bottom - r.top > 1) texts.push({ r, el: n.parentElement, t: n.textContent.trim().slice(0, 24) });
      }
    }
  });
  for (let a = 0; a < texts.length; a++) for (let b = a + 1; b < texts.length; b++) {
    const A = texts[a], B = texts[b];
    if (A.el === B.el) continue;
    const w = Math.min(A.r.right, B.r.right) - Math.max(A.r.left, B.r.left), h = Math.min(A.r.bottom, B.r.bottom) - Math.max(A.r.top, B.r.top);
    if (w > 2 && h > 2) out.push(`text "${A.t}" collides with "${B.t}"`);
  }
  // Text clipped by its own box (cut words, not an intended ellipsis).
  document.querySelectorAll(AREAS.split(', ').map(a => a + ' *').join(', ')).forEach(el => {
    if (!vis(el) || el.children.length || !el.textContent.trim()) return;
    const s = getComputedStyle(el);
    if (s.overflow !== 'visible' && s.textOverflow !== 'ellipsis' && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) out.push(`text "${el.textContent.trim().slice(0, 24)}" is cut off by its box (${name(el)})`);
  });
  // Tap targets in the navigation: at least 32 x 32.
  document.querySelectorAll('.topbar a, .topbar button, .period a, .chips a').forEach(el => {
    if (!vis(el)) return;
    const r = el.getBoundingClientRect();
    if (r.width < 31.5 || r.height < 31.5) out.push(`control "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}" is ${Math.round(r.width)}x${Math.round(r.height)}, under 32x32`);
  });
  return out;
}

async function checkPages(base) {
  const { chromium } = require('playwright');
  const log = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/food-log.json'), 'utf8'));
  const last = (log.entries || []).map(e => e.date).sort().pop() || new Date().toISOString().slice(0, 10);
  // Monday of a date's week (the diary's weeks start on Monday).
  const monday = d => { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
  const burned = new Set((log.activity || []).map(a => a.date)), full = {};
  new Set((log.entries || []).map(e => e.date)).forEach(d => { if (burned.has(d)) full[monday(d)] = (full[monday(d)] || 0) + 1; });
  const busiest = Object.keys(full).sort((a, b) => full[b] - full[a] || (a < b ? 1 : -1))[0] || monday(last);
  const first = (log.entries || []).map(e => e.date).sort()[0] || last;
  const before = new Date(first + 'T12:00:00Z'); before.setUTCDate(before.getUTCDate() - 1);
  const set = (name, hash) => { VIEWS.find(v => v[0] === name)[1] = hash; };
  set('day (today)', '#/day/' + last); set('empty day', '#/day/' + before.toISOString().slice(0, 10));
  set('latest week', '#/week/' + last); set('busiest week', '#/week/' + busiest); set('latest month', '#/month/' + last.slice(0, 7));
  const browser = await chromium.launch();
  try {
    for (const [sizeName, viewport, extraCss] of SIZES) for (const scheme of ['light', 'dark']) {
      const page = await browser.newPage({ viewport, colorScheme: scheme });
      await page.clock.setFixedTime(new Date(last + 'T21:00:00'));
      if (extraCss) await page.addInitScript(css => addEventListener('DOMContentLoaded', () => document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css }))), extraCss);
      const errors = [];
      page.on('pageerror', e => errors.push(e.message));
      for (const [viewName, hash] of VIEWS) {
        await page.goto(base + hash);
        await page.waitForFunction(() => document.querySelector('#app .card:not(.empty)'), null, { timeout: 10000 }).catch(() => errors.push('the page never rendered'));
        await page.waitForTimeout(150);
        for (const why of [...new Set([...errors.splice(0), ...(await page.evaluate(inspect))])]) fail(`${viewName}, ${sizeName}, ${scheme}`, why);
      }
      await page.close();
    }
  } finally { await browser.close(); }
}

(async () => {
  checkCss(path.join(ROOT, 'index.html'));
  let server = null, base = urlArg;
  if (!base) { server = await serve(); base = `http://127.0.0.1:${server.address().port}/index.html`; }
  try { await checkPages(base.replace(/#.*$/, '')); } finally { if (server) server.close(); }
  const unique = [...new Set(failures)];
  if (unique.length) {
    console.log(`UI check FAILED: ${unique.length} problem${unique.length > 1 ? 's' : ''}\n`);
    unique.forEach(f => console.log('- ' + f));
    console.log('\nSee DESIGN.md for the rules.');
    process.exit(1);
  }
  console.log(`UI check passed: CSS scoping, and ${VIEWS.length} views x ${SIZES.length} sizes x light/dark.`);
})().catch(e => { console.error(e); process.exit(2); });
