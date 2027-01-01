'use strict';
/* Milo & Miles (formerly Trip Tracker). One self-contained page. Trips live in this browser (localStorage) and, once a
   GitHub token is added in Settings, in a private GitHub repo so every device matches.
   Data-shape changes go through migrateState() so old backups always load. */

const HOME = { name:'Singapore', lat:1.35, lon:103.82 };
// Storage keys keep the old app's names so trips saved by Trip Tracker carry over.
const LS_KEY = 'trip-tracker-library-v1', LS_LEGACY = 'trip-tracker-data', LS_DEVICE = 'trip-tracker-device-v1', LS_SYNC = 'trip-tracker-sync-v1';
const DATA_REPO_DEFAULT = 'Vibe-coder-Milo/Trip-Tracker-data';

const CUR_NAMES = { SGD:'Singapore dollar', JPY:'Japanese yen', KRW:'South Korean won', CNY:'Chinese yuan', HKD:'Hong Kong dollar', TWD:'New Taiwan dollar', MOP:'Macau pataca',
  THB:'Thai baht', MYR:'Malaysian ringgit', IDR:'Indonesian rupiah', VND:'Vietnamese dong', PHP:'Philippine peso', KHR:'Cambodian riel', LAK:'Lao kip', MMK:'Myanmar kyat', BND:'Brunei dollar',
  INR:'Indian rupee', LKR:'Sri Lankan rupee', NPR:'Nepalese rupee', MVR:'Maldivian rufiyaa', BDT:'Bangladeshi taka', AUD:'Australian dollar', NZD:'New Zealand dollar', FJD:'Fijian dollar',
  USD:'US dollar', CAD:'Canadian dollar', MXN:'Mexican peso', BRL:'Brazilian real', ARS:'Argentine peso', CLP:'Chilean peso', PEN:'Peruvian sol', GBP:'British pound', EUR:'Euro',
  CHF:'Swiss franc', SEK:'Swedish krona', NOK:'Norwegian krone', DKK:'Danish krone', ISK:'Icelandic krona', PLN:'Polish zloty', CZK:'Czech koruna', HUF:'Hungarian forint', RON:'Romanian leu',
  TRY:'Turkish lira', GEL:'Georgian lari', AED:'UAE dirham', SAR:'Saudi riyal', QAR:'Qatari riyal', OMR:'Omani rial', JOD:'Jordanian dinar', ILS:'Israeli new shekel', EGP:'Egyptian pound',
  MAD:'Moroccan dirham', ZAR:'South African rand', KES:'Kenyan shilling', TZS:'Tanzanian shilling', KZT:'Kazakhstani tenge', UZS:'Uzbekistani som', MNT:'Mongolian tugrik' };
const CURS = Object.keys(CUR_NAMES);
const ZERO_DEC = new Set(['JPY','KRW','VND','IDR','KHR','LAK','MMK','CLP','ISK','HUF','UZS','MNT','TZS']);
const SYM = { SGD:'S$', JPY:'¥', EUR:'€', GBP:'£', USD:'US$', AUD:'A$', NZD:'NZ$', HKD:'HK$', MYR:'RM', THB:'฿', KRW:'₩', CNY:'CN¥', TWD:'NT$', INR:'₹', PHP:'₱', VND:'₫', IDR:'Rp' };
const CATS = [
  { k:'Air ticket', ic:'plane', mode:'pax' }, { k:'Hotel', ic:'bed', mode:'nights' },
  { k:'Attractions', ic:'ticket', mode:'pax' }, { k:'Food', ic:'bowl', mode:'single' },
  { k:'Transport', ic:'train', mode:'pax' }, { k:'Misc', ic:'receipt', mode:'single' },
];
const catOf = k => CATS.find(c => c.k === k) || CATS[5];
const CATKEY = { 'Air ticket':'air', 'Hotel':'hotel', 'Attractions':'sight', 'Food':'food', 'Transport':'transport', 'Misc':'misc' };
const CATEGORY_RENAME_MAP = { 'Flights':'Air ticket', 'Hotels':'Hotel', 'Other':'Misc' };
// Google's free monthly allowance per call type. Place Details asks for basic fields only, which keeps
// it in the Essentials tier (10,000 a month). Text Search is Pro tier (5,000), so it only runs when
// suggestions come back empty. Never add editorialSummary, ratings or hours: they move to costlier tiers.
const USAGE = [['mapLoads','Map loads',10000],['autocomplete','Suggestions as you type',10000],['textSearch','Name searches',5000],['placeDetails','Place details',10000]];

/* ===== small helpers ===== */
function uid(){ return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
// Ids are made by uid(): letters and digits. Anything else in a file or in synced data gets a fresh one.
const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const cleanId = (v, seen) => { let id = typeof v === 'string' && SAFE_ID.test(v) && !(seen && seen.has(v)) ? v : uid(); if(seen) seen.add(id); return id; };
// A Google Maps link kept with a place (the one it was added from), and Google's id for a place.
const GMAP_LINK = /^https:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|(www\.)?google\.[a-z.]{2,12}\/maps|maps\.google\.[a-z.]{2,12})\/[^\s"'<>]*$/;
// Amap (高德地图) links: the short surl.amap.com ones and the full ones on any amap.com address.
const AMAP_LINK = /^https:\/\/([a-z0-9-]+\.)?amap\.com\/[^\s"'<>]*$/i;
const isAmap = v => typeof v === 'string' && AMAP_LINK.test(v);
const cleanGmap = v => typeof v === 'string' && v.length <= 2000 && (GMAP_LINK.test(v) || AMAP_LINK.test(v)) ? v : '';
const cleanPlaceId = v => typeof v === 'string' && /^[A-Za-z0-9_-]{10,300}$/.test(v) ? v : '';
// Opens the place itself in Google Maps: the link it came from, else Google's id for it, else a search for
// its name around its pin. A bare position only shows a dropped pin, not the place.
function gmapsHref(p){
  if(cleanGmap(p.gmap)) return p.gmap;
  const q = [p.name, p.address].filter(Boolean).join(', ');
  if(cleanPlaceId(p.placeId)) return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q || p.name || '')}&query_place_id=${p.placeId}`;
  if(p.name && p.lat != null) return `https://www.google.com/maps/search/${encodeURIComponent(q)}/@${(+p.lat).toFixed(6)},${(+p.lon).toFixed(6)},17z`;
  return `https://www.google.com/maps/search/?api=1&query=${p.lat},${p.lon}`;
}
// The map link in pasted text (Google Maps or Amap), made https. Amap's share text can run straight on
// into Chinese text, so the link stops at the first character a link can't have.
const linkIn = text => { const m = String(text || '').match(/https?:\/\/[\x21-\x7e]+/); return m ? cleanGmap(m[0].replace(/^http:/, 'https:').replace(/[)\]】,，。]+$/, '')) : ''; };
const num0 = v => { const n = Number(v); return Number.isFinite(n) ? n : null; };
// Notes are strings. A rich note is stored as SANITIZED HTML: cleanNoteHTML() parses it inertly (DOMParser runs no
// script and loads nothing) and rebuilds it from an allowlist, so only p, br, b, i, u, ul, ol and li survive, with no
// attributes at all. It runs when a note is saved and again whenever one is shown.
const NOTE_MAX = 20000;
function cleanNoteHTML(html){
  let doc; try{ doc = new DOMParser().parseFromString(String(html || '').slice(0, NOTE_MAX), 'text/html'); }catch(e){ return ''; }
  const isBlock = n => n.nodeType === 1 && /^(p|div|ul|ol|li)$/i.test(n.nodeName);
  const walk = (node, inLi) => {
    let out = '';
    node.childNodes.forEach(n => {
      if(n.nodeType === 3){
        if(/^(ul|ol|body)$/i.test(node.nodeName) && !n.nodeValue.trim()) return;
        out += esc(n.nodeValue); return;
      }
      if(n.nodeType !== 1) return;
      const tag = n.nodeName.toLowerCase();
      if(tag === 'script' || tag === 'style' || tag === 'template' || tag === 'noscript') return;
      if(tag === 'br'){ out += '<br>'; return; }
      if(tag === 'b' || tag === 'strong'){ out += '<b>' + walk(n, inLi) + '</b>'; return; }
      if(tag === 'i' || tag === 'em'){ out += '<i>' + walk(n, inLi) + '</i>'; return; }
      if(tag === 'u'){ out += '<u>' + walk(n, inLi) + '</u>'; return; }
      if(tag === 'ul' || tag === 'ol'){ out += '<' + tag + '>' + walk(n, false) + '</' + tag + '>'; return; }
      if(tag === 'li'){ out += '<li>' + walk(n, true) + '</li>'; return; }
      if(tag === 'p' || tag === 'div'){
        const inner = walk(n, inLi);
        if(inLi || [...n.childNodes].some(isBlock)){ out += inner + (inLi && n.nextSibling ? '<br>' : ''); }
        else if(inner.replace(/<\/?(b|i|u)>/g, '')) out += '<p>' + inner + '</p>';
        return;
      }
      out += walk(n, inLi);
    });
    return out;
  };
  const out = walk(doc.body, false);
  return out.replace(/<[^>]*>|&nbsp;|\s| /g, '') ? out : '';
}
// Notes keep their line breaks. A rich note (made with the editor's buttons) shows through cleanNoteHTML. Older plain
// notes show as before: lines starting with "-", "*" or "•" become bullets. Everything is escaped, so a note can't carry HTML.
// Anything a person types into, the rich note editor included: the page is never redrawn under it.
const TYPING_SEL = 'input, textarea, select, [contenteditable="true"]';
const RICH_NOTE = /<\/?(p|br|b|strong|i|em|u|ul|ol|li|div)\b/i;
function noteHTML(text){
  text = String(text || '');
  if(RICH_NOTE.test(text)) return cleanNoteHTML(text);
  const lines = text.split(/\r?\n/); let out = '', list = [], para = [];
  const flushP = () => { if(para.length){ out += `<p>${para.join('<br>')}</p>`; para = []; } };
  const flushL = () => { if(list.length){ out += `<ul>${list.map(x => `<li>${x}</li>`).join('')}</ul>`; list = []; } };
  lines.forEach(l => { const m = l.match(/^\s*[-*•·]\s+(.*)$/); if(m){ flushP(); list.push(esc(m[1])); } else if(!l.trim()){ flushP(); flushL(); } else { flushL(); para.push(esc(l)); } });
  flushP(); flushL(); return out;
}
// The value of a notes field: sanitized HTML for the rich editor, plain value otherwise.
const noteValue = el => el.isContentEditable || el.hasAttribute('contenteditable') ? cleanNoteHTML(el.innerHTML) : el.value;
// The rich editor: a small toolbar over a contenteditable box. `attrs` are the data-in/data-id attributes.
function noteEditor(id, attrs, value, label, ph){
  const b = (cmd, name, inner) => `<button type="button" class="rte-btn" data-rte="${cmd}" aria-label="${name}" aria-pressed="false" title="${name}">${inner}</button>`;
  return `<div class="field"><label id="${esc(id)}-l">${esc(label)}</label><div class="rte"><div class="rte-bar" role="toolbar" aria-label="Format ${esc(label.toLowerCase())}">${b('bold', 'Bold', '<b>B</b>')}${b('italic', 'Italic', '<i>I</i>')}${b('insertUnorderedList', 'Bulleted list', '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><g fill="currentColor"><circle cx="4" cy="6" r="1.6"/><circle cx="4" cy="12" r="1.6"/><circle cx="4" cy="18" r="1.6"/></g><path d="M9 6h12M9 12h12M9 18h12" stroke="currentColor" stroke-width="2" stroke-linecap="round" fill="none"/></svg>')}${b('insertOrderedList', 'Numbered list', '<span class="rte-n" aria-hidden="true">1.</span>')}</div><div id="${esc(id)}" class="input rte-box notes" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="${esc(id)}-l" data-placeholder="${esc(ph)}" ${attrs}>${noteHTML(value)}</div></div></div>`;
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const I = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const round2 = n => Math.round(n * 100) / 100;
// A typed amount of money, written the way people write it: "60,000", "60 000", "1.234,56", "12,50", "¥1200",
// "S$ 45.90", "1,23,456". A comma followed by three digits groups thousands; otherwise a lone comma is the decimal point
// (as the iPad's number pad shows in many regions). NaN if it isn't an amount (also negative or absurdly big).
function amt(s){
  let v = String(s == null ? '' : s).trim().replace(/[\s\u00a0\u202f']/g, '').replace(/^[^\d.,-]+|[^\d.,]+$/g, '');
  if(!/^\d[\d.,]*$|^[.,]\d+$/.test(v)) return NaN;
  const lc = v.lastIndexOf(','), ld = v.lastIndexOf('.');
  if(lc >= 0 && ld >= 0) v = lc > ld ? v.replace(/\./g, '').replace(',', '.') : v.replace(/,/g, '');
  else if(lc >= 0) v = /^\d{1,3}(,\d{3})+$|^\d{1,2}(,\d{2})+,\d{3}$/.test(v) ? v.replace(/,/g, '') : v.split(',').length === 2 ? v.replace(',', '.') : 'x';
  else if(v.split('.').length > 2) v = /^\d{1,3}(\.\d{3})+$/.test(v) ? v.replace(/\./g, '') : 'x';
  const n = Number(v); return isFinite(n) && n < 1e12 ? n : NaN;
}
function readJSON(k){ try{ const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; }catch(e){ return null; } }
function writeJSON(k, v){ try{ localStorage.setItem(k, JSON.stringify(v)); return true; }catch(e){ return false; } }
function geoKey(place, city){ return (String(place).trim() + '|' + String(city || '').trim()).toLowerCase(); }
function normalizeTimeForInput(str){
  if(!str) return '';
  str = String(str).trim();
  if(/^([01]\d|2[0-3]):[0-5]\d$/.test(str)) return str;
  const m = str.match(/^(\d{1,2})(?:[:.]([0-5]\d))?\s*([AaPp][Mm])?$/);
  if(!m) return '';
  let hour = parseInt(m[1], 10); const min = m[2] || '00'; const ap = m[3] ? m[3].toUpperCase() : null;
  if(ap === 'PM' && hour < 12) hour += 12;
  if(ap === 'AM' && hour === 12) hour = 0;
  if(hour < 0 || hour > 23) return '';
  return String(hour).padStart(2, '0') + ':' + min;
}

/* ===== device settings: theme, colour and text size belong to each device ===== */
// Older versions also kept a dark-mode colour choice (accent, accentPicked). There is one dark colour now,
// so those fields are simply ignored; they stay in the saved settings untouched.
const dev = Object.assign({ scale:1, theme:'auto', id:uid() }, readJSON(LS_DEVICE) || {});
function saveDev(){ writeJSON(LS_DEVICE, dev); }
saveDev();

/* ===== library ===== */
let library = null;
// The settings every device shares through the private data repo. The GitHub token is never one of them.
const SHARED_KEYS = ['googleApiKey', 'cartoApiKey', 'helperUrl'];
const sharedOf = o => Object.fromEntries(SHARED_KEYS.map(k => [k, o[k]]));
// What each shared setting must look like. Anything else is dropped, so a bad value can't be slipped in.
const KEY_OK = { googleApiKey: v => /^[A-Za-z0-9_-]{20,100}$/.test(v), cartoApiKey: v => /^[A-Za-z0-9_-]{8,100}$/.test(v),
  helperUrl: v => /^https:\/\/script\.google(usercontent)?\.com\/[A-Za-z0-9_\-\/.?=&]+$/.test(v) };
const cleanShared = (k, v) => typeof v === 'string' && (v === '' || KEY_OK[k](v.trim())) ? v.trim() : '';
// API usage counts per device, shown in Settings: a month and whole numbers only.
function cleanUsage(u){
  const out = {}; if(!u || typeof u !== 'object') return out;
  Object.keys(u).forEach(id => { const x = u[id]; if(!SAFE_ID.test(id) || !x || typeof x !== 'object') return;
    const o = { month: /^\d{4}-\d{2}$/.test(x.month) ? x.month : '' }; USAGE.forEach(([k]) => { const n = num0(x[k]); if(n !== null && n >= 0) o[k] = Math.round(n); }); out[id] = o; });
  return out;
}
function defaultTrip(){
  const now = new Date().toISOString();
  return { id:uid(), createdAt:now, updatedAt:now, tripName:'', kind:'full', currency:'SGD', baseCurrency:'SGD', rates:{}, budgetTarget:null, start:'', end:'', cities:[], days:[], expenses:[], geocodeCache:{}, postcards:{} };
}
function newDay(date = ''){ return { id:uid(), date, city:'', notes:'', logistics:[], places:[] }; }

// Brings any saved trip, from any version of this app, up to the current shape, so old backups keep
// loading. It adds missing fields and tidies old ones. The only thing it removes is an expense row with
// nothing in it at all (no description, amount, date or unit).
function migrateState(t){
  // Everything here may come from a file someone else made, or from synced data, so each field is
  // checked for its kind: ids, currencies, dates, times and numbers must look exactly right, and every
  // piece of text is plain text (it is escaped wherever it is shown).
  if(!t || typeof t !== 'object') return t;
  t.id = cleanId(t.id);
  const iso = v => typeof v === 'string' && !isNaN(Date.parse(v)) ? new Date(v).toISOString() : '';
  t.createdAt = iso(t.createdAt) || new Date().toISOString();
  t.updatedAt = iso(t.updatedAt) || t.createdAt;
  if(typeof t.tripName !== 'string') t.tripName = String(t.tripName || '');
  t.olderCopy = t.olderCopy === true;
  // A copy kept when two devices edited the same trip. It is a backup, so Home doesn't count it again.
  if(t.olderCopy !== true && / \(older copy\)$/.test(t.tripName)) t.olderCopy = true;
  if(!CURS.includes(t.currency)) t.currency = 'SGD';
  if(!CURS.includes(t.baseCurrency)) t.baseCurrency = 'SGD';
  const rates = t.rates && typeof t.rates === 'object' && !Array.isArray(t.rates) ? t.rates : {};
  t.rates = {}; CURS.forEach(c => { const r = num0(rates[c]); if(r && r > 0) t.rates[c] = r; });
  if(typeof t.budgetTarget !== 'number' || !Number.isFinite(t.budgetTarget)) t.budgetTarget = null;
  if(t.kind !== 'maponly') t.kind = 'full';
  if(!WHO.some(([k]) => k === t.who)) delete t.who; // 'work', 'solo' or 'family'; anything else is dropped
  t.cities = Array.isArray(t.cities) ? t.cities.filter(c => typeof c === 'string' && c.trim()) : [];
  if(!okDate(t.start)) t.start = '';
  if(!okDate(t.end)) t.end = '';
  const objs = a => Array.isArray(a) ? a.filter(x => x && typeof x === 'object' && !Array.isArray(x)) : [];
  t.days = objs(t.days);
  t.expenses = objs(t.expenses);
  if(!t.geocodeCache || typeof t.geocodeCache !== 'object' || Array.isArray(t.geocodeCache)) t.geocodeCache = {};
  const seen = new Set();
  t.days.forEach(d => {
    d.id = cleanId(d.id, seen);
    if(!okDate(d.date)) d.date = '';
    if(typeof d.city !== 'string') d.city = String(d.city || '');
    if(typeof d.notes !== 'string') d.notes = String(d.notes || '');
    if(!Array.isArray(d.places)){
      d.places = [];
      if(d.hotel) d.places.push({ id:uid(), type:'hotel', name:d.hotel, lat:null, lon:null });
      if(Array.isArray(d.activities)) d.activities.forEach(a => d.places.push({ id:uid(), type:'activity', name:a, lat:null, lon:null }));
      delete d.hotel; delete d.activities;
    }
    d.places = objs(d.places);
    d.logistics = objs(d.logistics);
    if(d.mixed !== true) delete d.mixed; // true once rows with and without a time share one order (see planOf)
    d.logistics.forEach(l => {
      l.time = normalizeTimeForInput(l.time);
      if(typeof l.desc !== 'string') l.desc = String(l.desc || '');
      if(l.kind !== 'activity') l.kind = 'activity'; // old saves had a separate 'transport' kind; it is all Activity now
      if(l.note !== undefined && typeof l.note !== 'string') l.note = String(l.note || '');
      if(l.o !== undefined && !Number.isFinite(l.o)) delete l.o; // its place in the day's order
      if(!WENT.includes(l.went)) delete l.went;
    });
    d.places.forEach(p => {
      p.id = cleanId(p.id, seen);
      if(!['hotel','flight','activity'].includes(p.type)) p.type = 'activity';
      if(p.type === 'activity' && p.category !== 'food') p.category = 'attraction';
      if(p.type !== 'activity') delete p.category;
      if(typeof p.name !== 'string') p.name = String(p.name || '');
      if(typeof p.note !== 'string') p.note = String(p.note || '');
      if(p.address != null && typeof p.address !== 'string') p.address = String(p.address);
      if(p.gmap !== undefined && !(p.gmap = cleanGmap(p.gmap))) delete p.gmap;
      if(p.placeId !== undefined && !(p.placeId = cleanPlaceId(p.placeId))) delete p.placeId;
      if(p.o !== undefined && !Number.isFinite(p.o)) delete p.o; // its place in the day's order
      const okLat = typeof p.lat === 'number' && Math.abs(p.lat) <= 90, okLon = typeof p.lon === 'number' && Math.abs(p.lon) <= 180;
      if(!okLat || !okLon){
        p.lat = null; p.lon = null;
        const c = t.geocodeCache[geoKey(p.name, d.city)];
        if(c && typeof c.lat === 'number' && typeof c.lon === 'number' && Math.abs(c.lat) <= 90 && Math.abs(c.lon) <= 180){ p.lat = c.lat; p.lon = c.lon; }
      }
      if(p.type === 'activity') p.time = normalizeTimeForInput(p.time);
      if(p.type !== 'activity' || !WENT.includes(p.went)) delete p.went; // 'yes' or 'no' on a sight or food stop, nothing else
      if(p.type === 'flight'){ p.departTime = normalizeTimeForInput(p.departTime); p.arriveTime = normalizeTimeForInput(p.arriveTime); }
    });
  });
  // Blank rows from the old app's "+ Add expense" carry nothing: no description, amount or date.
  t.expenses = t.expenses.filter(e => e && (e.desc || Number(e.amount) || e.date || e.unit));
  t.expenses.forEach(e => {
    e.id = cleanId(e.id, seen);
    if(Object.hasOwn(CATEGORY_RENAME_MAP, e.category)) e.category = CATEGORY_RENAME_MAP[e.category];
    if(!CATS.some(c => c.k === e.category)) e.category = 'Misc';
    if(!CURS.includes(e.currency)) e.currency = t.currency;
    if(typeof e.desc !== 'string') e.desc = String(e.desc || '');
    if(!okDate(e.date)) e.date = '';
    ['unit','qty','nights'].forEach(k => { if(e[k] == null) return; const n = num0(e[k]); if(n === null) delete e[k]; else e[k] = n; });
    if(e.unit != null && e.qty != null) e.amount = round2(Number(e.unit) * Number(e.qty));
    e.amount = Number(e.amount) || 0;
  });
  // Postcards: one per date. A fresh object is built, so odd keys (like __proto__) and stray fields never get in.
  const pcIn = t.postcards && typeof t.postcards === 'object' && !Array.isArray(t.postcards) ? t.postcards : {};
  const pcOut = {};
  Object.keys(pcIn).forEach(k => {
    const x = pcIn[k]; if(!okDate(k) || !x || typeof x !== 'object' || Array.isArray(x)) return;
    const e = { html: typeof x.html === 'string' ? cleanNoteHTML(x.html) : '',
      sky: Array.isArray(x.sky) ? [...new Set(x.sky.filter(v => PC_SKY.some(([q]) => q === v)))].slice(0, 2) : [],
      temp: PC_TEMP.some(([q]) => q === x.temp) ? x.temp : '', mood: PC_MOOD.some(([q]) => q === x.mood) ? x.mood : '',
      hi: typeof x.hi === 'string' ? x.hi.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, PC_HI_MAX) : '', at: iso(x.at) };
    if(pcHasContent(e)) pcOut[k] = e;
  });
  t.postcards = {}; Object.keys(pcOut).sort().slice(-PC_MAX).forEach(k => { t.postcards[k] = pcOut[k]; });
  return t;
}
function loadLibrary(){
  let lib = readJSON(LS_KEY);
  if(!lib){
    const old = readJSON(LS_LEGACY);
    if(old && Array.isArray(old.days)){ const t = Object.assign(defaultTrip(), old, { id:uid() }); lib = { activeTripId:t.id, trips:{ [t.id]:t } }; }
  }
  library = migrateLibrary(lib); libSeenAt = new Date().toISOString();
}
/* The app open in two tabs or windows. Each holds the library in memory and saves the whole of it (switching
   tabs saves too), so without this one tab would write its older copy over what the other saved. When another
   tab saves, this one takes that up instead, keeping only what was changed here since: a trip edited or added
   here after this tab last read the library, and a trip deleted here. */
let libSeenAt = '';           // when this tab last read the library from storage
const libGone = new Set();    // trips deleted in this tab since then
function adoptLibrary(theirs){
  const mine = library, out = migrateLibrary(theirs); let keepMine = false;
  Object.values(mine.trips).forEach(t => { const o = out.trips[t.id]; if(o ? t.updatedAt > o.updatedAt : t.updatedAt > libSeenAt){ out.trips[t.id] = t; keepMine = true; } });
  libGone.forEach(id => { if(out.trips[id]){ delete out.trips[id]; keepMine = true; } });
  Object.entries(mine.cityCache || {}).forEach(([k, g]) => { if(!out.cityCache[k]) out.cityCache[k] = g; });
  if(out.trips[mine.activeTripId]) out.activeTripId = mine.activeTripId;
  else if(!out.trips[out.activeTripId]) out.activeTripId = Object.keys(out.trips)[0] || null;
  library = out; libSeenAt = new Date().toISOString(); libGone.clear();
  if(keepMine) saveSoon();
}
// Where each city on the home map is, as looked up (or a remembered miss). Kept per device, and carried in
// "Download all trips" so a loaded backup lights the map straight away. Every entry is rebuilt from checked
// parts, so a file can't slip in anything else.
function cleanCityEntry(x){
  if(!x || typeof x !== 'object' || Array.isArray(x)) return null;
  const v = x.v === 2 ? 2 : 1;
  if(x.miss === true) return Number.isFinite(x.at) ? { miss:true, at:x.at, v } : null;
  if(typeof x.lat !== 'number' || typeof x.lon !== 'number' || !(Math.abs(x.lat) <= 90) || !(Math.abs(x.lon) <= 180)) return null;
  const txt = s => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').slice(0, 100) : '';
  return { lat:x.lat, lon:x.lon, country:txt(x.country), cc:/^[A-Z]{2}$/.test(x.cc) ? x.cc : '', state:txt(x.state), name:txt(x.name), v };
}
function cleanCityCache(c){
  const out = {}; if(!c || typeof c !== 'object' || Array.isArray(c)) return out;
  Object.keys(c).forEach(k => { if(typeof k !== 'string' || !k.trim() || k.length > 100 || k !== k.toLowerCase() || k === '__proto__') return; const e = cleanCityEntry(c[k]); if(e) out[k] = e; });
  return out;
}
// The same for the whole library (every trip plus the shared settings).
function migrateLibrary(lib){
  if(!lib || typeof lib !== 'object') lib = {};
  if(!lib.trips || typeof lib.trips !== 'object') lib.trips = {};
  SHARED_KEYS.forEach(k => { lib[k] = cleanShared(k, lib[k]); });
  lib.cityCache = cleanCityCache(lib.cityCache);
  if(!lib.usage || typeof lib.usage !== 'object') lib.usage = {};
  if(lib.apiUsage && lib.apiUsage.month){ lib.usage[dev.id] = Object.assign({}, lib.apiUsage); delete lib.apiUsage; }
  lib.usage = cleanUsage(lib.usage);
  // Each trip is checked, and filed under its (checked) id.
  const trips = {}; Object.values(lib.trips).forEach(t => { if(!t || typeof t !== 'object' || Array.isArray(t)) return; migrateState(t); trips[t.id] = t; }); lib.trips = trips;
  // An empty, unnamed trip is what older versions created on first open. It isn't a real trip, so it goes.
  Object.values(lib.trips).forEach(t => { if(!t.tripName && !t.days.length && !t.expenses.length && Object.keys(lib.trips).length > 1) delete lib.trips[t.id]; });
  if(!lib.trips[lib.activeTripId]) lib.activeTripId = Object.keys(lib.trips)[0] || null;
  return lib;
}
const T = () => (library && library.activeTripId && library.trips[library.activeTripId]) || null;

/* ===== saving ===== */
let saveTimer = null;
function saveNow(){
  clearTimeout(saveTimer);
  // With the lock on, everything (trips, keys, token) is saved only inside the scrambled vault.
  if(vault){ if(vaultKey && library) sealSoon(); return; }
  if(!library) return;
  let ok = true;
  try{ localStorage.setItem(LS_KEY, JSON.stringify(library)); }catch(e){ ok = false; }
  setSaveFail(!ok);
}
// Redraws only when saving starts or stops failing (to show or hide the warning), never on a normal
// save: a redraw after every save took the cursor out of the box you were typing in.
function setSaveFail(fail){
  if(!!fail === !!S.saveFail) return;
  S.saveFail = !!fail; render();
}
// Leaving the app (another app, another tab, closing it): save straight away. Locked data is scrambled first,
// which takes a moment, so it starts now rather than after saveNow's short wait.
function flushSave(){ clearTimeout(saveTimer); if(vault){ clearTimeout(sealTimer); if(vaultKey && library) seal(); return; } saveNow(); }
function saveSoon(){ clearTimeout(saveTimer); saveTimer = setTimeout(saveNow, 300); }
// Call after any change to a trip. Marks it for sync and saves on this device.
function changed(t = T()){
  if(t){ t.updatedAt = new Date().toISOString(); const m = syncMeta(t.id); m.dirty = true; m.v = (m.v || 0) + 1; }
  // The "needs syncing" mark is saved straight away, so an edit still syncs if the app closes first.
  if(sync.token) saveSync();
  saveSoon(); syncSoon();
}
function settingsChanged(){ sync.settingsDirty = true; saveSync(); saveSoon(); syncSoon(); }

/* ===== money ===== */
function fmt(cur, n){ if(!isFinite(n)) return 'No rate yet'; const dec = ZERO_DEC.has(cur) ? 0 : 2; return (Object.hasOwn(SYM, cur) ? SYM[cur] : esc(cur) + ' ') + Number(n).toLocaleString('en-SG', { minimumFractionDigits:dec, maximumFractionDigits:dec }); }
const rateOf = (t, cur) => cur === t.baseCurrency ? 1 : t.rates[cur];
const conv = (t, from, to, n) => { const a = rateOf(t, from), b = rateOf(t, to); return a && b ? n / a * b : NaN; };
const fmtRate = n => Number(n).toLocaleString('en-SG', { maximumFractionDigits:4 });
function tripCurs(t){ const s = new Set([t.currency]); t.expenses.forEach(e => s.add(e.currency)); s.delete(t.baseCurrency); return [...s]; }
function rateLine(t){ const l = tripCurs(t).filter(c => t.rates[c]).map(c => `1 ${esc(t.baseCurrency)} = ${fmtRate(t.rates[c])} ${esc(c)}`); return l.length ? `Rate: ${l.join(', ')}` : (tripCurs(t).length ? 'No exchange rate set yet' : ''); }
function changeBase(t, N){
  const r = t.rates, B = t.baseCurrency; if(N === B) return;
  const k = r[N]; const nr = {};
  if(k){ Object.entries(r).forEach(([c, v]) => { if(c !== N) nr[c] = v / k; }); nr[B] = 1 / k; }
  t.rates = nr; t.baseCurrency = N;
}
const expTotal = e => Number(e.amount) || 0;
function breakdown(e){
  const m = catOf(e.category).mode;
  if(m === 'pax' && e.unit != null && e.qty) return `${e.qty} ${e.qty == 1 ? 'person' : 'people'} × ${fmt(e.currency, e.unit)}`;
  if(m === 'nights' && e.nights) return `${e.nights} ${e.nights == 1 ? 'night' : 'nights'} at ${fmt(e.currency, expTotal(e) / e.nights)}`;
  return '';
}
function totals(t){
  const by = {}; let all = 0; const missing = new Set(); let left = 0;
  t.expenses.forEach(e => { const v = conv(t, e.currency, t.baseCurrency, expTotal(e)); if(!isFinite(v)){ missing.add(e.currency); left++; return; } by[e.category] = (by[e.category] || 0) + v; all += v; });
  return { by, all, missing:[...missing], left };
}

/* ===== dates ===== */
const today = () => new Date();
const isoLocal = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const okDate = iso => /^\d{4}-\d{2}-\d{2}$/.test(iso || '');
const dLong = iso => okDate(iso) ? new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday:'long', day:'numeric', month:'long' }) : 'No date set';
const dMid = iso => okDate(iso) ? new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { weekday:'short', day:'numeric', month:'short' }) : 'No date';
const dShort = iso => okDate(iso) ? new Date(iso + 'T00:00:00').toLocaleDateString('en-GB', { day:'numeric', month:'short' }) : 'No date';
const year = iso => iso.slice(0, 4);
const daysUntil = iso => Math.round((new Date(iso + 'T00:00:00') - new Date(today().toDateString())) / 864e5);
function addDaysISO(iso, n){ const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoLocal(d); }
function range(a, b){ if(!okDate(a)) return 'Dates not set'; if(!okDate(b) || a === b) return `${dShort(a)} ${year(a)}`; return year(a) === year(b) ? `${dShort(a)} to ${dShort(b)} ${year(b)}` : `${dShort(a)} ${year(a)} to ${dShort(b)} ${year(b)}`; }
function tripStart(t){ if(t.kind === 'maponly') return t.start; const ds = t.days.map(d => d.date).filter(okDate).sort(); return ds[0] || ''; }
function tripEnd(t){ if(t.kind === 'maponly') return t.end || t.start; const ds = t.days.map(d => d.date).filter(okDate).sort(); return ds[ds.length - 1] || ''; }
function tripLen(t){ const a = tripStart(t), b = tripEnd(t); return okDate(a) && okDate(b) ? Math.round((new Date(b) - new Date(a)) / 864e5) + 1 : (t.kind === 'full' ? t.days.length : 0); }
const isPast = t => okDate(tripEnd(t)) && new Date(tripEnd(t) + 'T23:59:59') < today();
const isUpcoming = t => okDate(tripStart(t)) && daysUntil(tripStart(t)) > 0;
const tripDayIndex = (t = T()) => t ? t.days.findIndex(d => d.date === isoLocal(today())) : -1;
function findTodayTrip(){ for(const t of Object.values(library.trips)){ if(t.kind !== 'full') continue; const i = tripDayIndex(t); if(i > -1) return { t, i }; } return null; }

/* ===== plan for a day ===== */
const STEPIC = { activity:'flag', transport:'train' };
const PC_SKY  = [['sun','Sunny'],['partly','Some cloud'],['cloudy','Cloudy'],['rain','Rain'],['storm','Storm'],['snow','Snow'],['haze','Haze'],['wind','Windy']];
const PC_TEMP = [['cold','Cold'],['cool','Cool'],['mild','Mild'],['warm','Warm'],['hot','Hot']];
const PC_MOOD = [['great','Great'],['good','Good'],['okay','Okay'],['tired','Tired'],['rough','Rough']];
const PC_HI_MAX = 200, PC_MAX = 400; // max entries kept per trip
/* ===== postcards: one per date, in t.postcards ===== */
const pcEntry = (t, date) => t.postcards && Object.hasOwn(t.postcards, date) ? t.postcards[date] : null;
// The entry for a date, made empty if there isn't one yet (only call this when the person actually changes something).
function pcEnsure(t, date){
  if(!t.postcards || typeof t.postcards !== 'object') t.postcards = {};
  return pcEntry(t, date) || (t.postcards[date] = { html:'', sky:[], temp:'', mood:'', hi:'', at:'' });
}
const pcHasContent = e => !!e && (!!String(e.html || '').replace(/<[^>]*>|&nbsp;|\s/g, '') || (e.sky || []).length > 0 || !!e.temp || !!e.mood || !!String(e.hi || '').trim());
const pcDayDates = t => [...new Set(t.days.map(d => d.date).filter(okDate))].sort();
function pcCount(t){ const ds = pcDayDates(t); return { written: ds.filter(d => pcHasContent(pcEntry(t, d))).length, total: ds.length }; }
// Written postcards on dates that aren't trip days (a day was removed or moved later).
function pcOtherDates(t){ const days = new Set(pcDayDates(t)); return Object.keys(t.postcards || {}).filter(d => okDate(d) && !days.has(d) && pcHasContent(pcEntry(t, d))).sort(); }
function pcTouch(t, e){ e.at = new Date().toISOString(); changed(t); }
// One day for a postcard: the plan in order plus hotels, and that day's spending in the trip's base currency.
function pcSummary(t, date){
  const stops = [], hotels = new Set();
  t.days.filter(d => d.date === date).forEach(d => {
    const di = t.days.indexOf(d);
    planOf(d).forEach(x => stops.push(x.kind === 'step' ? { time:x.t, name:x.d, kind:'activity', markable:true, went:d.logistics[x.k].went || '', ref:{ day:di, k:x.k } } : x.kind === 'flight' ? { time:x.t, name:x.p.name, kind:'flight', markable:false, went:'' } : { time:x.t, name:x.p.name, kind:x.p.category === 'food' ? 'food' : 'attraction', markable:true, went:x.p.went || '', ref:{ id:x.p.id } }));
    d.places.forEach(p => { if(p.type === 'hotel') hotels.add(p.name); });
  });
  hotels.forEach(name => stops.push({ time:'', name, kind:'hotel' }));
  const rows = []; let missing = 0;
  t.expenses.filter(e => e.date === date).forEach(e => { const v = conv(t, e.currency, t.baseCurrency, expTotal(e)); if(Number.isFinite(v)) rows.push({ desc:e.desc || catOf(e.category).k, amount:v }); else missing++; });
  rows.sort((p, q) => q.amount - p.amount);
  const rest = rows.slice(3);
  return { stops, total:rows.reduce((s, r) => s + r.amount, 0), top:rows.slice(0, 3), more:{ count:rest.length, amount:rest.reduce((s, r) => s + r.amount, 0) }, missing };
}
// "Did I go?" marks: p.went / l.went is 'yes' or 'no' on a sight, food stop or activity; absent = unmarked.
const WENT = ['yes', 'no'];
// Who a trip was with. Kept on the trip as `who`; left off when it isn't set.
const WHO = [['work','Work trip'],['solo','Solo'],['family','With family']];
const whoLabel = v => (WHO.find(([k]) => k === v) || [])[1] || '';
// Marks show only on a day that is today or earlier.
const dayMarkable = d => !!d && okDate(d.date) && d.date <= isoLocal(today());
// The quiet icon pair. attrs is pre-escaped attribute text naming the stop (data-id, or data-day and data-k).
function wentBtns(v, attrs, name, cls = ''){
  const b = (val, icon, label) => `<button type="button" class="went-b" data-act="went" data-v="${val}" ${attrs} aria-pressed="${v === val}" aria-label="${esc(label + name)}">${I(icon, 'sm')}</button>`;
  return `<span class="went ${esc(cls)}">${v !== 'no' ? b('yes', 'check', 'Went to ') : ''}${v !== 'yes' ? b('no', 'x', "Didn't go to ") : ''}</span>`;
}
function flightTime(p){ const a = p.arriveTime, d = p.departTime; return a && d && a < d ? a : (d || a || ''); }
function planOf(d){
  const places = d.places.map((p, pi) => ({ kind:'place', p, pi, t:p.time || '' })).filter(x => x.p.type === 'activity');
  const extra = d.logistics.map((s, k) => ({ kind:'step', sk:'activity', t:s.time || '', d:s.desc || '', note:s.note || '', k }))
    .concat(d.places.map((p, pi) => ({ p, pi })).filter(x => x.p.type === 'flight').map(x => ({ kind:'flight', p:x.p, pi:x.pi, t:flightTime(x.p) })));
  const byTime = (a, b) => a.t.localeCompare(b.t) || (a.kind === 'place' ? 1 : -1);
  const obj = x => x.kind === 'step' ? d.logistics[x.k] : x.p;
  const timed = places.filter(x => x.t).concat(extra.filter(x => x.t)).sort(byTime);
  // Order saved before rows could be mixed (no d.mixed): timed rows first, then the untimed ones by their o
  // (set when dragged), or without it: places, then steps.
  const ord = x => x.kind === 'place' ? (Number.isFinite(x.p.o) ? x.p.o : x.pi) : x.kind === 'step' ? (Number.isFinite(d.logistics[x.k].o) ? d.logistics[x.k].o : 1000 + x.k) : (Number.isFinite(x.p.o) ? x.p.o : 2000 + x.pi);
  const untimed = places.filter(x => !x.t).concat(extra.filter(x => !x.t)).sort((a, b) => ord(a) - ord(b));
  let list = timed.concat(untimed);
  // One mixed order (d.mixed, set the first time a row is moved): every row has an o, its spot in the day.
  // Rule: rows without a time sit exactly where they were dropped. Rows with a time share the spots that
  // timed rows hold in that order, and fill them in time order, so they can never be out of time order.
  // A row with no o yet (just added, or moved here with a time) goes in by its time, or last without one.
  if(d.mixed === true){
    const has = x => Number.isFinite(obj(x).o);
    const placed = list.filter(has).sort((a, b) => obj(a).o - obj(b).o);
    const inTime = placed.filter(x => x.t).sort(byTime); let k = 0;
    list = placed.map(x => x.t ? inTime[k++] : x);
    timed.filter(x => !has(x)).forEach(x => {
      let at = list.findIndex(y => y.t && byTime(y, x) > 0);
      if(at < 0){ at = list.length; while(at > 0 && !list[at - 1].t) at--; if(!at && !list.some(y => y.t)) at = list.length; }
      list.splice(at, 0, x);
    });
    list = list.concat(untimed.filter(x => !has(x)));
    // Keep each o equal to the row's spot on screen, so changing or clearing a time later starts from what you see.
    list.forEach((x, i) => { obj(x).o = i + 1; });
  }
  // Numbers run through the whole trip: Day 2 carries on from where Day 1 stopped.
  const t = T(); let n = 0;
  if(t && t.days.includes(d)) for(const x of t.days){ if(x === d) break; n += x.places.filter(p => p.type === 'activity' || p.type === 'flight').length + x.logistics.length; }
  list.forEach(e => { e.n = ++n; });
  return list;
}
function numbering(t){ const m = {}; t.days.forEach(d => planOf(d).forEach(e => { if(e.kind === 'place') m[e.p.id] = e.n; })); return m; }
function hotelDays(t, name){ return t.days.map((d, i) => d.places.some(p => p.type === 'hotel' && p.name === name) ? i + 1 : null).filter(Boolean); }
// A hotel stay is the unbroken run of nights with the same hotel. Returns [first night, check-out day]
// as day indexes (check-out can be one past the last day), or null if that day has no such hotel.
const hasHotel = (t, j, name) => !!(t.days[j] && t.days[j].places.some(p => p.type === 'hotel' && p.name === name));
function stayRun(t, name, di){
  if(!hasHotel(t, di, name)) return null;
  let a = di, b = di + 1; while(hasHotel(t, a - 1, name)) a--; while(hasHotel(t, b, name)) b++;
  return [a, b];
}
// Makes the hotel sit on exactly the nights a .. b-1, taking it off the nights of `run` outside that.
function setStay(t, name, run, a, b, base){
  if(run) for(let j = run[0]; j < run[1]; j++) if(j < a || j >= b) t.days[j].places = t.days[j].places.filter(p => !(p.type === 'hotel' && p.name === name));
  for(let j = a; j < b; j++){ const ps = t.days[j].places; if(!ps.some(p => p.type === 'hotel' && p.name === name)) ps.splice(ps.filter(p => p.type === 'flight').length, 0, Object.assign({}, base, { id:uid(), type:'hotel', name })); }
}
// The day you check out: the day after the last night (past the trip's end if need be).
function checkoutDate(t, b){ return b < t.days.length ? t.days[b].date : (okDate(t.days[t.days.length - 1].date) ? addDaysISO(t.days[t.days.length - 1].date, 1) : ''); }
// "3 nights, 3 Dec to 6 Dec" for the stay that includes day `di` (or the first stay with that hotel).
function stayText(t, name, di){
  const first = t.days.findIndex(d => d.places.some(p => p.type === 'hotel' && p.name === name));
  const run = stayRun(t, name, di != null && hasHotel(t, di, name) ? di : first); if(!run) return '';
  const n = run[1] - run[0], a = t.days[run[0]].date, c = checkoutDate(t, run[1]);
  return `${n} ${n === 1 ? 'night' : 'nights'}` + (okDate(a) && okDate(c) ? `, ${dShort(a)} to ${dShort(c)}` : '');
}
function dayList(nums){ return nums.length > 2 && nums[nums.length - 1] - nums[0] === nums.length - 1 ? `Days ${nums[0]} to ${nums[nums.length - 1]}` : (nums.length > 1 ? 'Days ' : 'Day ') + nums.join(' and '); }
const placeIcon = p => p.type === 'flight' ? 'plane' : p.type === 'hotel' ? 'bed' : p.category === 'food' ? 'bowl' : 'pin';
function findPlace(id, t = T()){ if(!t) return null; for(const d of t.days){ const i = d.places.findIndex(p => p.id === id); if(i > -1) return { d, i, p:d.places[i] }; } return null; }
const dayLabel = (d, j) => `Day ${j + 1}${okDate(d.date) ? ', ' + dShort(d.date) : ''}${d.city ? ', ' + d.city : ''}`;

/* ===== feedback ===== */
function announce(msg){ const l = document.getElementById('live'); if(!l) return; l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 30); }
function undoToast(msg, fn){ clearTimeout(toast.t); document.querySelector('.toast')?.remove(); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.innerHTML = `<span>${esc(msg)}</span> <button type="button" class="link undo" data-act="undo">Undo</button>`; document.body.appendChild(t); S.undo = fn; toast.t = setTimeout(() => { t.remove(); S.undo = null; }, 7000); }
function toast(msg){ clearTimeout(toast.t); document.querySelector('.toast')?.remove(); const t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); t.textContent = msg; document.body.appendChild(t); toast.t = setTimeout(() => t.remove(), Math.max(3600, String(msg).length * 60)); }

/* ===== screen state (not saved) ===== */
const S = {
  screen:'home', day:0, mapMode:'day', dialog:null, mapFocus:null, mapPopup:null, picking:null,
  addType:'activity', addCat:'attraction', addMode:'search', q:'', results:null, searching:false, picked:null, link:'', linkRes:null,
  addDay:null, hFrom:null, hTo:null, fName:'', fDep:'', fArr:'', addNote:'', wiki:null, sTime:'', sWhat:'',
  draft:null, editing:null, editDay:false, scrollDay:false, editTime:null, undo:null, editItem:null, expErr:null, addErr:null,
  hlCity:null, confirm:null, gate:null, lockBusy:false, bioAvail:false, bioErr:null, pastForm:{ name:'', from:'', to:'', cities:'', who:'' }, whoFilter:'', newTrip:{ name:'', from:'', to:'' }, saveFail:false,
};

/* ===== Google Places (needs the key in Settings) and free search fallbacks ===== */
const gkey = () => (library.googleApiKey || '').trim();
function trackApiCall(kind){
  const mk = isoLocal(today()).slice(0, 7);
  let u = library.usage[dev.id];
  if(!u || u.month !== mk) u = library.usage[dev.id] = { month:mk };
  u[kind] = (u[kind] || 0) + 1;
  saveSoon(); // counts go up with the next sync; they never mark the keys as changed
}
// Cost guard: once this month's count for a Google service reaches 90% of its free allowance (counted
// across every synced device), the app uses the free service for it until the month changes.
function nearCap(kind){ const u = USAGE.find(x => x[0] === kind); return !!u && usageTotal(kind) >= u[2] * 0.9; }
const googleSearchOK = () => !!gkey() && !nearCap('autocomplete') && !nearCap('placeDetails');
function usageTotal(kind){ const mk = isoLocal(today()).slice(0, 7); return Object.values(library.usage).reduce((a, u) => a + (u && u.month === mk ? (u[kind] || 0) : 0), 0); }
let googleSessionToken = null, googleMapsLoadingPromise = null;
function loadGoogleMapsScript(apiKey){
  if(window.google && window.google.maps && window.google.maps.importLibrary) return Promise.resolve();
  if(googleMapsLoadingPromise) return googleMapsLoadingPromise;
  googleMapsLoadingPromise = new Promise((resolve, reject) => {
    try{
      // Google's official bootstrap loader (verbatim), parameterised with the user's key.
      (g=>{var h,a,k,p="The Google Maps JavaScript API",c="google",l="importLibrary",q="__ib__",m=document,b=window;b=b[c]||(b[c]={});var d=b.maps||(b.maps={}),r=new Set,e=new URLSearchParams,u=()=>h||(h=new Promise(async(f,n)=>{await (a=m.createElement("script"));e.set("libraries",[...r]+"");for(k in g)e.set(k.replace(/[A-Z]/g,t=>"_"+t[0].toLowerCase()),g[k]);e.set("callback",c+".maps."+q);a.src=`https://maps.${c}apis.com/maps/api/js?`+e;d[q]=f;a.onerror=()=>h=n(Error(p+" could not load."));a.nonce=m.querySelector("script[nonce]")?.nonce||"";m.head.append(a)}));d[l]?console.warn(p+" only loads once. Ignoring:",g):d[l]=(f,...n)=>r.add(f)&&u().then(()=>d[l](f,...n))})({key: apiKey, v: "weekly", language: "en"});
      window.google.maps.importLibrary('places').then(() => resolve()).catch(reject);
    }catch(err){ reject(err); }
  });
  googleMapsLoadingPromise.catch(() => { googleMapsLoadingPromise = null; });
  return googleMapsLoadingPromise;
}
async function searchPlacesGoogle(query, cityHint){
  try{
    await loadGoogleMapsScript(gkey());
    const { AutocompleteSessionToken, AutocompleteSuggestion } = await google.maps.importLibrary('places');
    if(!googleSessionToken) googleSessionToken = new AutocompleteSessionToken();
    const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({ input: cityHint ? `${query}, ${cityHint}` : query, sessionToken: googleSessionToken });
    trackApiCall('autocomplete');
    return suggestions.map(s => { const pp = s.placePrediction; if(!pp) return null; return { label: pp.mainText ? pp.mainText.text : pp.text.text, sub: pp.secondaryText ? pp.secondaryText.text : '', googlePrediction: pp }; }).filter(Boolean);
  }catch(e){ console.error('Google suggestions failed, using free search', e); return null; }
}
// Suggestions are tuned for short type-ahead text and can miss longer names that Google Maps finds,
// because Maps uses full Text Search. It bills at the smaller Pro allowance, so it is only a fallback.
async function searchPlacesGoogleText(query, cityHint){
  try{
    await loadGoogleMapsScript(gkey());
    const { Place } = await google.maps.importLibrary('places');
    const { places } = await Place.searchByText({ textQuery: cityHint ? `${query}, ${cityHint}` : query, fields:['displayName','formattedAddress','location'], maxResultCount:8 });
    trackApiCall('textSearch');
    return (places || []).map(p => p.location ? { label: (p.displayName && p.displayName.text) || p.displayName || query, sub: p.formattedAddress || '', lat: p.location.lat(), lon: p.location.lng() } : null).filter(Boolean);
  }catch(e){ console.error('Google name search failed', e); return null; }
}
async function resolveGooglePlace(pp){
  try{
    const place = pp.toPlace();
    // Basic fields only: location and formattedAddress stay in the free Essentials tier.
    await place.fetchFields({ fields:['location','formattedAddress'] });
    trackApiCall('placeDetails'); googleSessionToken = null;
    // The place id costs nothing extra: it is part of every answer.
    return place.location ? { lat: place.location.lat(), lon: place.location.lng(), addr: place.formattedAddress || '', placeId: pp.placeId || place.id || '' } : null;
  }catch(e){ console.error('Could not confirm the Google place', e); return null; }
}
// An address line from the free search's details: street, district, postcode and city, state, country.
function photonAddr(p){
  p = p || {}; const street = [p.housenumber, p.street].filter(Boolean).join(' '); const cityLine = [p.postcode, p.city].filter(Boolean).join(' ');
  let parts = [street, p.district, cityLine, p.state && p.state !== p.city ? p.state : null, p.country].filter(Boolean);
  return parts.filter((v, i) => i === 0 || v !== parts[i - 1]).join(', ');
}
async function searchPlaces(query, cityHint){
  const q = cityHint ? `${query}, ${cityHint}` : query;
  try{
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8&lang=en`);
    if(!res.ok) return null; // the search is busy or down, which is not the same as finding nothing
    const data = await res.json();
    if(!data || !Array.isArray(data.features)) return [];
    return data.features.map(f => {
      const p = f.properties || {}; const c = f.geometry && f.geometry.coordinates; if(!c) return null;
      return { lat:c[1], lon:c[0], label:p.name || p.street || query, sub:photonAddr(p) || 'No address details' };
    }).filter(Boolean);
  }catch(e){ return null; } // offline, or no answer
}
async function geocodePlace(place, city){
  const r = await searchPlaces(place, city);
  return r && r[0] ? { lat:r[0].lat, lon:r[0].lon } : null;
}
// Free description from Wikipedia. Good for landmarks; a hotel branch rarely has an article.
async function fetchWikipediaSummary(query){
  try{
    const s = await (await fetch(`https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*&srlimit=1`)).json();
    const hit = s && s.query && s.query.search && s.query.search[0]; if(!hit) return null;
    const r = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(hit.title)}`); if(!r.ok) return null;
    const j = await r.json(); return j.type === 'disambiguation' ? null : (j.extract || null);
  }catch(e){ return null; }
}

/* ===== city locations for the world map (free lookup, cached on this device) ===== */
function cityName(c){ return String(c || '').split(/\s+to\s+|\s*→\s*|\s*->\s*|\s*\/\s*/i)[0].trim(); }
function tripCities(t){ if(t.kind === 'maponly') return t.cities.filter(Boolean); const s = []; t.days.forEach(d => { const c = cityName(d.city); if(c && !s.some(x => x.toLowerCase() === c.toLowerCase())) s.push(c); }); return s; }
const cityQueue = new Set(); let cityBusy = false;
// Where the other cities of the trips with this city are (already found), as a hint for which of several
// places of one name is meant: Wulong in Chongqing on a trip to Chengdu, Spiez in Switzerland on a trip to Zurich.
function cityContext(k){
  const ccs = new Set(); let la = 0, lo = 0, n = 0;
  const lists = realTrips().map(tripCities);
  if(S.pastForm && S.pastForm.cities) lists.push(S.pastForm.cities.split(',')); // the past trip being typed in
  lists.forEach(list => {
    const cs = list.map(c => c.trim().toLowerCase()).filter(Boolean); if(!cs.includes(k)) return;
    cs.forEach(c => { const g = c !== k && library.cityCache[c]; if(g && !g.miss){ if(g.cc) ccs.add(g.cc); la += g.lat; lo += g.lon; n++; } });
  });
  return { ccs, at:n ? [la / n, lo / n] : null };
}
async function lookupCity(name){
  // A search that never answers would hold up every city after it, so it is given up on after 10 seconds.
  const ac = new AbortController(); const timer = setTimeout(() => ac.abort(), 10000);
  try{
    const ctx = cityContext(name.toLowerCase());
    const near = ctx.at ? `&lat=${ctx.at[0].toFixed(3)}&lon=${ctx.at[1].toFixed(3)}` : '';
    const r = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(name)}&limit=10&lang=en&osm_tag=place${near}`, { signal:ac.signal });
    if(!r.ok) return null; // busy or down: try again later, don't remember a miss
    const j = await r.json(); const fs = (j && j.features) || [];
    // A place in a country the trip goes to comes first. Then a city or town beats a village or hamlet of the
    // same name (many Chinese place names repeat).
    const away = f => ctx.ccs.size && !ctx.ccs.has(String((f.properties || {}).countrycode || '').toUpperCase()) ? 10 : 0;
    const rank = f => away(f) + (({ city:0, town:1, municipality:1, borough:2, county:3, village:4, suburb:5, quarter:5, neighbourhood:6, hamlet:7 })[(f.properties || {}).osm_value] ?? 6);
    const f = fs.slice().sort((a, b) => rank(a) - rank(b))[0];
    if(!f) return { miss:true, at:Date.now(), v:2 };
    const pr = f.properties || {};
    return { lat:f.geometry.coordinates[1], lon:f.geometry.coordinates[0], country:pr.country || '', cc:(pr.countrycode || '').toUpperCase(), state:pr.state || '', name:pr.name || name, v:2 };
  }catch(e){ return null; }
  finally{ clearTimeout(timer); }
}
function cityGeo(name){
  const k = name.toLowerCase(); const c = library.cityCache[k];
  // Entries from before the lookup picked cities over villages are looked up once more.
  if(c && !c.miss){ if(c.v !== 2 && !cityQueue.has(k)){ cityQueue.add(k); pumpCities(); } return c; }
  if(c && c.miss && Date.now() - c.at < 7 * 864e5) return null;
  if(!cityQueue.has(k)){ cityQueue.add(k); pumpCities(); }
  return null;
}
async function pumpCities(){
  if(cityBusy) return; cityBusy = true; let got = false;
  while(cityQueue.size){
    const k = cityQueue.values().next().value;
    const r = await lookupCity(k);
    cityQueue.delete(k);
    if(r){ library.cityCache[k] = r; got = true; }
    await sleep(300);
  }
  cityBusy = false;
  if(!got) return;
  saveSoon();
  const pc = document.getElementById('pcheck');
  if(pc) pc.innerHTML = pastCheckHTML(S.pastForm.cities.split(',').map(s => s.trim()).filter(Boolean));
  else if(S.screen === 'home' && !S.dialog){ footCache.clear(); if(!FPP.user) FPV = null; render(); }
}
// Where a city sits: the looked-up point, or failing that the middle of the trip's pinned places there.
function cityPoint(name, t){
  const g = cityGeo(name); if(g) return g;
  if(!t || t.kind !== 'full') return null;
  const ps = []; t.days.forEach(d => { if(cityName(d.city).toLowerCase() === name.toLowerCase()) d.places.forEach(p => { if(p.lat != null) ps.push(p); }); });
  if(!ps.length) return null;
  // Until the city itself is found: the hotel if there is one, else the first place. An average of the
  // places could land between two cities, in a region you never went to.
  const p = ps.find(x => x.type === 'hotel') || ps[0];
  return { lat:p.lat, lon:p.lon, country:'' };
}

/* ===== what has been travelled so far ===== */
// Days and cities count once they have happened: past trips in full, and the trip you're on up to today.
function travelled(t){
  const td = isoLocal(today());
  if(t.kind === 'maponly'){
    const a = t.start, b = okDate(t.end) ? t.end : t.start;
    if(!okDate(a) || a > td) return { days:0, dates:[], cities:[] };
    const end = b < td ? b : td;
    const dates = []; for(let d = new Date(a + 'T12:00:00'); isoLocal(d) <= end; d.setDate(d.getDate() + 1)) dates.push(isoLocal(d));
    return { days:dates.length, dates, cities:t.cities.filter(Boolean) };
  }
  const past = isPast(t);
  const done = t.days.filter(d => okDate(d.date) ? d.date <= td : past);
  const cities = [];
  done.forEach(d => { const c = cityName(d.city); if(c && !cities.some(x => x.toLowerCase() === c.toLowerCase())) cities.push(c); });
  // A past day with no date still counts as a day away; it gets a key of its own.
  return { days:done.length, dates:done.map((d, i) => okDate(d.date) ? d.date : t.id + '#' + i), cities };
}

/* ===== footprint: one world map with every place you've been lit up =====
   WM holds the shapes: each country divided into regions people know (Chinese provinces, US states,
   Japanese prefectures, Swiss cantons, Seoul, Kuala Lumpur, England/Scotland/Wales, Italian regions,
   Vietnam's provinces as of 2025…), countries under about 30,000 km² whole, plus the country borders.
   Made by src/mkworld.py from Natural Earth's 1:10m data. Shapes are kept in longitude and latitude; app2.js
   draws them in the projection that suits the view. */
const WM = %%WORLD2%%;
let wmReady = false;
// The shapes are stored packed (see src/mkworld.py): whole numbers, 5 bits a letter, the last letter of each
// number from the second half of the alphabet. An outline is its first point, then the moves between points.
const WM_ABC = (() => { const t = new Int8Array(128).fill(-1); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'.split('').forEach((c, i) => { t[c.charCodeAt(0)] = i; }); return t; })();
function wmNums(seg){
  const out = []; let v = 0, m = 1;
  for(let i = 0; i < seg.length; i++){
    const c = WM_ABC[seg.charCodeAt(i) & 127]; if(c < 0) continue;
    if(c < 32){ v += c * m; m *= 32; } else { v += (c - 32) * m; out.push(v % 2 ? -(v + 1) / 2 : v / 2); v = 0; m = 1; }
  }
  return out;
}
// One packed shape: its outlines as [longitude, latitude] points.
function wmRings(packed){
  const q = WM.qd || 100, rings = [];
  String(packed).split(' ').forEach(seg => {
    const v = wmNums(seg); if(v.length < 4) return;
    let x = v[0], y = v[1]; const r = [[x / q, y / q]];
    for(let i = 2; i + 1 < v.length; i += 2){ x += v[i]; y += v[i + 1]; r.push([x / q, y / q]); }
    rings.push(r);
  });
  return rings;
}
function wmPrep(){
  if(wmReady) return; wmReady = true;
  WM.units = WM.units.map(([n, cc, lon, lat, w, packed]) => {
    const rings = wmRings(packed);
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; rings.forEach(r => r.forEach(([x, y]) => { if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; }));
    return { n, cc, k:cc + ':' + n, ll:[lat, lon], w, rings, bb:[x0, y0, x1, y1] };
  });
  WM.lines = wmRings(WM.borders);
  WM.lineBB = WM.lines.map(l => { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; l.forEach(([x, y]) => { if(x < x0) x0 = x; if(x > x1) x1 = x; if(y < y0) y0 = y; if(y > y1) y1 = y; }); return [x0, y0, x1, y1]; });
  WM.byKey = {}; WM.units.forEach(u => { WM.byKey[u.k] = u; });
}
// The whole-world map: Natural Earth, turned so Singapore is in the middle. `L` is the longitude already turned.
function wmProjectL(lat, L){
  const P = lat * Math.PI / 180, l = L * Math.PI / 180; const p2 = P * P, p4 = p2 * p2;
  const X = l * (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  const Y = P * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4)));
  return [WM.t[0] + WM.k * X, WM.t[1] - WM.k * Y];
}
const wmTurn = lon => ((lon + WM.rot + 540) % 360) - 180;
function wmProject(lat, lon){ return wmProjectL(lat, wmTurn(lon)); }
// Back from the world map to latitude and longitude (Newton's method for the latitude).
function wmUnproject(x, y){
  const X = (x - WM.t[0]) / WM.k, Y = (WM.t[1] - y) / WM.k; let P = Y;
  for(let i = 0; i < 12; i++){ const p2 = P * P, p4 = p2 * p2; const f = P * (1.007226 + p2 * (0.015085 + p4 * (-0.044475 + 0.028874 * p2 - 0.005916 * p4))) - Y; const df = 1.007226 + p2 * (3 * 0.015085 + p4 * (7 * -0.044475 + 9 * 0.028874 * p2 - 11 * 0.005916 * p4)); P -= f / df; }
  P = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, P)); const p2 = P * P, p4 = p2 * p2;
  const L = X / (0.8707 - 0.131979 * p2 + p4 * (-0.013791 + p4 * (0.003971 * p2 - 0.001529 * p4)));
  return [P * 180 / Math.PI, ((L * 180 / Math.PI - WM.rot + 540) % 360) - 180];
}
function inRing(x, y, ring){ let c = false; for(let i = 0, j = ring.length - 1; i < ring.length; j = i++){ const [xi, yi] = ring[i], [xj, yj] = ring[j]; if((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; } return c; }
// The region a point is in, worked out on longitude and latitude. A point just off a simplified coastline
// goes to the nearest region within `near` world-map units (one is about 9.6 km).
function unitAt(lat, lon, near = 0, only = null){
  wmPrep(); const list = only || WM.units;
  for(const u of list){ if(lon < u.bb[0] || lon > u.bb[2] || lat < u.bb[1] || lat > u.bb[3]) continue; let inside = false; u.rings.forEach(g => { if(inRing(lon, lat, g)) inside = !inside; }); if(inside) return u; }
  if(!near) return null;
  const km = near * 9.6, cos = Math.max(0.05, Math.cos(lat * Math.PI / 180)), my = km / 111.2, mx = my / cos;
  let best = null, bd = km;
  for(const u of list){
    if(lon < u.bb[0] - mx || lon > u.bb[2] + mx || lat < u.bb[1] - my || lat > u.bb[3] + my) continue;
    u.rings.forEach(g => g.forEach(p => { const dd = Math.hypot((p[0] - lon) * cos, p[1] - lat) * 111.2; if(dd < bd){ bd = dd; best = u; } }));
  }
  return best;
}
const footCache = new Map();
function cityUnit(name, pt){
  const key = name.toLowerCase() + '|' + pt.lat.toFixed(3) + ',' + pt.lon.toFixed(3);
  if(footCache.has(key)) return footCache.get(key);
  let u = unitAt(pt.lat, pt.lon) || unitAt(pt.lat, pt.lon, 8);
  // If the search says the city is in a different country, trust it and pick that country's nearest region.
  const g = library.cityCache[name.toLowerCase()];
  // (Hong Kong and Macau count as China, so their own areas stay when the search says CN.)
  if(g && g.cc && (!u || (COUNTS_AS[u.cc] || u.cc) !== (COUNTS_AS[g.cc] || g.cc))){ const own = WM.units.filter(x => x.cc === g.cc); if(own.length === 1) u = own[0]; else if(own.length) u = unitAt(pt.lat, pt.lon, 60, own) || u; }
  // The search's own region name wins over a point near a border, when the map has a region of that name in that
  // country (the simplified coastlines can put a seaside city like Yokohama in the region next door).
  const st = regionName(g && g.state);
  if(st && g.cc){ const hit = WM.units.filter(x => x.cc === g.cc && regionName(x.n) === st); if(hit.length === 1) u = hit[0]; }
  const k = u ? u.k : null; footCache.set(key, k); return k;
}
const regionName = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ (prefecture|province|state|region|metropolis|city|county|canton)$/, '').trim();
const COUNTS_AS = { HK:'CN', MO:'CN' }; // for the country count
function footprint(){
  // Older copies are left out, and a day covered by two trips (a map-only trip and a planned one) counts once.
  const lit = {}, dots = []; let trips = 0; const dates = new Set(), cityNames = new Set(), years = {};
  mapTrips().forEach(t => { const tv = travelled(t); if(tv.days){ trips++; tv.dates.forEach(d => dates.add(d)); tv.cities.forEach(c => cityNames.add(c.toLowerCase())); const yr = y => years[y] || (years[y] = { trips:0, days:new Set() }); yr(tv.dates[0].slice(0, 4)).trips++; tv.dates.forEach(d => yr(d.slice(0, 4)).days.add(d)); } });
  const days = dates.size;
  // Each country on the map (Hong Kong and Macau apart, as drawn): its trips, cities and lit regions.
  const byCountry = {};
  mapCities().forEach(c => {
    const k = cityUnit(c.name, c.pt); if(!k) return;
    dots.push({ lat:c.pt.lat, lon:c.pt.lon, k, past:c.past, name:c.name });
    const o = lit[k] || (lit[k] = { past:false, cities:[], trips:new Set() });
    o.past = o.past || c.past; if(!o.cities.includes(c.name)) o.cities.push(c.name); c.trips.forEach(t => o.trips.add(t));
    const cc = k.split(':')[0], bc = byCountry[cc] || (byCountry[cc] = { past:false, cities:[], trips:new Set(), keys:new Set() });
    bc.past = bc.past || c.past; if(!bc.cities.includes(c.name)) bc.cities.push(c.name); c.trips.forEach(t => bc.trips.add(t)); bc.keys.add(k);
  });
  const ccOf = k => { const cc = k.split(':')[0]; return COUNTS_AS[cc] || cc; };
  const past = Object.keys(lit).filter(k => lit[k].past), ahead = Object.keys(lit).filter(k => !lit[k].past);
  const countries = new Set(past.map(ccOf)), aheadCountries = new Set(ahead.map(ccOf).filter(c => !countries.has(c)));
  // Places only light up once a trip's days there have passed. Planned ones are counted separately.
  return { lit, dots, byCountry, years, regions:past.length, countries:countries.size, upRegions:ahead.length, upCountries:aheadCountries.size, days, trips, cities:cityNames.size };
}

/* ===== cities on the home map ===== */
const realTrips = () => Object.values(library.trips).filter(t => !t.olderCopy);
// The trips the Home map shows: all of them, or those picked with "Who went" and the year slider
// (trips that began in that year or before).
function mapTrips(){
  const who = WHO.some(([k]) => k === S.whoFilter) ? S.whoFilter : '', y = S.fpYear;
  return realTrips().filter(t => (!who || t.who === who) && (!y || (okDate(tripStart(t)) && +tripStart(t).slice(0, 4) <= y)));
}
// The years the trips began in, for the year slider: [first, last], or null when there's only one.
function tripYears(){
  const ys = realTrips().map(t => tripStart(t)).filter(okDate).map(d => +d.slice(0, 4));
  if(!ys.length) return null; const a = Math.min(...ys), b = Math.max(...ys, today().getFullYear());
  return a < b ? [a, b] : null;
}
function mapCities(){
  const out = new Map();
  mapTrips().forEach(t => {
    const seen = travelled(t).cities.map(c => c.toLowerCase());
    tripCities(t).forEach(name => {
      const pt = cityPoint(name, t); if(!pt) return;
      const k = name.toLowerCase(); const o = out.get(k) || { name, pt, past:false, trips:[] };
      o.past = o.past || seen.includes(k); o.trips.push(t); out.set(k, o);
    });
  });
  return [...out.values()];
}

/* ===== Google Maps links ===== */
// What a shared link can hold: coordinates (full links), or only the text Google searched for. Links shared
// from the Google Maps app usually open to maps.google.com/?q=<name and address>&ftid=..., with no coordinates.
const COUNTRY_NAMES = (() => { const s = new Set(); try{ const dn = new Intl.DisplayNames(['en'], { type:'region' }); for(let a = 65; a < 91; a++) for(let b = 65; b < 91; b++){ const c = String.fromCharCode(a, b); try{ const n = dn.of(c); if(n && n !== c) s.add(n.toLowerCase()); }catch(e){} } }catch(e){} ['china','japan','south korea','korea','taiwan','hong kong','usa','united states','uk','united kingdom'].forEach(n => s.add(n)); return s; })();
// "China, Chao Zhou Shi, Xiang Qiao Qu, 广济桥 邮政编码: 521021" → name 广济桥, town Chao Zhou Shi.
// "Ichiran Shibuya, 1-22-7 Jinnan, Shibuya City, Tokyo 150-0041, Japan" → name Ichiran Shibuya, town Tokyo.
function splitPlaceText(q){
  const clean = String(q || '').replace(/(邮政编码|郵便番号|우편번호|postal code|postcode|zip)\s*[:：]?\s*[\w-]+/gi, '').replace(/\s+/g, ' ').trim();
  let segs = clean.split(/\s*[,，]\s*/).map(s => s.trim()).filter(Boolean);
  if(segs.length > 1 && COUNTRY_NAMES.has(segs[0].toLowerCase())) segs = segs.slice(1).reverse(); // address written country first
  else if(segs.length > 1 && COUNTRY_NAMES.has(segs[segs.length - 1].toLowerCase())) segs = segs.slice(0, -1);
  const name = (segs[0] || clean).replace(/\s+\d{3}-?\d{3,4}$/, '').trim();
  const town = segs.length > 2 ? segs[segs.length - 1].replace(/\s+[\d-]{4,}$/, '').trim() : (segs[1] || '');
  return { query:clean, name, town };
}
// "Chao Zhou Shi" → "chaozhou", so it matches the "Chaozhou" a search result gives.
const townKey = s => String(s || '').toLowerCase().replace(/\b(shi|qu|xian|zhen|city|ku|shi district|district|prefecture|province)\b/g, '').replace(/[^a-zÀ-ɏ一-鿿]/g, '');
const stripTown = s => String(s || '').replace(/\s+(Shi|Qu|Xian|Zhen|City|Ku)$/i, '').trim();
// Distance in km between two {lat, lon} points.
function nearKm(a, b){ const R = Math.PI / 180, x = (b.lon - a.lon) * R * Math.cos((a.lat + b.lat) / 2 * R), y = (b.lat - a.lat) * R; return Math.hypot(x, y) * 6371; }
/* ===== Amap (高德地图) =====
   Amap, like every map made in mainland China, uses GCJ-02: positions shifted by 100 to 700 m from the
   true (WGS-84) ones that the free map, the search and the world map use. Amap positions are moved back.
   Hong Kong, Macau and Taiwan are left as they are. */
function outsideGcj(lat, lon){
  if(lon < 72.004 || lon > 137.8347 || lat < 0.8293 || lat > 55.8271) return true;
  if(lat > 22.13 && lat < 22.57 && lon > 113.82 && lon < 114.45) return true; // Hong Kong
  if(lat > 22.10 && lat < 22.22 && lon > 113.52 && lon < 113.61) return true; // Macau
  if(lat > 21.8 && lat < 25.4 && lon > 119.9 && lon < 122.1) return true;    // Taiwan
  return false;
}
function wgsToGcj(lat, lon){
  const a = 6378245.0, ee = 0.00669342162296594323, x = lon - 105.0, y = lat - 35.0;
  let dLat = -100.0 + 2.0 * x + 3.0 * y + 0.2 * y * y + 0.1 * x * y + 0.2 * Math.sqrt(Math.abs(x));
  dLat += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
  dLat += (20.0 * Math.sin(y * Math.PI) + 40.0 * Math.sin(y / 3.0 * Math.PI)) * 2.0 / 3.0;
  dLat += (160.0 * Math.sin(y / 12.0 * Math.PI) + 320 * Math.sin(y * Math.PI / 30.0)) * 2.0 / 3.0;
  let dLon = 300.0 + x + 2.0 * y + 0.1 * x * x + 0.1 * x * y + 0.1 * Math.sqrt(Math.abs(x));
  dLon += (20.0 * Math.sin(6.0 * x * Math.PI) + 20.0 * Math.sin(2.0 * x * Math.PI)) * 2.0 / 3.0;
  dLon += (20.0 * Math.sin(x * Math.PI) + 40.0 * Math.sin(x / 3.0 * Math.PI)) * 2.0 / 3.0;
  dLon += (150.0 * Math.sin(x / 12.0 * Math.PI) + 300.0 * Math.sin(x / 30.0 * Math.PI)) * 2.0 / 3.0;
  const rad = lat / 180.0 * Math.PI; let magic = Math.sin(rad); magic = 1 - ee * magic * magic; const sq = Math.sqrt(magic);
  dLat = (dLat * 180.0) / ((a * (1 - ee)) / (magic * sq) * Math.PI); dLon = (dLon * 180.0) / (a / sq * Math.cos(rad) * Math.PI);
  return [lat + dLat, lon + dLon];
}
function gcjToWgs(lat, lon){
  if(outsideGcj(lat, lon)) return [lat, lon];
  let wl = lat, wn = lon;
  for(let i = 0; i < 4; i++){ const [gl, gn] = wgsToGcj(wl, wn); wl += lat - gl; wn += lon - gn; }
  return [+wl.toFixed(6), +wn.toFixed(6)];
}
// The place name in Amap's share text, e.g. "【高德地图】广济桥 广东省潮州市湘桥区… https://surl.amap.com/…".
function amapText(raw){
  let s = String(raw || '').replace(/https?:\/\/[\x21-\x7e]+/g, ' ').replace(/【[^】]*】/g, ' ');
  s = s.replace(/^[^：:\n]*(?:高德地图|Amap)[^：:\n]*[：:]/i, ' ').replace(/(复制|打开|点击)[^\n]*$/g, ' ').trim();
  const first = (s.split(/\n+/).map(x => x.trim()).filter(Boolean)[0] || '');
  const name = /[\u4e00-\u9fff]/.test(first) ? first.split(/[\s,，]+/)[0] : splitPlaceText(first).name;
  const townM = s.match(/([\u4e00-\u9fff]{2,4})市/); // the city in an address like 广东省潮州市…
  return { name:name || '', town:townM ? townM[1] : '', query:[name, townM ? townM[1] : ''].filter(Boolean).join(' ') };
}
// A position in an Amap link: any longitude,latitude pair (or latitude,longitude, as in its p= field).
// Inside China a longitude is always the bigger number, so the order is never in doubt.
function parseAmap(t, raw){
  let u = t; try{ u = decodeURIComponent(t); }catch(e){}
  const text = amapText(raw);
  let name = text.name, pos = null;
  const param = k => { const m = u.match(new RegExp('[?&]' + k + '=([^&#]*)')); return m ? m[1].replace(/\+/g, ' ') : ''; };
  const pf = param('p').split(','); // p=POI id,lat,lon,name,address
  if(pf.length >= 3 && isFinite(pf[1]) && isFinite(pf[2])){ pos = [+pf[1], +pf[2]]; if(pf[3]) name = pf[3]; }
  if(!pos){
    const re = /(-?\d{1,3}\.\d{3,})\s*,\s*(-?\d{1,3}\.\d{3,})/g; let m;
    while(!pos && (m = re.exec(u))){ const a = +m[1], b = +m[2]; if(a >= 73 && a <= 136 && b >= 3 && b <= 54) pos = [b, a]; else if(b >= 73 && b <= 136 && a >= 3 && a <= 54) pos = [a, b]; }
  }
  name = param('name') || param('destName') || param('title') || name;
  if(pos){ const [lat, lon] = gcjToWgs(pos[0], pos[1]); return { kind:'coords', lat, lon, name:name || 'Pinned place', via:'link', map:'amap' }; }
  if(/surl\.amap\.com/i.test(t)) return { kind:'short', url:t, name, town:text.town, query:text.query, map:'amap' };
  return name ? { kind:'nameonly', name, town:text.town, query:text.query || name } : { kind:'unknown' };
}
function parseMaps(text){
  const raw = (text || '').trim(); if(!raw) return { kind:'empty' };
  const urlM = raw.match(/https?:\/\/\S+/); const t = urlM ? urlM[0] : raw;
  // Amap's short links are plain letters, so they stop at the first Chinese character (share text runs on
  // into it). Full links can carry Chinese names, so they run to the next space, less any "copy/open" tail.
  const amapShort = raw.match(/https?:\/\/surl\.amap\.com\/[\x21-\x7e]*/i);
  const amapLong = !amapShort && raw.match(/https?:\/\/([a-z0-9-]+\.)?amap\.com\/\S*/i);
  if(amapShort) return parseAmap(amapShort[0], raw);
  if(amapLong) return parseAmap(amapLong[0].replace(/(复制|打开|點擊|点击).*$/, ''), raw);
  const lines = raw.split(/\n+/).map(s => s.trim()).filter(s => s && !/^https?:\/\//.test(s));
  const num = '(-?\\d{1,3}\\.\\d+)';
  // !3d…!4d… and q=lat,lon are the place itself. @lat,lon is only where the map was centred.
  const m = t.match(new RegExp('!3d' + num + '!4d' + num))
    || t.match(new RegExp('[?&](?:q|query|ll|destination|center|daddr)=' + num + '(?:,|%2C)\\s*\\+?' + num))
    || t.match(new RegExp('/(?:search|place|dir)/' + num + '(?:,|%2C)\\+?' + num));
  const view = !m && t.match(new RegExp('@' + num + ',' + num));
  const placeM = t.match(/\/maps\/place\/([^/@?]+)/); const qM = t.match(/[?&](?:q|query)=([^&#]+)/);
  const dec = s => { try{ return decodeURIComponent(s.replace(/\+/g, ' ')); }catch(e){ return s.replace(/\+/g, ' '); } };
  const text2 = placeM ? dec(placeM[1]) : qM ? dec(qM[1]) : (lines[0] || '');
  const parts = /^-?\d/.test(text2) ? { query:'', name:'', town:'' } : splitPlaceText(text2);
  if(m) return { kind:'coords', lat:+m[1], lon:+m[2], name:parts.name || 'Pinned place', via:'link' };
  if(view) return Object.assign({ kind:'coords', lat:+view[1], lon:+view[2], via:'view' }, parts, { name:parts.name || 'Pinned place' });
  if(/maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs/.test(t)) return Object.assign({ kind:'short', url:t }, parts);
  if(/google\.[a-z.]+\/maps|maps\.google\.|google\.[a-z.]+\/\?q=/.test(t) && parts.query) return Object.assign({ kind:'nameonly' }, parts);
  if(!urlM && parts.query) return Object.assign({ kind:'nameonly' }, parts); // pasted a name or an address
  return { kind:'unknown' };
}
// Finds a place from the text in a link: Google if there is a key, otherwise the free search, trying
// a few wordings and preferring a result in the right town.
async function findFromText(p){
  const hint = addCityHint();
  if(gkey() && !nearCap('textSearch')){ const g = await searchPlacesGoogleText(p.query, ''); if(g && g.length) return g[0]; }
  const tk = townKey(p.town || hint);
  const tries = [];
  if(p.town) tries.push([`${p.name} ${stripTown(p.town)}`, '']);
  if(hint && !p.town) tries.push([p.name, hint]);
  tries.push([p.name, '']);
  if(p.query && p.query !== p.name) tries.push([p.query, '']);
  let first = null;
  for(const [q, h] of tries){
    const res = await searchPlaces(q, h);
    if(!res || !res.length) continue;
    if(!first) first = res[0];
    const inTown = tk ? res.find(r => townKey(r.sub).includes(tk)) : res[0];
    if(inTown) return inTown;
  }
  return first;
}
let linkSeq = 0;
async function resolveLink(){
  const seq = ++linkSeq; let r = parseMaps(S.link);
  if(r.kind === 'short'){
    if(!library.helperUrl){ S.linkRes = { kind:'nohelper' }; paintLink(); return; }
    S.linkRes = { kind:'loading' }; paintLink();
    try{
      const res = await fetch(library.helperUrl + (library.helperUrl.includes('?') ? '&' : '?') + 'u=' + encodeURIComponent(r.url));
      const j = await res.json(); if(seq !== linkSeq) return;
      // For Amap the reader may also send `found`: a full Amap link it found in the page the short link opens.
      let r2 = j && j.url ? parseMaps(j.url) : { kind:'unknown' };
      if(r2.kind !== 'coords' && j && j.found) r2 = parseMaps(j.found);
      const parts = j && j.q ? splitPlaceText(j.q) : r2;
      // The name: from the link if it has one, else from the reader's search text, else what was pasted with it.
      const name = [r2.name, parts.name, r.name].find(n => n && n !== 'Pinned place') || 'Pinned place';
      const geo = j && typeof j.lat === 'number' ? { kind:'coords', lat:j.lat, lon:j.lon, name, addr:j.address || '', via:'helper' } : null;
      if(r2.kind === 'coords' && r2.via === 'link') r = Object.assign(r2, { via:'helper', name });
      else if(r2.kind === 'coords') r = geo && nearKm(geo, r2) < 30 ? geo : Object.assign(r2, { name, query:parts.query || r2.query || r.query || '' });
      else if(geo) r = geo;
      else if(parts && parts.query) r = Object.assign({ kind:'nameonly' }, parts);
      else r = { kind:'helperfail', detail:r.map === 'amap' && j && /Not a Google Maps/.test(j.error || '') ? 'Your short-link reader is the older version, which only reads Google links. Copy the new script from Settings to read Amap links too' : j && j.error };
    }catch(e){ if(seq !== linkSeq) return; r = { kind:'helperfail' }; }
  }
  // Only the map's centre is known: search for the place by name and use it if it is nearby.
  if(r.kind === 'coords' && r.via === 'view' && r.query){
    S.linkRes = { kind:'loading' }; paintLink();
    const hit = await findFromText(r);
    if(seq !== linkSeq) return;
    if(hit && nearKm(hit, r) < 30) r = { kind:'coords', lat:hit.lat, lon:hit.lon, name:r.name, addr:hit.sub, found:hit.label, via:'name' };
  }
  if(r.kind === 'nameonly'){
    S.linkRes = { kind:'loading' }; paintLink();
    const hit = await findFromText(r);
    if(seq !== linkSeq) return;
    r = hit ? { kind:'coords', lat:hit.lat, lon:hit.lon, name:r.name, addr:hit.sub, found:hit.label, via:'name' } : { kind:'notfound', name:r.name };
  }

  S.linkRes = r; paintLink();
}
function linkResHTML(){
  const r = S.linkRes || { kind:'empty' };
  if(r.kind === 'empty') return `<p class="sub">In Google Maps or Amap (高德地图), tap Share, then Copy link, and paste it here. Short and full links both work.</p>`;
  if(r.kind === 'loading') return `<p class="sub">Reading the link…</p>`;
  if(r.kind === 'coords') return `<div class="result ok">${I('check')}<div><span class="num">${r.lat.toFixed(5)}, ${r.lon.toFixed(5)}</span>${r.found && r.found !== r.name ? ` <span>${esc(r.found)}</span>` : ''}<br><span>${r.via === 'helper' ? 'Found through your short-link reader.' : r.via === 'name' ? 'The link had no exact location, so the pin comes from a search. Check it on the map after adding.' : r.via === 'view' ? 'The link only shows the area of the map, so the pin is roughly there. Check it on the map after adding.' : 'The location was read straight from the link.'}</span></div></div>
    <div class="field"><label for="lname">Name</label><input id="lname" class="input" data-in="lname" value="${esc(r.name)}"></div>`;
  if(r.kind === 'nohelper') return `<div class="result warn">${I('alert')}<div><b>Short links need the short-link reader</b><span>Set it up once in Settings. For now, search by name, or add it without a location and drop a pin.</span></div></div>`;
  if(r.kind === 'helperfail') return `<div class="result warn">${I('alert')}<div><b>The short-link reader didn't answer</b><span>${r.detail ? esc(r.detail) + '. ' : ''}Check the reader in Settings, or search by name for now.</span></div></div>`;
  if(r.kind === 'notfound') return `<div class="result warn">${I('alert')}<div><b>Couldn't find “${esc(r.name)}”</b><span>Add it without a location and drop a pin on the map.</span></div></div>`;
  return `<div class="result warn">${I('alert')}<div><b>This isn't a Google Maps link</b><span>Copy the link from the Share button in Google Maps and paste it here.</span></div></div>`;
}
function paintLink(){ const el = document.getElementById('alinkres'); if(el) el.innerHTML = linkResHTML(); }

/* ===== GitHub sync ===== */
const sync = Object.assign({ token:'', repo:DATA_REPO_DEFAULT, expires:'', meta:{}, deleted:{}, settingsSha:'', settingsDirty:false, lastSync:'', status:'', error:'' }, readJSON(LS_SYNC) || {});
function saveSync(){ writeJSON(LS_SYNC, vault ? Object.assign({}, sync, { token:'' }) : sync); if(vaultKey) sealSoon(); }

/* ===== the lock: a passcode, and optionally a passkey, to open the app =====
   Optional per device, offered the first time the app opens there. With it on, the whole library (trips,
   keys, the short-link reader address) and the GitHub token are stored only encrypted (AES-GCM) with a
   random vault key. Nothing readable is left in the browser's storage, so another page on the same
   github.io address, or anyone reading the storage, gets only scrambled data.
   The vault key is stored twice, each copy locked a different way:
   - with the passcode (PBKDF2, 600,000 rounds). The passcode is never stored.
   - optionally with a passkey (Touch ID, Face ID, Windows Hello, or a phone) through the WebAuthn PRF
     extension, which hands back a secret only after the fingerprint, face or device PIN check.
     A plain passkey sign-in would only prove who you are to a server, and there is none here, so the
     check could simply be skipped. The PRF secret is what actually unlocks.
   While the app is open the vault key and the data are in memory only; "Lock now" reloads the page. */
const LS_VAULT = 'trip-tracker-vault-v1', VAULT_ROUNDS = 600000, PASS_MIN = 8;
const okBox = b => !!b && typeof b.iv === 'string' && typeof b.data === 'string';
let vault = (v => v && typeof v.salt === 'string' && okBox(v) && (!(v.v >= 2) || okBox(v.pw)) ? v : null)(readJSON(LS_VAULT));
let vaultKey = null, sealChain = Promise.resolve(), sealTimer = null, unlockFails = 0, unlockWait = 0;
function vaultOn(){ return !!vault; }
function isLocked(){ return !!vault && !vaultKey; }
function bioOn(){ return !!(vault && vault.bio && okBox(vault.bio) && vault.bio.cred); }
const toB64 = buf => { const a = new Uint8Array(buf); let s = ''; for(let i = 0; i < a.length; i += 0x8000) s += String.fromCharCode.apply(null, a.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const rand = n => crypto.getRandomValues(new Uint8Array(n));
async function keyFromPass(pass, salt, rounds){
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass.normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name:'PBKDF2', salt, iterations:rounds, hash:'SHA-256' }, base, { name:'AES-GCM', length:256 }, false, ['encrypt', 'decrypt']);
}
async function keyFromSecret(bytes){
  const base = await crypto.subtle.importKey('raw', bytes, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name:'HKDF', hash:'SHA-256', salt:new Uint8Array(32), info:new TextEncoder().encode('milo-miles vault') }, base, { name:'AES-GCM', length:256 }, false, ['encrypt', 'decrypt']);
}
const useKey = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
async function boxUp(key, bytes){ const iv = rand(12); return { iv:toB64(iv), data:toB64(await crypto.subtle.encrypt({ name:'AES-GCM', iv }, key, bytes)) }; }
async function unbox(key, b){ return new Uint8Array(await crypto.subtle.decrypt({ name:'AES-GCM', iv:fromB64(b.iv) }, key, fromB64(b.data))); }
const saveVault = () => writeJSON(LS_VAULT, vault);
// Writes the library and token into the vault, scrambled with a fresh random IV each time.
function seal(){
  sealChain = sealChain.then(async () => {
    if(!vault || !vaultKey || !library) return;
    const plain = new TextEncoder().encode(JSON.stringify({ lib:library, token:sync.token }));
    Object.assign(vault, await boxUp(vaultKey, plain)); setSaveFail(!saveVault());
  }).catch(e => console.error('Could not save the locked data', e));
  return sealChain;
}
function sealSoon(){ clearTimeout(sealTimer); sealTimer = setTimeout(seal, 50); }
// Readable copies go once everything is in the vault: this app's library and the old Trip Tracker's
// storage (its trips were brought in when Milo & Miles first opened).
function dropPlainCopies(){ try{ localStorage.removeItem(LS_KEY); localStorage.removeItem(LS_LEGACY); }catch(e){} saveSync(); }
async function newVault(passKey, salt){
  const raw = rand(32);
  vault = { v:3, salt:toB64(salt), rounds:VAULT_ROUNDS, pw:await boxUp(passKey, raw), iv:'', data:'' };
  vaultKey = await useKey(raw); raw.fill(0);
}
async function lockOn(pass){
  const salt = rand(16);
  await newVault(await keyFromPass(pass, salt, VAULT_ROUNDS), salt);
  await seal(); if(!vault.data) throw new Error('not saved'); dropPlainCopies();
}
function wrongTry(){
  // Each wrong try after the third makes the next one wait longer.
  unlockFails++; if(unlockFails >= 3) unlockWait = Date.now() + Math.min(300, 5 * 2 ** (unlockFails - 3)) * 1000;
  return Object.assign(new Error('wrong'), { wrong:true });
}
const notYet = () => { if(Date.now() < unlockWait) throw Object.assign(new Error('wait'), { wait:true }); };
// Opens what the vault holds. Earlier versions held only the keys and token, with the trips readable
// beside it; those are moved into the vault now.
async function openPayload(p){
  unlockFails = 0; unlockWait = 0; libSeenAt = new Date().toISOString();
  if(vault.v === 3){ library = migrateLibrary(p.lib); sync.token = typeof p.token === 'string' ? p.token : ''; return; }
  library = migrateLibrary(readJSON(LS_KEY));
  SHARED_KEYS.forEach(k => { library[k] = cleanShared(k, p[k]); }); sync.token = typeof p.token === 'string' ? p.token : '';
  vault.v = 3; await seal(); if(vault.data) dropPlainCopies();
}
async function rawFromPass(pass){
  notYet();
  const passKey = await keyFromPass(pass, fromB64(vault.salt), vault.rounds || VAULT_ROUNDS);
  try{ return { raw:await unbox(passKey, vault.pw), passKey }; }catch(e){ throw wrongTry(); }
}
const readPayload = async () => JSON.parse(new TextDecoder().decode(await unbox(vaultKey, vault)));
// Another tab saved (see adoptLibrary). Returns true when this tab's library changed.
async function otherTabSaved(e){
  if(e.storageArea !== localStorage) return false;
  if(e.key === LS_SYNC && e.newValue){ try{ const o = JSON.parse(e.newValue); if(o && typeof o === 'object'){ const token = sync.token; Object.assign(sync, o); if(vault || !o.token) sync.token = token; } }catch(_){} return false; }
  if(e.key === LS_VAULT){
    // Locked or unlocked differently in the other tab (lock turned on, or started again): start over.
    if(!e.newValue || !vault || !vaultKey){ if(!isLocked()) location.reload(); return false; }
    let v, p; try{ v = JSON.parse(e.newValue); p = JSON.parse(new TextDecoder().decode(await unbox(vaultKey, v))); }catch(_){ location.reload(); return false; }
    vault = v; if(p && p.lib){ adoptLibrary(p.lib); if(typeof p.token === 'string') sync.token = p.token; return true; }
    return false;
  }
  if(e.key === LS_KEY && !vault && library){
    if(!e.newValue){ location.reload(); return false; } // the other tab turned the lock on
    try{ adoptLibrary(JSON.parse(e.newValue)); return true; }catch(_){ return false; }
  }
  return false;
}
async function unlock(pass){
  notYet();
  if(!(vault.v >= 2)){
    // First version: the keys were locked straight with the passcode.
    const passKey = await keyFromPass(pass, fromB64(vault.salt), vault.rounds || VAULT_ROUNDS);
    let p; try{ p = JSON.parse(new TextDecoder().decode(await unbox(passKey, vault))); }catch(e){ throw wrongTry(); }
    await newVault(passKey, fromB64(vault.salt)); vault.v = 1; await openPayload(p); return;
  }
  const { raw } = await rawFromPass(pass);
  vaultKey = await useKey(raw); raw.fill(0);
  await openPayload(await readPayload());
}
async function changePass(cur, next){
  const { raw } = await rawFromPass(cur);
  const salt = rand(16); const pw = await boxUp(await keyFromPass(next, salt, VAULT_ROUNDS), raw); raw.fill(0);
  await sealChain; Object.assign(vault, { salt:toB64(salt), rounds:VAULT_ROUNDS, pw }); saveVault();
}

// --- passkey: fingerprint, face or device PIN (WebAuthn with the PRF extension) ---
async function bioAvailable(){
  try{
    if(!window.PublicKeyCredential || !window.isSecureContext) return false;
    if(PublicKeyCredential.getClientCapabilities){ const c = await PublicKeyCredential.getClientCapabilities(); if(c && c['extension:prf'] === false) return false; }
    return true;
  }catch(e){ return false; }
}
// Asks for the passkey check and returns its secret for this vault.
async function bioSecret(credId, psalt){
  const got = await navigator.credentials.get({ publicKey:{ challenge:rand(32), rpId:location.hostname, timeout:60000, userVerification:'required',
    allowCredentials:[{ type:'public-key', id:credId }], extensions:{ prf:{ eval:{ first:psalt } } } } });
  const r = got && got.getClientExtensionResults().prf;
  if(!r || !r.results || !r.results.first) throw Object.assign(new Error('no prf'), { noprf:true });
  return new Uint8Array(r.results.first);
}
async function bioTurnOn(pass){
  const { raw } = await rawFromPass(pass);
  const psalt = rand(32);
  const made = await navigator.credentials.create({ publicKey:{
    rp:{ name:'Milo & Miles', id:location.hostname }, user:{ id:rand(16), name:'Milo & Miles lock', displayName:'Milo & Miles lock' },
    challenge:rand(32), pubKeyCredParams:[{ type:'public-key', alg:-7 }, { type:'public-key', alg:-257 }], timeout:60000,
    // No attachment limit: the browser offers this device's Touch ID, Face ID or Windows Hello, a phone (by QR code) or a security key.
    authenticatorSelection:{ residentKey:'preferred', userVerification:'required' },
    extensions:{ prf:{ eval:{ first:psalt } } } } });
  const ext = made.getClientExtensionResults().prf;
  if(!ext || ext.enabled === false) throw Object.assign(new Error('no prf'), { noprf:true });
  const credId = new Uint8Array(made.rawId);
  // Some devices give the secret straight away; others need one more check.
  const secret = ext.results && ext.results.first ? new Uint8Array(ext.results.first) : await bioSecret(credId, psalt);
  vault.bio = Object.assign({ cred:toB64(credId), psalt:toB64(psalt) }, await boxUp(await keyFromSecret(secret), raw));
  raw.fill(0); secret.fill(0); await sealChain; saveVault();
}
async function bioUnlock(){
  let raw;
  try{ const secret = await bioSecret(fromB64(vault.bio.cred), fromB64(vault.bio.psalt)); raw = await unbox(await keyFromSecret(secret), vault.bio); secret.fill(0); }
  catch(e){ throw Object.assign(new Error('bio'), { bio:true, cancelled:e && e.name === 'NotAllowedError', noprf:e && e.noprf }); }
  vaultKey = await useKey(raw); raw.fill(0);
  await openPayload(await readPayload());
}
function bioTurnOff(){ if(vault){ delete vault.bio; saveVault(); } }
// Lock now: the latest changes are sealed (and synced, if waiting), then the page reloads so nothing readable stays in memory.
async function lockNow(){
  clearTimeout(saveTimer); clearTimeout(sealTimer); await seal();
  if(sync.token && navigator.onLine && Object.values(sync.meta).some(m => m.dirty)) await Promise.race([syncNow(), sleep(5000)]); // send unsynced edits first
  await seal(); location.reload();
}
// Forgotten passcode: this device's vault and trips are deleted. With sync, they come back from GitHub
// after reconnecting with the token; the Google key comes back from the private repo too.
function lockReset(){ try{ [LS_VAULT, LS_KEY, LS_LEGACY].forEach(k => localStorage.removeItem(k)); }catch(e){} vault = null; vaultKey = null; sync.token = ''; sync.meta = {}; sync.deleted = {}; saveSync(); delete dev.lock; saveDev(); location.reload(); }
function syncMeta(id){ return sync.meta[id] || (sync.meta[id] = { sha:'', dirty:true }); }
let syncTimer = null, syncing = false, syncAgain = false;
// Edits sync a few seconds after you stop, and never more than SYNC_MAX_WAIT after the first unsynced
// edit, so a long planning session still reaches GitHub (and your other devices) every half minute.
const SYNC_QUIET = 5000, SYNC_MAX_WAIT = 30000, SYNC_CHECK = 120000;
let syncDue = 0;
function syncSoon(ms = SYNC_QUIET){
  if(!sync.token) return;
  const now = Date.now(); if(!syncDue) syncDue = now + SYNC_MAX_WAIT;
  clearTimeout(syncTimer); syncTimer = setTimeout(syncNow, Math.max(0, Math.min(now + ms, syncDue) - now));
  if(S.syncState !== 'saving'){ S.syncState = 'pending'; paintSync(); }
}
function b64encode(str){ const bytes = new TextEncoder().encode(str); let bin = ''; for(let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(bin); }
function b64decode(b64){ const bin = atob(String(b64).replace(/\s/g, '')); const bytes = new Uint8Array(bin.length); for(let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i); return new TextDecoder().decode(bytes); }
async function gh(path, opts = {}){
  const res = await fetch('https://api.github.com/repos/' + sync.repo + path, Object.assign({ cache:'no-store' }, opts, {
    headers:Object.assign({ Authorization:'Bearer ' + sync.token, Accept:'application/vnd.github+json' }, opts.body ? { 'Content-Type':'application/json' } : {}),
  }));
  // "Not found" only means a missing file when reading one. For writes it means no access.
  if(res.status === 404 && (!opts.method || opts.method === 'GET')) return null;
  if(!res.ok){ const e = new Error('GitHub ' + res.status); e.status = res.status; try{ e.detail = (await res.json()).message; }catch(_){} throw e; }
  return res.status === 204 ? {} : res.json();
}
async function ghGet(path){ const j = await gh('/contents/' + path); return j && j.content != null ? { sha:j.sha, data:JSON.parse(b64decode(j.content)) } : null; }
async function ghPut(path, data, sha, msg){ const j = await gh('/contents/' + path, { method:'PUT', body:JSON.stringify({ message:msg, content:b64encode(JSON.stringify(data, null, 1)), sha:sha || undefined }) }); return j && j.content ? j.content.sha : ''; }
// Uploads a trip. If it was edited while uploading, it stays marked for the next sync.
async function pushTrip(id, sha, msg){ const m = syncMeta(id); const v = m.v || 0; const t = library.trips[id]; m.sha = await ghPut(`trips/${id}.json`, t, sha, msg + ' ' + (t.tripName || 'a trip')); m.dirty = (m.v || 0) !== v; }
async function ghDelete(path, sha, msg){ await gh('/contents/' + path, { method:'DELETE', body:JSON.stringify({ message:msg, sha }) }); }
// Two copies of a trip hold the same: everything a person wrote or chose (postcards, rates, currencies, who
// went, dates included), but not when it was saved or where its places were looked up. Both are tidied the
// same way first, and keys are compared in order, so only real differences count.
const TRIP_NOT_CONTENT = ['id', 'createdAt', 'updatedAt', 'olderCopy', 'geocodeCache'];
function tripContent(t){
  const c = migrateState(JSON.parse(JSON.stringify(t)));
  return JSON.stringify(c, (k, v) => v && typeof v === 'object' && !Array.isArray(v) ? Object.keys(v).sort().reduce((o, kk) => { if(!(v === c && TRIP_NOT_CONTENT.includes(kk))) o[kk] = v[kk]; return o; }, {}) : v);
}
const sameContent = (a, b) => tripContent(a) === tripContent(b);
function keepCopy(t){ const c = JSON.parse(JSON.stringify(t)); c.id = uid(); c.tripName = (t.tripName || 'Untitled trip') + ' (older copy)'; c.olderCopy = true; library.trips[c.id] = c; syncMeta(c.id).dirty = true; return c; }
async function syncSettings(){
  const r = await ghGet('settings.json'); const remote = r ? r.data : {};
  let changedLocal = false;
  // Keys changed on this device win; otherwise what another device saved is taken up here, a removed key
  // included. On this device's first sync an empty remote value doesn't wipe a key it already has.
  const synced = !!sync.settingsSha;
  if(!sync.settingsDirty && r) SHARED_KEYS.forEach(k => { if(typeof remote[k] !== 'string') return; const v = cleanShared(k, remote[k]); if((v || synced) && v !== library[k]){ library[k] = v; changedLocal = true; } });
  const usage = cleanUsage(remote.usage); if(library.usage[dev.id]) usage[dev.id] = library.usage[dev.id];
  Object.keys(usage).forEach(k => { if(k !== dev.id) library.usage[k] = usage[k]; });
  const out = Object.assign(sharedOf(library), { usage });
  if(!r || JSON.stringify(out) !== JSON.stringify(Object.assign(sharedOf(remote), { usage:remote.usage || {} }))){
    sync.settingsSha = await ghPut('settings.json', out, r && r.sha, 'Update settings');
  } else sync.settingsSha = r.sha;
  sync.settingsDirty = false;
  return changedLocal;
}
async function syncNow(){
  clearTimeout(syncTimer); syncDue = 0;
  if(!sync.token) return;
  if(syncing){ syncAgain = true; return; }
  if(!navigator.onLine){ S.syncState = 'offline'; paintSync(); return; }
  syncing = true; S.syncState = 'saving'; paintSync();
  saveNow();
  const before = JSON.stringify([library.trips, sharedOf(library)]);
  try{
    // GitHub answers "not found" for a private repo the token can't see, so check the repo itself first.
    const info = await gh('');
    if(!info) throw Object.assign(new Error('no repo'), { status:404, detail:`Can't find ${sync.repo}, or the token isn't allowed to open it. Check the repo name, and that the token's Repository access includes it.` });
    if(!info.private) throw Object.assign(new Error('public repo'), { status:451, detail:`${sync.repo} is public, so anyone could read your trips and Google key. Nothing was saved there. Make the repo private on GitHub (Settings, Danger zone, Change visibility), then sync again.` });
    if(info.permissions && info.permissions.push === false) throw Object.assign(new Error('read only'), { status:403 });
    const list = await gh('/contents/trips');
    const remote = {}; (Array.isArray(list) ? list : []).forEach(f => { const m = f && typeof f.name === 'string' && f.name.match(/^([A-Za-z0-9_-]{1,40})\.json$/); if(m) remote[m[1]] = f.sha; }); // only files named like a trip id
    await syncSettings();
    for(const [id, sha] of Object.entries(sync.deleted)){
      if(remote[id]) await ghDelete(`trips/${id}.json`, remote[id], 'Delete a trip');
      delete remote[id]; delete sync.deleted[id]; delete sync.meta[id];
    }
    const downloaded = {};
    for(const [id, sha] of Object.entries(remote)){
      const m = sync.meta[id]; const local = library.trips[id];
      if(local && m && m.sha === sha){ if(m.dirty) await pushTrip(id, sha, 'Save'); continue; }
      const got = await ghGet(`trips/${id}.json`); if(!got || !got.data || typeof got.data !== 'object' || Array.isArray(got.data)) continue;
      const data = migrateState(got.data); data.id = id;
      if(!local){ library.trips[id] = data; sync.meta[id] = { sha:got.sha, dirty:false }; downloaded[id] = data; continue; }
      if(!m || !m.dirty){ library.trips[id] = data; sync.meta[id] = { sha:got.sha, dirty:false }; continue; }
      // Edited on both devices since the last sync: the newer edit wins, the older is kept as a copy.
      if(!sameContent(local, data)){
        if(local.updatedAt >= data.updatedAt){ keepCopy(data); }
        else { keepCopy(local); library.trips[id] = data; sync.meta[id] = { sha:got.sha, dirty:false }; continue; }
      }
      await pushTrip(id, got.sha, 'Save');
    }
    for(const [id, t] of Object.entries(library.trips)){
      if(remote[id] || downloaded[id]) continue;
      const m = sync.meta[id];
      if(m && m.sha && !m.dirty){ delete library.trips[id]; delete sync.meta[id]; continue; } // deleted on another device
      // Same trip loaded from a backup on two devices before sync existed: match on name and creation time.
      const twin = Object.values(downloaded).find(d => d.createdAt === t.createdAt && d.tripName === t.tripName);
      if(twin){
        if(sameContent(twin, t)){ delete library.trips[id]; delete sync.meta[id]; if(library.activeTripId === id) library.activeTripId = twin.id; continue; }
        if(t.updatedAt < twin.updatedAt){ t.tripName = (t.tripName || 'Untitled trip') + ' (older copy)'; t.olderCopy = true; }
        else {
          // This device's copy is newer: it takes the synced trip's place, the synced one is kept as a copy.
          keepCopy(twin);
          const mine = JSON.parse(JSON.stringify(t)); mine.id = twin.id; library.trips[twin.id] = mine;
          delete library.trips[id]; delete sync.meta[id]; syncMeta(twin.id).dirty = true;
          if(library.activeTripId === id) library.activeTripId = twin.id;
          continue;
        }
      }
      syncMeta(id).sha = ''; await pushTrip(id, '', 'Add');
    }
    for(const [id, m] of Object.entries(sync.meta)){ if(m.dirty && library.trips[id]) await pushTrip(id, m.sha || '', 'Save'); }
    Object.keys(sync.meta).forEach(id => { if(!library.trips[id]) delete sync.meta[id]; });
    if(!library.trips[library.activeTripId]) library.activeTripId = Object.keys(library.trips)[0] || null;
    sync.lastSync = new Date().toISOString(); sync.status = 'ok'; sync.error = '';
    S.syncState = 'synced';
  }catch(e){
    console.error('Sync failed', e);
    if(e.status === 401){ sync.status = 'stopped'; sync.error = 'GitHub turned the token down. It may have expired.'; }
    else if(e.detail && (e.status === 404 || e.status === 451)){ sync.status = 'error'; sync.error = e.detail; }
    else if(e.status === 409 || (e.status === 404 && /empty/i.test(e.detail || ''))){ sync.status = 'error'; sync.error = `${sync.repo} has no files yet. On GitHub, open it and choose "creating a new file" or add a README, then sync again.`; }
    else if(e.status === 404){ sync.status = 'error'; sync.error = `GitHub refused to save to ${sync.repo}. Give the token Contents read and write access to that repo.`; }
    else if(e.status === 403){ sync.status = 'error'; sync.error = 'The token cannot write to ' + sync.repo + '. Give it Contents read and write access to that repo.'; }
    else if(!navigator.onLine || e instanceof TypeError){ sync.status = 'offline'; sync.error = ''; }
    else { sync.status = 'error'; sync.error = (e.detail || e.message || 'Unknown problem'); }
    S.syncState = sync.status;
  }finally{
    syncing = false; saveSync(); saveNow();
    // Only redraw when something arrived from another device, and never under someone's typing.
    const typing = document.activeElement && document.activeElement.matches(TYPING_SEL);
    const arrived = before !== JSON.stringify([library.trips, sharedOf(library)]);
    const bannerChanged = !!document.querySelector('.banner') !== !!syncBanner();
    if((arrived || bannerChanged) && !typing && !S.dialog && !drag) render();
    else paintSync();
    if(syncAgain){ syncAgain = false; syncSoon(2000); }
  }
}
function tokenDaysLeft(){ return okDate(sync.expires) ? daysUntil(sync.expires) : null; }
function syncInfo(){
  if(isLocked()) return { ic:'lock', short:'Locked', long:'Locked. Unlock to sync and use your keys', s:'locked' };
  if(!sync.token) return { ic:'cloud-off', short:'This device', long:'Saved on this device only', s:'local' };
  const st = S.syncState || sync.status;
  if(st === 'stopped') return { ic:'alert', short:'Sync stopped', long:'Sync stopped, the token was refused', s:'stopped' };
  if(st === 'error') return { ic:'alert', short:'Sync problem', long:'Sync problem, see Settings', s:'stopped' };
  if(st === 'saving') return { ic:'cloud-up', short:'Syncing', long:'Saving to GitHub', s:'saving' };
  if(st === 'offline') return { ic:'cloud-off', short:'Offline', long:'Offline, saved on this device', s:'offline' };
  const dl = tokenDaysLeft();
  if(dl != null && dl <= 14) return { ic:'alert', short:'Token expiring', long:dl < 0 ? 'Sync token has expired' : `Sync token expires in ${dl} ${dl === 1 ? 'day' : 'days'}`, s:'expiring' };
  if(st === 'pending') return { ic:'cloud-up', short:'Saved here', long:'Saved here, syncing in a few seconds', s:'saving' };
  return { ic:'cloud', short:'Synced', long:sync.lastSync ? 'Synced ' + ago(sync.lastSync) : 'Synced', s:'synced' };
}
function ago(iso){ const m = Math.round((Date.now() - new Date(iso)) / 60000); if(m < 1) return 'just now'; if(m < 60) return `${m} ${m === 1 ? 'minute' : 'minutes'} ago`; const h = Math.round(m / 60); if(h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`; return 'on ' + new Date(iso).toLocaleDateString('en-GB', { day:'numeric', month:'short' }); }
function paintSync(){ const b = document.querySelector('.syncbtn[data-act="syncbtn"]'); if(!b) return; const sy = syncInfo(); b.dataset.s = sy.s; b.setAttribute('aria-label', sy.long); b.innerHTML = `${I(sy.ic)}<span class="synctext">${esc(sy.long)}</span><span class="syncshort">${esc(sy.short)}</span>`; }

/* ===== backups ===== */
function download(name, data){
  const blob = new Blob([JSON.stringify(data, null, 2)], { type:'application/json' });
  const url = URL.createObjectURL(blob); const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const slug = s => (s || 'trip').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'trip';
function exportTrip(t){ download(slug(t.tripName) + '-backup.json', t); }
// Keys and tokens never go into a downloaded file.
function exportAll(){
  // Where the trips' cities are, so the map lights up on the device that loads the file without looking them up again.
  const cities = {}; Object.values(library.trips).forEach(t => tripCities(t).forEach(c => { const k = c.toLowerCase(); const g = library.cityCache[k]; if(g && !g.miss) cities[k] = g; }));
  download(`milo-and-miles-all-trips-${isoLocal(today())}.json`, { app:'milo-and-miles', version:2, exportedAt:new Date().toISOString(), trips:Object.values(library.trips), cityCache:cities });
}
function importBackup(text){
  let parsed; try{ parsed = JSON.parse(text); }catch(e){ toast('Could not read that file. Pick a backup downloaded from Milo & Miles or Trip Tracker.'); return; }
  let list = [];
  if(parsed && Array.isArray(parsed.trips)) list = parsed.trips;
  else if(parsed && parsed.trips && typeof parsed.trips === 'object') list = Object.values(parsed.trips);
  else if(parsed && Array.isArray(parsed.days)) list = [parsed];
  list = list.filter(x => x && typeof x === 'object' && (Array.isArray(x.days) || x.kind === 'maponly'));
  if(!list.length){ toast('This file doesn\'t look like a trip backup.'); return; }
  // City places carried in the file fill in any this device hasn't found yet (what it has already found stays).
  let cityAdds = 0;
  Object.entries(cleanCityCache(parsed.cityCache)).forEach(([k, g]) => { const have = library.cityCache[k]; if(!g.miss && (!have || have.miss)){ library.cityCache[k] = g; cityAdds++; } });
  if(cityAdds){ footCache.clear(); if(!FPP.user) FPV = null; }
  // A trip already here with the same name, dates and contents is the same trip loaded before, so it isn't added
  // twice. With the same name and dates but different contents (an older or newer version), it is added
  // alongside, marked "from backup", so nothing is lost either way and you can keep the one you want.
  const twinOf = t => Object.values(library.trips).find(o => !o.olderCopy && o.tripName === t.tripName && tripStart(o) === tripStart(t) && tripEnd(o) === tripEnd(t));
  let last = null, added = 0, skipped = 0, versions = 0, vname = '';
  list.forEach(x => {
    const t = migrateState(Object.assign(defaultTrip(), x, { id:uid() })); if(!t.tripName) t.tripName = 'Imported trip';
    const twin = twinOf(t);
    if(twin){ if(sameContent(twin, t)){ skipped++; return; } vname = t.tripName; t.tripName += ' (from backup)'; versions++; }
    library.trips[t.id] = t; syncMeta(t.id).dirty = true; last = t; added++;
  });
  if(!last){ toast((skipped === 1 ? 'That trip is already here.' : 'Those trips are already here.') + (cityAdds ? ' Their cities are now on your map.' : '')); if(cityAdds){ saveNow(); render(); } return; }
  library.activeTripId = last.id; S.day = 0; S.screen = added === 1 ? 'overview' : 'home';
  saveNow(); syncSoon(3000); render(); window.scrollTo(0, 0);
  if(versions) toast(versions === 1 ? `${vname} is already here with different contents, so the backup's version is added as “from backup”. Keep the one you want.` : `${versions} trips are already here with different contents, so the backup's versions are added as “from backup”.`);
  announce((added === 1 ? `Loaded ${last.tripName}` : `Loaded ${added} trips`) + (skipped ? `. ${skipped} already here, so skipped` : '') + (versions ? `. ${versions === 1 ? 'One differs from the trip of the same name here, so it is' : versions + ' differ from the trips of the same name here, so they are'} added as “from backup”` : ''));
}
