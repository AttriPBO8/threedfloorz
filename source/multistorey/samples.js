/* ==================================================================
   SAMPLE PLANS — authored in metres (wall centre lines, openings on
   walls, room rectangles), converted to plan units at 50 units per metre.
================================================================== */
const SAMPLE_SCALE = 0.02, SAMPLE_MARGIN = 1.2;
function planFromSpec(sp) {
  const s = SAMPLE_SCALE, mg = SAMPLE_MARGIN, u = v => +((v + mg) / s).toFixed(1), R = q => [u(q[0]), u(q[1]), u(q[2]), u(q[3])];
  const L = { name: sp.name, scale: s, wallHeight: sp.wallHeight || 2.7, wallT: +(0.25 / s).toFixed(1), walls: [], windows: [], doors: [], rooms: [], stairs: [], furniture: [], lights: [], lifts: [] };
  const segs = sp.walls.map(([x0, y0, x1, y1, t = 0.12]) => ({ h: Math.abs(y1 - y0) < 1e-6, x0: Math.min(x0, x1), x1: Math.max(x0, x1), y0: Math.min(y0, y1), y1: Math.max(y0, y1), t }));
  let walls = segs.map(g => R(g.h ? [g.x0 - g.t / 2, g.y0 - g.t / 2, g.x1 + g.t / 2, g.y0 + g.t / 2] : [g.x0 - g.t / 2, g.y0 - g.t / 2, g.x0 + g.t / 2, g.y1 + g.t / 2]));
  (sp.openings || []).forEach(o => {
    const [x, y] = o.at; let best = null, bd = 1e9;
    segs.forEach(g => { const d = g.h ? (x >= g.x0 - 1e-6 && x <= g.x1 + 1e-6 ? Math.abs(y - g.y0) : 1e9) : (y >= g.y0 - 1e-6 && y <= g.y1 + 1e-6 ? Math.abs(x - g.x0) : 1e9); if (d < bd) { bd = d; best = g; } });
    if (!best || bd > 0.06) { console.warn('opening is not on a wall', o); return; }
    const hw = (o.w || 0.9) / 2, t = best.t, q = R(best.h ? [x - hw, best.y0 - t / 2, x + hw, best.y0 + t / 2] : [best.x0 - t / 2, y - hw, best.x0 + t / 2, y + hw]);
    walls = walls.flatMap(a => subtractRect(a, q));
    if (o.type === 'door') L.doors.push({ rect: q, hinge: o.hinge || 'start', swing: o.swing || 0, open: o.open ?? 80, ...(o.style ? { style: o.style } : {}), ...(o.entrance ? { entrance: true } : {}) });
    else if (o.type === 'window') L.windows.push(o.sill != null || o.head != null ? { rect: q, sill: o.sill ?? 0.9, head: o.head ?? 2.1 } : q);
  });
  L.walls = walls.map(rr);
  sp.rooms.forEach(rm => L.rooms.push({ name: rm.name, rects: rm.rects.map(R), floor: rm.floor || 'oak', areaAuto: true, ...(rm.flat ? { flat: rm.flat } : {}), ...(rm.wall ? { wall: rm.wall } : {}) }));
  (sp.stairs || []).forEach(st => { const o = { box: R(st.box), dir: st.dir, n: st.n || 15, rise: 0.19 }; genSteps(o); L.stairs.push(o); });
  (sp.lifts || []).forEach(lf => L.lifts.push({ rect: R(lf) }));
  if (sp.flats) L.flats = sp.flats.map(f => ({ ...f }));
  if (sp.wallColor) L.wallColor = sp.wallColor;
  // doors swing into rooms, away from halls, landings and the street
  const roomAt = (x, y) => L.rooms.find(rm => rm.rects.some(q => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3]));
  const hallish = rm => !rm || /hall|corridor|landing|entry|lobby|stair/i.test(rm.name);
  L.doors.forEach(d => {
    if (d.swing) return;
    const r = d.rect, horiz = r[2] - r[0] >= r[3] - r[1], c = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2], off = 0.45 / s;
    const a = horiz ? roomAt(c[0], r[1] - off) : roomAt(r[0] - off, c[1]), b = horiz ? roomAt(c[0], r[3] + off) : roomAt(r[2] + off, c[1]);
    let toB;
    if (!a || !b) toB = !!b;                                   // outside doors open inwards
    else if (hallish(a) !== hallish(b)) toB = hallish(a);      // into the room, away from the hall
    else toB = rArea(largestRect(b)) < rArea(largestRect(a));
    d.swing = toB ? 1 : -1;
  });
  L.rooms.forEach(rm => { const q = largestRect(rm); rm.label = [rnd1((q[0] + q[2]) / 2), rnd1((q[1] + q[3]) / 2)]; });
  return L;
}

/* draw a layout as a clean architectural plan (also what the detector reads in the image demo) */
function renderPlanImage(L) {
  const b = computeBounds(L), sc = L.scale || 0.0125;
  const W = Math.ceil(L.image ? L.image.w : b.x1 + 1.2 / sc), H = Math.ceil(L.image ? L.image.h : b.y1 + 1.2 / sc);
  const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  const px = Math.max(1, 0.025 / sc);
  // room names + areas
  g.textAlign = 'center'; g.textBaseline = 'middle';
  (L.rooms || []).forEach(rm => { if (!rm.rects.length || /stair/i.test(rm.name || '') && (L.stairs || []).length) return;
    const q = largestRect(rm), at = rm.label || [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], fs = Math.max(11, Math.min(0.3 / sc, (q[2] - q[0]) / Math.max(6, (rm.name || '').length * 0.62)));
    g.fillStyle = '#222'; g.font = `600 ${fs}px "IBM Plex Sans", Arial, sans-serif`; g.fillText((rm.name || '').toUpperCase(), at[0], at[1] - fs * 0.45);
    const a = areaOfRoom(L, rm); g.font = `500 ${fs * 0.8}px "IBM Plex Sans", Arial, sans-serif`; g.fillStyle = '#555'; g.fillText(`${a.toFixed(1)} m²`, at[0], at[1] + fs * 0.65); });
  // stairs: treads + arrow
  g.strokeStyle = '#333'; g.lineWidth = px;
  (L.stairs || []).forEach(st => { st.steps.forEach(q => g.strokeRect(q[0], q[1], q[2] - q[0], q[3] - q[1]));
    if (st.box && st.dir) { const bx = st.box, cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2, v = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[st.dir], hl = (v[0] ? bx[2] - bx[0] : bx[3] - bx[1]) * 0.4;
      g.lineWidth = px * 1.4; g.beginPath(); g.moveTo(cx - v[0] * hl, cy - v[1] * hl); g.lineTo(cx + v[0] * hl, cy + v[1] * hl); g.stroke();
      const ax = cx + v[0] * hl, ay = cy + v[1] * hl, ah = 0.25 / sc; g.beginPath(); g.moveTo(ax - v[0] * ah - v[1] * ah * 0.6, ay - v[1] * ah + v[0] * ah * 0.6); g.lineTo(ax, ay); g.lineTo(ax - v[0] * ah + v[1] * ah * 0.6, ay - v[1] * ah - v[0] * ah * 0.6); g.stroke();
      g.fillStyle = '#333'; g.font = `600 ${0.22 / sc}px Arial, sans-serif`; g.fillText('UP', cx - v[0] * hl * 1.12 - v[1] * 0 , cy - v[1] * hl * 1.12); g.lineWidth = px; } });
  (L.lifts || []).forEach(lf => { const q = lf.rect; g.strokeRect(q[0], q[1], q[2] - q[0], q[3] - q[1]); g.beginPath(); g.moveTo(q[0], q[1]); g.lineTo(q[2], q[3]); g.moveTo(q[2], q[1]); g.lineTo(q[0], q[3]); g.stroke(); });
  // walls
  g.fillStyle = '#111'; (L.walls || []).forEach(w => g.fillRect(w[0], w[1], w[2] - w[0], w[3] - w[1]));
  // windows: frame + glass line
  (L.windows || []).forEach(w0 => { const q = R4(w0), horiz = q[2] - q[0] >= q[3] - q[1]; g.strokeStyle = '#111'; g.lineWidth = px * 1.2;
    g.strokeRect(q[0] + px / 2, q[1] + px / 2, q[2] - q[0] - px, q[3] - q[1] - px); g.beginPath();
    if (horiz) { const m = (q[1] + q[3]) / 2; g.moveTo(q[0], m); g.lineTo(q[2], m); } else { const m = (q[0] + q[2]) / 2; g.moveTo(m, q[1]); g.lineTo(m, q[3]); } g.stroke(); });
  // doors: leaf + swing arc
  (L.doors || []).forEach(d => { const q = R4(d), horiz = q[2] - q[0] >= q[3] - q[1], Ln = horiz ? q[2] - q[0] : q[3] - q[1];
    if (d.style === 'lift') { g.strokeStyle = '#111'; g.lineWidth = px; g.beginPath(); if (horiz) { const m = (q[1] + q[3]) / 2; g.moveTo(q[0], m); g.lineTo(q[2], m); } else { const m = (q[0] + q[2]) / 2; g.moveTo(m, q[1]); g.lineTo(m, q[3]); } g.stroke(); return; }
    const hinges = d.hinge === 'both' ? ['start', 'end'] : [d.hinge || 'start'], leaf = Ln / hinges.length, sw = d.swing || 1;
    g.strokeStyle = '#111'; g.lineWidth = px;
    hinges.forEach(h => { let hx, hy, ux, uy, vx, vy;
      if (horiz) { hx = h === 'start' ? q[0] : q[2]; hy = sw > 0 ? q[3] : q[1]; ux = h === 'start' ? 1 : -1; uy = 0; vx = 0; vy = sw; }
      else { hy = h === 'start' ? q[1] : q[3]; hx = sw > 0 ? q[2] : q[0]; ux = 0; uy = h === 'start' ? 1 : -1; vx = sw; vy = 0; }
      g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + leaf * vx, hy + leaf * vy); g.stroke();
      g.beginPath(); for (let k = 0; k <= 24; k++) { const a = Math.PI / 2 * k / 24, x = hx + leaf * (Math.cos(a) * ux + Math.sin(a) * vx), y = hy + leaf * (Math.cos(a) * uy + Math.sin(a) * vy); k ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }); });
  // title
  g.fillStyle = '#222'; g.textAlign = 'left'; g.font = `600 ${0.32 / sc}px "IBM Plex Sans", Arial, sans-serif`; g.fillText((L.name || '').toUpperCase(), 0.3 / sc, 0.45 / sc);
  return c.toDataURL('image/png');
}

/* ---------------- family house: basement + ground + first floor (12 × 9 m) ---------------- */
const EXT = (w, d, t = 0.3) => [[0, 0, w, 0, t], [w, 0, w, d, t], [0, d, w, d, t], [0, 0, 0, d, t]];
const HOUSE_STAIR = { box: [5.2, 2.0, 6.3, 6.2], dir: 'N', n: 15 };
function houseSpecs() {
  const basement = { name: 'Basement', walls: [...EXT(12, 9), [5.14, 0, 5.14, 9], [6.36, 0, 6.36, 6.2], [5.14, 2.0, 6.36, 2.0], [6.36, 5, 12, 5], [8.4, 5, 8.4, 9], [8.4, 6.6, 12, 6.6]],
    openings: [
      { type: 'door', at: [5.14, 7.6] }, { type: 'door', at: [5.14, 1.0], w: 0.8 }, { type: 'door', at: [7.4, 5] }, { type: 'door', at: [8.4, 5.8], w: 0.8 }, { type: 'door', at: [8.4, 7.8], w: 0.85 },
      ...[[2.6, 0, 1.6], [9.2, 0, 1.6], [2.6, 9, 1.6], [10.2, 9, 1.2]].map(([x, y, w]) => ({ type: 'window', at: [x, y], w, sill: 2.05, head: 2.55 })),
      ...[[0, 3.0, 1.6], [0, 6.6, 1.6], [12, 2.5, 1.2], [12, 7.8, 1.0]].map(([x, y, w]) => ({ type: 'window', at: [x, y], w, sill: 2.05, head: 2.55 }))],
    rooms: [
      { name: 'Family Room', rects: [[0, 0, 5.14, 9]], floor: 'carpetWarm' }, { name: 'Storage', rects: [[5.14, 0, 6.36, 2.0]], floor: 'concrete' },
      { name: 'Stairs', rects: [[5.14, 2.0, 6.36, 6.2]], floor: 'concrete' }, { name: 'Guest Bedroom', rects: [[6.36, 0, 12, 5]], floor: 'carpet' },
      { name: 'Hall', rects: [[5.14, 6.2, 8.4, 9], [6.36, 5, 8.4, 6.2]], floor: 'tile' }, { name: 'Bathroom', rects: [[8.4, 5, 12, 6.6]], floor: 'bathtile' },
      { name: 'Utility', rects: [[8.4, 6.6, 12, 9]], floor: 'concrete' }],
    stairs: [HOUSE_STAIR] };
  const ground = { name: 'Ground floor', walls: [...EXT(12, 9), [5.14, 0, 5.14, 9], [6.36, 0, 6.36, 6.2], [0, 4.2, 5.14, 4.2], [6.36, 5, 12, 5], [8.4, 5, 8.4, 9], [8.4, 6.6, 12, 6.6]],
    openings: [
      { type: 'door', at: [6.9, 9], w: 1.0, style: 'glass' }, { type: 'door', at: [5.14, 7.6] }, { type: 'door', at: [5.14, 1.0], w: 0.85 }, { type: 'gap', at: [6.36, 1.0], w: 1.0 },
      { type: 'door', at: [7.4, 5] }, { type: 'door', at: [8.4, 5.8], w: 0.8 }, { type: 'door', at: [8.4, 7.8], w: 0.85 }, { type: 'gap', at: [2.6, 4.2], w: 3.0 },
      { type: 'door', at: [7.2, 0], w: 0.9, style: 'glass' },
      { type: 'window', at: [2.6, 0], w: 2.4 }, { type: 'window', at: [9.6, 0], w: 2.4 }, { type: 'window', at: [5.75, 0], w: 0.7, sill: 1.1 },
      { type: 'window', at: [0, 1.9], w: 1.6 }, { type: 'window', at: [0, 6.6], w: 2.0 }, { type: 'window', at: [2.6, 9], w: 2.4 }, { type: 'window', at: [10.2, 9], w: 1.6 },
      { type: 'window', at: [12, 2.5], w: 1.6 }, { type: 'window', at: [12, 5.8], w: 0.8, sill: 1.2 }, { type: 'window', at: [12, 7.8], w: 1.2 }],
    rooms: [
      { name: 'Dining Room', rects: [[0, 0, 5.14, 4.2]], floor: 'parquet' }, { name: 'Living Room', rects: [[0, 4.2, 5.14, 9]], floor: 'oak' },
      { name: 'Back Hall', rects: [[5.14, 0, 6.36, 2.0]], floor: 'tile' }, { name: 'Stairs', rects: [[5.14, 2.0, 6.36, 6.2]], floor: 'oak' },
      { name: 'Kitchen', rects: [[6.36, 0, 12, 5]], floor: 'tile' }, { name: 'Entry Hall', rects: [[5.14, 6.2, 8.4, 9], [6.36, 5, 8.4, 6.2]], floor: 'tile' },
      { name: 'Laundry', rects: [[8.4, 5, 12, 6.6]], floor: 'tile' }, { name: 'Study', rects: [[8.4, 6.6, 12, 9]], floor: 'walnut' }],
    stairs: [HOUSE_STAIR] };
  const first = { name: 'First floor', walls: [...EXT(12, 9), [5.14, 0, 5.14, 9], [0, 4.5, 5.14, 4.5], [7.6, 0, 7.6, 9], [7.6, 5, 12, 5], [7.6, 6.8, 12, 6.8]],
    openings: [
      { type: 'door', at: [5.14, 0.9], w: 0.85 }, { type: 'door', at: [5.14, 7.6] }, { type: 'door', at: [7.6, 1.0] }, { type: 'door', at: [10.6, 5], w: 0.8 }, { type: 'door', at: [7.6, 7.8], w: 0.85 },
      { type: 'window', at: [2.6, 0], w: 2.0 }, { type: 'window', at: [9.8, 0], w: 2.0 }, { type: 'window', at: [6.4, 0], w: 1.0 },
      { type: 'window', at: [0, 2.2], w: 1.4 }, { type: 'window', at: [0, 6.8], w: 1.4 }, { type: 'window', at: [2.6, 9], w: 2.0 }, { type: 'window', at: [6.4, 9], w: 1.2 },
      { type: 'window', at: [9.8, 9], w: 1.2, sill: 1.2 }, { type: 'window', at: [12, 2.5], w: 1.6 }, { type: 'window', at: [12, 5.9], w: 0.8, sill: 1.3 }],
    rooms: [
      { name: 'Bedroom 2', rects: [[0, 0, 5.14, 4.5]], floor: 'maple', wall: '#b9d0cf' }, { name: 'Bedroom 3', rects: [[0, 4.5, 5.14, 9]], floor: 'carpet', wall: '#e7c4bc' },
      { name: 'Landing', rects: [[5.14, 0, 7.6, 9]], floor: 'oak' }, { name: 'Master Bedroom', rects: [[7.6, 0, 12, 5]], floor: 'oak', wall: '#b7c4a8' },
      { name: 'Ensuite', rects: [[7.6, 5, 12, 6.8]], floor: 'bathtile' }, { name: 'Bathroom', rects: [[7.6, 6.8, 12, 9]], floor: 'bathtile' }],
    stairs: [] };
  return [basement, ground, first];
}

/* ---------------- townhouse row: 3 homes × 3 storeys, each 6 × 10 m ---------------- */
function townUnit(level) {
  const W = [[0, 0, 0, 10, 0.25], [6, 0, 6, 10, 0.25], [0, 0, 6, 0, 0.3], [0, 10, 6, 10, 0.3]];
  const box = [0.125, 3, 1.18, 7.2];
  if (level === 0) return { walls: [...W, [1.24, 0, 1.24, 7.2], [1.9, 7.2, 1.9, 10], [1.24, 5.5, 6, 5.5], [0, 3, 1.24, 3]],
    openings: [{ type: 'door', at: [0.95, 10], w: 0.95 }, { type: 'door', at: [1.9, 8.6], w: 0.85 }, { type: 'door', at: [1.24, 1.5], w: 0.75 }, { type: 'gap', at: [3.7, 5.5], w: 2.6 },
      { type: 'door', at: [3.0, 0], w: 1.6, style: 'glass', hinge: 'both' }, { type: 'window', at: [5.0, 0], w: 1.0 }, { type: 'window', at: [4.0, 10], w: 2.6 }],
    rooms: [{ name: 'Entry', rects: [[0, 7.2, 1.9, 10]], floor: 'tile' }, { name: 'Living Room', rects: [[1.24, 5.5, 6, 7.2], [1.9, 7.2, 6, 10]], floor: 'oak' },
      { name: 'Kitchen / Dining', rects: [[1.24, 0, 6, 5.5]], floor: 'tile' }, { name: 'Utility', rects: [[0, 0, 1.24, 3]], floor: 'tile' }, { name: 'Stairs', rects: [[0, 3, 1.24, 7.2]], floor: 'oak' }],
    stairs: [{ box, dir: 'N', n: 15 }] };
  if (level === 1) return { walls: [...W, [1.24, 3, 1.24, 7.2], [2.3, 0, 2.3, 10], [0, 1.9, 2.3, 1.9], [0, 8.6, 2.3, 8.6], [2.3, 5.6, 6, 5.6]],
    openings: [{ type: 'door', at: [1.7, 1.9], w: 0.7 }, { type: 'door', at: [0.8, 8.6], w: 0.75 }, { type: 'door', at: [2.3, 6.6], w: 0.85 }, { type: 'door', at: [2.3, 4.0], w: 0.85 },
      { type: 'window', at: [4.15, 10], w: 2.0 }, { type: 'window', at: [1.15, 10], w: 0.8, sill: 1.3 }, { type: 'window', at: [4.15, 0], w: 2.0 }, { type: 'window', at: [1.15, 0], w: 0.7, sill: 1.2 }],
    rooms: [{ name: 'Storage', rects: [[0, 0, 2.3, 1.9]], floor: 'oak' }, { name: 'Landing', rects: [[0, 1.9, 2.3, 3], [1.24, 3, 2.3, 7.2], [0, 7.2, 2.3, 8.6]], floor: 'oak' },
      { name: 'Bathroom', rects: [[0, 8.6, 2.3, 10]], floor: 'bathtile' }, { name: 'Bedroom 2', rects: [[2.3, 5.6, 6, 10]], floor: 'carpet' },
      { name: 'Bedroom 3', rects: [[2.3, 0, 6, 5.6]], floor: 'maple' }, { name: 'Stairs', rects: [[0, 3, 1.24, 7.2]], floor: 'oak' }],
    stairs: [{ box, dir: 'N', n: 15 }] };
  return { walls: [...W, [1.24, 3, 1.24, 7.2], [2.3, 0, 2.3, 10], [0, 1.9, 2.3, 1.9], [0, 7.2, 2.3, 7.2], [2.3, 4, 6, 4]],
    openings: [{ type: 'door', at: [1.7, 1.9], w: 0.7 }, { type: 'door', at: [2.3, 2.5], w: 0.85 }, { type: 'door', at: [2.3, 5.6], w: 0.85 }, { type: 'door', at: [2.3, 8.6], w: 0.75 },
      { type: 'window', at: [4.15, 10], w: 2.2 }, { type: 'window', at: [1.15, 10], w: 0.8, sill: 1.3 }, { type: 'window', at: [4.15, 0], w: 1.8 }, { type: 'window', at: [1.15, 0], w: 0.7, sill: 1.2 }],
    rooms: [{ name: 'Storage', rects: [[0, 0, 2.3, 1.9]], floor: 'oak' }, { name: 'Landing', rects: [[0, 1.9, 2.3, 3], [1.24, 3, 2.3, 7.2]], floor: 'oak' },
      { name: 'Study', rects: [[2.3, 0, 6, 4]], floor: 'walnut' }, { name: 'Master Bedroom', rects: [[2.3, 4, 6, 10]], floor: 'carpetWarm' }, { name: 'Ensuite', rects: [[0, 7.2, 2.3, 10]], floor: 'bathtile' }],
    stairs: [] };
}
const PAINTS = ['#b7c4a8', '#e4ddd0', '#b9d0cf'];
function townSpecs() {
  const names = ['Ground floor', 'First floor', 'Second floor'];
  return names.map((name, lvl) => {
    const out = { name, walls: [], openings: [], rooms: [], stairs: [], flats: [1, 2, 3].map(i => ({ id: String(i), name: `No. ${i}`, sub: '3-bed townhouse', color: FLAT_COLORS[i - 1] })) };
    const seen = new Set();
    for (let k = 0; k < 3; k++) {
      const u = townUnit(lvl), mir = k % 2 === 1, X = v => k * 6 + (mir ? 6 - v : v), XR = (a, b) => [Math.min(X(a), X(b)), Math.max(X(a), X(b))];
      u.walls.forEach(([x0, y0, x1, y1, t]) => { const w = [X(x0), y0, X(x1), y1, t], key = [Math.min(w[0], w[2]), Math.min(w[1], w[3]), Math.max(w[0], w[2]), Math.max(w[1], w[3])].map(v => v.toFixed(2)).join(); if (!seen.has(key)) { seen.add(key); out.walls.push(w); } });
      u.openings.forEach(o => out.openings.push({ ...o, at: [X(o.at[0]), o.at[1]], ...(o.type === 'door' && mir && o.hinge !== 'both' ? { hinge: o.hinge === 'end' ? 'start' : 'end' } : {}) }));
      u.rooms.forEach(rm => out.rooms.push({ ...rm, flat: String(k + 1), rects: rm.rects.map(q => { const [a, b] = XR(q[0], q[2]); return [a, q[1], b, q[3]]; }), ...(/bed/i.test(rm.name) ? { wall: PAINTS[(k + lvl) % 3] } : {}) }));
      u.stairs.forEach(st => { const [a, b] = XR(st.box[0], st.box[2]); out.stairs.push({ ...st, box: [a, st.box[1], b, st.box[3]] }); });
    }
    return out;
  });
}

/* ---------------- apartment block: one floor plate with 4 flats, central corridor, stair + lift core (30 × 15 m) ---------------- */
function apartmentSpec() {
  const T = 0.25;
  return { name: 'Typical floor', wallHeight: 2.7,
    walls: [...EXT(30, 15), [0, 6.6, 30, 6.6, T], [0, 8.4, 30, 8.4, T], [12.5, 0, 12.5, 6.6, T], [17.5, 0, 17.5, 6.6, T], [15, 8.4, 15, 15, T],
      [15.6, 0, 15.6, 6.6], [15.6, 4.2, 17.5, 4.2], [14.01, 1.2, 14.01, 5.4],
      // A
      [0, 4.2, 12.5, 4.2], [3.5, 4.2, 3.5, 6.6], [6.5, 0, 6.5, 4.2], [9.2, 0, 9.2, 4.2], [10.2, 4.2, 10.2, 6.6],
      // B
      [17.5, 4.2, 30, 4.2], [21, 0, 21, 4.2], [24, 0, 24, 6.6], [19.6, 4.2, 19.6, 6.6],
      // C
      [0, 10.4, 15, 10.4], [4, 8.4, 4, 10.4], [6, 10.4, 6, 15], [9, 10.4, 9, 15], [12, 10.4, 12, 15], [13.2, 8.4, 13.2, 10.4],
      // D
      [15, 10.4, 30, 10.4], [17.4, 8.4, 17.4, 10.4], [18.5, 10.4, 18.5, 15], [22, 10.4, 22, 15], [24, 8.4, 24, 10.4]],
    openings: [
      // core + entrance
      { type: 'door', at: [14.75, 6.6], w: 1.3, style: 'glass', hinge: 'both' }, { type: 'door', at: [16.55, 6.6], w: 1.0, style: 'lift' }, { type: 'door', at: [15.6, 2.4], w: 0.8 },
      { type: 'door', at: [0, 7.5], w: 1.3, style: 'glass', hinge: 'both', entrance: true }, { type: 'window', at: [30, 7.5], w: 1.2 },
      // A
      { type: 'door', at: [4.4, 6.6], w: 0.95 }, { type: 'door', at: [5.0, 4.2], w: 0.9 }, { type: 'gap', at: [1.75, 4.2], w: 2.4 }, { type: 'door', at: [3.5, 5.4], w: 0.85 },
      { type: 'door', at: [7.4, 4.2], w: 0.85 }, { type: 'door', at: [9.7, 4.2], w: 0.8 }, { type: 'door', at: [10.2, 5.4], w: 0.8 },
      { type: 'window', at: [3.2, 0], w: 2.4 }, { type: 'window', at: [7.85, 0], w: 1.6 }, { type: 'window', at: [10.85, 0], w: 1.6 }, { type: 'window', at: [0, 2.1], w: 1.6 }, { type: 'window', at: [0, 5.4], w: 1.2 },
      // B
      { type: 'door', at: [23.0, 6.6], w: 0.95 }, { type: 'door', at: [20.3, 4.2], w: 0.85 }, { type: 'door', at: [22.5, 4.2], w: 0.85 }, { type: 'gap', at: [24, 5.4], w: 1.2 },
      { type: 'gap', at: [27, 4.2], w: 3.6 }, { type: 'door', at: [19.6, 5.4], w: 0.8 },
      { type: 'window', at: [19.25, 0], w: 1.6 }, { type: 'window', at: [22.5, 0], w: 1.4 }, { type: 'window', at: [27, 0], w: 3.0 }, { type: 'window', at: [30, 2.1], w: 1.6 }, { type: 'window', at: [30, 5.4], w: 1.2 },
      // C
      { type: 'door', at: [4.9, 8.4], w: 0.95 }, { type: 'door', at: [5.0, 10.4], w: 0.9 }, { type: 'gap', at: [2.0, 10.4], w: 2.6 }, { type: 'door', at: [4, 9.4], w: 0.85 },
      { type: 'door', at: [7.5, 10.4], w: 0.85 }, { type: 'door', at: [10.5, 10.4], w: 0.85 }, { type: 'door', at: [12.6, 10.4], w: 0.8 }, { type: 'door', at: [13.2, 9.4], w: 0.8 },
      { type: 'window', at: [3, 15], w: 2.6 }, { type: 'window', at: [7.5, 15], w: 1.6 }, { type: 'window', at: [10.5, 15], w: 1.6 }, { type: 'window', at: [13.5, 15], w: 1.6 },
      { type: 'window', at: [0, 12.7], w: 1.6 }, { type: 'window', at: [0, 9.4], w: 1.2 },
      // D
      { type: 'door', at: [23.0, 8.4], w: 0.95 }, { type: 'gap', at: [23.0, 10.4], w: 1.4 }, { type: 'gap', at: [24, 9.4], w: 1.0 }, { type: 'gap', at: [27, 10.4], w: 3.6 },
      { type: 'door', at: [18.0, 10.4], w: 0.8 }, { type: 'door', at: [19.6, 10.4], w: 0.85 }, { type: 'door', at: [17.4, 9.4], w: 0.8 },
      { type: 'window', at: [16.75, 15], w: 1.6 }, { type: 'window', at: [20.25, 15], w: 1.6 }, { type: 'window', at: [26, 15], w: 3.2 }, { type: 'window', at: [30, 12.7], w: 2.0 }, { type: 'window', at: [30, 9.4], w: 1.2 }],
    rooms: [
      { name: 'Living Room', rects: [[0, 0, 6.5, 4.2]], floor: 'oak', flat: 'A' }, { name: 'Kitchen', rects: [[0, 4.2, 3.5, 6.6]], floor: 'tile', flat: 'A' },
      { name: 'Hall', rects: [[3.5, 4.2, 10.2, 6.6]], floor: 'oak', flat: 'A' }, { name: 'Bedroom 1', rects: [[6.5, 0, 9.2, 4.2]], floor: 'carpet', flat: 'A' },
      { name: 'Bedroom 2', rects: [[9.2, 0, 12.5, 4.2]], floor: 'maple', flat: 'A' }, { name: 'Bathroom', rects: [[10.2, 4.2, 12.5, 6.6]], floor: 'bathtile', flat: 'A' },
      { name: 'Bedroom', rects: [[17.5, 0, 21, 4.2]], floor: 'carpetWarm', flat: 'B' }, { name: 'Study', rects: [[21, 0, 24, 4.2]], floor: 'walnut', flat: 'B' },
      { name: 'Living Room', rects: [[24, 0, 30, 4.2]], floor: 'parquet', flat: 'B' }, { name: 'Kitchen / Dining', rects: [[24, 4.2, 30, 6.6]], floor: 'tile', flat: 'B' },
      { name: 'Hall', rects: [[19.6, 4.2, 24, 6.6]], floor: 'parquet', flat: 'B' }, { name: 'Bathroom', rects: [[17.5, 4.2, 19.6, 6.6]], floor: 'bathtile', flat: 'B' },
      { name: 'Living Room', rects: [[0, 10.4, 6, 15]], floor: 'oak', flat: 'C' }, { name: 'Kitchen / Dining', rects: [[0, 8.4, 4, 10.4]], floor: 'tile', flat: 'C' },
      { name: 'Hall', rects: [[4, 8.4, 13.2, 10.4]], floor: 'oak', flat: 'C' }, { name: 'Bedroom 1', rects: [[6, 10.4, 9, 15]], floor: 'carpet', flat: 'C' },
      { name: 'Bedroom 2', rects: [[9, 10.4, 12, 15]], floor: 'maple', flat: 'C' }, { name: 'Master Bedroom', rects: [[12, 10.4, 15, 15]], floor: 'carpetWarm', flat: 'C' },
      { name: 'Bathroom', rects: [[13.2, 8.4, 15, 10.4]], floor: 'bathtile', flat: 'C' },
      { name: 'Living Room', rects: [[22, 10.4, 30, 15]], floor: 'terrazzo', flat: 'D' }, { name: 'Kitchen / Dining', rects: [[24, 8.4, 30, 10.4]], floor: 'tile', flat: 'D' },
      { name: 'Hall', rects: [[17.4, 8.4, 24, 10.4]], floor: 'terrazzo', flat: 'D' }, { name: 'Bedroom 1', rects: [[15, 10.4, 18.5, 15]], floor: 'carpet', flat: 'D' },
      { name: 'Bedroom 2', rects: [[18.5, 10.4, 22, 15]], floor: 'maple', flat: 'D' }, { name: 'Bathroom', rects: [[15, 8.4, 17.4, 10.4]], floor: 'bathtile', flat: 'D' },
      { name: 'Corridor', rects: [[0, 6.6, 30, 8.4]], floor: 'terrazzo' }, { name: 'Stair Hall', rects: [[12.5, 0, 15.6, 6.6]], floor: 'concrete' },
      { name: 'Lift', rects: [[15.6, 4.2, 17.5, 6.6]], floor: 'concrete' }, { name: 'Riser', rects: [[15.6, 0, 17.5, 4.2]], floor: 'concrete' }],
    stairs: [{ box: [12.625, 1.2, 13.95, 5.4], dir: 'N', n: 15 }],
    lifts: [[15.66, 4.26, 17.375, 6.475]],
    flats: [{ id: 'A', name: '2-bed', color: '#e07a5f' }, { id: 'B', name: '1-bed + study', color: '#3d8bbd' }, { id: 'C', name: '3-bed', color: '#81b29a' }, { id: 'D', name: '2-bed corner', color: '#9b72cf' }] };
}
const SAMPLES = {
  house: () => ({ name: 'Family house', ground: 1, facade: 'brick', roof: 'gable', floors: houseSpecs().map(sp => ({ name: sp.name, spec: sp })) }),
  town: () => ({ name: 'Townhouse row', ground: 0, facade: 'buff', roof: 'gable', flatLabels: 'top', floors: townSpecs().map(sp => ({ name: sp.name, spec: sp })) }),
  apartment: () => ({ name: 'Sample apartment block', ground: 0, storeys: 5, facade: 'buff', roof: 'flat', floors: [{ name: 'Typical floor', spec: apartmentSpec() }] })
};
async function loadSample(kind, detect = false) {
  busy(true, detect ? 'Drawing the sample plans…' : 'Building the sample…'); await tick();
  try {
    const S = SAMPLES[kind]();
    project = { app: APP, name: S.name, ground: S.ground || 0, storeys: S.storeys || 5, facade: S.facade, roof: S.roof, flatLabels: S.flatLabels, floors: [] };
    resetViewState(); undoStack.length = redoStack.length = 0; layout = null;
    const authored = [];
    for (const fs of S.floors) {
      const L = planFromSpec({ ...fs.spec, name: fs.name });
      const f = { name: fs.name, ox: 0, oy: 0, layout: L, image: renderPlanImage(L) };
      f._img = await loadImageURL(f.image); L.image = { w: f._img.width, h: f._img.height };
      project.floors.push(f); authored.push(JSON.parse(JSON.stringify(L)));
    }
    if (detect) {
      busy(true, 'Finding walls, doors and rooms on each plan…'); await tick();
      project.floors.forEach((f, i) => {
        selectFloor(i, { quiet: true }); det.thr = null; det.thick = 1; det.outline = false;
        layout.scale = SAMPLE_SCALE; layout.scaleGuessed = false;
        runDetection({ keepScale: true, quiet: true });
        // detection does not look for stairs or lifts, so those come from the sample
        const A = authored[i]; layout.stairs = A.stairs; layout.lifts = A.lifts; if (A.flats) layout.flats = A.flats;
        layout.rooms.forEach(rm => { const q = largestRect(rm), c = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], src = A.rooms.find(r => r.rects.some(r2 => inR(r2, c[0], c[1]))); if (src && src.flat) rm.flat = src.flat; });
        f._detected = true;
      });
      busy(false);
      selectFloor(project.ground, { quiet: true }); setMode('edit'); edFit(); changed();
      // read room names from each plan; if the text reader is unavailable, fall back to the sample's names
      for (let i = 0; i < project.floors.length; i++) {
        selectFloor(i, { quiet: true }); edFit();
        const r = await readRoomNames({ auto: true }); project.floors[i]._ocr = true;
        if (!r || !r.named) layout.rooms.forEach(rm => { const q = largestRect(rm), c = [(q[0] + q[2]) / 2, (q[1] + q[3]) / 2], src = authored[i].rooms.find(r2 => r2.rects.some(q2 => inR(q2, c[0], c[1]))); if (src && /^Room \d+$/.test(rm.name)) { rm.name = src.name; rm.floor = src.floor; } });
        refreshRooms(); furnishAll();
      }
      selectFloor(project.ground, { quiet: true }); edFit(); changed();
      toast(`Detected ${project.floors.reduce((a, f) => a + f.layout.walls.length, 0)} wall pieces and ${project.floors.reduce((a, f) => a + f.layout.rooms.length, 0)} rooms from the ${project.floors.length > 1 ? project.floors.length + ' plan images' : 'plan image'}. Press “Build” to see it.`, 5200);
      return;
    }
    project.floors.forEach((f, i) => { selectFloor(i, { quiet: true }); refreshRooms(); furnishAll(); });
    selectFloor(project.ground, { quiet: true }); projVer++;
    busy(false);
    await build3D();
  } catch (err) { busy(false); console.error(err); toast('Could not load the sample: ' + err.message, 5000); }
}
