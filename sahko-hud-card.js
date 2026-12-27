/* Sähkö HUD card for Home Assistant
 * type: custom:sahko-hud-card
 * Options: fuse (pääsulake A, oletus 25), car (Tessie-auton entity-etuliite, oletus navetta_patsy)
 */
const SAHKO_HUD_VERSION = '1.2.0';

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
  const ch6 = S('sensor.ams18c5_pricescheapest6hr').state, ch6end = new Date(new Date(ch6).getTime() + 6 * 3600e3);
  const ch3end = new Date(new Date(ch3).getTime() + 3 * 3600e3).toISOString();
  // car
  const cst = S(CAR + 'lataa').state, soc = n(CAR + 'akun_varaustaso'), lim = n('number.' + (cfg.car || 'navetta_patsy') + '_latausraja');
  const cpw = n(CAR + 'laturin_teho'), cadd = n(CAR + 'lisatty_latausenergia'), crng = n(CAR + 'akun_kantama');
  const cfull = S(CAR + 'aika_tayteen_lataukseen').state, camp = n('number.' + (cfg.car || 'navetta_patsy') + '_latausvirta');
  const CS = { charging: ['LATAA', GRN], starting: ['ALOITTAA', YEL], stopped: ['PYSÄYTETTY', YEL], complete: ['VALMIS', C], disconnected: ['EI KYTKETTY', TXT], no_power: ['EI VIRTAA', RED] };
  const [cTxt, cCol] = CS[cst] || ['EI TIETOA', TXT];

  // Hintarajat ja pylväiden värit kuten Sähkö-taulussa: alle 10 vihreä, 10-20 keltainen, vähintään 20 punainen (c/kWh)
  const PC = (v) => (v >= 20 ? '#c62828' : v >= 10 ? '#f9a825' : '#2e7d32');
  let lvl, lc;
  if (isNaN(price)) { lvl = 'EI DATAA'; lc = TXT; }
  else if (price >= 20) { lvl = 'KALLIS'; lc = '#ef5350'; }
  else if (price >= 10) { lvl = 'NORMAALI'; lc = '#f9a825'; }
  else { lvl = 'EDULLINEN'; lc = '#66bb6a'; }
  const diff = avg >= 1 ? (price - avg) / avg * 100 : NaN;
  const load = p / PMAX, pc = load < 0.5 ? C : load < 0.8 ? YEL : RED;
  const iC = (i) => i / FUSE < 0.6 ? C : i / FUSE < 0.85 ? YEL : RED;

  let msg = [];
  const c3 = new Date(ch3), c3txt = isNaN(c3) ? '' : c3 <= new Date() ? 'halvin 3 h jakso on nyt' : `halvin 3 h jakso alkaa klo ${hm(ch3)}`;
  if (lvl === 'EI DATAA') msg.push('Hintatieto puuttuu');
  else if (lvl === 'KALLIS') msg.push(`Sähkö on kallista${c3txt ? ' – ' + c3txt : ''}`);
  else if (lvl === 'EDULLINEN') msg.push(cst === 'charging' ? 'Edullinen hetki – auto latautuu halvalla sähköllä' : 'Edullinen hetki – hyvä aika ladata autoa ja lämmittää');
  else msg.push(`Hinta normaali${c3txt ? ' · ' + c3txt : ''}`);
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
  [['Keskihinta tänään', fi(avg, 1) + ' c'], ['Min / Max', fi(pmin, 1) + ' / ' + fi(pmax, 1) + ' c'], ['Halvin 3 h jakso', hm(ch3) + '–' + hm(ch3end)], ['Halvin 6 h jakso', hm(ch6) + '–' + hm(ch6end)], ['Halvin tunti', 'klo ' + hm(ch1)]]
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

  // ---------- bottom left: price chart (tänään ja huomenna)
  const raw = [...(np.raw_today || []), ...(np.raw_tomorrow || [])].filter(q => q.value != null);
  o += title(L, 800, 760, 'HINTA TÄNÄÄN JA HUOMENNA  (c/kWh)');
  if (raw.length) {
    const x0 = L + 40, w = 670, y0 = 1035, h = 175;
    const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    const d1 = new Date(d0); d1.setDate(d1.getDate() + 1);
    const d2 = new Date(d0); d2.setDate(d2.getDate() + 2);
    const X = (t) => x0 + w * (t - d0) / (d2 - d0);
    const top = Math.max(1, ...raw.map(q => q.value * 100));
    const st = [1, 2, 5, 10, 20, 50, 100, 200].find(k => top / k <= 4) || 500, mx = Math.ceil(top / st - 1e-9) * st;
    for (let v = 0; v <= mx; v += st) { const y = y0 - h * v / mx; o += `<line x1="${x0}" y1="${y.toFixed(1)}" x2="${x0 + w}" y2="${y.toFixed(1)}" stroke="${v ? DIM : C}" opacity="${v ? 1 : 0.5}"/><text x="${x0 - 8}" y="${(y + 6).toFixed(1)}" fill="${TXT}" font-size="17" text-anchor="end">${v}</text>`; }
    raw.forEach(q => {
      const v = q.value * 100, a = X(new Date(q.start)), bw = X(new Date(q.end)) - a, bh = Math.max(0, v / mx * h);
      if (bh > 0 && a >= x0 - 0.1 && a < x0 + w) o += `<rect x="${a.toFixed(1)}" y="${(y0 - bh).toFixed(1)}" width="${Math.max(bw - 0.8, 1).toFixed(1)}" height="${bh.toFixed(1)}" fill="${PC(v)}"/>`;
    });
    [d0, d1].forEach((d, k) => [0, 6, 12, 18].forEach(hh => { const t = new Date(d); t.setHours(hh); o += `<text x="${X(t).toFixed(1)}" y="${y0 + 22}" fill="${hh ? TXT : WH}" font-size="16" text-anchor="${hh || k ? 'middle' : 'start'}">${hh ? hh : d.getDate() + '.' + (d.getMonth() + 1) + '.'}</text>`; }));
    o += `<line x1="${X(d1).toFixed(1)}" y1="${y0 - h}" x2="${X(d1).toFixed(1)}" y2="${y0}" stroke="${TXT}" opacity=".45"/>`;
    if (!(np.raw_tomorrow || []).length) o += `<text x="${(X(d1) + w / 4).toFixed(1)}" y="${y0 - h / 2}" fill="${TXT}" font-size="18" text-anchor="middle">Huominen puuttuu vielä</text>`;
    const nx = X(now), lx = Math.min(Math.max(nx, x0 + 24), x0 + w - 24);
    o += `<line x1="${nx.toFixed(1)}" y1="${y0 - h - 12}" x2="${nx.toFixed(1)}" y2="${y0}" stroke="${C}" stroke-width="2" stroke-dasharray="6 5"/><rect x="${(lx - 24).toFixed(1)}" y="${y0 - h - 34}" width="48" height="24" rx="3" fill="${C}"/><text x="${lx.toFixed(1)}" y="${y0 - h - 16}" fill="#02080d" font-size="17" font-weight="700" text-anchor="middle">Nyt</text>`;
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

/* Sähkökehät: tontin kulutus kohteittain sisäkkäisinä kehinä sekä vaihevirrat kohteittain
 * type: custom:sahko-kehat-card
 * Options: fuse (oletus 25), car (oletus navetta_patsy), view (nyt | tanaan | eilen), meters, waiting
 * meters: lista { name, color, power: [3], energy: [3], current: [3], car: true jos auton syöttö kulkee mittarin läpi }
 */
const KEHAT_METERS = [
  { name: 'Tupa', color: '#3d9bff', ...['power', 'energy', 'current'].reduce((o, k) => ({ ...o, [k]: [1, 2, 3].map(i => `sensor.tupa_mittari_vaihe${i}_${k}`) }), {}) },
];
const KEHAT_WAITING = ['Navetta', 'Kuivaaja', 'Paja'];
const KEHAT_GRID = { power: 'sensor.ams18c5_p', energy: 'sensor.ams18c5_tpi', current: [1, 2, 3].map(i => 'sensor.ams18c5_i' + i) };
const KEHAT_COL = { total: '#7f9fb3', car: '#ff8a3d', rest: '#00d6a3', extra: ['#ffc83d', '#c58cff', '#ff7fb5', '#9be15d'] };

function kehatCfg(cfg) {
  const car = cfg.car || 'navetta_patsy';
  const meters = (cfg.meters || KEHAT_METERS).map((m, i) => ({ ...m, color: m.color || KEHAT_COL.extra[i % KEHAT_COL.extra.length] }));
  return { fuse: cfg.fuse || 25, car, meters, waiting: cfg.waiting || KEHAT_WAITING, carEnergy: `sensor.${car}_lisatty_latausenergia` };
}

// Jakaa kokonaismäärän: mittarit, auto kotona ja loput. Auto lasketaan mukaan vain, jos se mahtuu siihen syöttöön, josta sen pitäisi tulla.
function kehatSplit(total, meterVals, meters, carVal, home) {
  const sum = meterVals.reduce((a, b) => a + b, 0);
  const via = meters.findIndex(m => m.car);
  const room = via >= 0 ? meterVals[via] : total - sum;
  const car = carVal > 0 && room > 0 && (home || carVal <= room * 1.05 + 0.05) ? Math.min(carVal, room) : 0;
  const vals = meterVals.map((v, i) => (i === via ? v - car : v));
  return { total, vals, car, rest: Math.max(0, total - sum - (via >= 0 ? 0 : car)) };
}

function kehatNow(states, k) {
  const num = (e, kilo) => { const s = states[e]; if (!s) return NaN; const v = parseFloat(s.state); return kilo && s.attributes.unit_of_measurement === 'W' ? v / 1000 : v; };
  const sum3 = (a) => a.reduce((x, e) => x + num(e, true), 0);
  const c = 'sensor.' + k.car + '_';
  const v = num(c + 'laturin_jannite'), a = num(c + 'laturin_virta'), kw = num(c + 'laturin_teho');
  // Pikalaturilla vaihtovirta on 0 A, joten muualla tehty pikalataus jää pois.
  const ph = v > 0 && a > 0 ? Math.min(3, Math.max(1, Math.round(kw / (v * a / 1000)))) : 0;
  const carKw = ph ? v * a * ph / 1000 : 0;
  // Tessie päivittyy hitaammin kuin mittarit, joten hetkellisessä vertailussa sallitaan väljyyttä.
  const mp = k.meters.map(m => sum3(m.power)), tot = num(KEHAT_GRID.power, true), via = k.meters.findIndex(m => m.car);
  const loc = (states[`device_tracker.${k.car}_sijainti`] || {}).state;
  const home = carKw > 0 && (!loc || loc === 'unknown' || loc === 'unavailable' || loc === 'home') && carKw <= (via >= 0 ? mp[via] : tot - mp.reduce((x, y) => x + y, 0)) * 1.25 + 0.5;
  const power = kehatSplit(tot, mp, k.meters, home ? carKw : 0, home);
  const carA = power.car > 0 && ph === 3 ? a : 0;
  const phases = [0, 1, 2].map(i => kehatSplit(num(KEHAT_GRID.current[i]), k.meters.map(m => num(m.current[i])), k.meters, carA, home));
  return { power, phases };
}

function kehatSumStats(stats, k) {
  const by = (id) => { const o = {}; (stats[id] || []).forEach(r => { o[+new Date(r.start)] = r.change || 0; }); return o; };
  const grid = by(KEHAT_GRID.energy), car = by(k.carEnergy), ms = k.meters.map(m => m.energy.map(by));
  const out = { total: 0, vals: k.meters.map(() => 0), car: 0, rest: 0, rows: 0 };
  Object.keys(grid).forEach(t => {
    const s = kehatSplit(grid[t], ms.map(p => p.reduce((a, o) => a + (o[t] || 0), 0)), k.meters, car[t] || 0);
    out.total += s.total; out.car += s.car; out.rest += s.rest; s.vals.forEach((v, i) => { out.vals[i] += v; }); out.rows++;
  });
  return out;
}

function kehatRender(k, view, data, phases, note) {
  const esc = (s) => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
  const fi = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d).replace('.', ',') : '—');
  const unit = view === 'nyt' ? 'kW' : 'kWh', dec = view === 'nyt' ? 2 : 1;
  const parts = (d) => [...k.meters.map((m, i) => ({ name: m.name, color: m.color, v: d ? d.vals[i] : NaN })),
    { name: 'Auto kotona', color: KEHAT_COL.car, v: d ? d.car : NaN }, { name: k.meters.length > 1 ? 'Muu kulutus' : 'Muut rakennukset', color: KEHAT_COL.rest, v: d ? d.rest : NaN }];
  const total = data ? data.total : NaN, rows = [{ name: 'Koko tontti', color: KEHAT_COL.total, v: total }, ...parts(data)];
  const step = Math.min(21, 78 / (rows.length - 1)), sw = step * 0.72;
  const share = (v) => (total > 0 && Number.isFinite(v) ? Math.min(100, Math.max(0, v / total * 100)) : NaN);
  let svg = '';
  rows.forEach((r, i) => {
    const rad = 136 - i * step, s = share(r.v);
    svg += `<circle cx="150" cy="150" r="${rad.toFixed(1)}" stroke="#0f2c3d" stroke-width="${sw.toFixed(1)}"/>`;
    if (s > 0) svg += `<circle cx="150" cy="150" r="${rad.toFixed(1)}" stroke="${r.color}" stroke-width="${sw.toFixed(1)}" pathLength="100" stroke-dasharray="${s.toFixed(2)} 100"/>`;
  });
  const tabs = [['nyt', 'Nyt'], ['tanaan', 'Tänään'], ['eilen', 'Eilen']].map(([v, t]) => `<button type="button" data-v="${v}" aria-pressed="${v === view}">${t}</button>`).join('');
  const table = rows.map(r => `<tr><td><i style="background:${r.color}"></i>${esc(r.name)}</td><td>${fi(r.v, dec)} ${unit}</td><td>${fi(share(r.v), 0)} %</td></tr>`).join('');
  const bars = phases.map((p, i) => {
    const f = p.total / k.fuse, col = f < 0.6 ? '#2fd4ff' : f < 0.85 ? '#ffc83d' : '#ff5c84', max = Math.max(k.fuse, p.total || 0), ps = parts(p);
    const seg = ps.filter(q => q.v > 0.05).map(q => `<b style="width:${(q.v / max * 100).toFixed(1)}%;background:${q.color}"></b>`).join('');
    return `<div class="ph"><div class="pt"><span>L${i + 1}</span><span style="color:${col}">${fi(p.total)} A<small>${fi(f * 100, 0)} % / ${k.fuse} A</small></span></div><div class="bar">${seg}</div>
      <div class="pl">${ps.map(q => `<span><i style="background:${q.color}"></i>${esc(q.name)} ${fi(q.v)} A</span>`).join('')}</div></div>`;
  }).join('');
  return `<div class="tabs" role="group" aria-label="Aikaväli">${tabs}</div><div class="grid"><section>
    <div class="ring"><svg viewBox="0 0 300 300" aria-hidden="true"><g fill="none" transform="rotate(-90 150 150)">${svg}</g></svg><div class="mid"><strong>${fi(total, dec)}</strong><span>${unit}</span></div></div>
    <table>${table}</table>${note ? `<p>${esc(note)}</p>` : ''}${k.waiting.length ? `<p>Odottaa mittaria: ${k.waiting.map(esc).join(', ')}</p>` : ''}</section>
    <section><h3>Vaiheet nyt</h3>${bars}</section></div>`;
}

const KEHAT_CSS = `:host{display:block}ha-card{display:block;background:#02080d;border:none;box-shadow:none;color:#e6f7ff;padding:16px;container-type:inline-size;font-variant-numeric:tabular-nums}
.tabs{display:flex;gap:8px;margin-bottom:16px}button{flex:1;min-height:44px;font:inherit;font-size:16px;color:#8fc9e8;background:none;border:1px solid #1b5674;border-radius:4px;cursor:pointer}
button[aria-pressed=true]{color:#02080d;background:#2fd4ff;border-color:#2fd4ff;font-weight:600}button:focus-visible{outline:2px solid #fff;outline-offset:2px}
.ring{position:relative;max-width:300px;margin:0 auto 14px}.ring svg{display:block;width:100%}.mid{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.15}
.mid strong{font-size:26px}.mid span{color:#8fc9e8;font-size:15px}table{width:100%;border-collapse:collapse;font-size:17px}td{padding:8px 0;border-top:1px solid #0f3b52}tr:first-child td{border-top:none}
td+td{text-align:right;white-space:nowrap}td:last-child{color:#8fc9e8;width:58px}i{display:inline-block;width:11px;height:11px;border-radius:2px;margin-right:8px}p{color:#8fc9e8;font-size:14px;margin:10px 0 0}
h3{font-size:18px;font-weight:600;color:#2fd4ff;margin:24px 0 12px}.ph{margin-bottom:18px}.pt{display:flex;justify-content:space-between;font-size:20px;font-weight:600}.pt small{color:#8fc9e8;font-weight:400;font-size:14px;margin-left:10px}
.bar{display:flex;gap:2px;height:18px;background:#0f2c3d;margin:6px 0;overflow:hidden}.bar b{display:block;flex:none}.pl{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:14px;color:#b9dff2}.pl i{width:9px;height:9px;margin-right:5px}
@container (min-width:720px){.grid{display:grid;grid-template-columns:1fr 1fr;gap:40px}h3{margin-top:0}}`;

class SahkoKehatCard extends HTMLElement {
  setConfig(config) {
    this._k = kehatCfg(config || {});
    this._view = this._view || ({ nyt: 1, tanaan: 1, eilen: 1 }[(config || {}).view] ? config.view : 'nyt');
    this._stats = {}; this._sig = null;
    if (!this._root) {
      this._root = this.attachShadow({ mode: 'open' });
      this._root.innerHTML = `<style>${KEHAT_CSS}</style><ha-card><div id="c"></div></ha-card>`;
      this._root.addEventListener('click', (ev) => {
        const b = ev.target.closest('button[data-v]'); if (!b) return;
        this._view = b.dataset.v; this._load(); this._render();
        const nb = this._root.querySelector(`button[data-v="${this._view}"]`); if (nb) nb.focus();
      });
    }
    if (this._hass) { this._load(); this._render(); }
  }
  set hass(hass) {
    const first = !this._hass; this._hass = hass;
    if (!this._k) return;
    const k = this._k, c = `sensor.${k.car}_laturin_`;
    const ids = [KEHAT_GRID.power, ...KEHAT_GRID.current, ...k.meters.flatMap(m => [...m.power, ...m.current]), c + 'teho', c + 'virta', c + 'jannite', `device_tracker.${k.car}_sijainti`];
    const sig = ids.map(e => (hass.states[e] || {}).state).join('|');
    if (first) this._load();
    if (sig === this._sig) return;
    this._sig = sig;
    if (this._timer) return;
    const wait = Math.max(0, 2000 - (Date.now() - (this._last || 0)));
    this._timer = setTimeout(() => { this._timer = null; this._render(); }, wait);
  }
  async _load() {
    const view = this._view, k = this._k;
    if (view === 'nyt' || !this._hass) return;
    const mid = new Date(); mid.setHours(0, 0, 0, 0);
    const day = +mid, old = this._stats[view];
    if (old && old.day === day && Date.now() - old.at < (old.data ? 290000 : 30000)) return;
    const slot = this._stats[view] = { day, at: Date.now(), data: old && old.day === day ? old.data : null };
    const prev = new Date(mid); prev.setDate(prev.getDate() - 1);
    const hour = new Date(); hour.setMinutes(0, 0, 0);
    const get = (period, a, b) => this._hass.callWS({ type: 'recorder/statistics_during_period', start_time: a.toISOString(), ...(b ? { end_time: b.toISOString() } : {}), statistic_ids: [KEHAT_GRID.energy, k.carEnergy, ...k.meters.flatMap(m => m.energy)], period, types: ['change'], units: { energy: 'kWh' } });
    try {
      if (view === 'eilen') slot.data = kehatSumStats(await get('hour', prev, mid), k);
      else {
        // Valmiit tunnit tuntitilastosta, kuluva tunti 5 minuutin tilastosta yhteen laskettuna.
        const [h, m] = await Promise.all([+hour > day ? get('hour', mid, hour) : {}, get('5minute', hour)]);
        const all = { ...h };
        Object.keys(m).forEach(id => { all[id] = [...(all[id] || []).filter(r => +new Date(r.start) < +hour), { start: +hour, change: m[id].reduce((a, r) => a + (r.change || 0), 0) }]; });
        slot.data = kehatSumStats(all, k);
      }
      slot.err = null;
    } catch (err) { slot.err = 'Tilastojen haku ei onnistunut'; }
    if (this._stats[view] === slot && this._view === view) this._render();
  }
  _render() {
    if (!this._hass || !this._k) return;
    this._last = Date.now();
    const el = this._root.getElementById('c');
    try {
      const now = kehatNow(this._hass.states, this._k), s = this._stats[this._view];
      const live = this._view === 'nyt', data = live ? now.power : s && s.data && s.data.rows ? s.data : null;
      const note = live ? (Number.isFinite(data.total + data.rest) ? '' : 'Jokin mittari ei vastaa') : (s && s.err) || (data ? '' : s && s.data ? 'Ei tilastoja tältä ajalta' : 'Haetaan tilastoja…');
      const f = this._root.activeElement && this._root.activeElement.dataset.v;
      el.innerHTML = kehatRender(this._k, this._view, data, now.phases, note);
      if (f) { const b = el.querySelector(`button[data-v="${f}"]`); if (b) b.focus(); }
    } catch (err) { el.textContent = 'Sähkökehät-virhe: ' + err.message; }
  }
  connectedCallback() { clearInterval(this._clock); this._clock = setInterval(() => { this._load(); }, 60000); if (this._k) this._load(); }
  disconnectedCallback() { clearInterval(this._clock); clearTimeout(this._timer); this._timer = null; }
  getCardSize() { return 12; }
  getGridOptions() { return { columns: 'full', rows: 'auto' }; }
  static getStubConfig() { return { fuse: 25 }; }
}

if (!customElements.get('sahko-hud-card')) customElements.define('sahko-hud-card', SahkoHudCard);
if (!customElements.get('sahko-kehat-card')) customElements.define('sahko-kehat-card', SahkoKehatCard);
window.customCards = window.customCards || [];
window.customCards.push({ type: 'sahko-hud-card', name: 'Sähkö HUD', description: 'Futuristinen sähkönäkymä: pörssihinta, teho, vaiheet, kustannukset ja auton lataus' });
window.customCards.push({ type: 'sahko-kehat-card', name: 'Sähkökehät', description: 'Kulutus kohteittain sisäkkäisinä kehinä ja vaihevirrat kohteittain' });
console.info(`%c SAHKO-HUD %c v${SAHKO_HUD_VERSION} `, 'color:#02080d;background:#2fd4ff', 'color:#2fd4ff;background:#02080d');
