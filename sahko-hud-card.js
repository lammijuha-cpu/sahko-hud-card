/* Sähkö HUD card for Home Assistant
 * type: custom:sahko-hud-card
 * Options: fuse (pääsulake A, oletus 25), car (Tessie-auton entity-etuliite, oletus navetta_patsy)
 */
const SAHKO_HUD_VERSION = '1.0.0';

function sahkoHudRender(states, cfg) {
  const S = (e) => states[e] || { state: 'unavailable', attributes: {} };
  const n = (e) => parseFloat(S(e).state);
  const fi = (x, d = 1) => (isNaN(x) ? '—' : x.toFixed(d).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0'));
  const hm = (iso) => { const d = new Date(iso); return isNaN(d) ? '—' : d.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' }); };
  const pol = (cx, cy, r, a) => { const t = (a - 90) * Math.PI / 180; return [cx + r * Math.cos(t), cy + r * Math.sin(t)]; };
  const arc = (cx, cy, r, a0, a1) => { const [x0, y0] = pol(cx, cy, r, a0), [x1, y1] = pol(cx, cy, r, a1); return `M${x0.toFixed(1)} ${y0.toFixed(1)} A${r} ${r} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${x1.toFixed(1)} ${y1.toFixed(1)}`; };
  const hex = (x, y, r, a = '') => { let p = []; for (let i = 0; i < 6; i++) { const t = Math.PI / 3 * i; p.push(`${(x + r * Math.cos(t)).toFixed(1)},${(y + r * Math.sin(t)).toFixed(1)}`); } return `<polygon points="${p.join(' ')}" ${a}/>`; };
  const title = (x, y, x2, t) => `<text x="${x}" y="${y}" fill="${C}" font-size="21" letter-spacing="6">${t}</text><line x1="${x}" y1="${y + 12}" x2="${x2}" y2="${y + 12}" stroke="${C}" stroke-width="1" opacity=".5"/>`;

  const FUSE = cfg.fuse || 25, PMAX = 3 * 230 * FUSE / 1000;
  const C = '#2fd4ff', DIM = '#0f3b52', TXT = '#8fc9e8', WH = '#e6f7ff', GRN = '#00ffa3', YEL = '#ffc83d', RED = '#ff3d6e';
  const CAR = 'sensor.' + (cfg.car || 'navetta_patsy') + '_';

  // ---------- data
  const np = S('sensor.nordpool_kwh_fi_eur_3_10_0').attributes;
  const price = n('sensor.nordpool_kwh_fi_eur_3_10_0') * 100;
  const avg = np.average * 100, pmin = np.min * 100, pmax = np.max * 100;
  const p = n('sensor.ams18c5_p');
  const I = [n('sensor.ams18c5_i1'), n('sensor.ams18c5_i2'), n('sensor.ams18c5_i3')];
  const U = [n('sensor.ams18c5_u1'), n('sensor.ams18c5_u2'), n('sensor.ams18c5_u3')];
  const imax = Math.max(...I), iw = I.indexOf(imax) + 1;
  const day = n('sensor.ams18c5_dayuse'), month = n('sensor.ams18c5_monthuse');
  const dcost = n('sensor.ams18c5_daycost'), mcost = n('sensor.ams18c5_monthcost');
  const mavg = mcost / month * 100;
  const peaks = [0, 1, 2].map(i => n('sensor.ams18c5_peaks' + i));
  const ch3 = S('sensor.ams18c5_pricescheapest3hr').state, ch1 = S('sensor.ams18c5_pricescheapest1hr').state;
  const ch3end = new Date(new Date(ch3).getTime() + 3 * 3600e3).toISOString();
  // car
  const cst = S(CAR + 'lataa').state, soc = n(CAR + 'akun_varaustaso'), lim = n('number.' + (cfg.car || 'navetta_patsy') + '_latausraja');
  const cpw = n(CAR + 'laturin_teho'), cadd = n(CAR + 'lisatty_latausenergia'), crng = n(CAR + 'akun_kantama');
  const cfull = S(CAR + 'aika_tayteen_lataukseen').state, camp = n('number.' + (cfg.car || 'navetta_patsy') + '_latausvirta');
  const CS = { charging: ['LATAA', GRN], starting: ['ALOITTAA', YEL], stopped: ['PYSÄYTETTY', YEL], complete: ['VALMIS', C], disconnected: ['EI KYTKETTY', TXT], no_power: ['EI VIRTAA', RED] };
  const [cTxt, cCol] = CS[cst] || ['EI TIETOA', TXT];

  let lvl, lc;
  if (isNaN(price)) { lvl = 'EI DATAA'; lc = TXT; }
  else if (price <= avg * 0.85 || price <= pmin + (avg - pmin) * 0.5) { lvl = 'EDULLINEN'; lc = GRN; }
  else if (price >= avg * 1.2) { lvl = 'KALLIS'; lc = RED; }
  else { lvl = 'NORMAALI'; lc = YEL; }
  const diff = (price - avg) / avg * 100;
  const load = p / PMAX, pc = load < 0.5 ? C : load < 0.8 ? YEL : RED;
  const iC = (i) => i / FUSE < 0.6 ? C : i / FUSE < 0.85 ? YEL : RED;

  let msg = [];
  if (lvl === 'KALLIS') msg.push(`Sähkö ${fi(diff, 0)} % yli päivän keskihinnan – siirrä lataus ja lämmitys halvimpaan jaksoon klo ${hm(ch3)}`);
  else if (lvl === 'EDULLINEN') msg.push(cst === 'charging' ? 'Edullinen hetki – auto latautuu halvalla sähköllä' : 'Edullinen hetki – hyvä aika ladata autoa ja lämmittää');
  else msg.push(`Hinta lähellä päivän keskitasoa · halvin 3 h jakso alkaa klo ${hm(ch3)}`);
  if (imax / FUSE > 0.85) msg.push(`VAROITUS: L${iw} ${fi(imax)} A / ${FUSE} A`);
  else msg.push(`Kuorma ${fi(load * 100, 0)} % · suurin vaihe L${iw} ${fi(imax)} A${cst === 'charging' ? ` · auto ${fi(cpw, 1)} kW` : ''}`);

  // ---------- svg
  const W = 1600, H = 1150, cx = 800, cy = 390, K = 1.12;
  const now = new Date();
  let o = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:calc(100vh - 64px);display:block;font-family:'Rajdhani','Orbitron','Share Tech Mono','DejaVu Sans Mono',monospace">
  <defs>
   <filter id="hg" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
   <radialGradient id="hc"><stop offset="0" stop-color="#0b4a6a" stop-opacity=".55"/><stop offset="1" stop-color="#03111a" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="#02080d"/>`;

  // frame
  o += `<g fill="none" stroke="${C}" stroke-width="2" opacity=".7">
   <path d="M15 75 V15 H125"/><path d="M1475 15 H1585 V75"/><path d="M15 1075 V1135 H125"/><path d="M1475 1135 H1585 V1075"/>
   <path d="M145 15 H530 l16 16 H1054 l16 -16 H1455" stroke-width="1" opacity=".6"/>
   <path d="M145 1135 H1455" stroke-width="1" opacity=".6"/>
   <path d="M40 760 H1560" stroke-width="1" opacity=".35" stroke-dasharray="6 6"/></g>
  <text x="800" y="25" fill="${C}" font-size="18" text-anchor="middle" letter-spacing="8">SÄHKÖ // KOTI</text>
  <text x="1550" y="52" fill="${TXT}" font-size="19" text-anchor="end" letter-spacing="2">${now.toLocaleDateString('fi-FI')}  ${now.toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' })}</text>`;

  // ---------- center ring
  const r = (v) => v * K;
  o += `<circle cx="${cx}" cy="${cy}" r="${r(250)}" fill="none" stroke="${C}" stroke-width="1" stroke-dasharray="2 9" opacity=".6"/>
  <circle cx="${cx}" cy="${cy}" r="${r(238)}" fill="none" stroke="${DIM}" stroke-width="1.5"/>
  <circle cx="${cx}" cy="${cy}" r="${r(140)}" fill="url(#hc)"/>`;
  for (let a = -135; a <= 135; a += 4.5) { const big = Math.round((a + 135) / 4.5) % 10 === 0; const [x0, y0] = pol(cx, cy, r(big ? 212 : 218), a), [x1, y1] = pol(cx, cy, r(228), a); o += `<line x1="${x0.toFixed(1)}" y1="${y0.toFixed(1)}" x2="${x1.toFixed(1)}" y2="${y1.toFixed(1)}" stroke="${(a + 135) / 270 <= load ? pc : DIM}" stroke-width="${big ? 3.5 : 2}"/>`; }
  for (let k = 0; k <= 15; k += 5) { const [x, y] = pol(cx, cy, r(264), -135 + 270 * k / PMAX); o += `<text x="${x.toFixed(0)}" y="${(y + 6).toFixed(0)}" fill="${TXT}" font-size="17" text-anchor="middle">${k}</text>`; }
  o += `<path d="${arc(cx, cy, r(196), -135, 135)}" fill="none" stroke="${DIM}" stroke-width="20"/>`;
  if (load > 0) o += `<path d="${arc(cx, cy, r(196), -135, -135 + 270 * Math.min(load, 1))}" fill="none" stroke="${pc}" stroke-width="20" filter="url(#hg)"/>`;
  o += `<g opacity=".8"><circle cx="${cx}" cy="${cy}" r="${r(172)}" fill="none" stroke="${C}" stroke-width="3" stroke-dasharray="48 16 5 16"><animateTransform attributeName="transform" type="rotate" from="0 ${cx} ${cy}" to="360 ${cx} ${cy}" dur="40s" repeatCount="indefinite"/></circle>
  <circle cx="${cx}" cy="${cy}" r="${r(124)}" fill="none" stroke="${C}" stroke-width="1" stroke-dasharray="1 6" opacity=".7"><animateTransform attributeName="transform" type="rotate" from="360 ${cx} ${cy}" to="0 ${cx} ${cy}" dur="60s" repeatCount="indefinite"/></circle></g>`;
  [[-165, -75], [-45, 45], [75, 165]].forEach(([a0, a1], i) => {
    const f = Math.min(I[i] / FUSE, 1);
    o += `<path d="${arc(cx, cy, r(150), a0, a1)}" fill="none" stroke="${DIM}" stroke-width="12"/>`;
    if (f > 0) o += `<path d="${arc(cx, cy, r(150), a0, a0 + (a1 - a0) * f)}" fill="none" stroke="${iC(I[i])}" stroke-width="12" filter="url(#hg)"/>`;
    const [lx, ly] = pol(cx, cy, r(128), (a0 + a1) / 2);
    o += `<text x="${lx.toFixed(0)}" y="${(ly + 6).toFixed(0)}" fill="${iC(I[i])}" font-size="18" text-anchor="middle">L${i + 1}</text>`;
  });
  o += `<text x="${cx}" y="${cy - 52}" fill="${TXT}" font-size="20" text-anchor="middle" letter-spacing="5">TEHO NYT</text>
  <text x="${cx}" y="${cy + 38}" fill="${pc}" font-size="112" font-weight="700" text-anchor="middle" filter="url(#hg)">${fi(p, 2)}</text>
  <text x="${cx}" y="${cy + 74}" fill="${C}" font-size="24" text-anchor="middle" letter-spacing="3">kW · ${fi(load * 100, 0)} %</text>`;
  o += `<g fill="none" stroke="${C}" stroke-width="1" opacity=".35">${hex(500, 150, 18)}${hex(531, 168, 18)}${hex(500, 186, 18)}${hex(1080, 640, 18)}${hex(1049, 658, 18)}${hex(1080, 676, 18)}</g>`;

  // ---------- left: price
  const L = 50, LE = 470;
  o += title(L, 90, LE, 'PÖRSSIHINTA');
  o += `<text x="${L}" y="200" fill="${lc}" font-size="104" font-weight="700" filter="url(#hg)">${fi(price, 1)}<tspan fill="${TXT}" font-size="26" font-weight="400" dx="12">c/kWh</tspan></text>
  <rect x="${L}" y="222" width="190" height="36" fill="${lc}" fill-opacity=".15" stroke="${lc}"/>
  <text x="${L + 95}" y="248" fill="${lc}" font-size="21" text-anchor="middle" letter-spacing="3">${lvl}</text>
  <text x="${LE}" y="248" fill="${TXT}" font-size="20" text-anchor="end">${isNaN(diff) ? '' : (diff >= 0 ? '+' : '') + fi(diff, 0) + ' % vs. ka.'}</text>`;
  [['Keskihinta tänään', fi(avg, 1) + ' c'], ['Min / Max', fi(pmin, 1) + ' / ' + fi(pmax, 1) + ' c'], ['Halvin 3 h jakso', hm(ch3) + '–' + hm(ch3end)], ['Halvin tunti', 'klo ' + hm(ch1)]]
    .forEach(([k, v], i) => { const y = 310 + i * 44; o += `<text x="${L}" y="${y}" fill="${TXT}" font-size="22">${k}</text><text x="${LE}" y="${y}" fill="${WH}" font-size="22" text-anchor="end">${v}</text><line x1="${L}" y1="${y + 13}" x2="${LE}" y2="${y + 13}" stroke="${DIM}"/>`; });
  o += `<text x="${L}" y="530" fill="${TXT}" font-size="18" letter-spacing="2">KUUKAUDEN KESKIHINTA</text>
  <text x="${L}" y="590" fill="${WH}" font-size="50" font-weight="700">${fi(mavg, 1)}<tspan fill="${TXT}" font-size="22" font-weight="400" dx="10">c/kWh</tspan></text>
  <text x="${L}" y="625" fill="${TXT}" font-size="16">kuukauden kustannus ÷ kulutus (AMS)</text>`;

  // ---------- right: consumption + cost
  const R = 1135, RE = 1550;
  o += title(R, 90, RE, 'KULUTUS &amp; KUSTANNUS');
  o += `<text x="${R}" y="135" fill="${TXT}" font-size="19">TÄNÄÄN</text>
  <text x="${R}" y="195" fill="${WH}" font-size="58" font-weight="700" filter="url(#hg)">${fi(day, 1)}<tspan fill="${TXT}" font-size="22" font-weight="400" dx="8">kWh</tspan></text>
  <text x="${RE}" y="195" fill="${C}" font-size="40" text-anchor="end">${fi(dcost, 2)} €</text>
  <text x="${R}" y="245" fill="${TXT}" font-size="19">KUUKAUSI</text>
  <text x="${R}" y="305" fill="${WH}" font-size="46" font-weight="700">${fi(month, 0)}<tspan fill="${TXT}" font-size="20" font-weight="400" dx="8">kWh</tspan></text>
  <text x="${RE}" y="305" fill="${YEL}" font-size="50" font-weight="700" text-anchor="end" filter="url(#hg)">${fi(mcost, 0)} €</text>
  <text x="${R}" y="358" fill="${TXT}" font-size="18" letter-spacing="2">TEHOHUIPUT (kk, kWh/h)</text>`;
  peaks.forEach((v, i) => { const x = R + i * 140; o += hex(x + 24, 398, 22, `fill="none" stroke="${C}" opacity=".6"`) + `<text x="${x + 24}" y="405" fill="${C}" font-size="17" text-anchor="middle">${i + 1}</text><text x="${x + 56}" y="408" fill="${WH}" font-size="27">${fi(v, 1)}</text>`; });
  o += `<text x="${R}" y="470" fill="${TXT}" font-size="18" letter-spacing="2">VAIHEET</text>`;
  I.forEach((i, k) => {
    const y = 510 + k * 66, f = Math.min(i / FUSE, 1);
    o += `<text x="${R}" y="${y}" fill="${C}" font-size="24">L${k + 1}</text>
    <rect x="${R + 50}" y="${y - 18}" width="245" height="18" fill="none" stroke="${DIM}"/>
    <rect x="${R + 50}" y="${y - 18}" width="${(245 * f).toFixed(1)}" height="18" fill="${iC(i)}" opacity=".85" filter="url(#hg)"/>
    <text x="${RE}" y="${y}" fill="${WH}" font-size="24" text-anchor="end">${fi(i, 1)} A</text>
    <text x="${R + 50}" y="${y + 24}" fill="${TXT}" font-size="16">${fi(U[k], 0)} V · ${fi(i / FUSE * 100, 0)} % sulakkeesta</text>`;
  });

  // ---------- bottom left: price chart
  const raw = np.raw_today || [];
  o += title(L, 800, 760, 'HINTA TÄNÄÄN 00–24  (c/kWh)');
  if (raw.length) {
    const x0 = L + 40, w = 670, y0 = 1040, h = 190, mx = Math.max(...raw.map(q => q.value), 0.0001), bw = w / raw.length;
    [0.5, 1].forEach(f => { const v = mx * 100 * f, y = y0 - h * f; o += `<line x1="${x0}" y1="${y}" x2="${x0 + w}" y2="${y}" stroke="${DIM}" stroke-dasharray="3 5"/><text x="${x0 - 8}" y="${y + 6}" fill="${TXT}" font-size="15" text-anchor="end">${fi(v, 0)}</text>`; });
    o += `<line x1="${x0}" y1="${y0}" x2="${x0 + w}" y2="${y0}" stroke="${C}" opacity=".5"/>`;
    raw.forEach((q, i) => {
      const v = q.value * 100, bh = Math.max(1, q.value / mx * h), cur = new Date(q.start) <= now && now < new Date(q.end);
      const col = v >= avg * 1.2 ? RED : v <= avg * 0.85 ? GRN : YEL;
      o += `<rect x="${(x0 + i * bw).toFixed(1)}" y="${(y0 - bh).toFixed(1)}" width="${Math.max(bw - 1.5, 1).toFixed(1)}" height="${bh.toFixed(1)}" fill="${cur ? '#ffffff' : col}" opacity="${cur ? 1 : 0.6}"${cur ? ' filter="url(#hg)"' : ''}/>`;
    });
    [0, 6, 12, 18, 24].forEach(hh => o += `<text x="${x0 + w * hh / 24}" y="${y0 + 24}" fill="${TXT}" font-size="16" text-anchor="middle">${hh}</text>`);
  }

  // ---------- bottom right: car
  const CX = 860, CE = 1550;
  o += title(CX, 800, CE, 'AUTO // LATAUS');
  o += `<rect x="${CX}" y="828" width="230" height="40" fill="${cCol}" fill-opacity=".15" stroke="${cCol}"/>
  <text x="${CX + 115}" y="856" fill="${cCol}" font-size="23" text-anchor="middle" letter-spacing="3">${cTxt}</text>
  <text x="${CE}" y="858" fill="${cst === 'charging' ? GRN : TXT}" font-size="26" text-anchor="end">${cst === 'charging' ? fi(cpw, 1) + ' kW · ' + fi(camp, 0) + ' A' : 'Raja ' + fi(lim, 0) + ' %'}</text>`;
  // battery bar
  const bx = CX, by = 895, bwid = 520, bh2 = 70, sf = Math.min(Math.max(soc / 100, 0), 1);
  const bc = soc < 20 ? RED : soc < 50 ? YEL : GRN;
  o += `<rect x="${bx}" y="${by}" width="${bwid}" height="${bh2}" fill="none" stroke="${C}" stroke-width="2"/>
  <rect x="${bx + bwid}" y="${by + 20}" width="12" height="30" fill="${C}"/>`;
  for (let s = 0; s < 20; s++) { const on = (s + 1) / 20 <= sf + 0.001; o += `<rect x="${(bx + 6 + s * (bwid - 12) / 20).toFixed(1)}" y="${by + 6}" width="${((bwid - 12) / 20 - 4).toFixed(1)}" height="${bh2 - 12}" fill="${on ? bc : DIM}" opacity="${on ? 0.9 : 0.5}"${on ? ' filter="url(#hg)"' : ''}/>`; }
  if (!isNaN(lim)) { const lx = bx + 6 + (bwid - 12) * lim / 100; o += `<line x1="${lx}" y1="${by - 10}" x2="${lx}" y2="${by + bh2 + 10}" stroke="${WH}" stroke-width="2" stroke-dasharray="4 3"/><text x="${lx}" y="${by - 14}" fill="${WH}" font-size="15" text-anchor="middle">${fi(lim, 0)} %</text>`; }
  o += `<text x="${CE}" y="${by + 54}" fill="${bc}" font-size="58" font-weight="700" text-anchor="end" filter="url(#hg)">${fi(soc, 0)}<tspan font-size="26" dx="4">%</tspan></text>`;
  [['Kantama', fi(crng, 0) + ' km'], ['Lisätty', fi(cadd, 1) + ' kWh'], [cst === 'charging' ? 'Täynnä' : 'Kaapeli', cst === 'charging' ? 'klo ' + hm(cfull) : (S('binary_sensor.' + (cfg.car || 'navetta_patsy') + '_latauskaapeli').state === 'on' ? 'kytketty' : 'irti')]]
    .forEach(([k, v], i) => { const x = CX + i * 235; o += `<text x="${x}" y="1010" fill="${TXT}" font-size="18">${k}</text><text x="${x}" y="1045" fill="${WH}" font-size="30">${v}</text>`; });

  // ---------- status line
  o += `<text x="${cx}" y="725" fill="${C}" font-size="23" text-anchor="middle">▸ ${msg[0]}</text>
  <text x="${cx}" y="1100" fill="${imax / FUSE > 0.85 ? RED : TXT}" font-size="19" text-anchor="middle">${msg[1]}</text>`;
  o += `</svg>`;
  return o;
}

class SahkoHudCard extends HTMLElement {
  setConfig(config) {
    this._cfg = config || {};
    if (!this._root) {
      this._root = this.attachShadow({ mode: 'open' });
      this._root.innerHTML = `<style>:host{display:block}ha-card{background:#02080d;border:none;border-radius:0;box-shadow:none;overflow:hidden}#e{padding:12px;color:#ff3d6e;font-family:monospace}</style><ha-card><div id="c"></div></ha-card>`;
    }
    this._sig = null;
  }
  set hass(hass) {
    this._hass = hass;
    const car = this._cfg.car || 'navetta_patsy';
    const ids = Object.keys(hass.states).filter(e => e.startsWith('sensor.ams18c5_') || e.startsWith('sensor.nordpool_') || e.includes(car));
    const sig = ids.map(e => hass.states[e].last_updated).join('|');
    if (sig === this._sig) return;
    this._sig = sig;
    this._render();
  }
  _render() {
    if (!this._hass || !this._root) return;
    const now = Date.now();
    if (this._last && now - this._last < 2000) { clearTimeout(this._t); this._t = setTimeout(() => this._render(), 2000); return; }
    this._last = now;
    const c = this._root.getElementById('c');
    try { c.innerHTML = sahkoHudRender(this._hass.states, this._cfg); }
    catch (err) { c.innerHTML = `<div id="e">Sähkö HUD -virhe: ${err.message}</div>`; }
  }
  connectedCallback() { this._clock = setInterval(() => this._render(), 30000); }
  disconnectedCallback() { clearInterval(this._clock); }
  getCardSize() { return 12; }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  static getStubConfig() { return { fuse: 25 }; }
}

if (!customElements.get('sahko-hud-card')) customElements.define('sahko-hud-card', SahkoHudCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'sahko-hud-card', name: 'Sähkö HUD', description: 'Futuristinen sähkönäkymä: pörssihinta, teho, vaiheet, kustannukset ja auton lataus' });
console.info(`%c SAHKO-HUD %c v${SAHKO_HUD_VERSION} `, 'color:#02080d;background:#2fd4ff', 'color:#2fd4ff;background:#02080d');
