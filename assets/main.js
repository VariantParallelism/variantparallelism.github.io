const $ = (id) => document.getElementById(id);
const NS = "http://www.w3.org/2000/svg";
const svg = (tag, attrs, text) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (text !== undefined) e.textContent = text;
  return e;
};
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};
const RES = [96, 128, 160, 192, 224, 256, 320];
const one = (x) => x.toFixed(1);

// ---- interactive figure -----------------------------------------------------
let name = "Food-101", on;
const names = (key) => key.split("+").map((v) => v.replace(/^v(im)?/, "V$1")).join(", ");
const current = () => DATA.vp[name].variants.filter((_, i) => on[i]).join("+");

function pick(dataset) {
  name = dataset;
  on = DATA.vp[name].variants.map(() => true);
  $("tabs").replaceChildren(...Object.keys(DATA.vp).map((d) => {
    const b = el("button", "", d);
    b.type = "button";
    b.setAttribute("aria-pressed", d === name);
    b.onclick = () => { pick(d); [...$("tabs").children].find((x) => x.textContent === d).focus(); };
    return b;
  }));
  $("devices").style.setProperty("--n", on.length);
  $("devices").replaceChildren(...DATA.vp[name].variants.map((v, i) => {
    const b = el("button", "device");
    b.type = "button";
    b.append(el("b", "", names(v)), el("span", "", `${RES[i]} px input`), el("span", "", `${one(DATA.vp[name].subsets[v])} % alone`), el("span", "st"));
    b.onclick = () => { on[i] = !on[i]; update(); };
    return b;
  }));
  update();
}
function update() {
  const d = DATA.vp[name], key = current(), n = on.filter(Boolean).length;
  [...$("devices").children].forEach((b, i) => {
    b.setAttribute("aria-pressed", on[i]);
    b.lastChild.textContent = on[i] ? "connected" : "off";
  });
  $("score").textContent = n ? `${one(d.subsets[key])} %` : "no answer";
  $("score").classList.toggle("none", !n);
  const lost = d.combined - (d.subsets[key] ?? 0);
  $("note").textContent = !n ? "Connect one device to get a prediction."
    : n === on.length ? `all ${n} devices answer`
    : `${n} of ${on.length} devices, ${lost >= 0 ? `${one(lost)} points below` : `${one(-lost)} points above`} all of them`;
  $("lab-foot").textContent = `Each dot is one of the ${Object.keys(d.subsets).length} combinations of variants, measured with our Keras models and the top two classes per device. Select a dot to see its combination.` +
    (d.baseline ? " The dashed line is one device with MobileNetV2. It gives no answer when that device fails." : "");
  plot();
}
function plot() {
  const d = DATA.vp[name], box = $("plot"), W = Math.max(280, box.clientWidth), H = 250, L = 44, R = 12, T = 22, B = 44;
  const values = Object.values(d.subsets).concat(d.baseline ?? []);
  const lo = Math.min(...values), hi = Math.max(...values);
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10].find((s) => (hi - lo) / s <= 5);
  const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step, N = on.length;
  const x = (n) => L + (n - .5) * (W - L - R) / N, y = (v) => T + (y1 - v) / (y1 - y0) * (H - T - B);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": `Accuracy on ${name} by number of devices that answer. All devices together reach ${one(d.combined)} percent.` });
  for (let i = 0; i <= Math.round((y1 - y0) / step); i++) {
    const v = y0 + i * step;
    s.append(svg("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }), svg("text", { x: L - 8, y: y(v) + 5, "text-anchor": "end" }, v.toFixed(step < 1 ? 1 : 0)));
  }
  s.append(svg("text", { x: L, y: 12 }, "Top-1 accuracy (%)"), svg("text", { x: (L + W - R) / 2, y: H - 4, "text-anchor": "middle" }, "devices that answer"));
  for (let n = 1; n <= N; n++) s.append(svg("text", { x: x(n), y: H - 23, "text-anchor": "middle" }, n));
  if (d.baseline) {
    s.append(svg("line", { class: "base", x1: L, x2: W - R, y1: y(d.baseline), y2: y(d.baseline) }),
      svg("text", { x: L + 6, y: y(d.baseline) + (y(d.baseline) < T + 14 ? 17 : -6) }, `MobileNetV2 ${one(d.baseline)}`));
  }
  const groups = {}, points = [];
  for (const k of Object.keys(d.subsets)) (groups[k.split("+").length] ??= []).push(k);
  for (const [n, keys] of Object.entries(groups)) {
    const spread = Math.min(46, (W - L - R) / N * .62);
    keys.forEach((k, i) => points.push({ k, x: x(+n) + (keys.length > 1 ? (i / (keys.length - 1) - .5) * spread : 0), y: y(d.subsets[k]) }));
  }
  for (const p of points) s.append(svg("circle", { class: "c", cx: p.x, cy: p.y, r: 3.5 }));
  const now = points.find((p) => p.k === current());
  if (now) s.append(svg("circle", { class: "on", cx: now.x, cy: now.y, r: 8 }));
  const ring = svg("circle", { class: "hov", r: 7, visibility: "hidden" }), tip = el("div", "tip");
  tip.hidden = true;
  s.append(ring);
  const near = (e) => {
    const r = s.getBoundingClientRect(), px = (e.clientX - r.left) * W / r.width, py = (e.clientY - r.top) * H / r.height;
    const best = points.reduce((a, p) => { const q = Math.hypot(p.x - px, p.y - py); return q < a.q ? { q, p } : a; }, { q: 24 });
    return best.p;
  };
  s.addEventListener("pointermove", (e) => {
    const p = near(e);
    ring.setAttribute("visibility", p ? "visible" : "hidden");
    tip.hidden = !p;
    s.style.cursor = p ? "pointer" : "";
    if (!p) return;
    ring.setAttribute("cx", p.x); ring.setAttribute("cy", p.y);
    tip.replaceChildren(el("b", "", `${one(d.subsets[p.k])} %`), document.createTextNode(names(p.k)));
    tip.style.left = `${Math.max(0, Math.min(p.x + 12, W - tip.offsetWidth))}px`;
    tip.style.top = `${p.y > H / 2 ? p.y - tip.offsetHeight - 12 : p.y + 14}px`;
  });
  s.addEventListener("pointerleave", () => { ring.setAttribute("visibility", "hidden"); tip.hidden = true; });
  s.addEventListener("click", (e) => {
    const p = near(e);
    if (p) { const set = p.k.split("+"); on = d.variants.map((v) => set.includes(v)); update(); }
  });
  box.replaceChildren(s, tip);
}
pick(name);
let width = innerWidth;
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; plot(); } });
document.fonts?.ready.then(plot);

// ---- diagram -----------------------------------------------------------------
[["V1", 96], ["V3", 160], ["V5", 224], ["V7", 320]].forEach(([v, px], i) => {
  const y = 12 + i * 79, m = y + 33, lost = i === 2, to = 128 + i * 24, g = $("dg-rows");
  g.append(svg("path", { class: `flow${lost ? " lost" : ""}`, d: `M160,${135 + i * 20} C220,${135 + i * 20} 220,${m} 288,${m}`, "marker-end": "url(#arr)" }),
    svg("rect", { class: `panel${lost ? " lost" : " accent"}`, x: 292, y, width: 210, height: 66, rx: 8 }),
    svg("text", { class: `title${lost ? " mut" : ""}`, x: 310, y: y + 28 }, `Variant ${v}`),
    svg("text", { class: "mut", x: 310, y: y + 51 }, lost ? "device failed" : `${px} x ${px} pixels`));
  if (lost) return;
  g.append(svg("path", { class: "flow", d: `M502,${m} C620,${m} 640,${to} 736,${to}`, "marker-end": "url(#arr)" }),
    svg("text", { class: "mut", x: 516, y: i === 3 ? m + 24 : m - 9 }, "top two classes"));
});

// Not measured by us: https://keras.io/api/applications/, and Table V of the VP paper.
const KERAS = [71.3, 67.5, "*"];

// ---- tables ------------------------------------------------------------------
function row(table, cells) {
  const tr = el("tr");
  for (const c of cells) {
    const td = el("td");
    if (Array.isArray(c)) { td.append(one(c[0]) + (c[2] ?? "")); if (c[1] != null) td.append(" ", el("i", "", `(${one(c[1])})`)); } else td.textContent = c;
    tr.append(td);
  }
  $(table).tBodies[0].append(tr);
}
for (const [d, v] of Object.entries(DATA.vp)) row("t-vp", [d, v.variants.length, [v.combined, v.paper], v.baseline ? [v.baseline, v.baselinePaper] : KERAS]);
for (const [d, v] of Object.entries(DATA.vip)) row("t-vip", [d, v.teacher, v.filter, v.crop, v.imbalance]);
const cap = (s) => (s[0].toUpperCase() + s.slice(1)).replace("nodes", "devices").replace(/[Vv]im(\d)/, "Vim$1");
for (const f of DATA.faults) row("t-faults", [cap(f.phase), f.answers, `${one(f.top1)} %`, `${one(f.p50)} ms`]);

// ---- page --------------------------------------------------------------------
const bar = $("topbar"), menu = $("menu"), theme = $("theme"), root = document.documentElement;
const setMenu = (open) => { bar.classList.toggle("open", open); menu.setAttribute("aria-expanded", open); menu.setAttribute("aria-label", open ? "Close the menu" : "Open the menu"); };
menu.onclick = () => setMenu(!bar.classList.contains("open"));
$("nav-links").onclick = () => setMenu(false);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") setMenu(false); });
const label = () => theme.setAttribute("aria-label", root.dataset.theme === "light" ? "Switch to dark mode" : "Switch to light mode");
theme.onclick = () => {
  root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
  try { localStorage.setItem("theme", root.dataset.theme); } catch (e) {}
  label();
};
label();
for (const b of document.querySelectorAll(".copy")) {
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.nextElementSibling.textContent); b.textContent = "Copied"; } catch (e) { b.textContent = "Not possible"; }
    setTimeout(() => { b.textContent = "Copy"; }, 1500);
  };
}
