
/* ===== shell ===== */
function bar(){
  const t = T(); const during = t && tripDayIndex(t) > -1; const sy = syncInfo();
  const tab = (k, l, extra = '') => `<button type="button" class="tab" data-act="nav" data-to="${esc(k)}" ${S.screen === k ? 'aria-current="page"' : ''} ${k !== 'home' && !t ? 'disabled' : ''}>${l}${extra}</button>`;
  return `<header class="bar"><div class="wrap bar-in">
    <button type="button" class="wordmark" data-act="nav" data-to="home" aria-label="Milo &amp; Miles, home">${I('plane')}Milo &amp; Miles</button>
    <nav class="tabs" aria-label="Sections">${tab('home','Home')}${tab('overview','Overview')}${tab('itinerary','Itinerary', during ? ' <span class="today">Today</span>' : '')}${tab('budget','Budget')}${t && t.kind === 'full' ? tab('postcards','Postcards') : ''}</nav>
    <div class="bar-right">
      <button type="button" class="syncbtn" data-act="syncbtn" data-s="${sy.s}" aria-label="${esc(sy.long)}">${I(sy.ic)}<span class="synctext">${esc(sy.long)}</span><span class="syncshort">${esc(sy.short)}</span></button>
      <button type="button" class="syncbtn setbtn" data-act="nav" data-to="settings" aria-label="Settings" ${S.screen === 'settings' ? 'aria-current="page"' : ''}>${I('gear')}<span class="synctext">Settings</span></button>
    </div></div></header>`;
}
function syncBanner(){
  if(S.saveFail) return `<div class="banner bad"><span>This device's storage is full or blocked, so the latest changes aren't saved here. Download a backup now.</span><button type="button" class="btn" data-act="exportall">Download all trips</button></div>`;
  if(!sync.token) return '';
  const sy = syncInfo();
  if(sy.s === 'expiring') return `<div class="banner"><span>${tokenDaysLeft() < 0 ? 'Your GitHub token has expired.' : `Your GitHub token expires in ${tokenDaysLeft()} ${tokenDaysLeft() === 1 ? 'day' : 'days'}.`} Make a new one so sync keeps working.</span><button type="button" class="btn" data-act="dialog" data-d="token">Renew the token</button></div>`;
  if(sync.status === 'stopped') return `<div class="banner bad"><span>Sync stopped because GitHub turned the token down. Changes are still saved on this device.</span><button type="button" class="btn" data-act="dialog" data-d="token">Paste a new token</button></div>`;
  if(sync.status === 'error') return `<div class="banner bad"><span>Sync problem: ${esc(sync.error)}</span><button type="button" class="btn" data-act="nav" data-to="settings">Open Settings</button></div>`;
  return '';
}
// The trip's heading: name, dates, days (and spending). `extra` goes in the same panel, such as the day tabs.
function pageHead(showSpent = false, extra = ''){
  const t = T(); const tt = totals(t);
  return `<div class="headpanel"><header class="pagehead"><div><label class="visually-hidden" for="tripName">Trip name</label><input id="tripName" class="titleinput" data-in="tripname" value="${esc(t.tripName)}" placeholder="Name this trip"></div>
    <dl class="meta"><div><dt>Dates</dt><dd>${range(tripStart(t), tripEnd(t))}</dd></div><div><dt>Days</dt><dd>${t.kind === 'full' ? t.days.length : tripLen(t)}</dd></div>${showSpent ? `<div><dt>Spent</dt><dd>${fmt(t.baseCurrency, tt.all)}${tt.left ? `<span class="sub"> + ${esc(tt.left)} without a rate</span>` : ''}</dd></div>` : ''}</dl></header>${extra}</div>`;
}
const tripLabel = t => t.tripName || 'Untitled trip';
// Expenses in a currency without an exchange rate aren't in the totals: say so wherever a total shows.
const leftOutHTML = (tt, link) => tt.left ? `<p class="formerr">${I('alert','sm')}${esc(tt.left)} ${tt.left === 1 ? 'expense is' : 'expenses are'} left out until you add a rate for ${tt.missing.map(esc).join(' and ')}.${link ? ` <button type="button" class="link" data-act="nav" data-to="budget">Add it in Budget</button>` : ''}</p>` : '';
// Who the trip was with: a work trip, solo, or with family. Picked on the Overview; tap the chosen one again to clear it.
function whoPicker(sel, act, id){
  return `<div class="whorow"><span class="sub" id="${esc(id)}">Who went</span><div class="seg" role="group" aria-labelledby="${esc(id)}">${WHO.map(([k, l]) => `<button type="button" data-act="${esc(act)}" data-v="${esc(k)}" aria-pressed="${sel === k}">${I('who-' + k, 'sm')}${esc(l)}</button>`).join('')}</div></div>`;
}
const whoTag = t => t.who ? `<span class="whotag w-${esc(t.who)}">${I('who-' + t.who, 'sm')}${esc(whoLabel(t.who))}</span>` : '';

/* ===== Home ===== */
function scrHome(){
  const trips = Object.values(library.trips);
  const next = trips.filter(isUpcoming).sort((a, b) => tripStart(a).localeCompare(tripStart(b)))[0];
  const now = findTodayTrip();
  const band = now
    ? `<section class="todayband" aria-label="Today"><div class="nt"><p>Day ${now.i + 1}${now.t.days[now.i].city ? ' in ' + esc(now.t.days[now.i].city) : ''}</p><span>${esc(tripLabel(now.t))}, ${dLong(now.t.days[now.i].date)}</span></div><button type="button" class="btn btn--primary" data-act="gotoday">Open today's plan</button></section>`
    : next ? `<section class="todayband" aria-label="Next trip"><div class="nt"><p>${esc(tripLabel(next))} starts ${startsIn(daysUntil(tripStart(next)))}</p><span>${dLong(tripStart(next))}${tripCities(next).length ? '. ' + tripCities(next).map(esc).join(', ') : ''}</span></div><button type="button" class="btn btn--primary" data-act="opentrip" data-id="${esc(next.id)}">Open trip</button></section>` : '';
  // The trip you're on comes first, then newest first.
  const isLive = t => !!(now && now.t === t);
  const sorted = trips.slice().sort((a, b) => (isLive(b) - isLive(a)) || (tripStart(b) || '9999').localeCompare(tripStart(a) || '9999'));
  // Filter the list by who went. The chips only show once some trip has it set.
  const whoN = k => trips.filter(t => t.who === k && !t.olderCopy).length;
  const anyWho = WHO.some(([k]) => whoN(k));
  const wf = anyWho && WHO.some(([k]) => k === S.whoFilter) ? S.whoFilter : '';
  const whoChips = anyWho ? `<div class="seg whofilter" role="group" aria-label="Show trips">${[['', 'All', trips.filter(t => !t.olderCopy).length]].concat(WHO.map(([k, l]) => [k, l, whoN(k)])).map(([k, l, n]) => `<button type="button" data-act="whofilter" data-v="${esc(k)}" aria-pressed="${wf === k}">${k ? I('who-' + k, 'sm') : ''}${esc(l)} <span class="n">${esc(n)}</span></button>`).join('')}</div>` : '';
  const rows = sorted.filter(t => !wf || t.who === wf).map(t => {
    const st = tripStart(t), en = tripEnd(t);
    const live = now && now.t === t; const up = isUpcoming(t); const done = isPast(t);
    const status = live ? 'Travelling now' : up ? `Starts ${startsIn(daysUntil(st))}` : done ? (t.kind === 'maponly' ? 'Map-only' : `${I('check','sm')}Done`) : okDate(st) ? 'Travelling now' : 'Being planned';
    const len = tripLen(t);
    return `<tr><td><button type="button" class="row-open" data-act="opentrip" data-id="${esc(t.id)}">${esc(tripLabel(t))}</button>${whoTag(t)}</td><td class="num">${range(st, en)}${len ? `<br><span class="sub">${len} ${len === 1 ? 'day' : 'days'}</span>` : ''}</td><td>${tripCities(t).map(esc).join(', ') || '<span class="sub">No towns yet</span>'}</td><td><span class="status ${done ? 'done' : 'now'}">${status}</span></td>
      <td><button type="button" class="iconbtn" data-act="askdeltrip" data-id="${esc(t.id)}" aria-label="Delete ${esc(tripLabel(t))}">${I('trash')}</button></td></tr>`;
  }).join('');
  return `<div class="screen">${syncBanner()}${band}
    <section class="worldfig box" aria-labelledby="h-world"><h1 id="h-world">Where you've been</h1>
      ${footHTML()}
    </section>
    <section class="box" aria-labelledby="h-trips"><div class="sechead"><h2 id="h-trips">${I('plane')}Your trips</h2><div class="chips"><button type="button" class="btn" data-act="dialog" data-d="past">${I('plus','sm')}Add a past trip</button><button type="button" class="btn btn--primary" data-act="dialog" data-d="newtrip">${I('plus','sm')}New trip</button></div></div>
      ${whoChips}${trips.length ? `<div class="tablewrap"><table class="trips"><thead><tr><th scope="col">Trip</th><th scope="col">Dates</th><th scope="col">Cities</th><th scope="col">Status</th><th scope="col"><span class="visually-hidden">Delete</span></th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="sub" style="margin-top:var(--space-md)">Map-only trips just pin their cities. Open one to plan it day by day.</p>`
      : `<p class="empty">No trips yet. Start a new one, or add past trips so they show on the map. Moving from another device? Load a backup in <button type="button" class="link" data-act="nav" data-to="settings">Settings</button>.</p>`}
    </section></div>`;
}
const startsIn = n => n === 0 ? 'today' : n === 1 ? 'tomorrow' : `in ${n} days`;

/* ===== screens for a trip that has no days yet, or is map-only ===== */
function noDaysHTML(t){
  if(t.kind === 'maponly') return `<section class="box mapnote" aria-labelledby="h-mo"><h2 id="h-mo">Map-only trip</h2><p>It pins its cities on your world map. Edit them here, or plan the trip day by day.</p>
    <div class="grid2"><div class="field"><label for="mofrom">First day</label><input id="mofrom" type="date" class="input" data-in="mofrom" value="${esc(t.start)}"></div><div class="field"><label for="moto">Last day</label><input id="moto" type="date" class="input" data-in="moto" value="${esc(t.end)}"></div></div>
    <div class="field"><label for="mocities">Cities</label><input id="mocities" class="input" data-in="mocities" value="${esc(t.cities.join(', '))}" aria-describedby="moc-help"><span class="help" id="moc-help">Separate cities with commas.</span></div>
    <div><button type="button" class="btn btn--primary" data-act="planfull">Plan it day by day</button></div></section>`;
  return `<section class="box mapnote" aria-labelledby="h-nd"><h2 id="h-nd">No days yet</h2><p>Pick the first day of the trip. You can add more days after.</p>
    <div class="field" style="max-width:16rem"><label for="firstday">First day</label><input id="firstday" type="date" class="input" value="${isoLocal(today())}"></div>
    <div><button type="button" class="btn btn--primary" data-act="firstday">Add the first day</button></div></section>`;
}

/* ===== Overview ===== */
function spendSummary(t){
  const tt = totals(t); const cats = CATS.filter(c => tt.by[c.k]);
  return `<section class="summary box" aria-labelledby="h-spent">
      <div><h2 id="h-spent" class="visually-hidden">Spending</h2><p class="sub">Spent so far, in ${esc(t.baseCurrency)}</p><p class="figure">${fmt(t.baseCurrency, tt.all)}</p><p class="sub">${rateLine(t)}</p>${leftOutHTML(tt, true)}</div>
      ${cats.length ? `<dl class="bars">${barRows(t, tt, cats)}</dl>` : t.expenses.length ? '' : `<p class="sub">No expenses yet. <button type="button" class="link" data-act="nav" data-to="budget">Add them in Budget</button></p>`}
    </section>`;
}
function barRows(t, tt, cats){ return cats.map(c => `<dt><span class="cat-ic c-${CATKEY[c.k]}">${I(c.ic,'sm')}</span>${esc(c.k)}</dt><dd><span class="track"><span class="fill c-${CATKEY[c.k]}" style="width:${(tt.by[c.k] / tt.all * 100).toFixed(1)}%"></span></span></dd><dd class="v">${fmt(t.baseCurrency, tt.by[c.k])}</dd>`).join(''); }
// Overview card: how many postcards are written, the latest one, and the next one to write.
function pcCard(t){
  const dates = pcDayDates(t); if(!dates.length) return '';
  const { written, total } = pcCount(t);
  const now = isoLocal(today());
  const plainText = html => { const doc = new DOMParser().parseFromString(String(html || ''), 'text/html'); return (doc.body.textContent || '').replace(/\s+/g, ' ').trim(); };
  const dots = dates.map(d => {
    const cls = [pcHasContent(pcEntry(t, d)) && 'on', d === now && 'now'].filter(Boolean).join(' ');
    return `<span${cls ? ` class="${esc(cls)}"` : ''}></span>`;
  }).join('');
  const latest = [...dates].reverse().find(d => pcHasContent(pcEntry(t, d)));
  let latestHTML = '<p class="sub">No postcards yet.</p>';
  if(latest){
    const e = pcEntry(t, latest); const n = dates.indexOf(latest) + 1;
    const day = t.days.find(d => d.date === latest); const city = day && String(day.city || '').trim();
    const text = plainText(e.html); const hi = String(e.hi || '').trim() || (text.length > 120 ? text.slice(0, 120) + '…' : text);
    const icons = [...(e.sky || []).map(k => I('w-' + esc(k), 'sm')), e.temp ? I('t-' + esc(e.temp), 'sm') : '', e.mood ? I('m-' + esc(e.mood), 'sm') : ''].filter(Boolean).join('');
    latestHTML = `<button type="button" class="pc-latest" data-act="pcopen" data-date="${esc(latest)}" aria-label="Open postcard for Day ${esc(n)}">
        <div><p class="sub">Latest · Day ${esc(n)}${city ? ', ' + esc(city) : ''}</p><p class="pc-hi">${esc(hi)}</p></div>
        ${icons ? `<span class="pc-stamp" aria-hidden="true">${icons}</span>` : ''}
      </button>`;
  }
  const unwritten = dates.find(d => !pcHasContent(pcEntry(t, d)));
  const target = dates.includes(now) ? now : (unwritten || dates[0]);
  const label = target === now ? "Write today's postcard" : (pcHasContent(pcEntry(t, target)) ? 'Open a postcard' : 'Write a postcard');
  return `<section class="box pc-card" aria-labelledby="h-pc">
      <div class="sechead"><h2 id="h-pc">${I('postcard')}Postcards</h2><p class="sub">${esc(written)} of ${esc(total)} ${total === 1 ? 'day' : 'days'} written</p></div>
      ${written ? `<div class="pc-dots" aria-hidden="true">${dots}</div>` : ''}
      ${latestHTML}
      <div class="pc-card-acts"><button type="button" class="btn btn--primary" data-act="pcopen" data-date="${esc(target)}">${I('pen','sm')}${label}</button>${latest ? `<button type="button" class="link" data-act="nav" data-to="postcards">See all postcards</button>` : ''}</div>
    </section>`;
}
function scrOverview(){
  const t = T(); const ti = tripDayIndex(t);
  if(!t.days.length) return `<div class="screen">${syncBanner()}${pageHead(false, whoPicker(t.who, 'setwho', 'who-l'))}${t.expenses.length ? spendSummary(t) : ''}${noDaysHTML(t)}</div>`;
  const days = t.days.map((d, i) => {
    const hotels = [...new Set(d.places.filter(p => p.type === 'hotel').map(p => p.name))];
    const plan = planOf(d);
    const mk = dayMarkable(d);
    // Went / skipped mark on a row (only on a markable day): a small icon after the name, and the skipped flag.
    const ovMark = v => !mk || !v ? '' : v === 'yes' ? `<span class="ov-went yes" role="img" aria-label="Went">${I('check','sm')}</span>` : `<span class="ov-went no" role="img" aria-label="Skipped">${I('x','sm')}</span>`;
    const ovSkip = v => mk && v === 'no' ? ' skipped' : '';
    const rows = plan.map(e => {
      const grip = (what, idx, name) => `<button type="button" class="handle" data-drag="ov" data-what="${what}" data-day="${esc(i)}" data-idx="${esc(idx)}" aria-label="Move ${esc(name)}: drag, or use arrow keys (up and down within the day, left and right to another day)">${I('grip')}</button>`;
      if(e.kind === 'place'){ const p = e.p; return `<li class="ovrow${ovSkip(p.went)}" data-row="p:${esc(i)}:${esc(e.pi)}"><span class="pt">${esc(e.t || '')}</span>${grip('p', e.pi, p.name)}<span class="badge c-${p.category}">${e.n}</span><div class="ovtext"><b><span class="cat-ic c-${p.category}">${I(placeIcon(p),'sm')}</span><span class="nm">${esc(p.name)}</span>${ovMark(p.went)}</b>${p.note ? `<div class="ovnote notes">${noteHTML(p.note)}</div>` : ''}</div></li>`; }
      if(e.kind === 'step') return `<li class="ovrow${ovSkip(d.logistics[e.k].went)}" data-row="s:${esc(i)}:${esc(e.k)}"><span class="pt">${esc(e.t || '')}</span>${grip('s', e.k, e.d || 'this activity')}<span class="badge c-${esc(e.sk)}">${e.n}</span><div class="ovtext"><b><span class="cat-ic c-${esc(e.sk)}">${I(STEPIC[e.sk],'sm')}</span><span class="nm">${esc(e.d) || 'No description'}</span>${ovMark(d.logistics[e.k].went)}</b>${e.note ? `<div class="ovnote notes">${noteHTML(e.note)}</div>` : ''}</div></li>`;
      const fp = e.p; const lands = e.t && e.t === fp.arriveTime && fp.arriveTime !== fp.departTime;
      return `<li class="ovrow" data-row="f:${esc(i)}:${esc(e.pi)}"><span class="pt">${esc(e.t || '')}</span><span></span><span class="badge c-air">${e.n}</span><div class="ovtext"><b><span class="cat-ic c-air">${I('plane','sm')}</span>${esc(fp.name)}</b><span class="ovnote">${e.t ? `${lands ? 'Lands' : 'Departs'} ${esc(e.t)}` : 'Times not set'}${fp.note ? '. ' + esc(fp.note) : ''}</span></div></li>`;
    }).join('');
    return `<li class="ov-day" data-day="${esc(i)}">
      <div class="ov-when"><b>Day ${i + 1}</b><span>${dMid(d.date)}</span>${i === ti ? '<span class="now">Today</span>' : ''}</div>
      <div class="ov-body">
        <h3><button type="button" class="row-open" data-act="day" data-i="${esc(i)}">${esc(d.city) || 'Where to?'}</button></h3>
        ${hotels.length ? `<ul class="facts">${hotels.map(h => `<li><span class="cat-ic c-hotel">${I('bed','sm')}</span>${esc(h)}</li>`).join('')}</ul>` : ''}
        ${d.notes ? `<div class="ovdaynote notes">${noteHTML(d.notes)}</div>` : ''}
        ${plan.length ? `<ol class="ovplan">${rows}</ol>` : '<p class="sub">Nothing planned yet. Drop a place here from another day.</p>'}
      </div>
      <div class="ov-move"><button type="button" class="btn btn--quiet daymove" data-act="moveday" data-i="${esc(i)}" data-d="-1" aria-label="Move Day ${i + 1} earlier" ${i === 0 ? 'disabled' : ''}>${I('up','sm')}<span class="lbl">Earlier</span></button><button type="button" class="btn btn--quiet daymove" data-act="moveday" data-i="${esc(i)}" data-d="1" aria-label="Move Day ${i + 1} later" ${i === t.days.length - 1 ? 'disabled' : ''}>${I('down','sm')}<span class="lbl">Later</span></button></div>
    </li>`;
  }).join('');
  return `<div class="screen">${syncBanner()}${pageHead(false, whoPicker(t.who, 'setwho', 'who-l'))}
    <div class="ov-top">${spendSummary(t)}${pcCard(t)}</div>
    ${tripMapPanel('ov')}
    <section aria-labelledby="h-days"><div class="sechead"><h2 id="h-days">Day by day</h2><button type="button" class="btn btn--quiet" data-act="print">${I('print','sm')}Save as PDF</button></div>
      <div class="ovkey"><ul class="legend" aria-label="Key">${[['attraction','pin','Sight'],['food','bowl','Food'],['activity','flag','Activity'],['air','plane','Flight'],['hotel','bed','Hotel']].map(([c, ic, l]) => `<li><span class="keydot c-${c}"></span><span class="cat-ic c-${c}">${I(ic,'sm')}</span>${l}</li>`).join('')}</ul>
      <p class="sub">Drag a stop by its handle to move it to another day, or select the handle and use the arrow keys. Earlier and Later swap whole days; the dates stay in order.</p></div>
      <ol class="daylist">${days}</ol>
      <div style="margin-top:var(--space-lg)"><button type="button" class="btn" data-act="addday">${I('plus','sm')}Add a day</button></div></section></div>`;
}

/* ===== Itinerary ===== */
function moveSelect(id, attrs, i){ const t = T(); return `<div class="item-tools"><label for="${id}">Move to</label><select id="${id}" ${attrs}>${t.days.map((d, j) => `<option value="${esc(j)}" ${j === i ? 'selected' : ''}>${esc(dayLabel(d, j))}</option>`).join('')}</select></div>`; }
function itemHTML(p, i, pi, t = null, n = null){
  const trip = T(); const timed = t !== null;
  const flightSub = [p.departTime ? 'Departs ' + p.departTime : '', p.arriveTime ? 'arrives ' + p.arriveTime : ''].filter(Boolean).join(', ');
  const sub = p.type === 'flight' ? (flightSub ? flightSub[0].toUpperCase() + flightSub.slice(1) : 'Times not set') : p.type === 'hotel' ? stayText(trip, p.name, i) : ''; // addresses are kept for search, not shown
  const cls = p.type === 'activity' ? 'c-' + p.category : p.type === 'flight' ? 'c-air' : 'c-hotel';
  const badge = n != null ? `<span class="badge ${cls}">${n}</span>` : `<span class="badge ${cls}">${I(placeIcon(p),'sm')}</span>`;
  const editing = S.editItem === p.id;
  const marks = p.type === 'activity' && dayMarkable(trip.days[i]);
  const noPin = p.type !== 'flight' && p.lat == null;
  const move = p.type !== 'hotel' ? moveSelect('mv' + p.id, `data-in="moveto" data-id="${esc(p.id)}"`, i) : '';
  const timeField = p.type === 'activity' ? `<div class="field" style="max-width:12rem"><label for="pt${esc(p.id)}">Time (optional)</label><input id="pt${esc(p.id)}" type="time" class="input num" data-in="ptime" data-id="${esc(p.id)}" value="${esc(p.time || '')}"></div>`
    : p.type === 'flight' ? `<div class="grid2"><div class="field"><label for="fd${esc(p.id)}">Departs</label><input id="fd${esc(p.id)}" type="time" class="input num" data-in="pdep" data-id="${esc(p.id)}" value="${esc(p.departTime || '')}"></div><div class="field"><label for="fa${esc(p.id)}">Arrives</label><input id="fa${esc(p.id)}" type="time" class="input num" data-in="parr" data-id="${esc(p.id)}" value="${esc(p.arriveTime || '')}"></div></div>` : '';
  const kindField = p.type === 'activity' ? `<div class="seg" role="group" aria-label="Type"><button type="button" data-act="pcat" data-id="${esc(p.id)}" data-c="attraction" aria-pressed="${p.category === 'attraction'}">Sight</button><button type="button" data-act="pcat" data-id="${esc(p.id)}" data-c="food" aria-pressed="${p.category === 'food'}">Food</button></div>` : '';
  const stayEdit = editing && p.type === 'hotel' ? (r => r ? stayPickers(trip, r[0], r[1], ['si' + p.id, 'so' + p.id], [`data-in="stayin" data-id="${esc(p.id)}"`, `data-in="stayout" data-id="${esc(p.id)}"`]) : '')(stayRun(trip, p.name, i)) : '';
  const edit = editing ? `<div class="item-edit">${kindField}<div class="field"><label for="pn${esc(p.id)}">Name</label><input id="pn${esc(p.id)}" class="input" data-in="pname" data-id="${esc(p.id)}" value="${esc(p.name)}"></div>${timeField}${noteEditor('nt' + p.id, `data-in="pnote" data-id="${esc(p.id)}"`, p.note, p.type === 'flight' ? 'Booking details' : 'Note', p.type === 'flight' ? 'Booking reference, seats, terminal' : p.type === 'hotel' ? 'Room type, check-in time, breakfast' : 'Why you picked it, what to order')}${p.type === 'hotel' ? stayEdit : move}<div class="chips"><button type="button" class="btn" data-act="doneitem">Done</button>${p.type !== 'flight' && p.lat != null ? `<button type="button" class="btn btn--quiet" data-act="pick" data-id="${esc(p.id)}">Move the pin</button>` : ''}</div></div>` : '';
  return `<li class="item ${timed ? 'timed' : ''}${marks ? ' marks' : ''}${marks && p.went === 'no' ? ' skipped' : ''}" ${p.type === 'activity' ? `data-drag-item="p:${esc(i)}:${esc(pi)}"` : ''}>
    ${timed ? `<span class="pt">${esc(t || '')}</span>` : ''}${p.type === 'activity' ? `<button type="button" class="handle" data-drag="it" data-what="p" data-day="${esc(i)}" data-idx="${esc(pi)}" aria-label="Move ${esc(p.name)}: drag, or use arrow keys">${I('grip')}</button>` : '<span></span>'}${badge}
    <div class="item-main"><div class="item-name">${n != null ? `<span class="cat-ic ${cls}">${I(placeIcon(p),'sm')}</span>` : ''}<span class="nm">${p.lat != null ? `<button type="button" class="row-open" data-act="showpin" data-id="${esc(p.id)}" aria-label="Show ${esc(p.name)} on the map">${esc(p.name)}</button>` : esc(p.name)}</span>${marks ? wentBtns(p.went, `data-id="${esc(p.id)}"`, p.name) : ''}</div>${sub ? `<div class="item-sub">${esc(sub)}</div>` : ''}
      ${p.note && !editing ? `<div class="item-note notes">${noteHTML(p.note)}</div>` : ''}
      ${noPin ? `<div class="nomap">${I('alert','sm')}Not on the map yet. <button type="button" class="link" data-act="pick" data-id="${esc(p.id)}">Drop a pin</button></div>` : ''}${edit}</div>
    <span class="item-acts">${editing ? '' : `<button type="button" class="iconbtn" data-act="edititem" data-id="${esc(p.id)}" aria-label="Edit ${esc(p.name)}">${I('pen')}</button>`}<button type="button" class="iconbtn" data-act="delplace" data-id="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">${I('trash')}</button></span></li>`;
}
function stepHTML(e, i){
  const k = e.k; const s = T().days[i].logistics[k]; const sk = 'activity';
  const grip = `<button type="button" class="handle" data-drag="it" data-what="s" data-day="${esc(i)}" data-idx="${esc(k)}" aria-label="Move ${esc(s.desc || 'this activity')}: drag, or use arrow keys">${I('grip')}</button>`;
  if(S.editTime === k) return `<li class="item timed step editing" data-drag-item="s:${esc(i)}:${esc(k)}"><span class="pt">${esc(s.time || '')}</span>${grip}<span class="badge c-${esc(sk)}">${e.n}</span>
    <div class="item-main"><div class="item-name"><span class="cat-ic c-${esc(sk)}">${I(STEPIC[sk],'sm')}</span>${esc(s.desc) || 'New activity'}</div><div class="item-edit"><div class="field" style="max-width:12rem"><label for="tt${esc(k)}">Time</label><input id="tt${esc(k)}" type="time" class="input num" data-in="ttime" data-k="${esc(k)}" value="${esc(s.time || '')}"></div>
    <div class="field"><label for="td${esc(k)}">What happens</label><textarea id="td${esc(k)}" class="input" rows="2" data-in="tdesc" data-k="${esc(k)}" placeholder="Grab to the airport, meet the driver in the lobby">${esc(s.desc)}</textarea></div>${noteEditor('tn' + k, `data-in="tnote" data-k="${esc(k)}"`, s.note, 'Notes', 'Booking number, meeting point, what to bring')}${moveSelect(`ms${esc(i)}-${esc(k)}`, `data-in="movestep" data-k="${esc(k)}"`, i)}<div><button type="button" class="btn" data-act="donetime">Done</button></div></div></div><span class="item-acts"></span></li>`;
  const marks = dayMarkable(T().days[i]);
  return `<li class="item timed step${marks ? ' marks' : ''}${marks && s.went === 'no' ? ' skipped' : ''}" data-drag-item="s:${esc(i)}:${esc(k)}"><span class="pt">${esc(s.time || '')}</span>${grip}<span class="badge c-${esc(sk)}">${e.n}</span><div class="item-main"><div class="item-name"><span class="cat-ic c-${esc(sk)}">${I(STEPIC[sk],'sm')}</span><span class="nm">${esc(s.desc) || '<span class="sub">No description</span>'}</span>${marks ? wentBtns(s.went, `data-day="${esc(i)}" data-k="${esc(k)}"`, s.desc || 'this activity') : ''}</div>${s.note ? `<div class="item-note notes">${noteHTML(s.note)}</div>` : ''}</div>
    <span class="item-acts"><button type="button" class="iconbtn" data-act="edittime" data-k="${esc(k)}" aria-label="Edit ${esc(s.desc || 'this activity')}">${I('pen')}</button><button type="button" class="iconbtn" data-act="deltime" data-k="${esc(k)}" aria-label="Remove ${esc(s.desc || 'this activity')}">${I('trash')}</button></span></li>`;
}
// The trip map with its controls. Itinerary shows it beside the day; Overview shows it above the days.
// Either can go full screen.
function tripMapPanel(where){
  const t = T(); const nums = numbering(t); const i = S.day; const ov = where === 'ov';
  const focusPl = S.mapFocus ? findPlace(S.mapFocus) : null;
  const filter = focusPl ? t.days.indexOf(focusPl.d) : (ov || S.mapMode === 'trip') ? 'all' : i;
  const whole = filter === 'all';
  const groups = t.days.map((d, j) => { const o = d.places.filter(p => p.type !== 'flight' && p.lat != null); return o.length ? `<optgroup label="${esc(dayLabel(d, j).replace(/, \d+ \w+,/, ','))}">${o.map(p => `<option value="${esc(p.id)}" ${S.mapFocus === p.id ? 'selected' : ''}>${p.type === 'hotel' ? esc(p.name) + ' (hotel)' : nums[p.id] + '. ' + esc(p.name)}</option>`).join('')}</optgroup>` : ''; }).join('');
  const unplaced = ov ? [] : t.days[i].places.filter(p => p.lat == null && p.type !== 'flight');
  let popup = '';
  if(S.mapPopup){ const f = findPlace(S.mapPopup); if(f){ const p = f.p; const di = t.days.indexOf(f.d); popup = `<div class="popup"><div class="top"><b>${p.type === 'hotel' ? '' : (nums[p.id] || '') + '. '}${esc(p.name)}</b><button type="button" class="iconbtn" data-act="closepop" aria-label="Close details">${I('x','sm')}</button></div><span class="sub">${p.type === 'hotel' ? 'Hotel, ' + dayList((r => r ? Array.from({ length:r[1] - r[0] }, (_, k) => r[0] + k + 1) : hotelDays(t, p.name))(stayRun(t, p.name, di))) : 'Day ' + (di + 1) + (f.d.city ? ', ' + esc(f.d.city) : '') + (p.time ? ', ' + p.time : '')}</span>${ov || di !== S.day ? `<div><button type="button" class="link" data-act="day" data-i="${esc(di)}">Open Day ${di + 1}</button></div>` : ''}${p.note ? `<div class="notes">${noteHTML(p.note)}</div>` : ''}<div class="chips">${isAmap(p.gmap) ? `<a class="link" href="${esc(p.gmap)}" target="_blank" rel="noopener">Open in Amap</a>` : `<a class="link" href="${esc(gmapsHref(p))}" target="_blank" rel="noopener">Open in Google Maps</a>`}</div></div>`; } }
  const picking = S.picking ? findPlace(S.picking) : null;
  S.lastMap = { filter, focus:S.mapFocus, picking:!!picking, curDay:i };
  const full = S.mapFull;
  const top = ov
    ? `<div class="sechead"><h2 id="h-map">${I('pin')}Map</h2>${full ? `<button type="button" class="btn" data-act="mapfull">${I('x','sm')}Close</button>` : ''}</div>`
    : `<div class="maptop"><div class="seg" role="group" aria-label="Map shows"><button type="button" data-act="mapm" data-m="day" aria-pressed="${S.mapMode === 'day'}">This day</button><button type="button" data-act="mapm" data-m="trip" aria-pressed="${S.mapMode === 'trip'}">Whole trip</button></div>${full ? `<button type="button" class="btn" data-act="mapfull">${I('x','sm')}Close</button>` : ''}</div>`;
  return `<${ov ? 'section' : 'aside'} class="${ov ? 'ovmap' : 'mapcol'} box ${full ? 'mapfull' : ''}" aria-label="Map" ${full ? 'role="dialog" aria-modal="true"' : ''}>
    ${top}
    ${whole && !focusPl ? `<div class="seg" role="group" aria-label="Pins show"><button type="button" data-act="tripshow" data-v="days" aria-pressed="false">Days</button><button type="button" data-act="tripshow" data-v="places" aria-pressed="false">Every place</button></div>` : ''}
    <div class="mapbox">${picking ? `<div class="pickbar"><span>Tap the map where ${esc(picking.p.name)} is.</span><button type="button" class="btn" data-act="pickcancel">Cancel</button></div>` : ''}<div class="tmapwrap" data-map="trip"></div>${full ? '' : `<button type="button" class="iconbtn mapfullbtn" data-act="mapfull" aria-label="Show the map full screen">${I('expand')}</button>`}</div>
    ${popup || `<p class="sub maphint">${whole && !focusPl ? 'Zoomed out, each day gets one marker. Zoom in, or tap a day marker, to see every place with its number.' : 'Select a pin to see its details.'}</p>`}
    ${S.mapFocus ? `<div><button type="button" class="link" data-act="unfocus">Show the whole ${whole || ov ? 'trip' : 'day'} again</button></div>` : ''}
    ${groups && (!ov || full) ? `<div class="field"><label for="findp">Find a place on the map</label><select id="findp" class="input" data-in="findplace"><option value="">Choose a place</option>${groups}</select></div>` : ''}
    ${whole && !focusPl && (!ov || full) ? `<div class="field"><span class="label" id="lbl-dk">Open a day</span><ul class="daykey" aria-labelledby="lbl-dk">${t.days.map((d, j) => `<li><button type="button" data-act="${ov ? 'day' : 'mapday'}" data-i="${esc(j)}">Day ${j + 1}${d.city ? ', ' + esc(cityName(d.city)) : ''}</button></li>`).join('')}</ul></div>` : ''}
    ${unplaced.length ? `<div class="unplaced"><b>${unplaced.length === 1 ? 'One place is' : unplaced.length + ' places are'} not on the map yet</b>${unplaced.map(p => `<div class="r"><span>${esc(p.name)}</span><button type="button" class="btn" data-act="pick" data-id="${esc(p.id)}">Drop a pin</button></div>`).join('')}</div>` : ''}
  </${ov ? 'section' : 'aside'}>`;
}
const mapAside = () => tripMapPanel('itin');

/* ===== Home: the footprint map ===== */
// The map's shapes are built once and kept; each visit only updates which regions are lit.
let FPSVG = null, FPLIT = '';
let FPV = null; // the current view [x, y, w, h] in map units; null until first shown
let FPJ = null; // the projection drawn: null for the whole world, else one centred on the view (see fpLocal)
function footHTML(){
  const fp = footprint(); S.fp = fp; wmPrep();
  if(S.hlRegion && !fp.lit[S.hlRegion]) S.hlRegion = null;
  const yrs = tripYears(); if(S.fpYear && (!yrs || S.fpYear < yrs[0] || S.fpYear >= yrs[1])) S.fpYear = null;
  return `<div class="fp-card" id="fpcard">${fpStatsHTML(fp)}</div>
    <div class="fp-stage ${S.fpFull ? 'fpfull' : ''}" ${S.fpFull ? 'role="dialog" aria-modal="true" aria-labelledby="fpfull-h"' : ''}>
    ${S.fpFull ? `<div class="fp-fullbar"><h2 id="fpfull-h">Where you've been</h2><button type="button" class="btn" data-act="fpfull">${I('x','sm')}Close</button></div>` : ''}
    <div class="fp-map" id="fpmap" role="group" aria-label="World map with the places you've been lit up. Pinch, double-tap or use the buttons to zoom.">
      <div class="fp-svgslot"></div><div id="fplabs" aria-hidden="true"></div><div id="fpbubs"></div>
      <div class="fp-tools" role="group" aria-label="Map view">
        ${S.fpFull ? '' : `<button type="button" class="iconbtn" data-act="fpfull" aria-label="Show the map full screen" title="Full screen">${I('expand')}</button>`}
        <button type="button" class="iconbtn" data-act="fpzoom" data-d="1" aria-label="Zoom in" title="Zoom in">${I('plus')}</button>
        <button type="button" class="iconbtn" data-act="fpzoom" data-d="-1" aria-label="Zoom out" title="Zoom out">${I('minus')}</button>
        <button type="button" class="iconbtn" data-act="fpfit" aria-label="Fit my places" title="Fit my places">${I('fit')}</button>
        <button type="button" class="iconbtn" data-act="fpworld" aria-label="Whole world" title="Whole world">${I('globe')}</button>
      </div>
      <button type="button" class="fp-keybtn" data-act="fpkey" aria-controls="fpkey" aria-expanded="${S.fpKey ? 'true' : 'false'}">Key</button>
      ${fpFilterHTML()}${fpPanelHTML(fp)}
    </div>
    ${yrs ? `<div class="fp-time"><label for="fpyear">Trips up to</label><input type="range" id="fpyear" min="${esc(yrs[0])}" max="${esc(yrs[1])}" step="1" value="${esc(S.fpYear || yrs[1])}" aria-valuetext="${esc(S.fpYear ? 'Up to ' + S.fpYear : 'All years')}"><output for="fpyear" id="fpyearout">${esc(S.fpYear || 'All years')}</output></div>` : ''}
    ${S.fpUsed ? '' : '<p class="sub fp-hint">Tap a place to see your trips there.</p>'}
    </div>`;
}
// When the map shows only some trips ("Who went", or the year slider): says which, and clears it.
function fpFilterHTML(){
  const who = WHO.find(([k]) => k === S.whoFilter);
  const filt = [who ? who[1] : '', S.fpYear ? `trips up to ${S.fpYear}` : ''].filter(Boolean).join(' · ');
  return filt ? `<button type="button" class="fp-filter" data-act="fpclear" aria-label="Showing ${esc(filt)}. Show all trips">${esc(filt)}${I('x','sm')}</button>` : '';
}
// The numbers above the map. Each opens its list on the map (Trips goes to the list of trips).
function fpStatsHTML(fp){
  const pct = Math.max(fp.countries ? 1.5 : 0, fp.countries / 195 * 100).toFixed(1);
  const upLine = n => n ? `<span class="fp-up">${esc(n)} coming up</span>` : '';
  const stat = (v, main, label, wide, num, extra, aria) => `<button type="button" class="fp-stat ${main ? 'main' : ''}" data-act="fplist" data-v="${v}" aria-pressed="${S.fpList === v}" aria-label="${esc(aria)}"><span class="sub">${label}<span class="wide">${wide}</span></span><span class="fp-num"><b>${esc(num)}</b>${v === 'countries' ? '<span>/ 195</span>' : ''}</span>${extra}</button>`;
  return stat('countries', true, 'Countries', ' lit up', fp.countries, `<span class="fp-bar" aria-hidden="true"><span style="width:${esc(pct)}%"></span></span>${upLine(fp.upCountries)}`, `${fp.countries} of 195 countries. Show the list`)
    + stat('regions', true, 'Regions', ' lit up', fp.regions, upLine(fp.upRegions), `${fp.regions} regions. Show the list`)
    + stat('cities', false, 'Cities', '', fp.cities, '', `${fp.cities} cities. Show the list`)
    + stat('years', false, 'Days', ' on the road', fp.days, '', `${fp.days} days on the road. Show them by year`)
    + stat('trips', false, 'Trips', '', fp.trips, '', `${fp.trips} trips. Go to the list of trips`);
}
const fpYearsOf = trips => { const ys = [...trips].map(t => tripStart(t)).filter(okDate).map(d => d.slice(0, 4)).sort(); return ys.length ? (ys[0] === ys.at(-1) ? ys[0] : `first ${ys[0]}, last ${ys.at(-1)}`) : ''; };
const fpPlural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const fpCountryName = cc => (WM.countries[cc] || [cc])[0];
// The card on the map: a region you tapped, or the list behind one of the numbers.
function fpPanelHTML(fp){
  const close = `<button type="button" class="iconbtn fp-close" data-act="fppanelx" aria-label="Close">${I('x','sm')}</button>`;
  const whoIcon = t => { const w = WHO.find(([k]) => k === t.who); return w ? `<span class="fp-who" title="${esc(w[1])}">${I('who-' + w[0], 'sm')}</span>` : ''; };
  const tripRow = t => `<li><button type="button" class="fp-row" data-act="opentrip" data-id="${esc(t.id)}"><span class="fp-rowt">${esc(tripLabel(t))}</span><span class="sub">${range(tripStart(t), tripEnd(t))}</span>${whoIcon(t)}</button></li>`;
  const sel = S.hlRegion && fp.lit[S.hlRegion], su = sel && WM.byKey[S.hlRegion];
  if(sel && su){
    const trips = [...sel.trips].sort((a, b) => String(tripStart(b)).localeCompare(String(tripStart(a))));
    const cn = fpCountryName(su.cc), title = su.n + (su.n !== cn ? ', ' + cn : '');
    const cities = sel.cities.filter(c => c.toLowerCase() !== su.n.toLowerCase());
    const p = FPV && fpProject(su.ll[0], su.ll[1]), side = p && (p[0] - FPV[0]) / FPV[2] < 0.45 ? ' r' : '';
    return `<section class="fp-panel two${side}" aria-label="${esc(title)}">${close}<button type="button" class="iconbtn fp-zoomto" data-act="fpzoomto" data-k="${esc(S.hlRegion)}" aria-label="Zoom here" title="Zoom here">${I('fit','sm')}</button><h3>${esc(title)}</h3>
      <p class="sub">${esc(fpPlural(trips.length, 'trip', 'trips'))}${fpYearsOf(trips) ? ' · ' + esc(fpYearsOf(trips)) : ''}${cities.length ? ' · ' + esc(cities.join(', ')) : ''}${sel.past ? '' : ' · coming up'}</p>
      <ul class="fp-rows">${trips.map(tripRow).join('')}</ul></section>`;
  }
  const L = S.fpList; if(!L || L === 'trips') return '';
  let head = '', rows = '';
  if(L === 'countries'){
    const list = Object.entries(fp.byCountry).sort((a, b) => b[1].trips.size - a[1].trips.size || fpCountryName(a[0]).localeCompare(fpCountryName(b[0])));
    head = `${fpPlural(list.length, 'country', 'countries')} on the map`;
    rows = list.map(([cc, o]) => `<li><button type="button" class="fp-row" data-act="fpcountry" data-cc="${esc(cc)}"><span class="fp-rowt">${esc(fpCountryName(cc))}</span><span class="sub">${esc(fpPlural(o.trips.size, 'trip', 'trips'))} · ${esc(fpPlural(o.cities.length, 'city', 'cities'))}${o.past ? '' : ' · coming up'}</span></button></li>`).join('');
  } else if(L === 'regions'){
    const list = Object.entries(fp.lit).map(([k, o]) => [k, o, WM.byKey[k]]).filter(x => x[2]).sort((a, b) => fpCountryName(a[2].cc).localeCompare(fpCountryName(b[2].cc)) || a[2].n.localeCompare(b[2].n));
    head = fpPlural(list.length, 'region', 'regions');
    rows = list.map(([k, o, u]) => `<li><button type="button" class="fp-row" data-act="fpgo" data-k="${esc(k)}"><span class="fp-rowt">${esc(u.n)}</span><span class="sub">${esc(fpCountryName(u.cc))} · ${esc(fpPlural(o.trips.size, 'trip', 'trips'))}${o.past ? '' : ' · coming up'}</span></button></li>`).join('');
  } else if(L === 'cities'){
    const list = fp.dots.slice().sort((a, b) => a.name.localeCompare(b.name));
    head = fpPlural(list.length, 'city', 'cities');
    rows = list.map(d => { const u = WM.byKey[d.k]; return `<li><button type="button" class="fp-row" data-act="fpgo" data-k="${esc(d.k)}"><span class="fp-rowt">${esc(d.name)}</span><span class="sub">${esc(u ? (u.n !== fpCountryName(u.cc) ? u.n + ', ' : '') + fpCountryName(u.cc) : '')}${d.past ? '' : ' · coming up'}</span></button></li>`; }).join('');
  } else if(L === 'years'){
    const list = Object.entries(fp.years).sort((a, b) => b[0].localeCompare(a[0]));
    head = 'Days on the road, by year';
    rows = list.map(([y, o]) => `<li><div class="fp-row"><span class="fp-rowt">${esc(y)}</span><span class="sub">${esc(fpPlural(o.days.size, 'day', 'days'))} · ${esc(fpPlural(o.trips, 'trip', 'trips'))}</span></div></li>`).join('');
  }
  return `<section class="fp-panel" aria-label="${esc(head)}">${close}<h3>${esc(head)}</h3>${rows ? `<ul class="fp-rows">${rows}</ul>` : '<p class="sub">Nothing here yet.</p>'}</section>`;
}
// After the year slider moves: new numbers, lit regions and labels, without drawing the page again (so the
// slider keeps the finger).
function fpRefresh(){
  const fp = footprint(); S.fp = fp;
  const card = document.getElementById('fpcard'); if(card) card.innerHTML = fpStatsHTML(fp);
  const map = document.getElementById('fpmap'); const old = map && map.querySelector('.fp-panel');
  if(map){
    const h = fpPanelHTML(fp); if(old) old.outerHTML = h || ''; else if(h) map.insertAdjacentHTML('beforeend', h);
    const f = map.querySelector('.fp-filter'), fh = fpFilterHTML(); if(f) f.outerHTML = fh; else if(fh) map.querySelector('.fp-tools').insertAdjacentHTML('afterend', fh);
  }
  if(FPSVG){ fpMark(); paintFoot(); }
}
function mountFoot(){
  const slot = document.querySelector('#fpmap .fp-svgslot'); if(!slot) return;
  wmPrep();
  if(!FPSVG){
    FPSVG = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); FPSVG.setAttribute('id', 'fpsvg'); FPSVG.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    fpDraw();
  }
  slot.appendChild(FPSVG);
  fpMark();
  if(!FPV) fitFoot(); else paintFoot();
}
// Lit regions and city dots, put back whenever they or the projection change.
function fpMark(){
  const fp = S.fp;
  const sig = JSON.stringify(Object.entries(fp.lit).map(([k, v]) => [k, v.past]).concat([S.hlRegion, FPJ && FPJ.id], fp.dots.map(d => [d.lat, d.lon, d.past])));
  if(sig === FPLIT) return; FPLIT = sig;
  FPSVG.querySelectorAll('.fp-u.v, .fp-u.u, .fp-u.hl, .fp-u.c').forEach(p => p.classList.remove('v', 'u', 'hl', 'c'));
  // Every region of a country you've been to is tinted lightly, so the countries counted above show as whole
  // countries; the regions you've been to are lit strongly on top.
  const seen = new Set(Object.keys(fp.byCountry).filter(cc => fp.byCountry[cc].past));
  if(seen.size) FPSVG.querySelectorAll('.fp-u').forEach(p => { if(seen.has(p.dataset.k.split(':')[0])) p.classList.add('c'); });
  Object.entries(fp.lit).forEach(([k, v]) => { const p = FPSVG.querySelector(`.fp-u[data-k="${CSS.escape(k)}"]`); if(p){ p.classList.add(v.past ? 'v' : 'u'); if(k === S.hlRegion) p.classList.add('hl'); p.parentNode.appendChild(p); } });
  // A dot on each city, so a small place (Seoul, Hong Kong) shows at any zoom. A dot is a round line end
  // drawn at a fixed size on screen; the halo underneath keeps it clear of the region's colour. Over each dot
  // lies a wider see-through one, so a finger finds it.
  const dots = fp.dots.map(d => ({ d, p:fpProject(d.lat, d.lon) })).filter(x => x.p).sort((a, b) => a.d.past - b.d.past);
  const at = ({ p }) => esc(`M${p[0].toFixed(2)} ${p[1].toFixed(2)}h.01`);
  FPSVG.querySelector('.fp-dots').innerHTML = dots.length ? `<path class="fp-halo" d="${dots.map(at).join('')}"/>${dots.map(x => `<path class="fp-dot ${x.d.past ? 'v' : 'u'}" d="${at(x)}"/>`).join('')}${dots.map(x => `<path class="fp-hit" d="${at(x)}" data-act="fpu" data-k="${esc(x.d.k)}"><title>${esc(x.d.name)}</title></path>`).join('')}` : '';
}

/* The map's projections. The whole world is drawn in WM's Natural Earth projection, turned so Singapore is in
   the middle. Far from the middle that slants shapes (Switzerland by about 20°, New York by 35°), so once you
   zoom in, the map is drawn again in a Lambert azimuthal equal-area projection centred on the view: true
   shapes and true areas around wherever you look. The view keeps its middle and its scale when the projection
   changes, so only the slant goes. Regions are found on longitude and latitude, whatever is drawn. */
const FP_LOCAL = 1100, FP_WORLD = 1400; // view widths (map units) to switch at, apart so it doesn't flicker
function fpScaleAt(lat, lon){ // the world map's map units per radian at a place, averaged over the two directions
  // On the turned longitude, so the step never wraps across the map's cut (at 76.2° W).
  const e = 0.01, L = wmTurn(lon), [x, y] = wmProjectL(lat, L), [xe] = wmProjectL(lat, L + e), [, yn] = wmProjectL(lat + e, L);
  const r = e * Math.PI / 180; return Math.sqrt(Math.abs(xe - x) / (r * Math.max(0.05, Math.cos(lat * Math.PI / 180))) * Math.abs(y - yn) / r);
}
function fpLocal(lat, lon){
  const [x0, y0] = wmProject(lat, lon), P = lat * Math.PI / 180;
  return { id:lat.toFixed(3) + ',' + lon.toFixed(3), lat, lon, l0:lon * Math.PI / 180, sin0:Math.sin(P), cos0:Math.cos(P), s:fpScaleAt(lat, lon), x0, y0 };
}
function fpProjectWith(j, lat, lon){
  if(!j) return wmProject(lat, lon);
  const P = lat * Math.PI / 180, dl = lon * Math.PI / 180 - j.l0, cp = Math.cos(P), sp = Math.sin(P), cd = Math.cos(dl);
  const cc = j.sin0 * sp + j.cos0 * cp * cd; if(cc < -0.9) return null; // the far side of the globe: not drawn
  const k = Math.sqrt(2 / (1 + cc));
  return [j.x0 + j.s * k * cp * Math.sin(dl), j.y0 - j.s * k * (j.cos0 * sp - j.sin0 * cp * cd)];
}
const fpProject = (lat, lon) => fpProjectWith(FPJ, lat, lon);
function fpUnproject(j, x, y){
  if(!j) return wmUnproject(x, y);
  const X = (x - j.x0) / j.s, Y = (j.y0 - y) / j.s, r = Math.hypot(X, Y); if(r < 1e-9) return [j.lat, j.lon];
  const c = 2 * Math.asin(Math.min(1, r / 2)), sc = Math.sin(c), cc = Math.cos(c);
  const lat = Math.asin(Math.max(-1, Math.min(1, cc * j.sin0 + Y * sc * j.cos0 / r)));
  const lon = j.l0 + Math.atan2(X * sc, r * j.cos0 * cc - Y * j.sin0 * sc);
  return [lat * 180 / Math.PI, ((lon * 180 / Math.PI + 540) % 360) - 180];
}
// The world map is cut along the meridian opposite Singapore (through the Americas). An outline that crosses it
// is split there, and each side closed along the map's edge.
function fpSeamClip(ring){
  const n = ring.length, T = ring.map(([lo, la]) => [wmTurn(lo), la]);
  const cut = []; for(let i = 0; i < n; i++){ const j = (i + 1) % n; if(Math.abs(T[j][0] - T[i][0]) > 180) cut.push(i); }
  if(!cut.length) return [T];
  const pieces = []; let cur = null;
  for(let s = 0; s < n; s++){
    const i = (cut[0] + 1 + s) % n, j = (i + 1) % n;
    if(!cur){ cur = { pts:[] }; }
    cur.pts.push(T[i]);
    if(Math.abs(T[j][0] - T[i][0]) > 180){
      const side = T[i][0] > 0 ? 180 : -180, Lj = T[j][0] + (side > 0 ? 360 : -360);
      const t = (side - T[i][0]) / (Lj - T[i][0]), lat = T[i][1] + t * (T[j][1] - T[i][1]);
      cur.pts.push([side, lat]); cur.side = side; cur.endLat = lat;
      pieces.push(cur); cur = { pts:[[-side, lat]], startLat:lat };
    }
  }
  // The open piece left at the end is the start of the first one (the walk began just after a crossing).
  if(cur && pieces.length){ const first = pieces[0]; first.pts = cur.pts.concat(first.pts); first.startLat = cur.startLat; }
  const out = [];
  [180, -180].forEach(side => {
    const ps = pieces.filter(p => p.side === side); if(!ps.length) return;
    const ev = []; ps.forEach(p => { ev.push({ lat:p.startLat, p, start:true }); ev.push({ lat:p.endLat, p, start:false }); });
    ev.sort((a, b) => a.lat - b.lat);
    const next = new Map(); let ok = true;
    for(let i = 0; i + 1 < ev.length; i += 2){ const a = ev[i], b = ev[i + 1]; if(a.start === b.start){ ok = false; break; } const end = a.start ? b : a, st = a.start ? a : b; next.set(end.p, st.p); }
    if(!ok){ ps.forEach(p => out.push(p.pts)); return; }
    const seen = new Set();
    ps.forEach(p0 => {
      if(seen.has(p0)) return; const r = []; let p = p0;
      while(p && !seen.has(p)){
        seen.add(p); r.push(...p.pts); const q = next.get(p); if(!q) break;
        const a = p.endLat, b = q.startLat, steps = Math.ceil(Math.abs(b - a) / 2); // along the edge, which is curved
        for(let i = 1; i < steps; i++) r.push([side, a + (b - a) * i / steps]);
        p = q;
      }
      out.push(r);
    });
  });
  return out;
}
// Path text for the shapes in the current projection, in tenths of a map unit. Zoomed in, only what is near the
// view is drawn.
function fpDraw(){
  const j = FPJ, keep = j && FPV ? [FPV[0] - FPV[2], FPV[1] - FPV[3], FPV[0] + FPV[2] * 2, FPV[1] + FPV[3] * 2] : null;
  const pathOf = (pts, close) => { let d = '', px = 0, py = 0; pts.forEach((p, i) => { const x = Math.round(p[0] * 10), y = Math.round(p[1] * 10); d += i ? (x - px) + ' ' + (y - py) + ' ' : 'M' + x + ' ' + y + 'l'; px = x; py = y; }); return d.replace(/ -/g, '-').trim() + (close ? 'z' : ''); };
  const near = pts => !keep || pts.some(p => p[0] > keep[0] && p[0] < keep[2] && p[1] > keep[1] && p[1] < keep[3]);
  const projRing = r => { const out = []; for(const [lo, la] of r){ const p = fpProjectWith(j, la, lo); if(!p) return null; out.push(p); } return out; };
  // Before projecting: leave out what is far from the view, judged on longitude and latitude (a box of
  // `R` degrees around the middle, wider in longitude towards the poles).
  let far = () => false;
  if(j && keep){
    const R = Math.hypot(keep[2] - keep[0], keep[3] - keep[1]) / 2 / j.s * 180 / Math.PI;
    if(R < 60 && Math.abs(j.lat) + R < 80){
      const rl = R / Math.cos((Math.abs(j.lat) + R) * Math.PI / 180);
      far = bb => j.lat < bb[1] - R || j.lat > bb[3] + R || (() => { const d = x => Math.abs(((x - j.lon + 540) % 360) - 180); return j.lon < bb[0] || j.lon > bb[2] ? Math.min(d(bb[0]), d(bb[2])) > rl : false; })();
    }
  }
  let units, borders;
  if(!j && WM.worldSvg){ ({ units, borders } = WM.worldSvg); }
  else {
    units = WM.units.map(u => {
      const rings = j ? (far(u.bb) ? [] : u.rings.map(projRing).filter(r => r && near(r))) : u.rings.flatMap(fpSeamClip).map(r => r.map(([L, la]) => wmProjectL(la, L)));
      return rings.length ? `<path class="fp-u" d="${rings.map(r => pathOf(r, true)).join('')}" data-act="fpu" data-k="${esc(u.k)}"/>` : '';
    }).join('');
    const lines = [];
    WM.lines.forEach((l, li) => {
      if(j && far(WM.lineBB[li])) return;
      let run = [];
      const flush = () => { if(run.length > 1) lines.push(run); run = []; };
      l.forEach(([lo, la], i) => {
        if(j){ const p = fpProjectWith(j, la, lo); if(!p){ flush(); return; } run.push(p); }
        else { const L = wmTurn(lo); if(i && Math.abs(L - wmTurn(l[i - 1][0])) > 180) flush(); run.push(wmProjectL(la, L)); }
      });
      flush();
    });
    borders = lines.filter(near).map(r => pathOf(r, false)).join('');
    if(!j) WM.worldSvg = { units, borders };
  }
  FPSVG.innerHTML = `<rect class="fp-sea" x="-4000" y="-4000" width="12000" height="10000"/><g transform="scale(.1)"><g>${units}</g><path class="fp-b" d="${borders}"/></g><g class="fp-dots"></g>`;
  FPJ_DRAWN = { j, keep }; FPLIT = '';
}
let FPJ_DRAWN = null;
// Switches the projection, keeping the view's middle where it is on the ground and its scale.
function fpUse(j){
  const v = FPV; if(!v || !FPSVG) { FPJ = j; return; }
  const [lat, lon] = fpUnproject(FPJ, v[0] + v[2] / 2, v[1] + v[3] / 2);
  const ratio = (j ? j.s : fpScaleAt(lat, lon)) / (FPJ ? FPJ.s : fpScaleAt(lat, lon));
  const c = fpProjectWith(j, lat, lon) || [j ? j.x0 : 2000, j ? j.y0 : 940];
  FPJ = j; const w = v[2] * ratio, h = v[3] * ratio;
  FPV = [c[0] - w / 2, c[1] - h / 2, w, h];
  fpDraw(); if(S.fp) fpMark(); paintFoot();
}
// After a pan or zoom has stopped: the right projection for the view, centred on it.
let fpSettleT = 0;
function fpSettleSoon(){ clearTimeout(fpSettleT); fpSettleT = setTimeout(fpSettle, 160); }
function fpSettle(){
  if(!FPV || !FPSVG || !document.getElementById('fpmap')) return;
  if(FPP.pts.size){ fpSettleSoon(); return; } // a finger is still down
  const v = FPV;
  if(v[2] > FP_WORLD){ if(FPJ) fpUse(null); return; }
  const cx = v[0] + v[2] / 2, cy = v[1] + v[3] / 2, [lat, lon] = fpUnproject(FPJ, cx, cy);
  // The middle of the view off the world map's rounded edge is no place on the ground: stay on the world map.
  if(!FPJ){ const b = wmProject(lat, lon); if(Math.hypot(b[0] - cx, b[1] - cy) > 1) return; }
  if(v[2] < FP_LOCAL || FPJ){
    // Centred again once the view has moved a tenth of its width from the projection's middle, or out of what is drawn.
    const k = FPJ_DRAWN && FPJ_DRAWN.keep, inside = k && v[0] > k[0] && v[1] > k[1] && v[0] + v[2] < k[2] && v[1] + v[3] < k[3];
    const off = FPJ ? Math.hypot(v[0] + v[2] / 2 - FPJ.x0, v[1] + v[3] / 2 - FPJ.y0) : Infinity;
    if(!FPJ || off > v[2] * 0.1 || !inside) fpUse(fpLocal(lat, lon));
  }
}
const fpAspect = () => { const el = document.getElementById('fpmap'); return el && el.clientHeight ? el.clientWidth / el.clientHeight : 2; };
// Start zoomed to the places you've been (with Singapore in view), like a footprint map. Worked out on the
// world map, then drawn centred if that is close in.
function fitFoot(){ fitFootTo(Object.keys((S.fp || footprint()).lit), true); }
// Fits the view to some regions (with home, for "Fit my places").
function fitFootTo(keys, withHome){
  if(FPJ){ FPJ = null; if(FPSVG){ fpDraw(); if(S.fp) fpMark(); } }
  keys = keys.filter(k => WM.byKey[k]);
  if(!keys.length) return worldFoot();
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  const add = ([a, b, c, d]) => { x0 = Math.min(x0, a); y0 = Math.min(y0, b); x1 = Math.max(x1, c); y1 = Math.max(y1, d); };
  keys.forEach(k => { const u = WM.byKey[k]; if(u){ const c = wmProject(u.ll[0], u.ll[1]), r = Math.max(u.w * 0.6, 20); add([c[0] - r, c[1] - r * 0.7, c[0] + r, c[1] + r * 0.7]); } });
  if(withHome){ const sg = wmProject(HOME.lat, HOME.lon); add([sg[0], sg[1], sg[0], sg[1]]); }
  const a = fpAspect(); let w = Math.max((x1 - x0) * 1.35, withHome ? 260 : 110), h = Math.max((y1 - y0) * 1.35, (withHome ? 260 : 110) / a);
  if(w / h < a) w = h * a; else h = w / a;
  setFoot((x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w);
}
function worldFoot(){
  if(FPJ){ FPJ = null; if(FPSVG){ fpDraw(); if(S.fp) fpMark(); } }
  // Centred on home's side of the world when the map is too tall to show it all across.
  const sg = wmProject(HOME.lat, HOME.lon), w = WM.vb[2]; setFoot(sg[0] - w / 2, WM.vb[3] / 2 - w / fpAspect() / 2, w);
}
// Keeps the same middle and width when the map's shape changes (full screen, a turned iPad).
function refitFoot(){ const v = FPV; if(!v) return; const a = fpAspect(); setFoot(v[0] + v[2] / 2 - v[2] / 2, v[1] + v[3] / 2 - v[2] / a / 2, v[2]); }
function setFoot(x, y, w){
  // The widest view shows the whole world across, or, on a tall map (an upright iPad in full screen), fills
  // the height, so the world isn't a band between empty sea; then you pan sideways.
  // When the width is held in, the view keeps its middle.
  const a = fpAspect(), cx = x + w / 2, cy = y + w / a / 2;
  w = Math.max(70, Math.min(WM.vb[2] * 1.05, Math.max(WM.vb[3] * 1.1 * a, 1500), w)); const h = w / a; x = cx - w / 2; y = cy - h / 2;
  // On the world map the view stays over the map; centred, it stays near the middle (the projection follows the view).
  const b = FPJ ? [FPJ.x0 - 2000, FPJ.y0 - 1500, FPJ.x0 + 2000, FPJ.y0 + 1500] : [0, 0, WM.vb[2], WM.vb[3]];
  x = Math.max(b[0] - w * 0.25, Math.min(b[2] - w * 0.75, x));
  y = h * 0.5 >= b[3] - b[1] ? (b[1] + b[3]) / 2 - h / 2 : Math.max(b[1] - h * 0.25, Math.min(b[3] - h * 0.75, y));
  FPV = [x, y, w, h]; paintFoot(); fpSettleSoon();
}
function zoomFoot(f, ux, uy){ const v = FPV; if(ux == null){ ux = v[0] + v[2] / 2; uy = v[1] + v[3] / 2; } const w = v[2] / f; setFoot(ux - (ux - v[0]) * (w / v[2]), uy - (uy - v[1]) * (w / v[2]), w); }
let fpRaf = 0;
function paintFoot(){
  if(!FPSVG || !FPV) return;
  FPSVG.setAttribute('viewBox', FPV.map(n => n.toFixed(1)).join(' '));
  cancelAnimationFrame(fpRaf); fpRaf = requestAnimationFrame(footLabels);
}
// Labels. Zoomed out, each country you've been to is one bubble with its number of cities (the dots would
// crowd into blots). Zoomed in, the dots show, with the regions you've been to in lime labels and country
// names in plain bold; a label for a place you've been moves aside rather than being left out. The legend
// lists only what the map shows.
const FP_NAMED = 5; // bubbles that show their country's name
const FP_BUBBLES = 0.6; // screen pixels per map unit below which countries show as bubbles
function footLabels(){
  const host = document.getElementById('fplabs'), bubs = document.getElementById('fpbubs'), el = document.getElementById('fpmap'); if(!host || !el || !FPV) return;
  const fp = S.fp || footprint(); const v = FPV; const W = el.clientWidth || 1, H = el.clientHeight || 1; const sc = W / v[2]; const lit = fp.lit;
  const far = sc < FP_BUBBLES && fp.dots.length > 0;
  el.classList.toggle('z2', sc > 0.9); el.classList.toggle('far', far);
  const inView = (x, y) => x > v[0] && x < v[0] + v[2] && y > v[1] && y < v[1] + v[3];
  const px = (x, y) => [(x - v[0]) * sc, (y - v[1]) * (H / v[3])];
  const placed = [], hits = r => placed.some(p => r[0] < p[2] && p[0] < r[2] && r[1] < p[3] && p[1] < r[3]);
  let html = '', bhtml = '';
  const hp = fpProject(HOME.lat, HOME.lon), homeIn = hp && inView(hp[0], hp[1]);
  // The key: only what is on the map now.
  const anyPast = Object.values(lit).some(o => o.past), anyUp = Object.values(lit).some(o => !o.past);
  const key = [anyPast ? '<li><span class="k k-reg"></span>Visited region</li><li><span class="k k-cty"></span>Visited country</li>' : '',
    fp.dots.length ? (far ? '<li><span class="k k-bub">3</span>Cities there</li>' : '<li><span class="k k-dot"></span>City</li>') : '',
    anyUp ? '<li><span class="k k-up"></span>Coming up</li>' : '', homeIn ? `<li>${I('home','sm')}Home</li>` : ''].join('');
  // It's folded behind a small "Key" button until asked for.
  let k = el.querySelector('.fp-key'); if(!k){ k = document.createElement('ul'); k.className = 'fp-key'; k.id = 'fpkey'; k.setAttribute('aria-label', 'Map key'); el.appendChild(k); }
  if(k.innerHTML !== key) k.innerHTML = key;
  k.hidden = !S.fpKey; const kb = el.querySelector('.fp-keybtn'); if(kb){ kb.hidden = !key; kb.setAttribute('aria-expanded', String(!!S.fpKey)); }
  // Labels keep clear of the key, the buttons and the filter.
  const mb = el.getBoundingClientRect();
  el.querySelectorAll('.fp-key, .fp-keybtn, .fp-tools, .fp-filter').forEach(n => { const r = n.getBoundingClientRect(); if(r.width) placed.push([r.left - mb.left - 4, r.top - mb.top - 4, r.right - mb.left + 4, r.bottom - mb.top + 4]); });
  // Home first: everything else keeps clear of it.
  if(homeIn){ const [x, y] = px(hp[0], hp[1]); placed.push([x - 10, y - 10, x + 10, y + 10]); html += `<span class="fp-home" style="left:${esc((x / W * 100).toFixed(2))}%;top:${esc((y / H * 100).toFixed(2))}%">${I('home','sm')}</span>`; }
  if(far){
    // One bubble a country, where its cities are, the busiest first; a bubble that would cover another moves aside.
    const list = Object.entries(fp.byCountry).map(([cc, o]) => {
      const ps = fp.dots.filter(d => d.k.split(':')[0] === cc).map(d => fpProject(d.lat, d.lon)).filter(Boolean);
      if(!ps.length) return null; const x = ps.reduce((a, p) => a + p[0], 0) / ps.length, y = ps.reduce((a, p) => a + p[1], 0) / ps.length;
      return { cc, o, x, y };
    }).filter(b => b && inView(b.x, b.y)).sort((a, b) => b.o.cities.length - a.o.cities.length);
    // Where a bubble can go: on its cities, else in rings around them; with its name if there's room, else as
    // just its number (the name is still its label and tooltip).
    const ring = (w, h, far) => { const out = [[0, 0]]; (far ? [2] : [1]).forEach(r => [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]].forEach(([dx, dy]) => out.push([dx * r * (w / 2 + 14) / 1.6, dy * r * (h + 4)]))); return out; };
    const free = (x, y, w, h, far) => ring(w, h, far).map(([dx, dy]) => [x + dx, y + dy]).find(([cx, cy]) => cx - w / 2 > 2 && cx + w / 2 < W - 50 && cy - h / 2 > 2 && cy + h / 2 < H - 2 && !hits([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]));
    // A country with no room anywhere near joins the nearest bubble, which then zooms in on them all.
    const out = [];
    list.forEach((b, i) => {
      const [x, y] = px(b.x, b.y), name = fpCountryName(b.cc), h = 32;
      // The busiest few carry their names; the rest are numbers (named on hover, and when tapped they zoom in).
      // Close by with its name, else close by as a number, else it joins the nearest bubble.
      const wide = name.length * 7.2 + 50; let w = wide, small = false, at = i < FP_NAMED ? free(x, y, w, h) : null;
      if(!at){ at = free(x, y, 34, h); if(at){ small = true; w = 34; } }
      if(!at && out.length){ const near = out.reduce((m, o) => Math.hypot(o.x - x, o.y - y) < Math.hypot(m.x - x, m.y - y) ? o : m); near.all.push(b); return; }
      if(!at) at = [x, y];
      placed.push([at[0] - w / 2, at[1] - h / 2, at[0] + w / 2, at[1] + h / 2]);
      out.push({ x:at[0], y:at[1], small, all:[b] });
    });
    out.forEach(g => {
      const names = g.all.map(b => fpCountryName(b.cc)), n = g.all.reduce((a, b) => a + b.o.cities.length, 0);
      const t = new Set(g.all.flatMap(b => [...b.o.trips])).size, past = g.all.some(b => b.o.past);
      const what = `${names.join(', ')}: ${fpPlural(n, 'city', 'cities')} on ${fpPlural(t, 'trip', 'trips')}`;
      const label = g.small ? '' : names[0] + (names.length > 1 ? ` +${names.length - 1}` : '');
      bhtml += `<button type="button" class="fp-bub ${past ? 'v' : 'u'}${g.small ? ' sm' : ''}" data-act="fpcountry" data-cc="${esc(g.all.map(b => b.cc).join(','))}" style="left:${esc((g.x / W * 100).toFixed(2))}%;top:${esc((g.y / H * 100).toFixed(2))}%" aria-label="${esc(what + '. Zoom in')}" title="${esc(what)}"><b>${esc(n)}</b>${esc(label)}</button>`;
    });
  } else {
    fp.dots.forEach(d => { const p = fpProject(d.lat, d.lon); if(!p) return; const [x, y] = px(p[0], p[1]); placed.push([x - 5, y - 5, x + 5, y + 5]); });
    const cand = [];
    const at = (lat, lon, o) => { const p = fpProject(lat, lon); if(p) cand.push(Object.assign(o, { x:p[0], y:p[1] })); };
    Object.entries(lit).forEach(([k, o]) => { const u = WM.byKey[k]; if(u) at(u.ll[0], u.ll[1], { t:u.n, cls:o.past ? 'v' : 'u', pr:3, need:u.w * sc > 26 || sc > 0.9, move:true }); });
    Object.entries(fp.byCountry).forEach(([cc, o]) => { const c = WM.countries[cc]; if(c) at(c[2], c[1], { t:c[0], cls:'c cv', pr:4, need:true, move:2 }); });
    // Big countries you haven't been to are named once you zoom in; the other regions of a country you've
    // been to are named only once you're zoomed right into it. Nothing else, so the map stays quiet.
    // At most a few of each, the biggest in view.
    const biggest = (list, size, n) => list.filter(x => { const p = fpProject(x.lat, x.lon); return p && inView(p[0], p[1]); }).sort((a, b) => size(b) - size(a)).slice(0, n);
    if(sc > 0.7) biggest(Object.entries(WM.countries).filter(([cc, c]) => !fp.byCountry[cc] && c[3] * sc > 130).map(([cc, c]) => ({ c, lat:c[2], lon:c[1] })), x => x.c[3], 4).forEach(({ c }) => at(c[2], c[1], { t:c[0], cls:'c', pr:2, need:true }));
    if(sc > 2.5) biggest(WM.units.filter(u => !lit[u.k] && u.cc in fp.byCountry && u.w * sc > 60).map(u => ({ u, lat:u.ll[0], lon:u.ll[1] })), x => x.u.w, 3).forEach(({ u }) => at(u.ll[0], u.ll[1], { t:u.n, cls:'', pr:0, need:true }));
    cand.filter(c => c.need && inView(c.x, c.y)).sort((a, b) => b.pr - a.pr).forEach(c => {
      const [x, y] = px(c.x, c.y); const w = c.t.length * (c.cls.includes('c') ? 7.4 : 6.8) + 10, h = 16;
      const spots = c.move ? [[0, 0], [0, 14], [0, -14], [0, 26], [0, -26], [w / 2 + 8, 0], [-w / 2 - 8, 0]].concat(c.move > 1 ? [[0, 40], [0, -40], [w / 2 + 8, 24], [-w / 2 - 8, -24], [w / 2 + 8, -24], [-w / 2 - 8, 24], [0, 60], [0, -60], [w + 16, 0], [-w - 16, 0]] : []) : [[0, 0]];
      const s = spots.find(([dx, dy]) => !hits([x + dx - w / 2, y + dy - h / 2, x + dx + w / 2, y + dy + h / 2])); if(!s) return;
      const cx = x + s[0], cy = y + s[1]; placed.push([cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2]);
      html += `<span class="fp-lab ${c.cls}" style="left:${esc((cx / W * 100).toFixed(2))}%;top:${esc((cy / H * 100).toFixed(2))}%">${esc(c.t)}</span>`;
    });
  }
  if(!fp.dots.length && (S.whoFilter || S.fpYear)) html += '<p class="fp-none">No trips match these choices.</p>';
  host.innerHTML = html; if(bubs) bubs.innerHTML = bhtml;
}
// Drag to pan, pinch or ctrl-scroll (trackpad pinch) to zoom, double-tap to zoom in.
const FPP = { pts:new Map(), moved:0 };
const fpUnits = (cx, cy) => { const b = document.getElementById('fpmap').getBoundingClientRect(); const v = FPV; return [v[0] + (cx - b.left) / b.width * v[2], v[1] + (cy - b.top) / b.height * v[3]]; };
document.addEventListener('pointerdown', e => {
  if(!e.target.closest || !e.target.closest('#fpmap')) return;
  FPP.moved = 0; // a new touch: whatever it is, it's not the end of the last drag
  if(e.target.closest('.fp-tools, .fp-panel, .fp-filter, .fp-key, .fp-keybtn') || !FPV) return;
  FPP.pts.set(e.pointerId, [e.clientX, e.clientY]); FPP.user = true;
  if(FPP.pts.size === 2){ const [a, b] = [...FPP.pts.values()]; FPP.pinch = { d:Math.hypot(a[0] - b[0], a[1] - b[1]), w:FPV[2] }; }
});
document.addEventListener('pointermove', e => {
  if(!FPP.pts.has(e.pointerId)) return;
  const prev = FPP.pts.get(e.pointerId); FPP.pts.set(e.pointerId, [e.clientX, e.clientY]);
  if(FPP.pts.size === 2 && FPP.pinch){
    const [a, b] = [...FPP.pts.values()]; const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const [ux, uy] = fpUnits((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); const v = FPV; const w = FPP.pinch.w * FPP.pinch.d / Math.max(d, 1);
    setFoot(ux - (ux - v[0]) * (w / v[2]), uy - (uy - v[1]) * (w / v[2]), w); FPP.moved = 99; e.preventDefault(); return;
  }
  const b = document.getElementById('fpmap').getBoundingClientRect(); const v = FPV;
  FPP.moved += Math.abs(e.clientX - prev[0]) + Math.abs(e.clientY - prev[1]);
  if(FPP.moved < 6) return;
  setFoot(v[0] - (e.clientX - prev[0]) / b.width * v[2], v[1] - (e.clientY - prev[1]) / b.height * v[3], v[2]); e.preventDefault();
}, { passive:false });
const fpEnd = e => { FPP.pts.delete(e.pointerId); if(FPP.pts.size < 2) FPP.pinch = null; };
document.addEventListener('pointerup', fpEnd); document.addEventListener('pointercancel', fpEnd);
document.addEventListener('wheel', e => { if(!e.target.closest || !e.target.closest('#fpmap') || !e.ctrlKey || !FPV) return; e.preventDefault(); const [ux, uy] = fpUnits(e.clientX, e.clientY); zoomFoot(Math.exp(-e.deltaY * 0.01), ux, uy); }, { passive:false });
document.addEventListener('dblclick', e => { if(!e.target.closest || !e.target.closest('#fpmap') || e.target.closest('.fp-tools, .fp-panel, .fp-filter, .fp-key, .fp-keybtn, .fp-bub') || !FPV) return; const [ux, uy] = fpUnits(e.clientX, e.clientY); zoomFoot(2, ux, uy); });
// A tap at the end of a drag is not a tap on a region.
document.addEventListener('click', e => { if(FPP.moved > 8 && e.target.closest && e.target.closest('#fpmap') && !e.target.closest('.fp-tools, .fp-panel, .fp-filter, .fp-key, .fp-keybtn')){ e.stopImmediatePropagation(); e.preventDefault(); FPP.moved = 0; } }, true);
window.addEventListener('resize', () => { if(FPV && document.getElementById('fpmap')) refitFoot(); });
function untilText(t, now){ const m = (+t.slice(0, 2) * 60 + +t.slice(3)) - (+now.slice(0, 2) * 60 + +now.slice(3)); if(m <= 0) return 'now'; const h = Math.floor(m / 60), mm = m % 60; return 'in ' + (h ? h + ' h' + (mm ? ' ' + mm + ' min' : '') : mm + ' min'); }
function nextUp(i){
  const d = T().days[i]; const now = today().toTimeString().slice(0, 5);
  const timed = planOf(d).filter(e => e.t).map(e => ({ t:e.t, txt: e.kind === 'step' ? e.d : e.p.name })).sort((a, b) => a.t.localeCompare(b.t));
  const next = timed.find(x => x.t >= now);
  return `<section class="nextup" aria-label="Next up">${next ? `<span class="t">${esc(next.t)}</span><div class="what"><span>Next up, ${untilText(next.t, now)}</span><b>${esc(next.txt)}</b></div>` : `<span class="t">${esc(now)}</span><div class="what"><span>Nothing else timed today</span></div>`}</section>`;
}
function scrItinerary(){
  const t = T();
  if(!t.days.length) return `<div class="screen">${syncBanner()}${pageHead(true)}${noDaysHTML(t)}</div>`;
  const i = Math.max(0, Math.min(S.day, t.days.length - 1)); S.day = i; const d = t.days[i]; const ti = tripDayIndex(t);
  const tabs = t.days.map((dd, j) => `<button type="button" class="daytab" data-act="day" data-i="${esc(j)}" aria-current="${j === i}"><b>${j === ti ? 'Today' : 'Day ' + (j + 1)}</b><span>${dShort(dd.date)}, ${esc(dd.city) || 'not set'}</span></button>`).join('') + `<button type="button" class="daytab add" data-act="addday">${I('plus','sm')}Add a day</button>`;
  const plan = planOf(d);
  const hotels = d.places.map((p, pi) => ({ p, pi })).filter(x => x.p.type === 'hotel');
  const rows = plan.map(e => e.kind === 'step' ? stepHTML(e, i) : itemHTML(e.p, i, e.pi, e.t, e.n)).join('');
  const editDay = S.editDay ? `<section class="box dayedit" aria-labelledby="h-ed"><div class="sechead"><h3 id="h-ed">${I('pen')}Edit Day ${i + 1}</h3><button type="button" class="btn" data-act="doneday">Done</button></div>
      <div class="details"><div class="field"><label for="ddate">Date</label><input id="ddate" type="date" class="input" data-in="ddate" value="${esc(d.date)}"></div>
      <div class="field"><label for="dcity">Town</label><input id="dcity" class="input" data-in="dcity" value="${esc(d.city)}" placeholder="For example, Shantou" aria-describedby="dcity-help"><span class="help" id="dcity-help">Helps search find places nearby</span></div></div>
      ${noteEditor('dnotes', 'data-in="dnotes"', d.notes, 'Day note', 'Anything to remember for the whole day')}
      <div class="dayactions"><span class="daymoves"><button type="button" class="btn btn--quiet" data-act="moveday" data-i="${esc(i)}" data-d="-1" ${i === 0 ? 'disabled' : ''}>${I('left','sm')}Move day earlier</button><button type="button" class="btn btn--quiet" data-act="moveday" data-i="${esc(i)}" data-d="1" ${i === t.days.length - 1 ? 'disabled' : ''}>Move day later${I('right','sm')}</button></span><button type="button" class="btn btn--danger" data-act="askdelday">Delete Day ${i + 1}</button></div></section>`
    : '';
  return `<div class="screen it-screen" style="gap:var(--space-xl)">${syncBanner()}${pageHead(true, `<nav class="daystrip" aria-label="Days">${tabs}</nav>`)}
    <div class="it-grid">
      <div class="plan">
        <div class="dayhead"><div><h2 style="font-size:var(--text-display)">${esc(d.city) || 'Where to?'}</h2><p>Day ${i + 1}, ${dLong(d.date)}</p>${!S.editDay && d.notes ? `<div class="daynote notes">${noteHTML(d.notes)}</div>` : ''}</div>
          <div class="chips"><button type="button" class="btn" data-act="editday" aria-pressed="${!!S.editDay}">${I('pen','sm')}Edit day</button><button type="button" class="btn btn--primary" data-act="dialog" data-d="add">${I('plus','sm')}Add to this day</button></div></div>
        ${i === ti ? nextUp(i) : ''}
        ${editDay}
        <section class="box" aria-labelledby="h-plan"><div class="sechead"><h3 id="h-plan">${I('clock')}Plan for the day</h3></div>
          ${plan.length ? `<ul class="ruled">${rows}</ul>` : `<p class="empty">Nothing planned yet. Add a place, or an activity such as a train or a check-in.</p>`}
          <p class="sub planhint">Stops with a time keep their time order. Drag the others anywhere, even between them.</p></section>
        <section class="box" aria-labelledby="h-st"><div class="sechead"><h3 id="h-st">${I('bed')}Where you stay</h3></div>${hotels.length ? `<ul class="ruled stays">${hotels.map(({ p, pi }) => itemHTML(p, i, pi)).join('')}</ul>` : '<p class="empty">No hotel yet. Add one with the button above.</p>'}</section>
        ${daySpendHTML(t, d)}
      </div>
      ${mapAside()}
    </div></div>`;
}
// Hotel stay: pick the check-in day and the check-out day (which can be the day after the trip ends).
// The hotel is added to each night in between; the line below says how many nights that is.
function stayRange(trip, di){
  const n = trip.days.length; const a = Math.max(0, Math.min(n - 1, S.hFrom ?? di));
  const b = Math.max(a + 1, Math.min(n, S.hTo ?? a + 1));
  return [a, b];
}
// Check-in and check-out pickers (the add form, and a hotel's edit form). The check-out list starts the
// day after check-in and ends with the day after the trip.
function stayPickers(trip, a, b, ids, attrs){
  const n = trip.days.length;
  const dayName = j => { const d = trip.days[j]; return `Day ${j + 1}${okDate(d.date) ? ', ' + dShort(d.date) : ''}${cityName(d.city) ? ', ' + cityName(d.city) : ''}`; };
  const outName = j => j < n ? dayName(j) : (okDate(trip.days[n - 1].date) ? `${dShort(addDaysISO(trip.days[n - 1].date, 1))}, after the trip` : 'The day after the trip');
  const ins = trip.days.map((d, j) => `<option value="${esc(j)}" ${j === a ? 'selected' : ''}>${esc(dayName(j))}</option>`).join('');
  const outs = []; for(let j = a + 1; j <= n; j++) outs.push(`<option value="${esc(j)}" ${j === b ? 'selected' : ''}>${esc(outName(j))}</option>`);
  const nights = b - a, ad = trip.days[a].date, bd = checkoutDate(trip, b);
  const when = okDate(ad) && okDate(bd) ? `, ${dShort(ad)} to ${dShort(bd)}` : `, Day ${a + 1} to ${b < n ? 'Day ' + (b + 1) : 'after the trip'}`;
  return `<div class="grid2"><div class="field"><label for="${esc(ids[0])}">Check-in</label><select id="${esc(ids[0])}" class="input" ${attrs[0]}>${ins}</select></div><div class="field"><label for="${esc(ids[1])}">Check-out</label><select id="${esc(ids[1])}" class="input" ${attrs[1]}>${outs.join('')}</select></div></div>
    <p class="stay-nights" aria-live="polite"><b>${esc(nights)} ${nights === 1 ? 'night' : 'nights'}</b>${esc(when)}</p>`;
}
function stayPickHTML(trip, di){ const [a, b] = stayRange(trip, di); return stayPickers(trip, a, b, ['hfrom', 'hto'], ['data-in="hfrom"', 'data-in="hto"']); }
function addCityHint(){ const t = T(); const di = S.addDay != null ? S.addDay : S.day; const d = t && t.days[di]; return d ? cityName(d.city) : ''; }
function addPanelHTML(i){
  const trip = T(); const t = S.addType; const di = S.addDay != null ? S.addDay : i; const step = t === 'do';
  const dayOpts = sel => trip.days.map((d, j) => `<option value="${esc(j)}" ${j === sel ? 'selected' : ''}>${esc(dayLabel(d, j))}</option>`).join('');
  const dayField = `<div class="field"><label for="aday">Day</label><select id="aday" class="input" data-in="aday">${dayOpts(di)}</select></div>`;
  let main;
  if(step){
    main = `<div class="grid2"><div class="field"><label for="stime">Time</label><input id="stime" type="time" class="input num" data-in="stime" value="${esc(S.sTime)}"></div>${dayField}</div>
      <div class="field"><label for="swhat">${t === 'do' ? 'What is it?' : 'Route or details'}</label><input id="swhat" class="input" data-in="swhat" value="${esc(S.sWhat)}" placeholder="${t === 'do' ? 'Cooking class, hotel check-in, lunch' : 'JR Yamanote to Shinjuku, about 25 min'}"></div>
      <p class="sub">${t === 'do' ? 'For things without a map pin: a class, a check-in, a meal booking.' : 'Trains, buses, taxis and walks between places.'}</p>`;
  } else if(t === 'flight'){
    main = `<div class="field"><label for="fname">Flight</label><input id="fname" class="input" data-in="fname" value="${esc(S.fName)}" placeholder="SQ12 Singapore to Tokyo"></div>
      <div class="grid2"><div class="field"><label for="fdep">Departs</label><input id="fdep" type="time" class="input num" data-in="fdep" value="${esc(S.fDep)}"></div><div class="field"><label for="farr">Arrives</label><input id="farr" type="time" class="input num" data-in="farr" value="${esc(S.fArr)}"></div></div>${dayField}`;
  } else {
    const how = `<div class="seg" role="group" aria-label="How to find it"><button type="button" data-act="amode" data-m="search" aria-pressed="${S.addMode === 'search'}">Search by name</button><button type="button" data-act="amode" data-m="link" aria-pressed="${S.addMode === 'link'}">Paste a map link</button></div>`;
    const finder = S.addMode === 'search'
      ? `<div class="field"><label for="aq">${t === 'hotel' ? 'Hotel name' : 'Place name'}</label><input id="aq" class="input" data-in="aq" value="${esc(S.q)}" placeholder="${t === 'hotel' ? 'Hotel Gracery Shinjuku' : 'Ichiran'}" autocomplete="off" aria-describedby="ares"></div><div id="ares">${searchResHTML()}</div>`
      : `<div class="field"><label for="alink">Google Maps or Amap link</label><textarea id="alink" class="input" rows="2" data-in="alink" placeholder="https://maps.app.goo.gl/">${esc(S.link)}</textarea></div><div id="alinkres">${linkResHTML()}</div>`;
    const cat = t === 'activity' ? `<div class="field"><span class="label" id="lbl-cat">Type</span><div class="chips" role="group" aria-labelledby="lbl-cat"><button type="button" class="chip" data-act="acat" data-c="attraction" aria-pressed="${S.addCat === 'attraction'}"><span class="cat-ic c-sight">${I('pin','sm')}</span>Sight</button><button type="button" class="chip" data-act="acat" data-c="food" aria-pressed="${S.addCat === 'food'}"><span class="cat-ic c-food">${I('bowl','sm')}</span>Food</button></div></div>` : '';
    const days = t === 'hotel'
      ? stayPickHTML(trip, di)
      : dayField;
    main = `${cat}${how}${finder}${days}`;
  }
  const tb = (k, ic, cls, label) => `<button type="button" data-act="atype" data-t="${esc(k)}" aria-pressed="${t === k}"><span class="cat-ic ${cls}">${I(ic,'sm')}</span>${label}</button>`;
  return `<div class="seg addtypes" role="group" aria-label="What to add">${tb('activity','pin','c-sight','Place')}${tb('do','flag','c-activity','Activity')}${tb('hotel','bed','c-hotel','Hotel')}${tb('flight','plane','c-air','Flight')}</div>
    ${main}
    ${step ? noteEditor('anote', 'data-in="anote"', S.addNote, 'Notes', 'Booking number, meeting point, what to bring') : `<div>${noteEditor('anote', 'data-in="anote"', S.addNote, 'Note', t === 'flight' ? 'Booking reference, seat, terminal, bags' : t === 'hotel' ? 'Room type, check-in time, breakfast' : 'Why you picked it, what to order')}
      ${t !== 'flight' ? `<div><button type="button" class="link" data-act="wiki">Fill in a description from Wikipedia</button></div>` : ''}<div id="wikires">${S.wiki ? `<p class="desc">${esc(S.wiki)}</p>` : ''}</div></div>`}
    ${S.addErr ? `<p class="formerr" role="alert">${I('alert','sm')}${esc(S.addErr)}${S.addErr.includes('without a location') ? ` <button type="button" class="link" data-act="addnopin">Add it without a location</button>` : ''}</p>` : ''}<div><button type="button" class="btn btn--primary" data-act="addplace">${({ flight:'Add the flight', hotel:'Add the hotel', do:'Add the activity' })[t] || 'Add the place'}</button></div>
`;
}
function searchResHTML(){
  const q = S.q.trim();
  if(q.length < 2) return `<p class="sub">${googleSearchOK() ? 'Searching Google Maps.' : 'Free search. Add a Google key in Settings for Google’s results.'} Results show the full address so you can pick the right branch.</p>`;
  if(S.picked && S.picked.pending) return `<p class="sub">Confirming the exact location of ${esc(S.picked.name)}…</p>`;
  if(S.picked) return `<div class="result ok">${I('check')}<div><b>${esc(S.picked.name)}</b><span>${esc(S.picked.addr || '')}</span> <button type="button" class="link" data-act="unpick">Pick another</button></div></div>`;
  if(S.searching && !S.results) return `<p class="sub">Searching…</p>`;
  const hits = S.results || [];
  if(!hits.length && S.searchFailed) return `<div class="result warn">${I('alert')}<div><b>Search can't be reached${navigator.onLine ? '' : ': you\'re offline'}</b><span>Try again in a moment, paste a Google Maps or Amap link instead, or add it without a location.</span> <button type="button" class="link" data-act="amode" data-m="link">Use a link</button></div></div>`;
  if(!hits.length) return `<div class="result warn">${I('alert')}<div><b>Nothing found for “${esc(S.q)}”</b><span>Paste a Google Maps or Amap link for it instead, or add it without a location.</span> <button type="button" class="link" data-act="amode" data-m="link">Use a link</button></div></div>`;
  return `<ul class="results">${hits.map((h, k) => `<li><button type="button" data-act="pickres" data-i="${esc(k)}"><b>${esc(h.label)}</b><span>${esc(h.sub)}</span></button></li>`).join('')}</ul>`;
}
function paintResults(){ const el = document.getElementById('ares'); if(el) el.innerHTML = searchResHTML(); }

/* ===== Budget ===== */
function blankDraft(t, cat = 'Hotel'){
  const td = isoLocal(today()); const st = tripStart(t);
  return { cat, desc:'', date: t.days.some(d => d.date === td) ? td : (st || td), cur:t.currency, total:'', nights:'', unit:'', qty:'' };
}
function draftPreview(){
  const t = T(); const d = S.draft; const m = catOf(d.cat).mode; const tb = t.baseCurrency; const cv = (n) => conv(t, d.cur, tb, n);
  if(m === 'nights'){ const tot = amt(d.total), n = parseInt(d.nights); if(!(tot > 0)) return { empty:true, big:'Fill in the total and nights to see the price per night' }; if(!(n > 0)) return { big:fmt(d.cur, tot), small:'Add the number of nights to see the price per night' }; return { big:`${fmt(d.cur, tot / n)} a night`, small:`${fmt(d.cur, tot)} for ${n} ${n === 1 ? 'night' : 'nights'}${d.cur !== tb ? `${isFinite(cv(1)) ? `, about ${fmt(tb, cv(tot / n))} a night` : `. Add a ${esc(d.cur)} rate to see it in ${esc(tb)}`}` : ''}` }; }
  if(m === 'pax'){ const u = amt(d.unit), q = parseInt(d.qty); if(!(u > 0)) return { empty:true, big:'Enter the price for one person and how many people' }; if(!(q > 0)) return { big:`${fmt(d.cur, u)} each`, small:'Add how many people to see the total' }; const sg = cv(u * q); return { big:`${fmt(d.cur, u * q)} in all`, small:`${q} ${q === 1 ? 'person' : 'people'} × ${fmt(d.cur, u)}${d.cur !== tb ? (isFinite(sg) ? `, about ${fmt(tb, sg)}` : `. Add a ${esc(d.cur)} rate to see it in ${esc(tb)}`) : ''}` }; }
  const tot = amt(d.total); if(!(tot > 0)) return { empty:true, big:'Enter the amount' }; return { big:fmt(d.cur, tot), small:d.cur !== tb ? (isFinite(cv(tot)) ? `About ${fmt(tb, cv(tot))}` : `Add a ${esc(d.cur)} rate to see it in ${esc(tb)}`) : '' };
}
function calcHTML(){ const p = draftPreview(); return `<div class="calc ${p.empty ? 'empty' : ''}" id="calc" aria-live="polite"><span class="big">${esc(p.big)}</span>${p.small ? `<span class="small">${esc(p.small)}</span>` : ''}</div>`; }
function scrBudget(){
  const t = T(); const tt = totals(t); if(!S.draft || S.draft.trip !== t.id) S.draft = Object.assign(blankDraft(t), { trip:t.id });
  const d = S.draft; const m = catOf(d.cat).mode; const editing = S.editing ? t.expenses.find(e => e.id === S.editing) : null;
  const used = [...new Set([t.baseCurrency, t.currency, ...t.expenses.map(e => e.currency)])];
  const opt = (c, val) => `<option value="${esc(c)}" ${c === val ? 'selected' : ''}>${esc(c)}, ${esc(CUR_NAMES[c] || c)}</option>`;
  const curSel = (id, val, attr) => `<select id="${id}" class="input" ${attr}><optgroup label="On this trip">${used.map(c => opt(c, val)).join('')}</optgroup><optgroup label="All currencies">${CURS.filter(c => !used.includes(c)).map(c => opt(c, val)).join('')}</optgroup></select>`;
  const inv = f => S.expErr && S.expErr.f === f ? 'aria-invalid="true" aria-describedby="experr"' : '';
  const amount = m === 'nights'
    ? `<div class="grid3 amt"><div class="field"><label for="ftotal">Total for the stay</label><input id="ftotal" class="input num" ${inv('ftotal')} inputmode="decimal" data-f="total" value="${esc(d.total)}" ></div><div class="field"><label for="fnights">Nights</label><input id="fnights" class="input num" ${inv('fnights')} inputmode="numeric" data-f="nights" value="${esc(d.nights)}" ></div><div class="field"><label for="fcur">Currency</label>${curSel('fcur', d.cur, 'data-f="cur"')}</div></div>`
    : m === 'pax'
    ? `<div class="grid3 amt"><div class="field"><label for="funit">Price for one person</label><input id="funit" class="input num" ${inv('funit')} inputmode="decimal" data-f="unit" value="${esc(d.unit)}" ></div><div class="field"><label for="fqty">People</label><input id="fqty" class="input num" ${inv('fqty')} inputmode="numeric" data-f="qty" value="${esc(d.qty)}" ></div><div class="field"><label for="fcur">Currency</label>${curSel('fcur', d.cur, 'data-f="cur"')}</div></div>`
    : `<div class="grid2"><div class="field"><label for="ftotal">Amount</label><input id="ftotal" class="input num" ${inv('ftotal')} inputmode="decimal" data-f="total" value="${esc(d.total)}" ></div><div class="field"><label for="fcur">Currency</label>${curSel('fcur', d.cur, 'data-f="cur"')}</div></div>`;
  // Oldest first; expenses with no date go last.
  const rows = [...t.expenses].sort((a, b) => (okDate(a.date) ? a.date : '9999').localeCompare(okDate(b.date) ? b.date : '9999')).map(e => `<tr class="${S.editing === e.id ? 'editing' : ''}"><td class="num when">${okDate(e.date) ? dShort(e.date) : '<span class="sub">No date</span>'}</td><td class="what"><b>${esc(e.desc) || '<span class="sub">No description</span>'}</b><span><span class="cat-ic c-${CATKEY[e.category]}">${I(catOf(e.category).ic,'sm')}</span>${esc(e.category)}</span></td><td class="brk">${esc(breakdown(e))}</td><td class="r">${fmt(e.currency, expTotal(e))}</td><td class="r">${e.currency === t.baseCurrency ? '' : fmt(t.baseCurrency, conv(t, e.currency, t.baseCurrency, expTotal(e)))}</td>
    <td><span class="acts"><button type="button" class="btn btn--quiet" data-act="editexp" data-id="${esc(e.id)}">Edit</button><button type="button" class="iconbtn" data-act="delexp" data-id="${esc(e.id)}" aria-label="Delete ${esc(e.desc || e.category)}">${I('trash')}</button></span></td></tr>`).join('');
  const cats = CATS.filter(c => tt.by[c.k]);
  return `<div class="screen">${syncBanner()}${pageHead()}
    <div class="bud-top">
      <section class="box" aria-labelledby="h-tot" style="display:flex;flex-direction:column;gap:var(--space-lg)"><div><h2 id="h-tot" class="visually-hidden">Total</h2><p class="sub">Spent so far, in ${esc(t.baseCurrency)}</p><p class="figure">${fmt(t.baseCurrency, tt.all)}</p><p class="sub">${rateLine(t)}</p>${leftOutHTML(tt)}</div>
        ${cats.length ? `<dl class="bars">${barRows(t, tt, cats)}</dl>` : ''}
        <div class="grid2 bud-curs"><div class="field"><label for="lcur">Spending currency</label>${curSel('lcur', t.currency, 'data-in="lcur" aria-describedby="lcur-help"')}<span class="help" id="lcur-help">New expenses start in this currency</span></div><div class="field"><label for="bcur">Show totals in</label>${curSel('bcur', t.baseCurrency, 'data-in="bcur"')}</div></div>
        <fieldset class="rates"><legend>Exchange rate for this trip</legend><p class="sub">Enter the rate you actually got, for example from your money changer. Every total on this trip uses it.</p>
          ${tripCurs(t).map(c => `<div class="raterow"><label for="rate-${esc(c)}">1 ${esc(t.baseCurrency)} =</label><input id="rate-${esc(c)}" class="input num" inputmode="decimal" data-rate="${esc(c)}" value="${t.rates[c] ? fmtRate(t.rates[c]).replace(/,/g, '') : ''}" ${t.rates[c] ? '' : 'aria-invalid="true"'}><span>${esc(c)}</span></div>`).join('') || '<p class="sub">All expenses are in ' + t.baseCurrency + ', so no rate is needed.</p>'}</fieldset></section>
      <section class="panel" aria-labelledby="h-add"><div class="dialog-h"><h2 id="h-add">${editing ? 'Edit the expense' : 'Add an expense'}</h2>${editing ? '<button type="button" class="link" data-act="canceledit">Cancel</button>' : ''}</div>
        <form class="plan" style="gap:var(--space-md)" onsubmit="return false" data-form="exp">
          <div class="field"><span class="label" id="lbl-ecat">Category</span><div class="chips" role="group" aria-labelledby="lbl-ecat">${CATS.map(c => `<button type="button" class="chip" data-act="cat" data-c="${esc(c.k)}" aria-pressed="${d.cat === c.k}"><span class="cat-ic c-${CATKEY[c.k]}">${I(c.ic,'sm')}</span>${esc(c.k)}</button>`).join('')}</div></div>
          <div class="grid2"><div class="field"><label for="fdesc">Description</label><input id="fdesc" class="input" data-f="desc" value="${esc(d.desc)}" placeholder="${m === 'nights' ? 'Hotel name' : 'SQ flight to Tokyo'}"></div><div class="field"><label for="fdate">Date</label><input id="fdate" type="date" class="input" data-f="date" value="${esc(d.date)}"></div></div>
          ${amount}${calcHTML()}${S.expErr ? `<p class="formerr" id="experr" role="alert">${I('alert','sm')}${esc(S.expErr.msg)}</p>` : ''}
          <div class="chips"><button type="button" class="btn btn--primary" data-act="saveexp">${editing ? 'Save the changes' : 'Add the expense'}</button>${editing ? `<button type="button" class="btn btn--danger" data-act="delexp" data-id="${esc(editing.id)}">Delete it</button>` : ''}</div></form></section>
    </div>
    <section class="box" aria-labelledby="h-led"><div class="sechead"><h2 id="h-led">${I('receipt')}All expenses</h2><span class="sub">Oldest first</span></div>
      ${t.expenses.length ? `<div class="tablewrap"><table class="ledger"><thead><tr><th scope="col">Date</th><th scope="col">Item</th><th scope="col">Breakdown</th><th scope="col" class="r">Amount</th><th scope="col" class="r">In ${esc(t.baseCurrency)}</th><th scope="col"><span class="visually-hidden">Actions</span></th></tr></thead><tbody>${rows}</tbody></table></div>` : `<p class="empty">No expenses yet. Add the flights first, they are usually the biggest cost.</p>`}</section></div>`;
}

/* ===== Postcards ===== */
// Which date the Postcards screen opens on: today if it's a trip day, else the first unwritten day of a trip that is
// past or ongoing, else the first day.
function pcPick(t){
  const ds = pcDayDates(t); if(!ds.length) return '';
  const td = isoLocal(today());
  if(ds.includes(td)) return td;
  if(ds[0] <= td){ const f = ds.find(d => !pcHasContent(pcEntry(t, d))); if(f) return f; }
  return ds[0];
}
function pcSavedHTML(e){
  // "3 Dec, 14:05"; the year is added when it isn't this year.
  let tm = ''; if(e && e.at){ const d = new Date(e.at); if(!isNaN(d)){ const iso = isoLocal(d); tm = `${dShort(iso)}${year(iso) === year(isoLocal(today())) ? '' : ' ' + year(iso)}, ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; } }
  return tm ? `${I('check','sm')}Saved · last edited ${esc(tm)}` : '';
}
// The day's spending, as on the postcard: the total, the 3 biggest costs and "N more". Postcards and Itinerary.
function spendBodyHTML(t, sum){
  if(!(sum.total > 0 || sum.top.length || sum.missing)) return `<p class="empty">Nothing in Budget for this day.</p>`;
  return `<div class="pc-spend"><p class="pc-total">${fmt(t.baseCurrency, sum.total)}</p>${sum.top.length ? `<ul>${sum.top.map(x => `<li><span>${esc(x.desc)}</span><span>${fmt(t.baseCurrency, x.amount)}</span></li>`).join('')}${sum.more && sum.more.count ? `<li><span>${esc(sum.more.count)} more</span><span>${fmt(t.baseCurrency, sum.more.amount)}</span></li>` : ''}</ul>` : ''}${sum.missing ? `<p class="sub">${esc(sum.missing)} ${sum.missing === 1 ? 'expense is' : 'expenses are'} left out until you add an exchange rate.</p>` : ''}</div>`;
}
// Itinerary: "What you spent" on this day, with a button that opens Budget's form with the day's date filled in.
function daySpendHTML(t, d){
  const dated = okDate(d.date);
  const body = dated ? spendBodyHTML(t, pcSummary(t, d.date)) : `<p class="empty">Give this day a date (Edit day) to see what you spent.</p>`;
  const add = dated ? `<button type="button" class="btn btn--quiet" data-act="spendadd" data-date="${esc(d.date)}">${I('plus','sm')}Add an expense</button>` : '';
  return `<section class="box" aria-labelledby="h-isp"><div class="sechead"><h3 id="h-isp">${I('receipt')}What you spent</h3>${add}</div>${body}</section>`;
}
function scrPostcards(){
  const t = T();
  if(!t.days.length) return `<div class="screen">${syncBanner()}${pageHead(true)}${noDaysHTML(t)}</div>`;
  const ds = pcDayDates(t), others = pcOtherDates(t), all = [...ds, ...others];
  if(!all.includes(S.pcDate)) S.pcDate = pcPick(t) || others[0] || '';
  // Postcards are kept by date, so days without one can't hold a postcard yet.
  if(!all.length) return `<div class="screen">${syncBanner()}${pageHead()}<section class="box" aria-labelledby="h-pcnd"><div class="sechead"><h3 id="h-pcnd">${I('postcard')}Postcards need dates</h3></div><p>Each postcard belongs to a date. Give your days a date in the Itinerary (Edit day), then come back to write.</p><div class="chips"><button type="button" class="btn btn--primary" data-act="nav" data-to="itinerary">Open the Itinerary</button></div></section></div>`;
  const date = S.pcDate, e = pcEntry(t, date), td = isoLocal(today());
  const dayIdx = ds.indexOf(date), first = t.days.find(d => d.date === date);
  const city = first ? first.city : '';
  const tab = (dt, top) => { const w = pcHasContent(pcEntry(t, dt)), dd = t.days.find(d => d.date === dt); return `<button type="button" class="daytab ${w ? '' : 'pc-unwritten'}" data-act="pcday" data-date="${esc(dt)}" aria-current="${dt === date}"><b>${dt === td ? 'Today' : esc(top)}${w ? '<span class="pc-dot"></span>' : ''}</b><span>${dShort(dt)}${dd && dd.city ? ', ' + esc(dd.city) : ''}</span></button>`; };
  const tabs = ds.map((dt, j) => tab(dt, 'Day ' + (j + 1))).join('') + others.map(dt => tab(dt, 'Other day')).join('');
  const picks = (act, list, on, label, hint) => `<div class="pc-row"><span>${esc(label)}${hint ? ' · ' + esc(hint) : ''}</span><div class="pc-picks" role="group" aria-label="${esc(label)}">${list.map(([k, l]) => `<button type="button" class="pc-pick" data-act="${esc(act)}" data-k="${esc(k)}" aria-pressed="${on.includes(k)}">${I(({ pcsky:'w-', pctemp:'t-', pcmood:'m-' })[act] + k, 'sm')}${esc(l)}</button>`).join('')}</div></div>`;
  const sum = pcSummary(t, date);
  const stops = sum.stops.length ? `<ul class="pc-stops">${sum.stops.map(x => { const mk = x.markable && dayMarkable({ date }); return `<li class="k-${esc(x.kind)}${mk && x.went === 'no' ? ' skipped' : ''}"><span>${esc(x.time)}</span><span class="pc-d"></span><span>${esc(x.name)}</span>${mk ? wentBtns(x.went, x.ref.id !== undefined ? `data-id="${esc(x.ref.id)}"` : `data-day="${esc(x.ref.day)}" data-k="${esc(x.ref.k)}"`, x.name || 'this activity', 'sm') : ''}</li>`; }).join('')}</ul>` : `<p class="empty">Nothing in the Itinerary for this day.</p>`;
  const spend = spendBodyHTML(t, sum);
  const cnt = pcCount(t); const ee = e || { html:'', sky:[], temp:'', mood:'', hi:'' };
  return `<div class="screen it-screen" style="gap:var(--space-xl)">${syncBanner()}${pageHead(false, `<nav class="daystrip" aria-label="Days">${tabs}</nav>`)}
    <div class="pc-grid">
      <div class="pc-main">
        <div class="dayhead"><div><h2 style="font-size:var(--text-display)">${esc(city) || 'Where to?'}</h2><p>${dayIdx > -1 ? `Day ${dayIdx + 1}, ` : 'Other day, '}${dLong(date)}</p><p class="sub">Postcards: ${esc(cnt.written)} of ${esc(cnt.total)} ${cnt.total === 1 ? 'day' : 'days'} written</p></div>
          <div class="chips"><p class="pc-saved" id="pcsaved" role="status">${pcSavedHTML(e)}</p><button type="button" class="btn btn--quiet" data-act="print">Print postcards</button></div></div>
        <section class="box" aria-labelledby="h-pcq"><div class="sechead"><h3 id="h-pcq">${I('postcard')}How was today?</h3></div>
          <div class="pc-groups">${picks('pcsky', PC_SKY, ee.sky, 'Sky', 'pick up to 2')}${picks('pctemp', PC_TEMP, [ee.temp], 'Temperature')}${picks('pcmood', PC_MOOD, [ee.mood], 'Mood')}</div>
          <div class="field"><label for="pchi">Highlight of the day · the front of the postcard</label><input id="pchi" class="input" data-in="pchi" maxlength="${esc(PC_HI_MAX)}" value="${esc(ee.hi)}" placeholder="One line you want to remember"></div></section>
        <section class="box" aria-labelledby="h-pct"><div class="sechead"><h3 id="h-pct">Your postcard</h3></div>${noteEditor('pctext', 'data-in="pctext"', ee.html, 'The back, in your words', 'What happened today?')}</section>
      </div>
      <aside class="pc-aside" aria-label="The day at a glance">
        <section class="box" aria-labelledby="h-pcw"><div class="sechead"><h3 id="h-pcw">${I('pin')}Where you went</h3></div>${stops}</section>
        <section class="box" aria-labelledby="h-pcs"><div class="sechead"><h3 id="h-pcs">${I('receipt')}What you spent</h3></div>${spend}</section>
      </aside>
    </div>
    ${pcPrintHTML(t)}</div>`;
}
// The keepsake: one printed page per written day (trip days in order, then other days). Hidden on screen.
function pcPrintHTML(t){
  const ds = pcDayDates(t), others = pcOtherDates(t);
  const lab = (list, k) => { const f = list.find(x => x[0] === k); return f ? f[1] : ''; };
  const rows = [...ds.map((d, j) => [d, `Day ${j + 1} of ${ds.length}`]), ...others.map(d => [d, 'Other day'])].filter(r => pcHasContent(pcEntry(t, r[0])));
  const pages = rows.map(([date, tag], i) => {
    const e = pcEntry(t, date), sum = pcSummary(t, date), d = t.days.find(x => x.date === date);
    const stamp = [(e.sky || []).map(k => lab(PC_SKY, k)).filter(Boolean).join(', '), lab(PC_TEMP, e.temp), lab(PC_MOOD, e.mood) ? lab(PC_MOOD, e.mood) + ' day' : ''].filter(Boolean).join(' · ');
    const went = sum.stops.filter(x => x.went !== 'no');
    const stops = went.length ? `<div class="pc-col"><span class="pc-k">Where we went</span>${went.map(x => `<div class="pc-li"><span>${esc(x.name)}</span><span>${esc(x.kind === 'hotel' ? 'Night' : x.time)}</span></div>`).join('')}</div>` : '';
    const spend = sum.total > 0 || sum.top.length || sum.missing ? `<div class="pc-col"><span class="pc-k">What we spent · ${fmt(t.baseCurrency, sum.total)}</span>${sum.top.map(x => `<div class="pc-li"><span>${esc(x.desc)}</span><span>${fmt(t.baseCurrency, x.amount)}</span></div>`).join('')}${sum.more && sum.more.count ? `<div class="pc-li pc-more"><span>${esc(sum.more.count)} more</span><span>${fmt(t.baseCurrency, sum.more.amount)}</span></div>` : ''}${sum.missing ? `<p class="pc-note">${esc(sum.missing)} ${sum.missing === 1 ? 'expense is' : 'expenses are'} left out until an exchange rate is added.</p>` : ''}</div>` : '';
    return `<article class="pc-page"><header class="pc-head"><span class="pc-k">${esc(tripLabel(t))} · Postcards</span><span class="pc-k">${esc(tag)}</span></header>
      <div class="pc-title"><h1>${esc(d && d.city ? d.city : dLong(date))}</h1>${d && d.city ? `<p>${dLong(date)}</p>` : ''}</div>
      ${stamp ? `<p class="pc-weather">${esc(stamp)}</p>` : ''}${e.hi ? `<blockquote>${esc(e.hi)}</blockquote>` : ''}${e.html ? `<div class="pc-text">${noteHTML(e.html)}</div>` : ''}
      ${stops || spend ? `<div class="pc-cols">${stops}${spend}</div>` : ''}
      <footer class="pc-foot"><span class="pc-k">Milo &amp; Miles</span><span class="pc-k">${esc(i + 1)}</span></footer></article>`;
  }).join('');
  return `<div class="pc-print">${pages || `<article class="pc-page"><p class="pc-text">No postcards written yet.</p></article>`}</div>`;
}

/* ===== Settings ===== */
function bioSecHTML(){
  const err = S.bioErr ? `<p class="formerr" role="alert">${I('alert','sm')}${esc(S.bioErr)}</p>` : '';
  if(bioOn()) return `<p class="state ok">${I('check','sm')}On. Open the app with your passkey (fingerprint, face or device PIN), or with the passcode.</p>${err}
      <div class="chips"><button type="button" class="btn btn--quiet" data-act="bioff">Turn off the passkey</button></div>`;
  if(!S.bioAvail) return `<p class="sub">This browser doesn't offer passkeys that can unlock. It works in Safari 18 or later (iPadOS 18, iOS 18, macOS 15) and in recent Chrome or Edge.</p>`;
  return `<p>Open the app with a passkey instead of typing: Touch ID or Face ID on the iPad or a Mac, Windows Hello on a Windows laptop, or your phone if the laptop has neither (the browser shows a QR code). Type your passcode once to turn it on.</p>
      <div class="field"><label for="bp">Passcode</label><input id="bp" type="password" class="input" autocomplete="current-password"></div>${err}
      <div class="chips"><button type="button" class="btn btn--primary" data-act="bioon" ${S.lockBusy ? 'disabled' : ''}>${S.lockBusy ? 'Waiting for the check…' : 'Turn on the passkey'}</button></div>`;
}
function lockSecHTML(){
  if(!vaultOn()) return `<p>This device opens Milo & Miles without a lock. With one, the app asks for a passcode or passkey when it opens, and your trips, keys and GitHub token are stored scrambled.</p>
      <div class="chips"><button type="button" class="btn btn--primary" data-act="gsetupopen">Set up the lock</button></div>`;
  return `<p class="state ok">${I('lock','sm')}On</p><p>The app asks for your passcode or passkey each time it opens. Your trips, keys and GitHub token are stored scrambled on this device.</p>
      <div class="chips"><button type="button" class="btn" data-act="locknow">Lock now</button><button type="button" class="btn" data-act="dialog" data-d="chpass">Change the passcode</button></div>
      <h3>Passkey</h3>${bioSecHTML()}`;
}
/* ===== the lock screen, shown before the app ===== */
function gateHTML(){
  const err = S.addErr ? `<p class="formerr" role="alert">${I('alert','sm')}${esc(S.addErr)}</p>` : '';
  const busy = S.lockBusy ? 'disabled' : '';
  const head = (h, p) => `<div class="gate-brand">${I('plane')}<span>Milo &amp; Miles</span></div><h1 id="gate-h">${h}</h1>${p ? `<p>${p}</p>` : ''}`;
  let body;
  if(S.gate === 'unlock') body = head('Welcome back', bioOn() ? '' : 'Type your passcode to open your trips.')
    + (bioOn() ? `<div class="chips"><button type="button" class="btn btn--primary gate-main" data-act="gbio" ${busy}>${I('lock','sm')}Unlock with your passkey</button></div><p class="sub">Or type your passcode:</p>` : '')
    + `<div class="field"><label for="upass">Passcode</label><input id="upass" type="password" class="input" autocomplete="current-password" ${busy}></div>${err}
      <div class="chips"><button type="button" class="btn ${bioOn() ? '' : 'btn--primary gate-main'}" data-act="gunlock" ${busy}>${S.lockBusy ? 'Unlocking…' : 'Unlock'}</button></div>
      <p class="sub gate-foot">Forgot it? <button type="button" class="link" data-act="gforgot">Start again on this device</button></p>`;
  else if(S.gate === 'setup') body = head('Lock the app', 'Choose a passcode. Milo &amp; Miles asks for it each time it opens on this device, and your trips, keys and GitHub token are stored scrambled until then.')
    + `<div class="field"><label for="lp1">Passcode</label><input id="lp1" type="password" class="input" autocomplete="new-password" aria-describedby="lp-help" ${busy}></div>
      <div class="field"><label for="lp2">Type it again</label><input id="lp2" type="password" class="input" autocomplete="new-password" ${busy}></div>
      <p class="help" id="lp-help">At least ${PASS_MIN} characters. Three short words make a strong one that's easy to type. It can't be recovered, so keep it somewhere safe.</p>${err}
      <div class="chips"><button type="button" class="btn btn--primary gate-main" data-act="gsetup" ${busy}>${S.lockBusy ? 'Locking…' : 'Lock the app'}</button></div>
      <p class="sub gate-foot"><button type="button" class="link" data-act="gskip">Not now</button>. You can set it up later in Settings.</p>`;
  else body = head('Add a passkey?', 'Then you can open the app with Touch ID, Face ID or Windows Hello, or with your phone, instead of typing the passcode. The passcode still works too.')
    + `${err}<div class="chips"><button type="button" class="btn btn--primary gate-main" data-act="gbioon" ${busy}>${S.lockBusy ? 'Waiting for the check…' : 'Add a passkey'}</button><button type="button" class="btn" data-act="gdone" ${busy}>Not now</button></div>`;
  return `<main class="gate" id="main"><section class="gate-card box" aria-labelledby="gate-h">${body}</section></main>${S.dialog === 'confirm' ? dialogHTML() : ''}`;
}
function scrSettings(){
  const t = T(); const sy = syncInfo(); const dl = tokenDaysLeft(); const key = gkey();
  const tok = !sync.token ? '' : sync.status === 'stopped' ? '<span class="state bad">Turned down by GitHub</span>' : dl == null ? '<span class="sub">Expiry date not entered</span>' : dl < 0 ? `<span class="state bad">Expired on ${dLong(sync.expires)}</span>` : dl <= 14 ? `<span class="state warn">Expires on ${dLong(sync.expires)}</span>` : `<span class="state ok">Working until ${dLong(sync.expires)}</span>`;
  const syncSec = sync.token
    ? `<p>Trips save to your private GitHub repo, so the iPad and the computer always match. Every save is kept as a version.</p>
      <dl class="kv"><dt>Status</dt><dd>${esc(sy.long)}${sync.error ? `<br><span class="sub">${esc(sync.error)}</span>` : ''}</dd><dt>Saved in</dt><dd>${esc(sync.repo)}, a private GitHub repo</dd><dt>Access token</dt><dd>${tok}<br><span class="sub">Stored on this device only. It can open your trip data and nothing else.</span></dd></dl>
      <div class="chips"><button type="button" class="btn btn--primary" data-act="syncnow">Sync now</button><button type="button" class="btn" data-act="dialog" data-d="token">Change the token</button><a class="btn btn--quiet" href="https://github.com/${esc(sync.repo)}/commits" target="_blank" rel="noopener">See saved versions</a><button type="button" class="btn btn--quiet" data-act="askdisconnect">Disconnect</button></div>
      <p class="sub">If you edit a trip on two devices before they sync, the newer edit wins and the older one is kept as a copy.</p>`
    : `<p>Right now trips are saved in this browser only. Connect a private GitHub repo and the iPad and the computer always match, with every save kept as a version.</p>
      <div class="chips"><button type="button" class="btn btn--primary" data-act="dialog" data-d="token">Connect GitHub</button></div>`;
  const usage = USAGE.map(([k, l, c]) => { const v = usageTotal(k); return `<dt>${l}</dt><dd><span class="track"><span class="fill" style="width:${Math.min(100, v / c * 100).toFixed(1)}%"></span></span></dd><dd class="num">${v.toLocaleString()} of ${c.toLocaleString()}</dd>`; }).join('');
  return `<div class="screen">${syncBanner()}<header class="pagehead"><h1>Settings</h1><button type="button" class="btn" data-act="nav" data-to="${t ? 'overview' : 'home'}">Close settings</button></header>
  <div class="set-grid">
    <section class="set box" aria-labelledby="h-sync"><h2 id="h-sync">Sync</h2>${syncSec}</section>
    <section class="set box" aria-labelledby="h-lock"><h2 id="h-lock">Passcode lock</h2>${lockSecHTML()}</section>
    <section class="set box" aria-labelledby="h-key"><h2 id="h-key">Google Maps key</h2><p>Powers the map and place search. ${sync.token ? 'It\'s saved in your private repo, so you enter it once for every device.' : 'Without one, the map and search use free services that find fewer places and show local-language names.'}</p>
      <dl class="kv"><dt>Key</dt><dd class="num">${key ? `Saved, ends in ${esc(key.slice(-3))}` : 'Not added'}</dd></dl>
      <div class="chips"><button type="button" class="btn" data-act="dialog" data-d="key">${key ? 'Change the key' : 'Add a key'}</button>${key ? '<button type="button" class="btn btn--quiet" data-act="askdelkey">Remove it</button>' : ''}</div>
      <p class="sub">Browsers can still read a map key, so in Google Cloud restrict yours to vibe-coder-milo.github.io. That stops other sites from using it.</p>
      ${key ? `<h3>Google's free monthly allowance${sync.token ? ', all devices' : ', this device'}</h3><dl class="usage">${usage}</dl><p class="sub">If any of these reaches 90%, the app quietly uses the free map and search for that part until next month, so you stay inside Google's free allowance.</p>` : ''}</section>
    <section class="set box" aria-labelledby="h-help"><h2 id="h-help">Short-link reader</h2><p>Google Maps and Amap (高德地图) share short links that hide the location. This small script in your Google account opens them so the app can place the pin.</p>
      <p class="state ${library.helperUrl ? 'ok' : 'warn'}">${I(library.helperUrl ? 'check' : 'alert','sm')}${library.helperUrl ? 'Connected' : 'Not set up'}</p>
      <div class="chips"><button type="button" class="btn" data-act="dialog" data-d="helper">${library.helperUrl ? 'Change it' : 'Set it up'}</button>${library.helperUrl ? '<button type="button" class="btn btn--quiet" data-act="delhelper">Disconnect</button>' : ''}</div></section>
    <section class="set box" aria-labelledby="h-look"><h2 id="h-look">Appearance</h2><p>Automatic follows this device's light or dark setting.</p>
      <div class="seg" role="group" aria-label="Appearance"><button type="button" data-act="theme" data-v="auto" aria-pressed="${dev.theme === 'auto'}">Automatic</button><button type="button" data-act="theme" data-v="light" aria-pressed="${dev.theme === 'light'}">Light</button><button type="button" data-act="theme" data-v="dark" aria-pressed="${dev.theme === 'dark'}">Dark</button></div>
      <h3 style="margin-top:var(--space-sm)">Map look</h3>
      <p class="sub">${gkey() ? 'How the Google map looks on this device. It changes straight away.' : 'These are for the Google map, so they need the Google key. Without it the app uses the free map.'}</p>
      <div class="chips maplook" role="group" aria-label="Map look">${MAP_LOOKS.map(([k, l]) => `<button type="button" class="chip" data-act="maplook" data-v="${esc(k)}" aria-pressed="${mapLook() === k}" ${gkey() ? '' : 'disabled'}>${esc(l)}</button>`).join('')}</div>
      ${gkey() && T() && T().days.length ? '<div><button type="button" class="link" data-act="maplookgo">See it on the trip map</button></div>' : ''}</section>
    <section class="set box" aria-labelledby="h-size"><h2 id="h-size">Text size on this device</h2><p>The iPad and the computer each keep their own size.</p>
      <div class="chips" style="align-items:center"><button type="button" class="btn" data-act="sz" data-d="-1" aria-label="Smaller text">Smaller</button><span class="num" style="min-width:4rem;text-align:center">${Math.round(dev.scale * 100)}%</span><button type="button" class="btn" data-act="sz" data-d="1" aria-label="Larger text">Larger</button></div></section>
    <section class="set box" aria-labelledby="h-bk"><h2 id="h-bk">Backups</h2><p>${sync.token ? 'Sync already keeps every version. ' : ''}A downloaded backup is an extra copy you keep yourself, for example in Google Drive. Keys and tokens are never in it.</p>
      <div class="chips">${t ? '<button type="button" class="btn" data-act="exporttrip">Download this trip</button>' : ''}<button type="button" class="btn" data-act="exportall" ${Object.keys(library.trips).length ? '' : 'disabled'}>Download all trips</button><button type="button" class="btn" data-act="import">Load a backup</button></div>
      <p class="sub">Loading a backup adds its trips alongside yours. Backups from the old Trip Tracker still load.</p>
      ${t ? `<div><button type="button" class="btn btn--danger" data-act="askclear">Clear ${esc(tripLabel(t))}</button></div>` : ''}</section>
  </div></div>`;
}

/* ===== dialogs ===== */
const HELPER_SCRIPT = %%HELPER%%;
function dialogHTML(){
  const k = S.dialog; if(!k) return '';
  const box = (title, body) => `<div class="overlay" data-act="closebg"><div class="dialog" role="dialog" aria-modal="true" aria-labelledby="dlg-h"><div class="dialog-h"><h2 id="dlg-h">${title}</h2><button type="button" class="iconbtn" data-act="close" aria-label="Close">${I('x')}</button></div>${body}</div></div>`;
  if(k === 'add') return box('Add to the plan', addPanelHTML(S.day));
  if(k === 'past'){
    const f = S.pastForm; const cs = f.cities.split(',').map(s => s.trim()).filter(Boolean);
    return box('Add a past trip', `<p>Just enough to put it on your world map. You can plan it in full later.</p>
      <div class="field"><label for="pname">Trip name</label><input id="pname" class="input" data-pf="name" value="${esc(f.name)}" placeholder="Hong Kong weekend"></div>
      <div class="grid2"><div class="field"><label for="pfrom">First day</label><input id="pfrom" type="date" class="input" data-pf="from" value="${esc(f.from)}"></div><div class="field"><label for="pto">Last day</label><input id="pto" type="date" class="input" data-pf="to" value="${esc(f.to)}"></div></div>
      <div class="field"><label for="pcities">Cities</label><input id="pcities" class="input" data-pf="cities" value="${esc(f.cities)}" placeholder="Hong Kong, Shanghai" aria-describedby="pc-help"><span class="help" id="pc-help">Separate cities with commas.</span></div>
      <div id="pcheck">${pastCheckHTML(cs)}</div>
      ${whoPicker(f.who || '', 'pastwho', 'pwho-l')}
      ${S.addErr ? `<p class="formerr" role="alert">${I('alert','sm')}${esc(S.addErr)}</p>` : ''}
      <div><button type="button" class="btn btn--primary" data-act="savepast">Add to my map</button></div>`);
  }
  if(k === 'newtrip'){ const n = S.newTrip; return box('New trip', `<div class="field"><label for="ntname">Trip name</label><input id="ntname" class="input" data-nt="name" value="${esc(n.name)}" placeholder="Hokkaido in winter"></div><div class="grid2"><div class="field"><label for="ntfrom">First day</label><input id="ntfrom" type="date" class="input" data-nt="from" value="${esc(n.from)}"></div><div class="field"><label for="ntto">Last day (optional)</label><input id="ntto" type="date" class="input" data-nt="to" value="${esc(n.to)}"></div></div><p class="sub">Every day from the first to the last is set up for you. You can add or remove days later.</p>${S.addErr ? `<p class="formerr" role="alert">${I('alert','sm')}${esc(S.addErr)}</p>` : ''}<div><button type="button" class="btn btn--primary" data-act="createtrip">Create the trip</button></div>`); }
  if(k === 'chpass') return box('Change the passcode', `<div class="field"><label for="cp0">Current passcode</label><input id="cp0" type="password" class="input" autocomplete="current-password"></div>
    <div class="field"><label for="cp1">New passcode</label><input id="cp1" type="password" class="input" autocomplete="new-password"></div>
    <div class="field"><label for="cp2">Type it again</label><input id="cp2" type="password" class="input" autocomplete="new-password"></div>
    <p class="help">At least ${PASS_MIN} characters. Your passkey keeps working.</p>
    ${S.addErr ? `<p class="formerr" role="alert">${I('alert','sm')}${esc(S.addErr)}</p>` : ''}
    <div class="chips"><button type="button" class="btn btn--primary" data-act="chpass" ${S.lockBusy ? 'disabled' : ''}>${S.lockBusy ? 'Saving…' : 'Change it'}</button></div>`);
  if(k === 'token') return box('Connect GitHub', `<p>Trips are saved as files in a private repo on your GitHub account. It takes a few minutes, once:</p>
    <ol class="steps"><li>On GitHub, <a href="https://github.com/new?name=Trip-Tracker-data&visibility=private" target="_blank" rel="noopener">create a new repo</a> named Trip-Tracker-data. Choose <b>Private</b> and tick <b>Add a README file</b>.</li><li>Open <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener">GitHub, Settings, Fine-grained tokens</a>. Under Repository access pick only Trip-Tracker-data. Under Permissions set Contents to Read and write.</li><li>Copy the token and paste it below. Do this on each device; the token never leaves the device.</li></ol>
    <div class="field"><label for="trepo">Repo</label><input id="trepo" class="input num" value="${esc(sync.repo)}" autocomplete="off" spellcheck="false"></div>
    <div class="field"><label for="tok">Token</label><input id="tok" type="password" class="input num" placeholder="github_pat_" autocomplete="off" spellcheck="false"></div>
    <div class="field" style="max-width:16rem"><label for="texp">Token expires on</label><input id="texp" type="date" class="input" value="${esc(sync.expires)}" aria-describedby="texp-help"><span class="help" id="texp-help">GitHub shows it when you make the token. The app warns you two weeks before.</span></div>
    ${S.addErr ? `<p class="formerr" role="alert">${I('alert','sm')}${esc(S.addErr)}</p>` : ''}
    <div><button type="button" class="btn btn--primary" data-act="savetoken">Save and sync</button></div>`);
  if(k === 'key') return box('Google Maps key', `<div class="field"><label for="gk">Key</label><input id="gk" type="password" class="input num" placeholder="${gkey() ? 'Saved, ends in ' + esc(gkey().slice(-3)) + '. Paste a new one to replace it' : 'AIza…'}" autocomplete="off" spellcheck="false"></div><p class="sub">${sync.token ? 'Saved to your private data repo and synced to your devices.' : 'Saved in this browser. Connect GitHub to have it on every device.'} It is never put in a downloaded backup.</p>
    <details class="disclose"><summary>Map tiles key (optional)${I('down','sm')}</summary><div class="field"><label for="ck">CARTO key</label><input id="ck" type="password" class="input num" placeholder="${library.cartoApiKey ? 'Saved, ends in ' + esc(library.cartoApiKey.slice(-3)) + '. Paste a new one to replace it' : ''}" autocomplete="off" spellcheck="false"></div>${library.cartoApiKey ? '<div><button type="button" class="link" data-act="delcarto">Remove the CARTO key</button></div>' : ''}<p class="sub">Optional. The map uses free OpenStreetMap tiles without it. With a free CARTO key it switches to CARTO's cleaner light and dark styles.</p></details>
    <div><button type="button" class="btn btn--primary" data-act="savekey">Save the key</button></div>`);
  if(k === 'helper') return box('Short-link reader', `<p>A tiny script that runs free in your own Google account. It opens a short Google Maps or Amap (高德地图) link and tells the app where it leads.</p>
    <ol class="steps"><li>Open <a href="https://script.google.com/home/projects/create" target="_blank" rel="noopener">Google Apps Script, New project</a>.</li><li>Replace everything in the editor with the script below, then save.</li><li>Choose Deploy, New deployment, type Web app. Execute as Me, access Anyone. Deploy and allow access.</li><li>Copy the Web app URL and paste it below.</li></ol>
    <div class="field"><label for="hscript">Script</label><textarea id="hscript" class="input num codebox" rows="8" readonly>${esc(HELPER_SCRIPT)}</textarea></div>
    <div><button type="button" class="btn" data-act="copyscript">Copy the script</button></div>
    <div class="field"><label for="hurl">Web app URL</label><input id="hurl" class="input num" placeholder="https://script.google.com/macros/s/…/exec" autocomplete="off" spellcheck="false" value="${esc(library.helperUrl)}"></div>
    <div id="htest"></div>
    <div class="chips"><button type="button" class="btn btn--primary" data-act="savehelper">Save and test</button></div>`);
  if(k === 'confirm'){ const c = S.confirm; return box(c.title, `<p>${c.body}</p><div class="chips"><button type="button" class="btn btn--danger" data-act="confirmyes">${c.yes}</button><button type="button" class="btn" data-act="close">Keep it</button></div>`); }
  return '';
}
function pastCheckHTML(cs){
  if(!cs.length) return '';
  return `<ul class="facts">${cs.map(c => { const k = c.toLowerCase(); const g = library.cityCache[k]; const found = g && !g.miss; if(!g && !cityQueue.has(k)){ cityQueue.add(k); pumpCities(); } return `<li>${I(found ? 'check' : 'alert','sm')}${esc(c)}${found ? (g.country ? `, ${esc(g.country)}` : '') : g ? ', not found. Check the spelling' : ', looking it up…'}</li>`; }).join('')}</ul>`;
}
