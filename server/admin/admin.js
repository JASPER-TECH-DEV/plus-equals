// Admin page: asks for the key, fetches /admin/stats and draws it.
'use strict';

const STORE = 'pe-admin-key';
const statsUrl = location.pathname.replace(/\/+$/, '') + '/stats';
const $ = (id) => document.getElementById(id);
const SVG = 'http://www.w3.org/2000/svg';

let key = localStorage.getItem(STORE) || sessionStorage.getItem(STORE) || '';

const fmt = new Intl.NumberFormat();

function bytes(n) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return `${n.toFixed(n >= 10 || i === 0 ? 0 : 1)} ${units[i]}`;
}

const pick = (obj, path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

function svg(tag, attrs, parent) {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (parent) parent.appendChild(el);
  return el;
}

/** Bars per day; with two series they sit side by side. */
function barChart(target, days, series) {
  // Drawn at the box's real width, so text isn't stretched.
  const W = Math.max(280, target.clientWidth), H = 140, top = 8, bottom = 18, left = 24;
  const max = Math.max(1, ...days.flatMap((d) => series.map((s) => d[s.key])));
  const step = (W - left) / days.length;
  const bar = Math.max(1, (step - 2) / series.length);
  const y = (v) => H - bottom - (v / max) * (H - top - bottom);

  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img' });
  const label = series.map((s) => `${s.name}: ${days.reduce((a, d) => a + d[s.key], 0)} in ${days.length} days`).join(', ');
  svg('title', {}, root).textContent = label;

  for (const v of [0, max]) {
    svg('line', { class: 'grid', x1: left, x2: W, y1: y(v), y2: y(v) }, root);
    svg('text', { class: 'axis', x: 0, y: y(v) + 3 }, root).textContent = fmt.format(v);
  }
  days.forEach((d, i) => {
    series.forEach((s, j) => {
      const value = d[s.key];
      if (!value) return;
      const rect = svg('rect', { class: s.cls, x: left + i * step + 1 + j * bar, y: y(value), width: bar, height: H - bottom - y(value), rx: 1.5 }, root);
      svg('title', {}, rect).textContent = `${d.day}: ${value} ${s.name}`;
    });
    // A date every week, counted back from today so the last bar is labelled.
    const fromEnd = days.length - 1 - i;
    if (fromEnd % 7 === 0) {
      const x = left + i * step + step / 2;
      svg('text', { class: 'axis', x, y: H - 4, 'text-anchor': fromEnd === 0 ? 'end' : 'middle' }, root).textContent = d.day.slice(5);
    }
  });
  target.replaceChildren(root);
}

const pct = (c) => (c.eligible ? `${Math.round((c.kept / c.eligible) * 100)}%` : '–');

function render(s) {
  for (const el of document.querySelectorAll('[data-k]')) {
    const v = pick(s, el.dataset.k);
    el.textContent = v == null ? '–' : el.dataset.f === 'bytes' ? bytes(v) : fmt.format(v);
  }
  $('updated').textContent = `Updated ${new Date(s.generatedAt).toLocaleString()}`;

  $('ret7').textContent = pct(s.retention.day7);
  $('ret7-of').textContent = `still used after 7 days (${s.retention.day7.kept} of ${s.retention.day7.eligible} spaces)`;
  $('ret30').textContent = pct(s.retention.day30);
  $('ret30-of').textContent = `still used after 30 days (${s.retention.day30.kept} of ${s.retention.day30.eligible} spaces)`;

  $('downloads-note').textContent = s.downloads
    ? `Counted since ${s.downloads.since ?? 'today'}. Only finished downloads count; bots can inflate page views.`
    : 'The download log is not set up on the server yet.';

  barChart($('chart-growth'), s.days, [
    { key: 'spaces', name: 'spaces', cls: 'a' },
    { key: 'partners', name: 'partners joined', cls: 'b' },
  ]);
  barChart($('chart-downloads'), s.days, [{ key: 'downloads', name: 'downloads', cls: 'a' }]);
  barChart($('chart-active'), s.days, [{ key: 'activeSpaces', name: 'active spaces', cls: 'b' }]);

  const rows = s.weeks.slice().reverse().map((w) => {
    const tr = document.createElement('tr');
    for (const v of [w.week, w.spaces, w.partners, w.activeSpaces, w.downloads]) {
      const td = document.createElement('td');
      td.textContent = typeof v === 'number' ? fmt.format(v) : v;
      tr.appendChild(td);
    }
    return tr;
  });
  $('weeks').replaceChildren(...rows);
}

function showLogin(message) {
  $('stats').hidden = true;
  $('refresh').hidden = true;
  $('signout').hidden = true;
  $('login').hidden = false;
  $('error').textContent = message || '';
  $('key').focus();
}

async function load() {
  $('refresh').disabled = true;
  try {
    const res = await fetch(statsUrl, { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store' });
    if (res.status === 401) {
      forget();
      return showLogin('That key is not right.');
    }
    if (!res.ok) throw new Error(`The server answered ${res.status}.`);
    const data = await res.json();
    // Shown first: the charts are drawn at the width they get on screen.
    $('login').hidden = true;
    $('stats').hidden = false;
    render(data);
    $('refresh').hidden = false;
    $('signout').hidden = false;
  } catch (e) {
    showLogin(e instanceof Error ? e.message : 'Could not load the numbers.');
  } finally {
    $('refresh').disabled = false;
  }
}

function forget() {
  key = '';
  localStorage.removeItem(STORE);
  sessionStorage.removeItem(STORE);
}

$('login').addEventListener('submit', (e) => {
  e.preventDefault();
  key = $('key').value.trim();
  $('key').value = '';
  (($('remember').checked) ? localStorage : sessionStorage).setItem(STORE, key);
  load();
});
$('refresh').addEventListener('click', load);
$('signout').addEventListener('click', () => {
  forget();
  showLogin();
});

if (key) load();
else showLogin();
