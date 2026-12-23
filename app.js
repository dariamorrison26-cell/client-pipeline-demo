/* Orchid & Ember account pipeline: client demo. Runs entirely in the browser, no network calls. */
'use strict';
const KEY = 'oe-pipeline-v1', DAY = 864e5;
const $ = (s, r = document) => r.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => n >= 1e6 ? '$' + (n / 1e6).toFixed(2) + 'M' : '$' + Math.round(n / 1000) + 'k';
const date = t => new Date(t).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' });
const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const slug = s => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '');

/* ───────── Scoring: how good an account is for THIS client (high = pursue) ───────── */
const WEIGHTS = { signal: [20, 'Buying signal'], budget: [20, 'Event budget'], size: [20, 'Team size'], often: [15, 'Events a year'], person: [10, 'Decision maker'], reach: [10, 'Can be reached'], open: [5, 'Free to switch'] };
const value = l => l.events * l.budget;

function breakdown(l) {
  const age = l.sigAt ? (Date.now() - l.sigAt) / DAY : null;
  const e = l.email ? l.emailTier : '';
  return {
    signal: [age === null ? 0 : age <= 14 ? 20 : age <= 45 ? 14 : 8, l.signal ? l.signal + ', ' + Math.round(age) + ' days ago' : 'nothing recent found'],
    budget: [l.budget >= 40000 ? 20 : l.budget >= 20000 ? 15 : l.budget >= 10000 ? 10 : 5, 'about ' + money(l.budget) + ' per event'],
    size: [l.emp >= 200 ? 20 : l.emp >= 100 ? 16 : l.emp >= 50 ? 12 : l.emp >= 20 ? 7 : 3, l.emp + ' staff'],
    often: [Math.min(15, l.events * 3), 'about ' + l.events + ' a year'],
    person: [l.owner ? 10 : 0, l.owner ? l.owner + ', ' + l.role : 'name not found yet'],
    reach: [!l.email ? 3 : e === 'ok' ? 10 : e === 'blocked' ? 2 : 6, !l.email ? 'phone only' : e === 'ok' ? 'direct email' : e === 'blocked' ? 'email bounces' : 'shared or unchecked inbox'],
    open: [[5, 3, 0][l.vendor], ['no regular caterer', 'uses different caterers', 'under contract'][l.vendor]],
  };
}
function score(l) {
  l.score = Object.values(breakdown(l)).reduce((a, b) => a + b[0], 0);
  l.tier = Object.keys(TIERS).find(k => l.score >= TIERS[k].min);
  return l.score;
}
const packages = l => PACKAGES.map(p => { const [fit, why] = p.rate(l); return { name: p.name, fit, why }; }).sort((a, b) => b.fit - a.fit);

function checkEmail(l) {
  if (!l.email) return l.emailTier = '', l.emailWhy = 'No email on file';
  const [box, dom = ''] = l.email.toLowerCase().split('@');
  if (l.bounces || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l.email)) { l.emailTier = 'blocked'; l.emailWhy = 'This address does not accept mail'; }
  else if (/^(info|hello|office|admin|contact|events)$/.test(box) || /^(gmail|yahoo|hotmail|outlook)\./.test(dom)) { l.emailTier = 'caution'; l.emailWhy = 'Shared or personal inbox, may not reach the right person'; }
  else { l.emailTier = 'ok'; l.emailWhy = 'Direct business address'; }
}

/* ───────── Message drafts ───────── */
const TOUCHES = 4;
function emailDraft(l, n) {
  const hi = 'Hi ' + (l.owner ? l.owner.replace(/^Dr\. /, '').split(' ')[0] : 'there') + ',\n\n';
  const p = packages(l)[0].name.toLowerCase(), an = /^[aeiou]/.test(p) ? 'an ' : 'a ';
  const open = l.signal ? `I saw that ${l.name} is ${l.signal}.${l.sigType === 'campaign' ? '' : ' Congratulations.'}` : `I look after partnerships for an events team in Vancouver, and ${l.name} is on my list of local companies I'd like to know.`;
  const [subject, body] = [
    [l.signal ? `${l.name}: an idea for what's next` : `Events at ${l.name}`, `${open}\n\nWe plan and cater company events across the Lower Mainland. For a team of ${l.emp}, I think ${an}${p} could work well, and we handle the venue, food, staffing and cleanup.\n\nWould it help if I sent two sample menus with prices?`],
    [`Two menus for ${l.name}`, `Following up on my last note. The two formats teams of your size ask us for most are a standing reception and a shared-table dinner.\n\nShould I put together a one-page plan for each, so you can compare the cost?`],
    [`Who plans events at ${l.name}?`, `Quick question: are you the right person for company events, or would someone else be better to speak with?\n\nIf now isn't the time, tell me which month to check back.`],
    [`Closing the loop`, `I haven't heard back, so I'll leave this here for now. If an event comes up later this year, reply to this email and I'll hold a date for you.`],
  ][n - 1];
  return { subject, body: hi + body + `\n\n${CLIENT.sender}\n${CLIENT.role}, ${CLIENT.name}\n${CLIENT.city} · ${CLIENT.phone}\n\nNot interested? Reply "unsubscribe" and I won't write again.` };
}
const textDraft = l => ({ subject: 'Text to ' + l.phone, body: `Hi${l.owner ? ' ' + l.owner.replace(/^Dr\. /, '').split(' ')[0] : ''}, it's Maya at Orchid & Ember Events in Vancouver. ${l.signal ? `Saw that ${l.name} is ${l.signal}${l.sigType === 'campaign' ? '. ' : ', congratulations! '}` : ''}We plan and cater company events. Could I send you a sample menu? Reply STOP to opt out.` });

const draftsFor = (id, status) => S.drafts.filter(d => d.lead === id && (!status || d.status === status)).sort((a, b) => a.touch - b.touch);
function makeDrafts(l, replace) {
  const ch = l.email && l.emailTier !== 'blocked' ? 'email' : 'text';
  const sent = draftsFor(l.id, 'sent').filter(d => d.ch === ch).map(d => d.touch);
  if (replace) S.drafts = S.drafts.filter(d => d.lead !== l.id || d.status === 'sent');
  const have = draftsFor(l.id).filter(d => d.ch === ch).map(d => d.touch);
  let made = 0;
  for (let t = 1; t <= (ch === 'email' ? TOUCHES : 1); t++) {
    if (sent.includes(t) || have.includes(t)) continue;
    S.drafts.push({ id: S.next++, lead: l.id, ch, touch: t, status: 'draft', ...(ch === 'email' ? emailDraft(l, t) : textDraft(l)) });
    made++;
  }
  if (made && ['new', 'qualified', 'researched'].includes(l.stage)) l.stage = 'ready';
  return made;
}

/* ───────── State ───────── */
let S;
const lead = id => S.leads.find(l => l.id === +id);
const note = (l, text, at = Date.now()) => l.log.unshift({ at, text });
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* private mode: demo still works, it just won't be remembered */ } };

function build(row, seg, i, batch, city) {
  const [name, emp, events, budget, vendor, sigType, signal, ago, owner, role] = row, now = Date.now(), dom = slug(name) + '.example';
  const first = slug(owner.replace(/^Dr\. /, '').split(' ')[0]);
  return {
    id: i + 1, name, seg, batch, city, emp, events, budget, vendor, sigType, signal, sigAt: signal ? now - ago * DAY : null,
    phone: '604-555-01' + String(i + 10).padStart(2, '0'), site: dom, owner: '', role: '', email: '', emailTier: '', emailWhy: 'No email on file',
    // What research would turn up. Every 7th account publishes no email at all.
    hidden: { owner, role, email: i % 7 === 3 ? '' : (i % 6 === 4 ? 'info' : first) + '@' + dom }, bounces: i === 17,
    siteChecks: Object.fromEntries(Object.keys(SITE_CHECKS).map((k, n) => [k, (i * 3 + n * 5) % 7 > (emp > 80 ? 1 : 3)])),
    audited: false, reply: null, score: null, tier: 'unscored', stage: 'new', notes: '', log: [],
  };
}
function reveal(l) { let n = 0; if (!l.email && l.hidden.email) { l.email = l.hidden.email; checkEmail(l); n++; } return n; }
function revealOwner(l) { if (l.owner || !l.hidden.owner) return 0; l.owner = l.hidden.owner; l.role = l.hidden.role; return 1; }
const siteScore = l => Math.round(100 * Object.values(l.siteChecks).filter(Boolean).length / Object.keys(SITE_CHECKS).length);

function seed() {
  const now = Date.now();
  S = { leads: [], drafts: [], batches: [], pool: [], next: 1, tpl: 'branded' };
  let i = 0;
  Object.entries(SEED).forEach(([seg, rows], b) => {
    S.batches.push({ id: b + 1, name: SEGMENTS[seg], seg, region: 'metro', at: now - (40 - b * 6) * DAY });
    rows.forEach((row, r) => { r < STARTING_PER_SEGMENT ? S.leads.push(build(row, seg, i++, b + 1, REGIONS.metro.cities[(b + r) % 5])) : S.pool.push({ seg, row }); });
  });
  const order = Object.keys(STAGES);
  S.leads.forEach((l, n) => {
    const target = OPENING_STAGES[n], rank = order.indexOf(target), t0 = S.batches[l.batch - 1].at;
    note(l, 'Added from the ' + SEGMENTS[l.seg] + ' list', t0);
    if (rank < 1) return;
    if (rank >= 4 || n % 3) reveal(l);
    if (rank >= 3 || n % 2) revealOwner(l);
    if (rank >= 4 && !l.email) { l.email = 'info@' + l.site; checkEmail(l); }
    score(l); note(l, 'Scored ' + l.score + ' out of 100', t0 + DAY);
    if (rank >= 2) { l.audited = true; note(l, 'Website reviewed', t0 + 2 * DAY); }
    if (rank >= 3) { makeDrafts(l); note(l, 'Messages drafted', t0 + 3 * DAY); }
    if (rank >= 4) {
      const count = { contacted: 1, responded: 2, meeting: 2, won: 3, lost: 4 }[target];
      draftsFor(l.id).slice(0, count).forEach((d, k) => { d.status = 'sent'; d.at = t0 + (4 + k) * DAY; note(l, (d.ch === 'email' ? 'Email ' : 'Text ') + d.touch + ' marked as sent', d.at); });
      if (rank >= 5) { note(l, 'Moved to ' + STAGES[target], t0 + 8 * DAY); if (target !== 'responded') S.drafts = S.drafts.filter(d => d.lead !== l.id || d.status === 'sent'); }
    }
    l.stage = target;
  });
  lead(1).notes = 'Wants a tasting before deciding. Prefers a Thursday.';
  lead(1).reply = { form: 5, phone: 1, social: null };
  save();
}
try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
if (!S || !S.leads) seed();

/* ───────── Engine: each job runs on one account or on all of them ───────── */
const JOBS = {
  enrich: { label: 'Find missing emails', pick: l => !l.email, run: l => reveal(l) ? 'found ' + l.email : 'no public email, call instead', end: r => plural(r.filter(x => x.startsWith('found')).length, 'email') + ' found' },
  owners: { label: 'Find decision makers', pick: l => !l.owner, run: l => revealOwner(l) ? l.owner + ', ' + l.role : 'no name found', end: r => plural(r.filter(x => x !== 'no name found').length, 'name') + ' found' },
  emails: { label: 'Check emails', pick: l => l.email, run: l => (checkEmail(l), l.emailTier), end: r => ['ok', 'caution', 'blocked'].map(t => r.filter(x => x === t).length + ' ' + t).join(', ') },
  audit: { label: 'Review websites', pick: l => !l.audited, run: l => { l.audited = true; if (['new', 'qualified'].includes(l.stage) && l.score !== null) l.stage = 'researched'; return 'site scored ' + siteScore(l) + ' out of 100'; }, end: r => plural(r.length, 'website') + ' reviewed' },
  score: { label: 'Score new accounts', pick: l => l.score === null, run: l => { score(l); if (l.stage === 'new') l.stage = 'qualified'; return l.score + ' out of 100, ' + TIERS[l.tier].label.toLowerCase(); }, end: r => plural(r.length, 'account') + ' scored' },
  rescore: { label: 'Re-score all', pick: () => true, run: l => { const was = l.score; score(l); if (l.stage === 'new') l.stage = 'qualified'; return was === null ? 'scored ' + l.score : was === l.score ? 'unchanged at ' + l.score : was + ' → ' + l.score; }, end: r => r.filter(x => !x.startsWith('unchanged')).length + ' of ' + r.length + ' scores changed' },
  drafts: { label: 'Draft emails to hot and warm accounts', pick: l => ['hot', 'warm'].includes(l.tier) && l.email && l.emailTier !== 'blocked' && !draftsFor(l.id).length && !['won', 'lost'].includes(l.stage), run: l => plural(makeDrafts(l), 'email') + ' drafted', end: r => plural(r.length, 'account') + ' ready to contact' },
  texts: { label: 'Draft texts', pick: l => (!l.email || l.emailTier === 'blocked') && !draftsFor(l.id).length && !['won', 'lost'].includes(l.stage), run: l => makeDrafts(l) ? 'text drafted' : 'nothing to draft', end: r => plural(r.length, 'text') + ' drafted' },
};
let busy = false, feed = [];
function pushFeed(name, text, done) { feed.unshift({ name, text, done }); feed = feed.slice(0, 40); const el = $('#feed'); if (el) el.innerHTML = feedHtml(); }
const feedHtml = () => feed.length ? feed.map(f => `<li class="${f.done ? 'done' : ''}"><b>${esc(f.name)}</b> ${esc(f.text)}</li>`).join('') : '<li class="quiet">Pick a job above. Each account it works on shows up here.</li>';

async function runJob(key) {
  if (busy) return;
  const job = JOBS[key], list = S.leads.filter(job.pick);
  if (!list.length) return toast('Nothing left to do: ' + job.label.toLowerCase());
  busy = true; render();
  const out = [];
  for (const l of list) { const r = job.run(l); out.push(r); note(l, job.label + ': ' + r); pushFeed(l.name, r); await sleep(Math.min(90, 1500 / list.length)); }
  busy = false; save();
  const msg = job.end(out); pushFeed(job.label, msg, true); render(); toast(msg);
}

/* ───────── Shared pieces ───────── */
const btn = (act, label, attrs = '', cls = '') => `<button class="btn ${cls}" data-act="${act}" ${attrs}>${label}</button>`;
const tierTag = l => l.tier === 'unscored' ? '<span class="tag">Not scored</span>' : `<span class="tag t-${l.tier}">${TIERS[l.tier].label} <b>${l.score}</b></span>`;
const stageSelect = l => `<select data-change="stage" data-id="${l.id}" aria-label="Stage for ${esc(l.name)}">${Object.entries(STAGES).map(([k, v]) => `<option value="${k}" ${l.stage === k ? 'selected' : ''}>${v}</option>`).join('')}</select>`;
const options = (o, sel, all) => (all ? `<option value="">${all}</option>` : '') + Object.entries(o).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v.label || v}</option>`).join('');
const head = (t, sub, right = '') => `<header class="top"><div><h1>${t}</h1>${sub ? `<p>${sub}</p>` : ''}</div><div class="row">${right}</div></header>`;
const link = l => `<a class="name" href="#/account/${l.id}">${esc(l.name)}</a>`;
function toast(m) { const t = $('#toast'); t.textContent = m; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3200); }
const live = l => !['won', 'lost'].includes(l.stage);
const byHeat = (a, b) => (b.score ?? -1) - (a.score ?? -1);
const phoneOnly = l => !l.email || l.emailTier === 'blocked';

/* ───────── Pages ───────── */
const PAGES = {
  '': ['Overview', () => {
    const L = S.leads, open = L.filter(l => ODDS[l.stage]), won = L.filter(l => l.stage === 'won'), sum = a => a.reduce((n, l) => n + value(l), 0);
    const next = L.filter(l => ['new', 'qualified', 'researched', 'ready'].includes(l.stage) && l.score !== null).sort(byHeat).slice(0, 5);
    const step = l => l.stage === 'ready' ? (phoneOnly(l) ? 'Text or call' : 'Send first email') : !l.owner ? 'Find decision maker' : phoneOnly(l) ? 'Draft a text' : 'Draft emails';
    const mix = [...Object.keys(TIERS), 'unscored'].map(k => [k, L.filter(l => l.tier === k).length]).filter(m => m[1]), max = Math.max(...Object.keys(STAGES).map(s => L.filter(l => l.stage === s).length));
    return head('Overview', 'Which companies to approach next, and why.', btn('find', 'Find new accounts', '', 'main')) +
    `<section class="figures">
      <div class="lead-fig"><span>Open pipeline, per year</span><strong>${money(sum(open))}</strong><p>${plural(open.length, 'account')} in conversation. Weighted by stage, that is about ${money(open.reduce((n, l) => n + value(l) * ODDS[l.stage], 0))}.</p></div>
      <div><span>Accounts</span><strong>${L.length}</strong></div>
      <div><span>Hot</span><strong>${L.filter(l => l.tier === 'hot').length}</strong></div>
      <div><span>Won, per year</span><strong>${money(sum(won))}</strong></div>
    </section>
    <div class="two">
      <section class="panel"><h2>Best next moves</h2><ol class="moves">${next.map(l => `<li><div>${link(l)}<small>${l.signal ? 'Is ' + esc(l.signal) : esc(SEGMENTS[l.seg])}</small></div>${tierTag(l)}<a class="btn" href="#/account/${l.id}">${step(l)}</a></li>`).join('') || '<li>Every scored account has been contacted.</li>'}</ol></section>
      <section class="panel"><h2>Research jobs</h2><div class="jobs">${Object.entries(JOBS).map(([k, j]) => { const n = L.filter(j.pick).length; return `<button class="btn" data-act="job" data-id="${k}" ${busy ? 'disabled' : ''}>${j.label}<i>${n}</i></button>`; }).join('')}</div><ul id="feed" class="feed">${feedHtml()}</ul></section>
    </div>
    <div class="two">
      <section class="panel"><h2>How accounts are scored</h2><p class="quiet">Built around what makes a good events client. The higher the score, the sooner to call.</p><ul class="bars">${Object.values(WEIGHTS).map(([p, n]) => `<li><span>${n}</span><i><b style="width:${p * 5}%"></b></i><em>${p}</em></li>`).join('')}</ul></section>
      <section class="panel"><h2>Where accounts are</h2><div class="mix">${mix.map(([k, n]) => `<a href="#/accounts?tier=${k}" class="m-${k}" style="flex:${n}" title="${TIERS[k]?.hint || 'Not scored yet'}">${TIERS[k]?.label || 'New'} ${n}</a>`).join('')}</div><ul class="bars">${Object.entries(STAGES).map(([k, v]) => { const n = L.filter(l => l.stage === k).length; return `<li><span>${v}</span><i><b style="width:${n / max * 100}%"></b></i><em>${n}</em></li>`; }).join('')}</ul></section>
    </div>`;
  }],
  board: ['Board', () => head('Board', 'Drag a card to move it, or use the menu on the card.') +
    `<div class="board">${Object.entries(STAGES).map(([k, v]) => { const c = S.leads.filter(l => l.stage === k).sort(byHeat); return `<section class="col" data-drop="${k}"><h2>${v}<span>${c.length}</span></h2>${c.map(l => `<article draggable="true" data-card="${l.id}">${link(l)}<small>${esc(SEGMENTS[l.seg])} · ${money(value(l))} a year</small><div class="row">${tierTag(l)}${stageSelect(l)}</div></article>`).join('')}</section>`; }).join('')}</div>`],
  accounts: ['Accounts', q => head('Accounts', '', btn('find', 'Find new accounts', '', 'main')) +
    `<div class="filters"><input type="search" data-filter="q" placeholder="Search name, city or person" aria-label="Search accounts" value="${esc(q.q || '')}"><select data-filter="tier" aria-label="Priority">${options({ ...TIERS, unscored: 'Not scored' }, q.tier, 'All priorities')}</select><select data-filter="seg" aria-label="Segment">${options(SEGMENTS, q.seg, 'All segments')}</select><select data-filter="stage" aria-label="Stage">${options(STAGES, q.stage, 'All stages')}</select><select data-filter="list" aria-label="List">${options(Object.fromEntries(S.batches.map(b => [b.id, b.name + ', ' + date(b.at)])), q.list, 'All lists')}</select></div><div id="list">${accountTable(q)}</div>`],
  lists: ['Lists', () => head('Lists', 'Each search is saved as its own list.', btn('find', 'Find new accounts', '', 'main')) +
    `<div class="scroll"><table><thead><tr><th>List</th><th>Region</th><th>Created</th><th>Accounts</th><th>Can email</th><th>Call only</th><th>Hot</th><th></th></tr></thead><tbody>${[...S.batches].reverse().map(b => { const c = S.leads.filter(l => l.batch === b.id), p = c.filter(phoneOnly).length; return `<tr><td><b>${esc(b.name)}</b></td><td>${REGIONS[b.region].label}</td><td>${date(b.at)}</td><td>${c.length}</td><td>${c.length - p}</td><td>${p}</td><td>${c.filter(l => l.tier === 'hot').length}</td><td><a class="btn" href="#/accounts?list=${b.id}">Open</a></td></tr>`; }).join('')}</tbody></table></div>`],
  outreach: ['Outreach', q => {
    const all = queue(), f = q.show || 'all', F = { all: ['All', () => true], email: ['Can email', x => !phoneOnly(x.l)], call: ['Text or call', x => phoneOnly(x.l)], hot: ['Hot', x => x.l.tier === 'hot'], follow: ['Follow-ups', x => x.sent > 0] };
    const today = S.drafts.filter(d => d.status === 'sent' && new Date(d.at).toDateString() === new Date().toDateString()).length, rows = all.filter(F[f][1]);
    return head('Outreach', `The next message for each account, best first. You send it yourself, then mark it sent. ${today} sent today.`, btn('csv', 'Export CSV', 'data-id="email"') + btn('session', 'Start send session', all.length ? '' : 'disabled', 'main')) +
    `<div class="pills">${Object.entries(F).map(([k, [n, fn]]) => `<a href="#/outreach?show=${k}" ${k === f ? 'aria-current="true"' : ''}>${n} ${all.filter(fn).length}</a>`).join('')}</div>
    <div class="queue">${rows.map(({ l, d, sent }) => `<details><summary><div>${link(l)}<small>${esc(l.owner || 'No contact name')} · ${esc(phoneOnly(l) ? l.phone : l.email)}</small></div>${tierTag(l)}<span class="subj">${esc(d.subject)}<small>${d.ch === 'email' ? `Email ${d.touch} of ${TOUCHES}` : 'Text'}${sent ? ', ' + sent + ' sent before' : ''}${l.emailTier === 'caution' && d.ch === 'email' ? ', shared inbox' : ''}</small></span></summary>${draftView(d)}</details>`).join('') || '<p class="empty">No messages here. Draft some from an account page or the Overview.</p>'}</div>`;
  }],
  calls: ['Call sheet', () => {
    const rows = S.leads.filter(l => phoneOnly(l) && live(l)).sort(byHeat);
    return head('Call sheet', 'Accounts with no working email, best first.', btn('csv', 'Export CSV', 'data-id="calls"')) +
    `<div class="two"><section class="panel script"><h2>Call script</h2><p><b>Open</b> “Hi, it's Maya from Orchid &amp; Ember Events. Is this a good time for one quick question?”</p><p><b>Reason</b> “I saw your news and wondered who looks after company events.”</p><p><b>Offer</b> “I can send two sample menus with prices, so you have them when you need them.”</p><p><b>If they have a caterer</b> “That makes sense. Would a second quote be useful for the next one?”</p><p><b>If they ask the price</b> “It depends on guests and food. I can give you a range today if you tell me the headcount.”</p></section>
    <section class="panel"><h2>What is this account worth?</h2><div class="calc" data-calc="worth"><label>Events a year<input type="number" min="1" value="4"></label><label>Guests<input type="number" min="1" value="80"></label><label>Price per guest ($)<input type="number" min="1" value="125"></label><output>$40,000 a year</output></div><p class="quiet">Events × guests × price per guest. An estimate, not a quote.</p></section></div>
    <div class="scroll"><table><thead><tr><th>Account</th><th>Ask for</th><th>City</th><th>Priority</th><th>Lead with</th><th>Phone</th><th></th></tr></thead><tbody>${rows.map(l => `<tr><td>${link(l)}</td><td>${esc(l.owner || 'Whoever plans events')}</td><td>${esc(l.city)}</td><td>${tierTag(l)}</td><td>${packages(l)[0].name}</td><td class="num">${esc(l.phone)}</td><td>${btn('called', 'Log call', `data-id="${l.id}"`)}</td></tr>`).join('') || '<tr><td colspan="7">Every open account has a working email.</td></tr>'}</tbody></table></div>`;
  }],
  templates: ['Templates', () => {
    const d = S.drafts.find(d => d.ch === 'email' && d.touch === 1) || { ...emailDraft(S.leads[0], 1) };
    return head('Templates', 'The look every email goes out in. Shown with a real draft from the queue.') +
    `<div class="tpls">${Object.entries(TEMPLATES).map(([k, t]) => `<section class="panel"><div class="row spread"><h2>${t.label}</h2>${S.tpl === k ? '<span class="tag t-hot">In use</span>' : btn('tpl', 'Use this', `data-id="${k}"`)}</div><p class="quiet">${t.note}</p><iframe sandbox="" title="${t.label} preview" srcdoc="${esc(emailHtml(d, k))}"></iframe></section>`).join('')}</div>`;
  }],
  case: ['The case', () => head('The case', 'Why this pipeline was built the way it is.') +
    `<article class="case"><p class="big">Orchid &amp; Ember plans and caters company events. Work arrives by word of mouth, so some months are full and others are empty.</p>
    <p>They know their best clients: growing companies with something to celebrate. What they lack is a steady way to spot them early, find the right person and follow up. This is a fictional client, used to show how a pipeline is shaped around one business.</p>
    <h2>What they needed</h2><ul><li>One place that shows who to contact this week</li><li>A clear reason for every approach, so no message feels random</li><li>Follow-ups that don't depend on someone remembering</li><li>A person approving every message before it goes out</li></ul>
    <h2>How it was tailored</h2><div class="scroll"><table><thead><tr><th></th><th>A general lead pipeline</th><th>Built for Orchid &amp; Ember</th></tr></thead><tbody>
      <tr><td><b>Finds</b></td><td>Local businesses by category</td><td>Companies that host events, in six segments</td></tr>
      <tr><td><b>Scores</b></td><td>What a business is missing online</td><td>Budget, team size, event frequency and recent news</td></tr>
      <tr><td><b>Timing</b></td><td>No timing</td><td>New offices, launches, funding, anniversaries and awards</td></tr>
      <tr><td><b>Suggests</b></td><td>A general list of services</td><td>The event package that fits each account</td></tr>
      <tr><td><b>Tracks</b></td><td>Number of leads</td><td>Yearly account value and a weighted forecast</td></tr>
      <tr><td><b>Writes</b></td><td>One message for everyone</td><td>Four emails or a text, based on each account's news</td></tr></tbody></table></div>
    <h2>How many hours could it save?</h2><p>Change the numbers to match your own week.</p><div class="calc" data-calc="time"><label>New accounts a week<input type="number" min="1" value="20"></label><label>Minutes to research each<input type="number" min="1" value="25"></label><label>Share handled for you (%)<input type="number" min="1" max="100" value="70"></label><output>About 5.8 hours a week</output></div><p class="quiet">Accounts × minutes × share handled. An estimate based on your inputs, not a promise.</p>
    <h2>What a live version would connect to</h2><p>Your lead source, website and news checks, email account, calendar and CRM. Those are switched off here, so this demo costs nothing to run and can't contact anyone.</p>
    <p class="by">Designed by Daria Morrison, Avelle Solutions. Business operations first, with AI doing the repetitive part.</p></article>`],
};

function accountTable(q) {
  const s = (q.q || '').toLowerCase();
  const rows = S.leads.filter(l => (!q.tier || l.tier === q.tier) && (!q.seg || l.seg === q.seg) && (!q.stage || l.stage === q.stage) && (!q.list || l.batch === +q.list) && (!s || (l.name + l.city + l.owner).toLowerCase().includes(s))).sort(byHeat);
  return `<p class="quiet">${rows.length} of ${plural(S.leads.length, 'account')}</p><div class="scroll"><table><thead><tr><th>Account</th><th>Priority</th><th>Why now</th><th>Contact</th><th>Yearly value</th><th>Stage</th></tr></thead><tbody>${rows.map(l => `<tr><td>${link(l)}<small>${esc(SEGMENTS[l.seg])} · ${esc(l.city)}</small></td><td>${tierTag(l)}</td><td class="why">${l.signal ? esc(l.signal[0].toUpperCase() + l.signal.slice(1)) : '<span class="quiet">No recent news</span>'}</td><td>${esc(l.owner || 'Not found yet')}<small>${esc(l.email || l.phone)}</small></td><td class="num">${money(value(l))}</td><td>${stageSelect(l)}</td></tr>`).join('') || '<tr><td colspan="6">No accounts match. Clear a filter to see more.</td></tr>'}</tbody></table></div>`;
}

function draftView(d) {
  const l = lead(d.lead);
  return `<div class="draft"><h3>${esc(d.subject)}</h3><pre>${esc(d.body)}</pre><div class="row">${btn('copy', 'Copy', `data-id="${d.id}"`)}${d.ch === 'email' ? btn('preview', 'Preview', `data-id="${d.id}"`) + btn('eml', 'Open in Outlook', `data-id="${d.id}"`) : ''}${d.status === 'sent' ? `<span class="quiet">Sent ${date(d.at)}</span>` : btn('sent', 'Mark sent', `data-id="${d.id}"`, 'main')}${l && l.emailTier === 'caution' && d.ch === 'email' ? `<span class="quiet">${esc(l.emailWhy)}</span>` : ''}</div></div>`;
}
function queue() {
  return S.leads.filter(live).map(l => ({ l, d: draftsFor(l.id, 'draft')[0], sent: draftsFor(l.id, 'sent').length })).filter(x => x.d).sort((a, b) => byHeat(a.l, b.l));
}

function accountPage(l) {
  const b = breakdown(l), pk = packages(l), dr = draftsFor(l.id), one = (j, t) => btn('one', t, `data-id="${l.id}" data-job="${j}"`), r = l.reply || {};
  const known = Object.entries(r).filter(e => e[1] !== null && e[1] !== undefined).sort((a, c) => a[1] - c[1]);
  return `<a class="back" href="#/accounts">All accounts</a>` + head(esc(l.name), `${SEGMENTS[l.seg]} · ${esc(l.city)} · ${l.emp} staff · ${l.site}`, tierTag(l) + stageSelect(l)) +
  `<div class="row tools">${one('enrich', 'Find email')}${one('owners', 'Find decision maker')}${one('emails', 'Check email')}${one('audit', 'Review website')}${one('rescore', 'Score')}${btn('draft', dr.some(d => d.status === 'draft') ? 'Rewrite drafts' : 'Draft messages', `data-id="${l.id}"`, 'main')}</div>
  <section class="reason"><p>${l.signal ? `${esc(l.name)} is ${esc(l.signal)}.` : 'No recent news on this account.'}</p><p>Suggested opener: <b>${pk[0].name.toLowerCase()}</b>. Worth about <b>${money(value(l))} a year</b> across ${plural(l.events, 'event')}.</p></section>
  <div class="two">
    <section class="panel"><h2>Score${l.score === null ? '' : ': ' + l.score + ' out of 100'}</h2>${l.score === null ? '<p>Not scored yet. Choose “Score” above.</p>' : `<ul class="bars wide">${Object.entries(WEIGHTS).map(([k, [m, n]]) => `<li><span>${n}<small>${esc(b[k][1])}</small></span><i><b style="width:${b[k][0] / m * 100}%"></b></i><em>${b[k][0]}/${m}</em></li>`).join('')}</ul>`}</section>
    <section class="panel"><h2>Contact</h2><form data-form="contact" data-id="${l.id}" class="fields"><label>Name<input name="owner" value="${esc(l.owner)}" placeholder="Not found yet" autocomplete="off"></label><label>Role<input name="role" value="${esc(l.role)}" autocomplete="off"></label><label>Email<input name="email" type="email" value="${esc(l.email)}" placeholder="None on file" autocomplete="off"></label><label>Phone<input name="phone" value="${esc(l.phone)}" autocomplete="off"></label><p class="quiet"><span class="dot ${l.emailTier}"></span>${esc(l.emailWhy)}</p><button class="btn">Save and rewrite drafts</button></form></section>
    <section class="panel"><h2>Packages that fit</h2><ul class="bars wide">${pk.filter(p => p.fit >= 20).slice(0, 5).map(p => `<li><span>${p.name}<small>${esc(p.why || '')}</small></span><i><b style="width:${p.fit}%"></b></i><em>${p.fit}%</em></li>`).join('')}</ul></section>
    <section class="panel"><h2>Website review${l.audited ? ': ' + siteScore(l) + ' out of 100' : ''}</h2>${l.audited ? `<ul class="checks">${Object.entries(SITE_CHECKS).map(([k, n]) => `<li class="${l.siteChecks[k] ? 'yes' : 'no'}">${n}<span>${l.siteChecks[k] ? 'Yes' : 'No'}</span></li>`).join('')}</ul>` : '<p>Not reviewed yet. Choose “Review website” above.</p>'}</section>
    <section class="panel"><h2>Reply speed</h2><p class="quiet">Log how many hours each channel took to answer. Leave blank if you got no reply.</p><form data-form="reply" data-id="${l.id}" class="fields three">${[['form', 'Web form'], ['phone', 'Phone'], ['social', 'Social']].map(([k, n]) => `<label>${n}<input name="${k}" type="number" min="0" step="0.5" value="${r[k] ?? ''}"></label>`).join('')}<p>${known.length ? 'Best channel: <b>' + { form: 'web form', phone: 'phone', social: 'social' }[known[0][0]] + '</b>' : 'Nothing logged yet.'}</p><button class="btn">Save</button></form></section>
    <section class="panel"><h2>Notes</h2><form data-form="notes" data-id="${l.id}" class="fields"><label class="full"><span class="sr">Notes</span><textarea name="notes" rows="4" placeholder="Anything worth remembering">${esc(l.notes)}</textarea></label><button class="btn">Save notes</button></form></section>
  </div>
  <div class="two"><section class="panel"><h2>Messages</h2>${dr.map(d => `<details class="msg"><summary><span>${d.ch === 'email' ? 'Email ' + d.touch : 'Text'}: ${esc(d.subject)}</span><span class="tag ${d.status === 'sent' ? 't-won' : ''}">${d.status === 'sent' ? 'Sent' : 'Draft'}</span></summary>${draftView(d)}</details>`).join('') || '<p>No messages yet.</p>'}</section>
  <section class="panel"><h2>History</h2><ul class="log">${l.log.map(e => `<li><time>${date(e.at)}</time>${esc(e.text)}</li>`).join('')}</ul></section></div>`;
}

/* ───────── Email output ───────── */
const TEMPLATES = { branded: { label: 'Branded', note: 'Logo bar and brand colour. Best for a first email.' }, letter: { label: 'Letter', note: 'Quiet and formal. Suits law and finance.' }, plain: { label: 'Plain note', note: 'Looks typed by hand. Best for follow-ups.' } };
function emailHtml(d, t) {
  const text = esc(d.body).replace(/\n/g, '<br>');
  const wrap = (bg, inner) => `<!doctype html><html><body style="margin:0;padding:24px;background:${bg}">${inner}</body></html>`;
  if (t === 'plain') return wrap('#ffffff', `<div style="font:15px/1.6 Arial,sans-serif;color:#222">${text}</div>`);
  if (t === 'letter') return wrap('#f7f2f4', `<div style="max-width:560px;margin:auto;background:#fff;padding:40px;font:16px/1.7 Georgia,serif;color:#2b1325"><p style="margin:0 0 28px;font-size:20px">${esc(CLIENT.name)}</p>${text}</div>`);
  return wrap('#fbe9f2', `<div style="max-width:560px;margin:auto;background:#fff"><div style="background:#2b0a20;color:#ff7ac0;padding:20px 32px;font:bold 19px Arial,sans-serif">${esc(CLIENT.name)}</div><div style="padding:32px;font:15px/1.65 Arial,sans-serif;color:#2b1325">${text}</div><div style="height:6px;background:#ff2e93"></div></div>`);
}
const b64 = s => btoa(Array.from(new TextEncoder().encode(s), c => String.fromCharCode(c)).join(''));
const eml = (l, d) => ['X-Unsent: 1', 'To: ' + l.email.replace(/[\r\n]/g, ''), 'Subject: =?UTF-8?B?' + b64(d.subject) + '?=', 'MIME-Version: 1.0', 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(emailHtml(d, S.tpl)).replace(/.{76}/g, '$&\r\n')].join('\r\n');
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
// A leading = + - @ would run as a formula in Excel, so those cells get a quote mark first.
const csv = rows => '\ufeff' + rows.map(r => r.map(c => '"' + String(c ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"').join(',')).join('\r\n');
function csvRows(kind) {
  if (kind === 'calls') return [['Account', 'Ask for', 'Phone', 'City', 'Score', 'Lead with', 'Notes'], ...S.leads.filter(l => phoneOnly(l) && live(l)).sort(byHeat).map(l => [l.name, l.owner, l.phone, l.city, l.score, packages(l)[0].name, l.notes])];
  return [['Account', 'Contact', 'Email', 'City', 'Score', 'Yearly value', 'Lead with', 'Next subject'], ...queue().filter(x => !phoneOnly(x.l)).map(({ l, d }) => [l.name, l.owner, l.email, l.city, l.score, value(l), packages(l)[0].name, d.subject])];
}

/* ───────── Actions ───────── */
function setStage(l, stage) { if (l.stage === stage) return; l.stage = stage; note(l, 'Moved to ' + STAGES[stage]); save(); render(); toast(l.name + ' moved to ' + STAGES[stage]); }
function markSent(d) {
  if (d.status === 'sent') return;
  const l = lead(d.lead); d.status = 'sent'; d.at = Date.now(); note(l, (d.ch === 'email' ? 'Email ' : 'Text ') + d.touch + ' marked as sent');
  if (['new', 'qualified', 'researched', 'ready'].includes(l.stage)) l.stage = 'contacted';
  save();
}
const dlg = $('#dlg');
function openDialog(html) { dlg.innerHTML = html; if (!dlg.open) dlg.showModal(); }
let sess = null;
function sessionStep() {
  const id = sess.ids[sess.at], d = S.drafts.find(x => x.id === id);
  if (!d) { openDialog(`<h2>Session finished</h2><p>${plural(sess.done, 'message')} marked as sent, ${sess.ids.length - sess.done} skipped.</p><div class="row end">${btn('close', 'Done', '', 'main')}</div>`); return render(); }
  const l = lead(d.lead);
  openDialog(`<div class="row spread"><h2>${esc(l.name)}</h2><span class="quiet">${sess.at + 1} of ${sess.ids.length}</span></div><p>${esc(l.owner || 'No contact name')} · ${esc(d.ch === 'email' ? l.email : l.phone)}</p><div class="draft"><h3>${esc(d.subject)}</h3><pre>${esc(d.body)}</pre></div><div class="row end">${btn('close', 'Stop')}${btn('copy', 'Copy', `data-id="${d.id}"`)}${btn('skip', 'Skip')}${btn('sentNext', 'Mark sent, next', `data-id="${d.id}"`, 'main')}</div>`);
}
const ACT = {
  job: id => runJob(id),
  one: (id, el) => { const l = lead(id), j = JOBS[el.dataset.job]; if (el.dataset.job !== 'rescore' && !j.pick(l)) return toast({ enrich: 'Email already on file', owners: 'Decision maker already on file', emails: 'No email to check yet', audit: 'Website already reviewed' }[el.dataset.job]); const r = j.run(l); note(l, j.label.replace('Re-score all', 'Score') + ': ' + r); save(); render(); toast(r); },
  draft: id => { const l = lead(id), n = makeDrafts(l, true); if (n) note(l, plural(n, 'message') + ' drafted'); save(); render(); toast(n ? plural(n, 'message') + ' drafted' : 'Every message has already been sent'); },
  find: () => openDialog(`<form data-form="find"><h2>Find new accounts</h2><p class="quiet">A live version would search your lead source. This demo adds invented companies, so it costs nothing.</p><div class="fields"><label>Segment<select name="seg">${options(SEGMENTS)}</select></label><label>Region<select name="region">${options(REGIONS)}</select></label><label>How many<input name="n" type="number" min="1" max="3" value="3" required></label></div><div class="row end"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn main">Search</button></div></form>`),
  close: () => dlg.close(),
  copy: async id => { const d = S.drafts.find(x => x.id === +id); try { await navigator.clipboard.writeText(d.ch === 'email' ? d.subject + '\n\n' + d.body : d.body); toast('Copied'); } catch { toast('Your browser blocked copying. Select the text instead.'); } },
  preview: id => { const d = S.drafts.find(x => x.id === +id); openDialog(`<h2>${esc(d.subject)}</h2><iframe sandbox="" title="Email preview" srcdoc="${esc(emailHtml(d, S.tpl))}"></iframe><div class="row end">${btn('close', 'Close', '', 'main')}</div>`); },
  eml: id => { const d = S.drafts.find(x => x.id === +id), l = lead(d.lead); if (phoneOnly(l)) return toast('No working email for this account'); download(slug(l.name) + '-email-' + d.touch + '.eml', eml(l, d), 'message/rfc822'); toast('Draft downloaded. Open it to edit in Outlook.'); },
  sent: id => { markSent(S.drafts.find(x => x.id === +id)); render(); toast('Marked as sent'); },
  called: id => { const l = lead(id); note(l, 'Call logged'); const d = draftsFor(l.id, 'draft').find(x => x.ch === 'text'); if (d) d.status = 'sent', d.at = Date.now(); if (['new', 'qualified', 'researched', 'ready'].includes(l.stage)) l.stage = 'contacted'; save(); render(); toast('Call logged for ' + l.name); },
  session: () => { sess = { ids: queue().map(x => x.d.id), at: 0, done: 0 }; sessionStep(); },
  skip: () => { sess.at++; sessionStep(); },
  sentNext: id => { markSent(S.drafts.find(x => x.id === +id)); sess.done++; sess.at++; sessionStep(); },
  csv: id => { download(id === 'calls' ? 'call-sheet.csv' : 'email-ready.csv', csv(csvRows(id)), 'text/csv'); toast('CSV downloaded'); },
  tpl: id => { S.tpl = id; save(); render(); toast(TEMPLATES[id].label + ' template in use'); },
  reset: () => openDialog(`<h2>Reset the demo?</h2><p>This puts every account, note and message back to the start.</p><div class="row end">${btn('close', 'Cancel')}${btn('resetYes', 'Reset', '', 'main')}</div>`),
  resetYes: () => { if (busy) return toast('Wait for the current job to finish'); feed = []; seed(); dlg.close(); render(); toast('Demo reset'); },
};
const FORMS = {
  find: f => {
    const seg = f.seg.value, region = f.region.value, got = S.pool.filter(p => p.seg === seg).slice(0, +f.n.value);
    if (!got.length) return toast('No more demo companies in ' + SEGMENTS[seg] + '. Try another segment or reset.');
    const b = { id: S.batches.length + 1, name: SEGMENTS[seg], seg, region, at: Date.now() }; S.batches.push(b);
    S.pool = S.pool.filter(p => !got.includes(p));
    got.forEach((p, k) => { const l = build(p.row, seg, S.leads.length, b.id, REGIONS[region].cities[k % REGIONS[region].cities.length]); note(l, 'Added from a new search'); score(l); l.stage = 'qualified'; note(l, 'Scored ' + l.score + ' out of 100'); S.leads.push(l); });
    save(); dlg.close(); location.hash = '#/accounts?list=' + b.id; render(); toast(plural(got.length, 'new account') + ' added and scored');
  },
  contact: (f, l) => { const e = f.email.value.trim(); if (e !== l.email) l.bounces = false; Object.assign(l, { owner: f.owner.value.trim(), role: f.role.value.trim(), email: e, phone: f.phone.value.trim() }); checkEmail(l); if (l.score !== null) score(l); if (live(l)) makeDrafts(l, true); note(l, 'Contact details updated'); save(); render(); toast('Saved, drafts rewritten'); },
  reply: (f, l) => { l.reply = Object.fromEntries(['form', 'phone', 'social'].map(k => [k, f[k].value === '' ? null : +f[k].value])); note(l, 'Reply speed logged'); save(); render(); toast('Reply speed saved'); },
  notes: (f, l) => { l.notes = f.notes.value; save(); toast('Notes saved'); },
};

/* ───────── Router and events ───────── */
function route() { const [path, qs] = location.hash.replace(/^#\/?/, '').split('?'), [page, id] = path.split('/'); return { page, id, q: Object.fromEntries(new URLSearchParams(qs)) }; }
function render() {
  const { page, id, q } = route(), l = page === 'account' && lead(id), key = PAGES[page] ? page : l ? 'accounts' : '';
  const a = document.activeElement, sel = a?.dataset?.act && `[data-act="${a.dataset.act}"]` + (a.dataset.id ? `[data-id="${a.dataset.id}"]` : '') + (a.dataset.job ? `[data-job="${a.dataset.job}"]` : '');
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, [n]]) => `<a href="#/${k}" ${k === key ? 'aria-current="page"' : ''}>${n}${k === 'outreach' ? `<i>${queue().length}</i>` : ''}</a>`).join('');
  $('#app').innerHTML = l ? accountPage(l) : PAGES[key][1](q);
  document.title = (l ? l.name : PAGES[key][0]) + ' · Orchid & Ember';
  if (sel && !dlg.open) $('#app ' + sel)?.focus({ preventScroll: true });
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (el && !el.disabled) ACT[el.dataset.act](el.dataset.id, el); });
document.addEventListener('submit', e => { const f = e.target; if (!f.dataset.form) return; e.preventDefault(); FORMS[f.dataset.form](f.elements, lead(f.dataset.id)); });
document.addEventListener('change', e => { if (e.target.dataset.change === 'stage') setStage(lead(e.target.dataset.id), e.target.value); });
document.addEventListener('input', e => {
  if (e.target.dataset.filter) {
    const q = Object.fromEntries([...document.querySelectorAll('[data-filter]')].map(x => [x.dataset.filter, x.value]).filter(x => x[1]));
    history.replaceState(null, '', '#/accounts?' + new URLSearchParams(q)); $('#list').innerHTML = accountTable(q);
  }
  const c = e.target.closest('[data-calc]');
  if (c) { const [x, y, z] = [...c.querySelectorAll('input')].map(i => Math.max(0, +i.value || 0)); $('output', c).textContent = c.dataset.calc === 'worth' ? '$' + (x * y * z).toLocaleString('en-CA') + ' a year' : 'About ' + (x * y * Math.min(z, 100) / 6000).toFixed(1) + ' hours a week'; }
});
document.addEventListener('dragstart', e => { const c = e.target.closest?.('[data-card]'); if (c) e.dataTransfer.setData('text/plain', c.dataset.card); });
document.addEventListener('dragover', e => { const c = e.target.closest?.('[data-drop]'); if (c) { e.preventDefault(); document.querySelectorAll('.over').forEach(x => x !== c && x.classList.remove('over')); c.classList.add('over'); } });
document.addEventListener('dragend', () => document.querySelectorAll('.over').forEach(x => x.classList.remove('over')));
document.addEventListener('drop', e => { const c = e.target.closest?.('[data-drop]'), l = lead(e.dataTransfer.getData('text/plain')); if (c && l) { e.preventDefault(); setStage(l, c.dataset.drop); } });
render();
