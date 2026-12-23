/* Orchid & Ember account pipeline: client demo. Runs entirely in the browser, no network calls. */
'use strict';
const KEY = 'oe-pipeline-v2', DAY = 864e5;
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
const RANK = { high: 3, medium: 2, low: 1 };
// What we saw outranks what we guessed: confidence first, then fit.
const packages = l => PACKAGES.map(p => { const [fit, why, conf = 'low'] = p.rate(l); return { name: p.name, pitch: p.pitch, callOnly: p.callOnly, fit, why, conf, leadWith: fit >= 50 }; }).sort((a, b) => RANK[b.conf] - RANK[a.conf] || b.fit - a.fit);

/* Time leak audit: 0 to 100, higher = more enquiries slipping away. Tested reply times count more than site signals. */
const replyLeak = h => h === 'none' ? 100 : h <= 1 / 12 ? 0 : h <= 1 ? 20 : h <= 4 ? 45 : h <= 24 ? 70 : 90;
function leakAudit(l) {
  const scanned = l.siteStatus !== 'unknown', parts = [];
  const site = Object.entries(LEAKS).reduce((n, [k, [w]]) => n + (l.signals[k] ? 0 : w), 0);
  if (scanned) parts.push([site, 1]);
  const channels = Object.fromEntries(Object.entries(l.reply || {}).filter(e => e[1] !== null).map(([k, h]) => [k, replyLeak(h)]));
  Object.values(channels).forEach(c => parts.push([c, 1.5]));
  const score = parts.length ? Math.round(parts.reduce((n, [c, w]) => n + c * w, 0) / parts.reduce((n, p) => n + p[1], 0)) : null;
  l.leak = { scanned, channels, score, level: score === null ? 'not enough data' : score >= 70 ? 'severe' : score >= 40 ? 'moderate' : 'minor', at: Date.now() };
  return score;
}
const noSite = l => !['live', 'unknown'].includes(l.siteStatus);
const siteScore = l => l.siteStatus === 'unknown' ? null : noSite(l) ? 0 : Math.round(100 * Object.values(l.siteChecks).filter(Boolean).length / Object.keys(SITE_CHECKS).length);
const groupScore = (l, g) => { const k = Object.keys(SITE_CHECKS).filter(c => SITE_CHECKS[c][1] === g); return Math.round(100 * k.filter(c => l.siteChecks[c]).length / k.length); };

/* Digital scorecard. Anything we have not checked is marked unmeasured, never counted as a gap we found. */
function readiness(l) {
  const card = {}, put = (k, share, detail, measured = true) => { const [max, label, gap] = READINESS[k], points = measured ? Math.round(share * max) : 0; card[k] = { points, max, label, detail, measured, gap: measured && points < max * .75 ? gap : null }; };
  const ss = siteScore(l), scanned = l.leak ? l.leak.scanned : l.audited && l.siteStatus !== 'unknown';
  put('site', (ss || 0) / 100, !l.audited ? 'not reviewed yet' : ss === null ? 'could not be read' : noSite(l) ? SITE_STATUS[l.siteStatus].toLowerCase() : 'site scores ' + ss, l.audited && ss !== null);
  for (const k of ['booking', 'chat', 'form', 'after']) { const seen = scanned && (l.leak || k === 'booking' || k === 'form'); put(k, l.signals[k] ? 1 : 0, !seen ? 'not checked yet' : l.signals[k] ? 'found' : 'not found', !!seen); }
  const worst = l.leak && Object.values(l.leak.channels).length ? Math.max(...Object.values(l.leak.channels)) : null;
  put('speed', worst === null ? 0 : (100 - worst) / 100, worst === null ? 'not tested yet' : { 0: 'replies in minutes', 20: 'replies within the hour', 45: 'replies the same day', 70: 'replies within a day' }[worst] || 'slow or no reply', worst !== null);
  const v = l.reviews >= 200 ? 1 : l.reviews >= 50 ? .7 : l.reviews >= 10 ? .4 : .2, q = l.rating >= 4.7 ? 1 : l.rating >= 4.3 ? .8 : l.rating >= 3.5 ? .5 : .2;
  put('reputation', v * q, `${l.rating} stars, ${l.reviews} reviews`);
  const so = Object.keys(SOCIALS).filter(k => l.socials[k]);
  put('social', so.length ? 1 : 0, !l.enriched ? 'not checked yet' : so.map(k => SOCIALS[k]).join(', ') || 'none found', l.enriched);
  put('email', l.email ? 1 : 0, l.email || (l.enriched ? 'none found' : 'not checked yet'), !!l.email || l.enriched);
  const c = Object.values(card), score = c.reduce((n, x) => n + x.points, 0), measured = c.reduce((n, x) => n + (x.measured ? x.max : 0), 0);
  const tier = measured < 50 ? 'unscored' : Object.keys(GAPS).find(k => score <= GAPS[k].max);
  return { card, score, measured, tier };
}
const qualNote = (l, r = readiness(l)) => (r.tier === 'unscored' ? 'Not enough checked to judge. Review the website or run the time leak audit.' : `${GAPS[r.tier].label}: ${GAPS[r.tier].hint.toLowerCase()}.`) + (r.measured < 100 ? ` ${100 - r.measured} points not checked yet (${Object.values(r.card).filter(x => !x.measured).map(x => x.label.toLowerCase()).join(', ')}).` : '') + (l.email ? '' : ' No email on file.');

function checkEmail(l) {
  if (!l.email) return l.emailTier = '', l.emailWhy = '';
  const [box, dom = ''] = l.email.toLowerCase().split('@'), why = [];
  if (l.bounces || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(l.email)) { l.emailTier = 'blocked'; l.emailWhy = 'This address does not accept mail'; return; }
  if (/^(test|example|name|your|noreply|no-reply)/.test(box)) { l.emailTier = 'blocked'; l.emailWhy = 'Placeholder address, not a real inbox'; return; }
  if (/^(info|hello|office|admin|contact|events)$/.test(box)) why.push('shared inbox, may not reach the right person');
  if (/^(gmail|yahoo|hotmail|outlook|icloud)\./.test(dom)) why.push('free mail provider, likely a personal inbox');
  else if (!noSite(l) && dom !== l.site) why.push('address is on ' + dom + ' but their site is ' + l.site);
  l.emailTier = why.length ? 'caution' : 'ok';
  l.emailWhy = why.length ? why.join('; ').replace(/^./, c => c.toUpperCase()) : 'Their own domain, mail server present';
}
function emailNote(l) {
  if (l.email) return l.emailWhy || 'Not checked yet';
  if (l.audited && ['dead', 'parked', 'blank'].includes(l.siteStatus)) return `${l.site} is ${{ dead: 'a dead link', parked: 'a parked domain', blank: 'an empty page' }[l.siteStatus]}, so there is no site to read an address from.`;
  if (l.audited && noSite(l)) return 'No website to read an address from.';
  if (l.audited && l.siteStatus === 'unknown') return 'Their site could not be read, so check it by hand.';
  return l.enriched ? 'We read their site and found no address. It may be shown as an image.' : 'Not searched yet.';
}

/* ───────── Message drafts ───────── */
const TOUCHES = 6;
function emailDraft(l, n) {
  const hi = 'Hi ' + (l.owner ? l.owner.replace(/^Dr\. /, '').split(' ')[0] : 'there') + ',\n\n';
  const p = packages(l)[0].name.toLowerCase(), an = /^[aeiou]/.test(p) ? 'an ' : 'a ';
  const open = l.signal ? `I saw that ${l.name} is ${l.signal}.${l.sigType === 'campaign' ? '' : ' Congratulations.'}` : `I look after partnerships for an events team in Vancouver, and ${l.name} is on my list of local companies I'd like to know.`;
  const [subject, body] = [
    [l.signal ? `${l.name}: an idea for what's next` : `Events at ${l.name}`, `${open}\n\nWe plan and cater company events across the Lower Mainland. For a team of ${l.emp}, I think ${an}${p} could work well, and we handle the venue, food, staffing and cleanup.\n\nWould it help if I sent two sample menus with prices?`],
    [`Two menus for ${l.name}`, `Following up on my last note. The two formats teams of your size ask us for most are a standing reception and a shared-table dinner.\n\nShould I put together a one-page plan for each, so you can compare the cost?`],
    [`Who plans events at ${l.name}?`, `Quick question: are you the right person for company events, or would someone else be better to speak with?\n\nIf now isn't the time, tell me which month to check back.`],
    [`What a first event would look like`, `Here is how it usually runs. We meet for 20 minutes, you tell us the headcount and the budget, and we send one plan with one price. On the day we set up, serve and clear, so your team can be guests.\n\nWould you like to see a sample plan for ${l.name}?`],
    [`The time it takes, if it helps`, `You know your numbers and I don't, so treat this as a sketch. Planning one event in-house often means ten or more hours of calls, quotes and chasing. We take that off your team.\n\nWhether that is worth it is your call. I'm happy to price one event so you can compare.`],
    [`Closing the loop`, `I haven't heard back, so I'll leave this here for now. If an event comes up later this year, reply to this email and I'll hold a date for you.`],
  ][n - 1];
  return { subject, body: hi + body + `\n\n${CLIENT.sender}\n${CLIENT.role}, ${CLIENT.name}\n${CLIENT.city} · ${CLIENT.phone}\n\nNot interested? Reply "unsubscribe" and I won't write again.` };
}
const segments = t => t.length <= 160 ? 1 : Math.ceil(t.length / 153);
const textDraft = l => ({ subject: 'Text to ' + l.phone, body: `Hi${l.owner ? ' ' + l.owner.replace(/^Dr\. /, '').split(' ')[0] : ''}, it's Maya at Orchid & Ember Events in Vancouver. ${l.signal ? `Saw that ${l.name} is ${l.signal}${l.sigType === 'campaign' ? '. ' : ', congratulations! '}` : ''}We plan and cater company events. Could I send you a sample menu? Reply STOP to opt out.` });

const draftsFor = (id, status) => S.drafts.filter(d => d.lead === id && (!status || d.status === status)).sort((a, b) => a.touch - b.touch);
const canEmail = l => !!l.email && l.emailTier !== 'blocked';
// Drafts go to the channel that can reach them. Rewriting one channel never deletes the other.
function makeDrafts(l, replace, ch = canEmail(l) ? 'email' : 'text') {
  if (ch === 'text' ? !l.phone : !canEmail(l)) return 0;
  if (replace) S.drafts = S.drafts.filter(d => d.lead !== l.id || d.status === 'sent' || d.ch !== ch);
  const have = draftsFor(l.id).filter(d => d.ch === ch).map(d => d.touch);
  let made = 0;
  for (let t = 1; t <= (ch === 'email' ? TOUCHES : 1); t++) {
    if (have.includes(t)) continue;
    S.drafts.push({ id: S.next++, lead: l.id, ch, touch: t, status: 'draft', made: Date.now(), ...(ch === 'email' ? emailDraft(l, t) : textDraft(l)) });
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

const STATUS_AT = { 4: 'none', 9: 'platform', 14: 'dead', 19: 'parked', 24: 'blank', 28: 'unknown' };
function build(row, seg, i, batch, city) {
  const [name, emp, events, budget, vendor, sigType, signal, ago, owner, role] = row, now = Date.now(), dom = slug(name) + '.example';
  const siteStatus = STATUS_AT[i] || 'live', on = siteStatus === 'live';
  const siteChecks = Object.fromEntries(Object.keys(SITE_CHECKS).map((k, n) => [k, on && (i * 3 + n * 5) % 7 > (emp > 80 ? 1 : 3)]));
  const first = slug(owner.replace(/^Dr\. /, '').split(' ')[0]);
  return {
    id: i + 1, name, seg, batch, city, emp, events, budget, vendor, sigType, signal, sigAt: signal ? now - ago * DAY : null,
    phone: i === 24 ? '' : '604-555-01' + String(i + 10).padStart(2, '0'), site: dom, owner: '', role: '', email: '', emailTier: '', emailWhy: '',
    // What research would turn up. Every 7th account publishes no email at all.
    hidden: { owner, role, from: ['team page', 'about page', 'contact page', 'news page'][i % 4], socials: { linkedin: i % 5 !== 2, instagram: i % 3 === 0, facebook: i % 4 === 1 }, email: !on || i % 7 === 3 ? '' : (i % 6 === 4 ? 'info' : first) + '@' + dom }, bounces: i === 17,
    rating: +(3.6 + (i * 7 % 14) / 10).toFixed(1), reviews: 6 + i * 37 % 420, platform: on ? ['WordPress', 'Webflow', 'Squarespace', 'Custom build', 'Wix'][i % 5] : '', ads: on && i % 4 === 0 ? ['Google Ads'] : on && i % 9 === 2 ? ['LinkedIn Ads'] : [],
    siteStatus, siteChecks, signals: { form: siteChecks.form, booking: siteChecks.booking, chat: on && i % 4 === 1, after: on && i % 5 === 2 }, socials: {}, enriched: false, leak: null,
    audited: false, reply: null, score: null, tier: 'unscored', stage: 'new', notes: '', log: [],
  };
}
function reveal(l) {
  const socials = l.enriched ? 0 : Object.values(l.hidden.socials).filter(Boolean).length; let email = 0;
  l.enriched = true; l.socials = { ...l.hidden.socials };
  if (!l.email && l.hidden.email) { l.email = l.hidden.email; checkEmail(l); email = 1; }
  return { email, socials };
}
function revealOwner(l) { if (l.owner || !l.hidden.owner) return 0; l.owner = l.hidden.owner; l.role = l.hidden.role; return 1; }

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
    if (rank >= 2) { l.audited = true; leakAudit(l); note(l, 'Website reviewed, time leak audit run', t0 + 2 * DAY); }
    if (rank >= 3) { makeDrafts(l); note(l, 'Messages drafted', t0 + 3 * DAY); }
    if (rank >= 4) {
      const count = { contacted: 1, responded: 2, meeting: 2, won: 3, lost: 4 }[target];
      draftsFor(l.id).slice(0, count).forEach((d, k) => { d.status = 'sent'; d.at = t0 + (4 + k) * DAY; note(l, (d.ch === 'email' ? 'Email ' : 'Text ') + d.touch + ' marked as sent', d.at); });
      if (rank >= 5) { note(l, 'Moved to ' + STAGES[target], t0 + 8 * DAY); if (target !== 'responded') S.drafts = S.drafts.filter(d => d.lead !== l.id || d.status === 'sent'); }
    }
    l.stage = target;
  });
  lead(1).notes = 'Wants a tasting before deciding. Prefers a Thursday.';
  lead(1).reply = { form: 5, phone: 1, social: 'none' }; leakAudit(lead(1));
  save();
}
try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; }
if (!S || !S.leads) seed();

/* ───────── Engine: each job runs on one account or on all of them ───────── */
const count = (r, w) => r.filter(x => x.includes(w)).length;
const tally = (r, o) => Object.entries(o).map(([k, v]) => count(r, v.label.toLowerCase()) + ' ' + v.label.toLowerCase()).join(', ');
const advance = l => { if (['new', 'qualified'].includes(l.stage) && l.score !== null) l.stage = 'researched'; };
const JOBS = {
  all: { label: 'Run full evaluation', pick: l => !l.audited || !l.leak || l.score === null || !l.enriched, run: l => { l.audited = true; reveal(l); checkEmail(l); leakAudit(l); revealOwner(l); score(l); advance(l); const n = makeDrafts(l); return `scored ${l.score}, ${n ? plural(n, 'message') + ' drafted' : 'no new messages'}`; }, end: r => plural(r.length, 'account') + ' fully evaluated' },
  enrich: { label: 'Find missing emails', pick: l => !l.email || !l.enriched, run: l => { const had = l.email, r = reveal(l); if (l.score !== null) score(l); return (had ? 'email already on file' : r.email ? 'found ' + l.email : 'no public email') + ', ' + plural(r.socials, 'social profile'); }, end: r => plural(count(r, 'found '), 'email') + ' and ' + plural(r.reduce((n, x) => n + +x.match(/(\d+) social/)[1], 0), 'social profile') + ' found across ' + plural(r.length, 'account') },
  owners: { label: 'Find decision makers', pick: l => !l.owner, run: l => { if (!revealOwner(l)) return 'no name found'; if (l.score !== null) score(l); return `${l.owner}, ${l.role} (${l.hidden.from})`; }, end: r => plural(r.length - count(r, 'no name'), 'name') + ' found: ' + ['team page', 'about page', 'contact page', 'news page'].map(p => [p, count(r, '(' + p)]).filter(x => x[1]).map(x => x[1] + ' on ' + x[0] + 's').join(', ') },
  emails: { label: 'Check emails', pick: l => l.email, run: l => (checkEmail(l), l.emailTier + ', ' + l.emailWhy.toLowerCase()), end: r => ['ok', 'caution', 'blocked'].map(t => r.filter(x => x.startsWith(t)).length + ' ' + t).join(', ') + ', ' + S.leads.filter(l => !l.email).length + ' without an address' },
  audit: { label: 'Review websites', pick: l => !l.audited, run: l => { l.audited = true; advance(l); const s = siteScore(l); return s === null ? 'site could not be read' : noSite(l) ? SITE_STATUS[l.siteStatus].toLowerCase() : 'site scored ' + s + ' out of 100'; }, end: r => plural(r.length, 'website') + ' reviewed, ' + (r.length - count(r, 'scored')) + ' with no working site' },
  leak: { label: 'Run time leak audits', pick: l => !l.leak, run: l => { const s = leakAudit(l); advance(l); return s === null ? 'site could not be read, test it by hand' : `leak score ${s}, ${l.leak.level}`; }, end: r => plural(r.length, 'account') + ' audited, ' + count(r, 'severe') + ' severe' },
  score: { label: 'Score new accounts', pick: l => l.score === null, run: l => { score(l); if (l.stage === 'new') l.stage = 'qualified'; return `${l.score} out of 100, ${TIERS[l.tier].label.toLowerCase()}`; }, end: r => plural(r.length, 'account') + ' scored: ' + tally(r, TIERS) },
  rescore: { label: 'Re-score all', pick: () => true, run: l => { const was = l.score; score(l); if (l.stage === 'new') l.stage = 'qualified'; return was === null ? 'scored ' + l.score : was === l.score ? 'unchanged at ' + l.score : was + ' to ' + l.score; }, end: r => r.length - count(r, 'unchanged') + ' of ' + r.length + ' scores changed' },
  drafts: { label: 'Draft emails, hot and warm', pick: l => ['hot', 'warm'].includes(l.tier) && canEmail(l) && !draftsFor(l.id).some(d => d.ch === 'email') && live(l), run: l => plural(makeDrafts(l), 'email') + ' drafted', end: r => plural(r.reduce((n, x) => n + parseInt(x), 0), 'email') + ' drafted for ' + plural(r.length, 'account') },
  texts: { label: 'Draft texts, phone only', pick: l => !canEmail(l) && l.phone && !draftsFor(l.id).some(d => d.ch === 'text') && live(l), run: l => makeDrafts(l, false, 'text') ? 'text drafted' : 'nothing to draft', end: r => plural(count(r, 'text drafted'), 'text') + ' drafted' },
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
const phoneOnly = l => !canEmail(l);
const callable = l => phoneOnly(l) && l.phone;
const gapText = l => { const g = l.score === null ? null : readiness(l); return g && g.tier !== 'unscored' ? `${GAPS[g.tier].label}, ${g.score}` : 'Not judged yet'; };
const siteText = l => !l.audited ? 'Not reviewed' : l.siteStatus === 'live' ? siteScore(l) + ' out of 100' : SITE_STATUS[l.siteStatus];
const reach = l => [canEmail(l) && 'Email', l.phone && 'Phone', ...Object.keys(SOCIALS).filter(k => l.socials[k]).map(k => SOCIALS[k])].filter(Boolean).join(', ') || 'No contact details';
const whyHot = l => [l.signal && 'recent news', l.rating >= 4.7 && l.rating + ' stars', l.reviews >= 100 && l.reviews + ' reviews', l.leak?.score >= 50 && 'leak score ' + l.leak.score, l.audited && noSite(l) && 'no website', l.audited && l.siteStatus === 'live' && siteScore(l) < 45 && 'weak website'].filter(Boolean).join(', ');
const gapMix = () => { const n = {}; S.leads.forEach(l => { const t = l.score === null ? 'unscored' : readiness(l).tier; n[t] = (n[t] || 0) + 1; }); return n; };
const call = l => l.phone ? `<a class="btn" href="tel:${esc(l.phone)}">Call</a>` : '';
const bars = rows => `<ul class="bars">${rows.map(([n, w, v]) => `<li><span>${n}</span><i><b style="width:${w}%"></b></i><em>${v}</em></li>`).join('')}</ul>`;

/* ───────── Pages ───────── */
const PAGES = {
  '': ['Overview', () => {
    const L = S.leads, open = L.filter(l => ODDS[l.stage]), won = L.filter(l => l.stage === 'won'), sum = a => a.reduce((n, l) => n + value(l), 0), at = s => L.filter(l => l.stage === s).length;
    const next = L.filter(l => ['new', 'qualified', 'researched', 'ready'].includes(l.stage) && l.score !== null).sort(byHeat).slice(0, 5);
    const step = l => l.stage === 'ready' ? (phoneOnly(l) ? 'Text or call' : 'Send first email') : !l.owner ? 'Find decision maker' : phoneOnly(l) ? 'Draft a text' : 'Draft emails';
    const max = Math.max(...Object.keys(STAGES).map(at)), g = gapMix(), judged = L.filter(l => l.score !== null).map(readiness).filter(x => x.tier !== 'unscored');
    return head('Overview', 'Which companies to approach next, and why.', btn('find', 'Find new accounts', '', 'main')) +
    `<section class="figures">
      <div class="lead-fig"><span>Open pipeline, per year</span><strong>${money(sum(open))}</strong><p>${plural(open.length, 'account')} in conversation. Weighted by stage, about ${money(open.reduce((n, l) => n + value(l) * ODDS[l.stage], 0))}.</p></div>
      <div><span>Accounts</span><strong>${L.length}</strong><p>${L.filter(l => l.tier === 'hot').length} hot, ${L.filter(l => l.leak).length} audited</p></div>
      <div><span>Outreach ready</span><strong>${at('ready')}</strong><p>${plural(g.severe || 0, 'severe gap')}</p></div>
      <div><span>Won, per year</span><strong>${money(sum(won))}</strong><p>${plural(won.length, 'account')}</p></div>
    </section>
    <div class="two">
      <section class="panel"><h2>Best next moves</h2><ol class="moves">${next.map(l => `<li><div>${link(l)}<small>${l.signal ? 'Is ' + esc(l.signal) : esc(SEGMENTS[l.seg])}</small></div>${tierTag(l)}<a class="btn" href="#/account/${l.id}">${step(l)}</a></li>`).join('') || '<li>Every scored account has been contacted.</li>'}</ol></section>
      <section class="panel"><h2>Research jobs</h2><div class="jobs">${Object.entries(JOBS).map(([k, j]) => `<button class="btn" data-act="job" data-id="${k}" ${busy ? 'disabled' : ''}>${j.label}<i>${L.filter(j.pick).length}</i></button>`).join('')}</div><ul id="feed" class="feed">${feedHtml()}</ul></section>
    </div>
    <div class="two">
      <section class="panel"><h2>Priority score</h2><p class="quiet">How good a client this could be. The higher the score, the sooner to call.</p>${bars(Object.values(WEIGHTS).map(([p, n]) => [n, p * 5, p]))}</section>
      <section class="panel"><h2>Stages</h2><p class="quiet mix">${[...Object.keys(TIERS), 'unscored'].map(k => [k, L.filter(l => l.tier === k).length]).filter(m => m[1]).map(([k, n]) => `<a href="#/accounts?tier=${k}" title="${TIERS[k]?.hint || 'Not scored yet'}">${TIERS[k]?.label || 'Not scored'} ${n}</a>`).join('')}</p>${bars(Object.entries(STAGES).map(([k, v]) => [v, at(k) / max * 100, at(k)]))}</section>
      <section class="panel"><h2>Digital scorecard</h2><p class="quiet">What an account already has in place. A low score means more add-ons to offer.</p><ul class="score-list">${Object.values(READINESS).map(([p, n, d]) => `<li><span>${n}<small>${d}</small></span><em>${p}</em></li>`).join('')}</ul></section>
      <section class="panel"><h2>Add-on opportunities</h2><p class="quiet">${judged.length ? `Average scorecard result: ${Math.round(judged.reduce((n, x) => n + x.score, 0) / judged.length)} out of 100.` : 'No accounts checked yet.'}</p><ul class="score-list">${Object.entries(GAPS).map(([k, v]) => `<li><span><a class="name" href="#/accounts?gap=${k}">${v.label}</a><small>${v.min} to ${v.max}. ${v.hint}.</small></span><em>${g[k] || 0}</em></li>`).join('')}<li><span><a class="name" href="#/accounts?gap=unscored">Not judged yet</a><small>Too little checked so far.</small></span><em>${g.unscored || 0}</em></li></ul>
      <h2 class="gap-top">Recent lists</h2><ul class="score-list">${[...S.batches].reverse().slice(0, 4).map(b => `<li><span><a class="name" href="#/accounts?list=${b.id}">${b.name}</a><small>${REGIONS[b.region].label}, ${date(b.at)}</small></span><em>${L.filter(l => l.batch === b.id).length}</em></li>`).join('')}</ul></section>
    </div>`;
  }],
  board: ['Board', () => head('Board', 'Drag a card to move it, or use the menu on the card.') +
    `<div class="board">${Object.entries(STAGES).map(([k, v]) => { const c = S.leads.filter(l => l.stage === k).sort(byHeat); return `<section class="col" data-drop="${k}"><h2>${v}<span>${c.length}</span></h2>${c.map(l => `<article draggable="true" data-card="${l.id}">${link(l)}<small>${esc(SEGMENTS[l.seg])}<br>${money(value(l))} a year</small><div class="row">${tierTag(l)}${stageSelect(l)}</div></article>`).join('')}</section>`; }).join('')}</div>`],
  accounts: ['Accounts', q => head('Accounts', '', btn('csv', 'Export CSV', 'data-id="all"') + btn('find', 'Find new accounts', '', 'main')) +
    `<div class="filters"><input type="search" data-filter="q" placeholder="Search name, city, person, email or phone" aria-label="Search accounts" value="${esc(q.q || '')}">${[['tier', 'Priority', { ...TIERS, unscored: 'Not scored' }, 'All priorities'], ['stage', 'Stage', STAGES, 'All stages'], ['seg', 'Segment', SEGMENTS, 'All segments'], ['gap', 'Gap', { ...GAPS, unscored: 'Not judged yet' }, 'All gaps'], ['site', 'Website', { live: 'Has a website', nosite: 'No working website', unchecked: 'Not reviewed' }, 'Any website'], ['reach', 'Contact', { email: 'Can email', call: 'Call or text only', none: 'No contact details' }, 'Any contact'], ['list', 'List', Object.fromEntries(S.batches.map(b => [b.id, b.name + ', ' + date(b.at)])), 'All lists']].map(([k, n, o, all]) => `<select data-filter="${k}" aria-label="${n}">${options(o, q[k], all)}</select>`).join('')}</div><div id="list">${accountTable(q)}</div>`],
  lists: ['Lists', () => head('Lists', 'Each search is saved as its own list.', btn('find', 'Find new accounts', '', 'main')) +
    `<div class="scroll"><table><thead><tr><th>List</th><th>Region</th><th>Created</th><th>Accounts</th><th>Can email</th><th>Call or text</th><th>No contact</th><th>Hot</th><th></th></tr></thead><tbody>${[...S.batches].reverse().map(b => { const c = S.leads.filter(l => l.batch === b.id), n = (f, k) => `<td><a class="name" href="#/accounts?list=${b.id}&reach=${k}">${c.filter(f).length}</a></td>`; return `<tr><td><b>${esc(b.name)}</b></td><td>${REGIONS[b.region].label}</td><td>${date(b.at)}</td><td>${c.length}</td>${n(canEmail, 'email')}${n(callable, 'call')}${n(l => phoneOnly(l) && !l.phone, 'none')}<td>${c.filter(l => l.tier === 'hot').length}</td><td><a class="btn" href="#/accounts?list=${b.id}">Open</a></td></tr>`; }).join('')}</tbody></table></div>`],
  outreach: ['Outreach', q => {
    const all = queue(), f = SHOW[q.show] ? q.show : 'all', inSeg = all.filter(x => !q.seg || x.l.seg === q.seg), rows = inSeg.filter(SHOW[f][1]), lost = S.leads.filter(l => live(l) && phoneOnly(l) && !l.phone).length;
    const today = S.drafts.filter(d => d.status === 'sent' && new Date(d.at).toDateString() === new Date().toDateString()).length, url = (show, seg) => '#/outreach?' + new URLSearchParams({ show, ...(seg ? { seg } : {}) });
    return head('Outreach', 'The next message for each account, best first. You send it yourself, then mark it sent.', btn('csv', 'Export CSV', 'data-id="email"') + `<a class="btn" href="#/calls">Call sheet</a>` + btn('session', 'Start send session', rows.length ? '' : 'disabled', 'main')) +
    `<section class="figures even">${[['Ready to email', all.filter(x => canEmail(x.l)).length], ['Text or call only', all.filter(x => phoneOnly(x.l)).length], ['Sent today', today], ['Left in queue', all.length], ['No contact details', lost]].map(([n, v]) => `<div><span>${n}</span><strong>${v}</strong></div>`).join('')}</section>
    <div class="pills">${Object.entries(SHOW).map(([k, [n, fn]]) => `<a href="${url(k, q.seg)}" ${k === f ? 'aria-current="true"' : ''}>${n} ${inSeg.filter(fn).length}</a>`).join('')}<select data-change="seg" data-show="${f}" aria-label="Segment">${options(Object.fromEntries(Object.entries(SEGMENTS).map(([k, v]) => [k, `${v} (${all.filter(x => x.l.seg === k).length})`])), q.seg, 'All segments')}</select></div>
    <div class="queue">${rows.map(({ l, d, sent, last }) => `<details><summary><div>${link(l)}<small>${esc(l.owner || 'No contact name')}, ${esc(canEmail(l) ? l.email : l.phone)}</small></div>${tierTag(l)}<span class="subj">${esc(d.subject)}<small>${d.ch === 'email' ? `Email ${d.touch} of ${TOUCHES}` : 'Text message'}${sent ? `, ${sent} sent, last on ${date(last)}` : ''}</small></span></summary><p class="quiet facts">${[whyHot(l) && 'Why now: ' + whyHot(l), 'Reach by: ' + reach(l), gapText(l), SEGMENTS[l.seg] + ', ' + l.city].filter(Boolean).map(x => `<span>${esc(x)}</span>`).join('')}</p>${draftView(d)}</details>`).join('') || '<p class="empty">No messages here. Draft some from the Overview or an account page.</p>'}</div>`;
  }],
  calls: ['Call sheet', () => {
    const rows = S.leads.filter(l => callable(l) && live(l)).sort((a, b) => (b.leak?.score || 0) - (a.leak?.score || 0) || byHeat(a, b)), gap = k => rows.filter(l => l.score !== null && readiness(l).tier === k).length;
    return head('Call sheet', `${plural(rows.length, 'account')} with no working email, highest leak score first. ${gap('severe')} severe, ${gap('moderate')} moderate.`, btn('csv', 'Export CSV', 'data-id="calls"')) +
    `<div class="scroll below"><table><thead><tr><th>Account</th><th>Ask for</th><th>Priority</th><th>Website</th><th>Leak</th><th>Open with</th><th>Phone</th><th></th></tr></thead><tbody>${rows.map(l => `<tr><td>${link(l)}<small>${SEGMENTS[l.seg]}, ${esc(l.city)}</small></td><td>${esc(l.owner || 'Whoever plans events')}</td><td>${tierTag(l)}</td><td>${siteText(l)}</td><td class="num">${l.leak?.score ?? 'Not run'}</td><td title="${esc(packages(l)[0].why.join(', '))}">${packages(l)[0].name}</td><td class="num">${esc(l.phone)}</td><td><div class="row tight">${call(l)}${btn('called', 'Log call', `data-id="${l.id}"`)}</div></td></tr>`).join('') || '<tr><td colspan="8">Every open account has a working email.</td></tr>'}</tbody></table></div>
    <div class="two"><section class="panel script"><h2>Call script</h2><p><b>Open</b>“Hi, it's Maya from Orchid &amp; Ember Events. Is this a good time for one quick question?”</p><p><b>Reason</b>“I saw your news and wondered who looks after company events.”</p><p><b>Offer</b>“I can send two sample menus with prices, so you have them when you need them.”</p><p><b>If they have a caterer</b>“That makes sense. Would a second quote be useful for the next one?”</p><p><b>If they ask the price</b>“It depends on guests and food. I can give you a range today if you tell me the headcount.”</p><p><b>Avoid</b>Quoting a firm price on the first call, or talking about software. Keep it about their event.</p></section>
    <section class="panel"><h2>What is this account worth?</h2><div class="calc" data-calc="worth"><label>Events a year<input type="number" min="1" value="4"></label><label>Guests<input type="number" min="1" value="80"></label><label>Price per guest ($)<input type="number" min="1" value="125"></label><output>$40,000 a year</output></div><p class="quiet">Events × guests × price per guest.</p>
    <h2 class="gap-top">Hours their team could save</h2><div class="calc four" data-calc="saved"><label>Event questions a day<input type="number" min="1" value="15"></label><label>Minutes each<input type="number" min="1" value="4"></label><label>Days a week<input type="number" min="1" max="7" value="6"></label><label>Share we handle (%)<input type="number" min="1" max="100" value="60"></label><output>About 3.6 hours a week</output></div><p class="quiet">Questions × minutes × days × share handled. Both are estimates, never a guarantee.</p></section></div>`;
  }],
  templates: ['Templates', () => {
    const d = S.drafts.find(d => d.ch === 'email' && d.touch === 1) || S.drafts.find(d => d.ch === 'email');
    if (!d) return head('Templates', 'No emails to preview yet. Draft some from the Overview first.');
    return head('Templates', `The look every email goes out in. Showing the draft for ${esc(lead(d.lead).name)}.`) +
    `<div class="tpls">${Object.entries(TEMPLATES).map(([k, t]) => `<section class="panel"><div class="row spread"><h2>${t.label}</h2>${S.tpl === k ? '<span class="tag t-hot">In use</span>' : btn('tpl', 'Use this', `data-id="${k}"`)}</div><p class="quiet">${t.note}</p><iframe sandbox="" title="${t.label} preview" srcdoc="${esc(emailHtml(d, k))}"></iframe><div class="row under">${btn('eml', 'Open in Outlook', `data-id="${d.id}" data-tpl="${k}"`)}${btn('full', 'Full size', `data-id="${d.id}" data-tpl="${k}"`)}</div></section>`).join('')}</div>
    <section class="case explain"><h2>How the Outlook hand-off works</h2><p>“Open in Outlook” downloads the draft as an email file. Opening it brings up a normal Outlook message with the recipient, subject and layout already in place. You edit it and send it yourself.</p><p>Drafts carry no links. Links from a new sending address are a common reason emails land in spam, so each one asks for a reply or a call instead.</p></section>`;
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
      <tr><td><b>Tracks</b></td><td>Number of leads</td><td>Yearly account value, a stage board and a weighted forecast</td></tr>
      <tr><td><b>Audits</b></td><td>Website, reviews and reply speed</td><td>The same checks, turned into event add-ons</td></tr>
      <tr><td><b>Writes</b></td><td>Six emails or a text, about what is missing</td><td>Six emails or a text, about each account's news</td></tr></tbody></table></div>
    <h2>How many hours could it save?</h2><p>Change the numbers to match your own week.</p><div class="calc" data-calc="time"><label>New accounts a week<input type="number" min="1" value="20"></label><label>Minutes to research each<input type="number" min="1" value="25"></label><label>Share handled for you (%)<input type="number" min="1" max="100" value="70"></label><output>About 5.8 hours a week</output></div><p class="quiet">Accounts × minutes × share handled. An estimate based on your inputs, not a promise.</p>
    <h2>What a live version would connect to</h2><p>Your lead source, website and news checks, email account, calendar and CRM. Those are switched off here, so this demo costs nothing to run and can't contact anyone.</p>
    <p class="by">Designed by Daria Morrison, Avelle Solutions. Business operations first, with AI doing the repetitive part.</p></article>`],
};
const SHOW = { all: ['All', () => true], email: ['Can email', x => canEmail(x.l)], call: ['Text or call', x => phoneOnly(x.l)], hot: ['Hot', x => x.l.tier === 'hot'], severe: ['Severe gap', x => x.l.score !== null && readiness(x.l).tier === 'severe'], leak: ['Leak 50 or more', x => x.l.leak?.score >= 50], follow: ['Follow-ups', x => x.sent > 0] };

function filterAccounts(q) {
  const s = (q.q || '').toLowerCase(), site = { live: l => l.audited && l.siteStatus === 'live', nosite: l => l.audited && noSite(l), unchecked: l => !l.audited }, rc = { email: canEmail, call: callable, none: l => phoneOnly(l) && !l.phone };
  return S.leads.filter(l => (!q.tier || l.tier === q.tier) && (!q.seg || l.seg === q.seg) && (!q.stage || l.stage === q.stage) && (!q.list || l.batch === +q.list) && (!site[q.site] || site[q.site](l)) && (!rc[q.reach] || rc[q.reach](l)) && (!q.gap || (l.score === null ? 'unscored' : readiness(l).tier) === q.gap) && (!s || [l.name, l.city, l.owner, l.email, l.phone].join(' ').toLowerCase().includes(s))).sort(byHeat);
}
function accountTable(q) {
  const rows = filterAccounts(q);
  return `<p class="quiet">${rows.length} of ${plural(S.leads.length, 'account')}</p><div class="scroll"><table><thead><tr><th>Account</th><th>Priority</th><th>Why now</th><th>Contact</th><th>Gap and website</th><th>Yearly value</th><th>Stage</th></tr></thead><tbody>${rows.map(l => `<tr><td>${link(l)}<small>${esc(SEGMENTS[l.seg])}, ${esc(l.city)}<br>${l.rating} stars, ${plural(l.reviews, 'review')}</small></td><td>${tierTag(l)}</td><td class="why">${l.signal ? esc(l.signal[0].toUpperCase() + l.signal.slice(1)) : 'No recent news'}</td><td>${esc(l.owner || 'Not found yet')}<small>${esc(l.email || l.phone || 'No contact details')}</small></td><td>${gapText(l)}<small>${l.audited ? 'Website: ' + siteText(l).toLowerCase() : 'Website not reviewed'}</small></td><td class="num">${money(value(l))}</td><td>${stageSelect(l)}</td></tr>`).join('') || '<tr><td colspan="7">No accounts match. Clear a filter to see more.</td></tr>'}</tbody></table></div>`;
}

function draftView(d, shown) {
  const l = lead(d.lead), em = d.ch === 'email', id = `data-id="${d.id}"`;
  return `<div class="draft"><h3>${esc(d.subject)}</h3>${em && shown ? `<iframe sandbox="" loading="lazy" title="${esc(d.subject)}" srcdoc="${esc(emailHtml(d, S.tpl))}"></iframe>` : `<pre>${esc(d.body)}</pre>`}${em ? '' : `<p class="quiet">${d.body.length} characters, ${plural(segments(d.body), 'segment')}, to ${esc(l.phone)}</p>`}
  <div class="row">${d.status === 'sent' ? '' : btn('sent', em ? 'Mark sent' : 'Log as sent', id, 'main')}${em ? canEmail(l) ? btn('eml', 'Open in Outlook', id) : `<button class="btn" disabled title="${esc(emailNote(l))}">${l.email ? 'Email blocked' : 'No address'}</button>` : call(l)}${btn('copy', em ? 'Copy' : 'Copy text', id)}${em ? (shown ? '' : btn('preview', 'Preview', id)) + btn('full', 'Full size', id) : ''}${d.status === 'sent' ? `<span class="quiet">Sent ${date(d.at)}</span>` : ''}</div>${em && l.emailTier === 'caution' ? `<p class="quiet caution">${esc(l.emailWhy)}.</p>` : ''}</div>`;
}
function queue() {
  return S.leads.filter(live).map(l => { const sent = draftsFor(l.id, 'sent'); return { l, d: draftsFor(l.id, 'draft').filter(d => d.ch === 'text' ? l.phone : canEmail(l))[0], sent: sent.length, last: Math.max(0, ...sent.map(d => d.at)) }; }).filter(x => x.d).sort((a, b) => byHeat(a.l, b.l));
}

const TABS = {
  summary: ['Summary', l => {
    const b = breakdown(l), pk = packages(l), lw = pk.filter(p => p.leadWith), rest = pk.filter(p => !p.leadWith), item = p => `<li><span>${p.name}${p.callOnly ? ' (raise on a call)' : ''}<small>${p.pitch}</small><small>${p.why.length ? 'Because: ' + esc(p.why.join(', ').toLowerCase()) + '. ' + { high: 'High', medium: 'Medium', low: 'Low' }[p.conf] + ' confidence.' : 'Nothing in this account points to it yet.'}</small></span><em>${p.fit}%</em></li>`;
    return `<div class="two">
    <section class="panel"><h2>Priority score${l.score === null ? '' : ': ' + l.score + ' out of 100'}</h2>${l.score === null ? '<p class="quiet">Not scored yet. Choose “Run full evaluation” above.</p>' : `<ul class="bars wide">${Object.entries(WEIGHTS).map(([k, [m, n]]) => `<li><span>${n}<small>${esc(b[k][1])}</small></span><i><b style="width:${b[k][0] / m * 100}%"></b></i><em>${b[k][0]}/${m}</em></li>`).join('')}</ul>`}</section>
    <section class="panel"><h2>Contact</h2><form data-form="contact" data-id="${l.id}" class="fields"><label>Name<input name="owner" value="${esc(l.owner)}" placeholder="Not found yet" autocomplete="off"></label><label>Role<input name="role" value="${esc(l.role)}" autocomplete="off"></label><label>Email<input name="email" value="${esc(l.email)}" placeholder="None on file" autocomplete="off" inputmode="email"></label><label>Phone<input name="phone" value="${esc(l.phone)}" placeholder="None on file" autocomplete="off"></label><p class="quiet"><span class="dot ${l.emailTier}"></span>${esc(emailNote(l))}</p><button class="btn">Save and rewrite drafts</button></form>
      <dl class="facts-list"><dt>Website</dt><dd>${l.audited && noSite(l) && l.siteStatus !== 'dead' && l.siteStatus !== 'parked' && l.siteStatus !== 'blank' ? SITE_STATUS[l.siteStatus] : l.site + (l.audited ? ', ' + SITE_STATUS[l.siteStatus].toLowerCase() : ', not reviewed')}</dd><dt>Reviews</dt><dd>${l.rating} stars from ${plural(l.reviews, 'review')}</dd><dt>Social</dt><dd>${l.enriched ? Object.keys(SOCIALS).filter(k => l.socials[k]).map(k => SOCIALS[k]).join(', ') || 'None found' : 'Not searched yet'}</dd><dt>Location</dt><dd>${esc(l.city)}, <a href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(l.city + ', BC')}" target="_blank" rel="noopener">view on map</a></dd></dl></section>
    <section class="panel"><h2>Lead with this</h2>${lw.length ? `<ul class="score-list">${lw.map(item).join('')}</ul>` : '<p class="quiet">Nothing stands out yet. Research the account first.</p>'}<details class="more"><summary>Also possible (${rest.length})</summary><ul class="score-list">${rest.map(item).join('')}</ul></details></section>
    <section class="panel"><h2>Notes</h2><form data-form="notes" data-id="${l.id}" class="fields"><label class="full"><span class="sr">Notes</span><textarea name="notes" rows="5" placeholder="Anything worth remembering">${esc(l.notes)}</textarea></label><button class="btn">Save notes</button></form></section></div>`;
  }],
  research: ['Research', l => {
    const rd = readiness(l), gaps = Object.values(rd.card).filter(x => x.gap).sort((a, b) => (b.max - b.points) - (a.max - a.points)), r = l.reply || {}, k = l.leak;
    return `<div class="two">
    <section class="panel"><h2>Digital scorecard${rd.tier === 'unscored' ? '' : `: ${rd.score} out of 100, ${GAPS[rd.tier].label.toLowerCase()}`}</h2><p class="quiet">${esc(qualNote(l, rd))}</p><ul class="bars wide">${Object.values(rd.card).map(x => `<li><span>${x.label}<small>${esc(x.detail)}</small></span><i><b style="width:${x.points / x.max * 100}%"></b></i><em>${x.measured ? x.points + '/' + x.max : 'n/a'}</em></li>`).join('')}</ul></section>
    <section class="panel"><h2>What you could offer them</h2>${gaps.length ? `<ul class="score-list">${gaps.map(x => `<li><span>${x.label}<small>${x.gap}</small></span><em>+${x.max - x.points}</em></li>`).join('')}</ul>` : '<p class="quiet">No confirmed gaps yet.</p>'}
      <h2 class="gap-top">Time leak audit${k && k.score !== null ? `: ${k.score} out of 100, ${k.level}` : ''}</h2>${k ? `<p class="quiet">Run ${date(k.at)}. Higher means more enquiries slip away.</p>${k.scanned ? `<ul class="checks">${Object.entries(LEAKS).map(([s, [, n]]) => `<li class="${l.signals[s] ? 'yes' : 'no'}">${n}<span>${l.signals[s] ? 'Has it' : 'Gap to offer'}</span></li>`).join('')}</ul>` : '<p class="quiet">Their site could not be read. Test the reply speed by hand below.</p>'}${Object.keys(k.channels).length ? `<ul class="checks">${Object.entries(k.channels).map(([c, v]) => `<li>${CHANNELS[c]}, tested<span>${v}/100 leak</span></li>`).join('')}</ul>` : ''}` : '<p class="quiet">Not run yet.</p>'}</section>
    <section class="panel"><h2>Website review${l.audited && l.siteStatus === 'live' ? ': ' + siteScore(l) + ' out of 100' : ''}</h2>${!l.audited ? '<p class="quiet">Not reviewed yet.</p>' : l.siteStatus !== 'live' ? `<p>${SITE_STATUS[l.siteStatus]}.</p><p class="quiet">${l.siteStatus === 'unknown' ? 'It blocked the check, so nothing is assumed about it.' : 'A good reason to offer an event page with online RSVP.'}</p>` : `<p class="quiet">Built with ${l.platform}. ${l.ads.length ? 'Runs ' + l.ads.join(', ') + '.' : 'No ad tags found.'}</p>${bars(Object.entries(SITE_GROUPS).map(([g, n]) => [n, groupScore(l, g), groupScore(l, g)]))}<details class="more"><summary>All ${Object.keys(SITE_CHECKS).length} checks</summary><ul class="checks">${Object.entries(SITE_CHECKS).map(([c, [n]]) => `<li class="${l.siteChecks[c] ? 'yes' : 'no'}">${n}<span>${l.siteChecks[c] ? 'Yes' : 'No'}</span></li>`).join('')}</ul></details>`}</section>
    <section class="panel"><h2>Test their reply speed</h2><p class="quiet">Contact them as a customer would, then log how many hours each channel took. Leave a channel blank to skip it.</p><form data-form="reply" data-id="${l.id}" class="reply">${Object.entries(CHANNELS).map(([c, n]) => `<div><label>${n}, hours<input name="${c}" type="number" min="0" step="0.05" value="${typeof r[c] === 'number' ? r[c] : ''}"></label><label class="tick"><input type="checkbox" name="${c}_none" ${r[c] === 'none' ? 'checked' : ''}>No reply</label></div>`).join('')}<button class="btn">Save and re-score</button></form></section></div>`;
  }],
  messages: ['Messages', l => { const dr = draftsFor(l.id), first = dr.find(d => d.status === 'draft'); return `<section class="panel narrow">${dr.length ? '<p class="quiet">Shown in the template they go out in. Nothing sends until you send it.</p>' : ''}${dr.map(d => `<details class="msg" ${d === first ? 'open' : ''}><summary><span>${d.ch === 'email' ? 'Email ' + d.touch : 'Text'}: ${esc(d.subject)}</span><span class="tag ${d.status === 'sent' ? 't-won' : ''}">${d.status === 'sent' ? 'Sent ' + date(d.at) : 'Draft'}</span></summary>${draftView(d, true)}</details>`).join('') || '<p class="quiet">No messages yet. Use the Messages menu above.</p>'}</section>`; }],
  history: ['History', l => `<section class="panel narrow"><ul class="log">${l.log.map(e => `<li><time>${date(e.at)}</time>${esc(e.text)}</li>`).join('')}</ul></section>`],
};
function accountPage(l, q) {
  const pk = packages(l)[0], one = (j, t) => btn('one', t, `data-id="${l.id}" data-job="${j}"`), dm = (m, t) => btn('draft', t, `data-id="${l.id}" data-mode="${m}"`), tab = TABS[q.tab] ? q.tab : 'summary';
  return `<a class="back" href="#/accounts">All accounts</a>` + head(esc(l.name), `${SEGMENTS[l.seg]}, ${esc(l.city)}, ${l.emp} staff`, tierTag(l) + stageSelect(l)) +
  `<section class="reason"><p>${l.signal ? `${esc(l.name)} is ${esc(l.signal)}.` : 'No recent news on this account.'}</p><p>Suggested opener: <b>${pk.name.toLowerCase()}</b>. Worth about <b>${money(value(l))} a year</b> across ${plural(l.events, 'event')}.</p>
  <div class="row tools">${btn('one', 'Run full evaluation', `data-id="${l.id}" data-job="all"`, 'main')}<details class="menu"><summary class="btn">Research</summary><div>${one('enrich', 'Find email and socials')}${one('owners', 'Find decision maker')}${one('emails', 'Check email')}${one('audit', 'Review website')}${one('leak', 'Run time leak audit')}${one('rescore', 'Score again')}</div></details><details class="menu"><summary class="btn">Messages</summary><div>${dm('new', 'Draft messages')}${dm('replace', 'Rewrite drafts')}${dm('text', 'Draft a text')}</div></details></div></section>
  <nav class="pills" aria-label="Account sections">${Object.entries(TABS).map(([k, [n]]) => `<a href="#/account/${l.id}?tab=${k}" ${k === tab ? 'aria-current="true"' : ''}>${n}${k === 'messages' ? ' ' + draftsFor(l.id).length : ''}</a>`).join('')}</nav>${TABS[tab][1](l)}`;
}

/* ───────── Email output ───────── */
const TEMPLATES = { branded: { label: 'Branded', note: 'Company name in brand colour. Best for a first email.' }, letter: { label: 'Letter', note: 'Quiet and formal. Suits law and finance.' }, plain: { label: 'Plain note', note: 'Looks typed by hand. Best for follow-ups.' } };
function emailHtml(d, t) {
  const text = esc(d.body).replace(/\n/g, '<br>');
  const wrap = (bg, inner) => `<!doctype html><html><body style="margin:0;padding:24px;background:${bg}">${inner}</body></html>`;
  if (t === 'plain') return wrap('#ffffff', `<div style="font:15px/1.6 Arial,sans-serif;color:#222">${text}</div>`);
  if (t === 'letter') return wrap('#f6f5f5', `<div style="max-width:560px;margin:auto;background:#fff;padding:40px;font:16px/1.7 Georgia,serif;color:#2b272a"><p style="margin:0 0 28px;font-size:20px">${esc(CLIENT.name)}</p>${text}</div>`);
  return wrap('#f1eeef', `<div style="max-width:560px;margin:auto;background:#fff"><div style="padding:28px 32px 0;color:#74405a;font:17px Georgia,serif">${esc(CLIENT.name)}</div><div style="padding:22px 32px 32px;font:15px/1.65 Arial,sans-serif;color:#2b272a">${text}</div></div>`);
}
const b64 = s => btoa(Array.from(new TextEncoder().encode(s), c => String.fromCharCode(c)).join(''));
const eml = (l, d, tpl = S.tpl) => ['X-Unsent: 1', 'To: ' + l.email.replace(/[\r\n]/g, ''), 'Subject: =?UTF-8?B?' + b64(d.subject) + '?=', 'MIME-Version: 1.0', 'Content-Type: text/html; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(emailHtml(d, tpl)).replace(/.{76}/g, '$&\r\n')].join('\r\n');
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
// A leading = + - @ would run as a formula in Excel, so those cells get a quote mark first.
const csv = rows => '\ufeff' + rows.map(r => r.map(c => '"' + String(c ?? '').replace(/^[=+\-@]/, "'$&").replace(/"/g, '""') + '"').join(',')).join('\r\n');
function csvRows(kind) {
  const base = ['Account', 'Contact', 'Role', 'Email', 'Phone', 'City', 'Segment', 'Priority', 'Priority score', 'Gap', 'Scorecard', 'Leak score', 'Website', 'Yearly value', 'Lead with', 'Top 3 packages'];
  const row = l => { const g = readiness(l), pk = packages(l); return [l.name, l.owner, l.role, l.email, l.phone, l.city, SEGMENTS[l.seg], TIERS[l.tier]?.label || 'Not scored', l.score, GAPS[g.tier]?.label || 'Not judged yet', g.score, l.leak?.score, siteText(l), value(l), pk[0].name, pk.slice(0, 3).map(p => p.name).join(' | ')]; };
  if (kind === 'calls') return [[...base, 'Notes'], ...S.leads.filter(l => callable(l) && live(l)).sort(byHeat).map(l => [...row(l), l.notes])];
  if (kind === 'all') return [[...base, 'Stage', 'Notes'], ...filterAccounts(route().q).map(l => [...row(l), STAGES[l.stage], l.notes])];
  return [[...base, 'Next subject'], ...queue().filter(x => canEmail(x.l)).map(({ l, d }) => [...row(l), d.subject])];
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
  const left = sess.ids.filter(id => S.drafts.find(d => d.id === id)?.status === 'draft');
  if (!left.length || sess.at >= sess.ids.length) { openDialog(`<h2>Session finished</h2><p>${plural(sess.done, 'message')} marked as sent, ${left.length} left for later.</p><div class="row end">${btn('close', 'Done', '', 'main')}</div>`); return render(); }
  const d = S.drafts.find(x => x.id === sess.ids[sess.at]), l = lead(d.lead), id = `data-id="${d.id}"`;
  openDialog(`<div class="row spread"><h2>${esc(l.name)}</h2><span class="quiet">${sess.at + 1} of ${sess.ids.length}</span></div><p class="quiet">${esc(l.owner || 'No contact name')}, ${esc(d.ch === 'email' ? l.email : l.phone)}</p><div class="draft"><h3>${esc(d.subject)}</h3><pre>${esc(d.body)}</pre><div class="row">${btn('copy', 'Copy', id)}${d.ch === 'email' ? btn('eml', 'Open in Outlook', id) : call(l)}</div></div><div class="row spread"><div class="row">${btn('move', 'Previous', `data-id="-1" ${sess.at ? '' : 'disabled'}`)}${btn('move', 'Next', 'data-id="1"')}</div><div class="row">${btn('close', 'Stop')}${d.status === 'sent' ? '<span class="quiet">Already sent</span>' : btn('sentNext', 'Mark sent, next', id, 'main')}</div></div>`);
}
const ACT = {
  job: id => runJob(id),
  one: (id, el) => {
    const l = lead(id), k = el.dataset.job, j = JOBS[k];
    if (k === 'owners' && l.owner) return toast('Decision maker already on file');
    if (k === 'emails' && !l.email) return toast('No email to check yet');
    const res = j.run(l); note(l, j.label.replace('Re-score all', 'Scored again') + ': ' + res); save(); render(); toast(res[0].toUpperCase() + res.slice(1));
  },
  draft: (id, el) => {
    const l = lead(id), m = el.dataset.mode, ch = m === 'text' ? 'text' : canEmail(l) ? 'email' : 'text';
    if (ch === 'text' && !l.phone) return toast('No email or phone on file. Add one first.');
    const n = makeDrafts(l, m !== 'new', ch); if (n) note(l, plural(n, ch === 'email' ? 'email' : 'text') + ' drafted');
    save(); if (n) location.hash = `#/account/${l.id}?tab=messages`; render(); toast(n ? plural(n, ch === 'email' ? 'email' : 'text') + ' drafted' : m === 'new' ? 'Drafts already exist. Choose “Rewrite drafts” to replace them.' : 'Every message has already been sent');
  },
  find: () => openDialog(`<form data-form="find"><h2>Find new accounts</h2><p class="quiet">A live version would search your lead source. This demo adds invented companies, so it costs nothing.</p><div class="fields"><label>Segment<select name="seg">${options(SEGMENTS)}</select></label><label>Region<select name="region">${options(REGIONS)}</select></label><label>How many<input name="n" type="number" min="1" max="3" value="3" required></label></div><div class="row end"><button type="button" class="btn" data-act="close">Cancel</button><button class="btn main">Search</button></div></form>`),
  close: () => dlg.close(),
  copy: async id => { const d = S.drafts.find(x => x.id === +id); try { await navigator.clipboard.writeText(d.ch === 'email' ? d.subject + '\n\n' + d.body : d.body); toast('Copied'); } catch { toast('Your browser blocked copying. Select the text instead.'); } },
  preview: id => { const d = S.drafts.find(x => x.id === +id); openDialog(`<h2>${esc(d.subject)}</h2><iframe sandbox="" title="Email preview" srcdoc="${esc(emailHtml(d, S.tpl))}"></iframe><div class="row end">${btn('close', 'Close', '', 'main')}</div>`); },
  full: (id, el) => { const u = URL.createObjectURL(new Blob([emailHtml(S.drafts.find(x => x.id === +id), el.dataset.tpl || S.tpl)], { type: 'text/html;charset=utf-8' })); window.open(u, '_blank', 'noopener'); setTimeout(() => URL.revokeObjectURL(u), 60000); },
  eml: (id, el) => { const d = S.drafts.find(x => x.id === +id), l = lead(d.lead); if (phoneOnly(l)) return toast('No working email for this account'); download(slug(l.name) + '-email-' + d.touch + '.eml', eml(l, d, el?.dataset.tpl || S.tpl), 'message/rfc822'); toast('Draft downloaded. Open it to edit in Outlook.'); },
  sent: id => { markSent(S.drafts.find(x => x.id === +id)); render(); toast('Marked as sent'); },
  called: id => { const l = lead(id); note(l, 'Call logged'); const d = draftsFor(l.id, 'draft').find(x => x.ch === 'text'); if (d) d.status = 'sent', d.at = Date.now(); if (['new', 'qualified', 'researched', 'ready'].includes(l.stage)) l.stage = 'contacted'; save(); render(); toast('Call logged for ' + l.name); },
  session: () => { const { q } = route(); sess = { ids: queue().filter(x => (!q.seg || x.l.seg === q.seg) && (SHOW[q.show] || SHOW.all)[1](x)).map(x => x.d.id), at: 0, done: 0 }; sessionStep(); },
  move: n => { sess.at = Math.max(0, sess.at + +n); sessionStep(); },
  sentNext: id => { markSent(S.drafts.find(x => x.id === +id)); sess.done++; sess.at++; sessionStep(); },
  csv: id => { download({ calls: 'call-sheet.csv', email: 'email-ready.csv', all: 'accounts.csv' }[id], csv(csvRows(id)), 'text/csv'); toast('CSV downloaded'); },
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
  contact: (f, l) => { const e = f.email.value.trim(); if (e !== l.email) l.bounces = false; Object.assign(l, { owner: f.owner.value.trim(), role: f.role.value.trim(), email: e, phone: f.phone.value.trim() }); checkEmail(l); if (l.score !== null) score(l); let n = 0; if (live(l)) { S.drafts = S.drafts.filter(d => d.lead !== l.id || d.status === 'sent'); n = makeDrafts(l, true); } note(l, 'Contact details updated'); save(); render(); toast(n ? 'Saved. ' + plural(n, 'message') + ' rewritten.' : 'Saved'); },
  reply: (f, l) => {
    const r = Object.fromEntries(Object.keys(CHANNELS).map(k => [k, f[k + '_none'].checked ? 'none' : f[k].value === '' ? null : +f[k].value]));
    if (Object.values(r).every(v => v === null)) return toast('Enter at least one channel');
    l.reply = r; const n = leakAudit(l); if (l.score !== null) score(l); if (['new', 'qualified'].includes(l.stage)) l.stage = 'researched';
    note(l, 'Reply speed logged, leak score ' + n); save(); render(); toast('Saved. Leak score is ' + n + ' out of 100.');
  },
  notes: (f, l) => { l.notes = f.notes.value; save(); toast('Notes saved'); },
};

/* ───────── Router and events ───────── */
function route() { const [path, qs] = location.hash.replace(/^#\/?/, '').split('?'), [page, id] = path.split('/'); return { page, id, q: Object.fromEntries(new URLSearchParams(qs)) }; }
function render() {
  const { page, id, q } = route(), l = page === 'account' && lead(id), key = PAGES[page] ? page : l ? 'accounts' : '';
  const a = document.activeElement, sel = a?.dataset?.act && `[data-act="${a.dataset.act}"]` + (a.dataset.id ? `[data-id="${a.dataset.id}"]` : '') + (a.dataset.job ? `[data-job="${a.dataset.job}"]` : '') + (a.dataset.mode ? `[data-mode="${a.dataset.mode}"]` : '');
  $('#nav').innerHTML = Object.entries(PAGES).map(([k, [n]]) => `<a href="#/${k}" ${k === key ? 'aria-current="page"' : ''}>${n}${k === 'outreach' ? `<i>${queue().length}</i>` : ''}</a>`).join('');
  $('#app').innerHTML = l ? accountPage(l, q) : PAGES[key][1](q);
  document.title = (l ? l.name : PAGES[key][0]) + ' · Orchid & Ember';
  if (sel && !dlg.open) $('#app ' + sel)?.focus({ preventScroll: true });
}
addEventListener('hashchange', () => { render(); scrollTo(0, 0); });
document.addEventListener('click', e => { document.querySelectorAll('.menu[open]').forEach(m => m.contains(e.target) || (m.open = false)); const el = e.target.closest('[data-act]'); if (el && !el.disabled) ACT[el.dataset.act](el.dataset.id, el); });
document.addEventListener('submit', e => { const f = e.target; if (!f.dataset.form) return; e.preventDefault(); FORMS[f.dataset.form](f.elements, lead(f.dataset.id)); });
document.addEventListener('change', e => { if (e.target.dataset.change === 'stage') setStage(lead(e.target.dataset.id), e.target.value); if (e.target.dataset.change === 'seg') location.hash = '#/outreach?' + new URLSearchParams({ show: e.target.dataset.show, seg: e.target.value }); });
document.addEventListener('input', e => {
  if (e.target.dataset.filter) {
    const q = Object.fromEntries([...document.querySelectorAll('[data-filter]')].map(x => [x.dataset.filter, x.value]).filter(x => x[1]));
    history.replaceState(null, '', '#/accounts?' + new URLSearchParams(q)); $('#list').innerHTML = accountTable(q);
  }
  const c = e.target.closest('[data-calc]');
  if (c) { const [x, y, z, w] = [...c.querySelectorAll('input')].map(i => Math.max(0, +i.value || 0)); $('output', c).textContent = c.dataset.calc === 'worth' ? '$' + (x * y * z).toLocaleString('en-CA') + ' a year' : c.dataset.calc === 'saved' ? 'About ' + (x * y * Math.min(z, 7) * Math.min(w, 100) / 6000).toFixed(1) + ' hours a week' : 'About ' + (x * y * Math.min(z, 100) / 6000).toFixed(1) + ' hours a week'; }
});
document.addEventListener('dragstart', e => { const c = e.target.closest?.('[data-card]'); if (c) e.dataTransfer.setData('text/plain', c.dataset.card); });
document.addEventListener('dragover', e => { const c = e.target.closest?.('[data-drop]'); if (c) { e.preventDefault(); document.querySelectorAll('.over').forEach(x => x !== c && x.classList.remove('over')); c.classList.add('over'); } });
document.addEventListener('dragend', () => document.querySelectorAll('.over').forEach(x => x.classList.remove('over')));
document.addEventListener('drop', e => { const c = e.target.closest?.('[data-drop]'), l = lead(e.dataTransfer.getData('text/plain')); if (c && l) { e.preventDefault(); setStage(l, c.dataset.drop); } });
render();
