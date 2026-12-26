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
const timed = () => DATA.vp[name].variants[0] in DATA.speed;      // we did not time the ImageNet variants
const gain = (v) => (timed() ? DATA.speed : DATA.work)[v];
const factor = (v) => `${one(gain(v))}× ${timed() ? "faster" : "less work"}`;
const slowest = (key) => key.split("+").at(-1);
let bySpeed = true;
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
    b.append(el("b", "", names(v)), el("span", "", `${RES[i]} px input`), el("span", "", factor(v)), el("span", "", `${one(DATA.vp[name].subsets[v])} % alone`), el("span", "st"));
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
  $("speed-name").textContent = timed() ? "Speedup over MobileNetV2" : "Less computation than MobileNetV2";
  $("speed").textContent = n ? `${one(gain(slowest(key)))}×` : "-";
  $("speed-note").textContent = n ? `set by ${names(slowest(key))}, the slowest device` : "";
  $("view").replaceChildren(...[["Accuracy and speed", true], ["Accuracy and number of devices", false]].map(([text, v]) => {
    const b = el("button", "", text);
    b.type = "button";
    b.setAttribute("aria-pressed", v === bySpeed);
    b.onclick = () => { bySpeed = v; update(); $("view").children[v ? 0 : 1].focus(); };
    return b;
  }));
  const lost = d.combined - (d.subsets[key] ?? 0);
  $("note").textContent = !n ? "Connect one device to get a prediction."
    : n === on.length ? `all ${n} devices answer`
    : `${n} of ${on.length} devices, ${lost >= 0 ? `${one(lost)} points below` : `${one(-lost)} points above`} all of them`;
  $("lab-foot").textContent = `Each dot is one of the ${Object.keys(d.subsets).length} combinations of variants, measured on the full test set. Select a dot to see its combination.` +
    (timed() ? " We timed the Food-101 variants on one CPU core." : " We compare the multiplications here, because we did not time these variants.") +
    ` The dashed line is one device with MobileNetV2${d.published ? " and the accuracy published by Keras" : ""}. It gives no answer when that device fails.`;
  plot();
}
function plot() {
  const d = DATA.vp[name], box = $("plot"), W = Math.max(280, box.clientWidth), H = 250, L = 44, R = 12, T = 22, B = 44;
  const values = Object.values(d.subsets).concat(d.baseline);
  const lo = Math.min(...values), hi = Math.max(...values);
  const step = [0.1, 0.2, 0.5, 1, 2, 5, 10].find((s) => (hi - lo) / s <= 5);
  const y0 = Math.floor(lo / step) * step, y1 = Math.ceil(hi / step) * step, N = on.length + (bySpeed ? 1 : 0);
  const x = (n) => L + (n - .5) * (W - L - R) / N, y = (v) => T + (y1 - v) / (y1 - y0) * (H - T - B);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": `Accuracy on ${name} by number of devices that answer. All devices together reach ${one(d.combined)} percent.` });
  for (let i = 0; i <= Math.round((y1 - y0) / step); i++) {
    const v = y0 + i * step;
    s.append(svg("line", { class: "grid", x1: L, x2: W - R, y1: y(v), y2: y(v) }), svg("text", { x: L - 8, y: y(v) + 5, "text-anchor": "end" }, v.toFixed(step < 1 ? 1 : 0)));
  }
  s.append(svg("text", { x: L, y: 12 }, "Top-1 accuracy (%)"), svg("text", { x: (L + W - R) / 2, y: H - 4, "text-anchor": "middle" }, !bySpeed ? "devices that answer" : timed() ? "speedup, set by the slowest device" : "times less computation, set by the largest variant"));
  const ticks = bySpeed ? ["1×", ...[...d.variants].reverse().map((v) => `${one(gain(v))}×`)] : on.map((_, i) => i + 1);
  ticks.forEach((t, i) => s.append(svg("text", { x: x(i + 1), y: H - 23, "text-anchor": "middle" }, t)));
  if (d.baseline) {
    s.append(svg("line", { class: "base", x1: L, x2: W - R, y1: y(d.baseline), y2: y(d.baseline) }),
      svg("text", { x: bySpeed ? x(1) + 12 : L + 6, y: y(d.baseline) + (y(d.baseline) < T + 14 ? 17 : -6) }, `MobileNetV2 ${one(d.baseline)}`));
    if (bySpeed) s.append(svg("rect", { class: "basedot", x: x(1) - 5, y: y(d.baseline) - 5, width: 10, height: 10, transform: `rotate(45 ${x(1)} ${y(d.baseline)})` }));
  }
  const groups = {}, points = [];
  for (const k of Object.keys(d.subsets)) (groups[bySpeed ? N - d.variants.indexOf(slowest(k)) : k.split("+").length] ??= []).push(k);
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
    tip.replaceChildren(el("b", "", `${one(d.subsets[p.k])} %`), document.createTextNode(`${names(p.k)}, ${factor(slowest(p.k))}`));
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
addEventListener("resize", () => { if (innerWidth !== width) { width = innerWidth; plot(); topk(); speeds(); } });
document.fonts?.ready.then(() => { plot(); topk(); speeds(); });

// ---- vertical bars -------------------------------------------------------------
function bars(box, label, items, { H, B, max, turn }) {
  const W = Math.max(160, box.clientWidth), T = 24, step = W / items.length, w = Math.min(46, step * .6);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": label });
  s.append(svg("line", { class: "grid", x1: 0, x2: W, y1: H - B, y2: H - B }));
  items.forEach(({ name: n, value, text, cls }, i) => {
    const x = (i + .5) * step, h = value / max * (H - T - B);
    s.append(svg("rect", { class: cls, x: x - w / 2, y: H - B - h, width: w, height: h, rx: Math.min(3, h / 2) }));
    if (text) s.append(svg("text", { class: "val", x, y: H - B - h - 6, "text-anchor": "middle" }, text));
    s.append(turn ? svg("text", { x: x + 5, y: H - B + 14, "text-anchor": "end", transform: `rotate(-45 ${x + 5} ${H - B + 14})` }, n)
      : svg("text", { x, y: H - B + 19, "text-anchor": "middle" }, n));
  });
  box.replaceChildren(s);
}
function speeds() {
  const all = Object.entries(DATA.speed).sort((a, b) => a[1] - b[1]);
  bars($("speed-plot"), "Speedup of each variant over MobileNetV2", all.map(([v, x]) => ({
    name: v === "mobilenetv2" ? "Base" : names(v), value: x, text: `${one(x)}×`, cls: v === "mobilenetv2" ? "rest" : "sent" })), { H: 230, B: 28, max: all.at(-1)[1] });
}

// ---- top k -----------------------------------------------------------------------
let k = 2;
function topk() {
  const ex = DATA.example, short = ex.classes.map((c) => c.replace("french onion ", "")), ks = Object.keys(DATA.sweep), panels = [];
  $("ks").replaceChildren(...[1, 2, 5, 10].map((n) => {
    const b = el("button", "", `k = ${n}`);
    b.type = "button";
    b.setAttribute("aria-pressed", n === k);
    b.onclick = () => { k = n; topk(); [...$("ks").children].find((x) => x.textContent === `k = ${n}`).focus(); };
    return b;
  }));
  // With k = 1 a device sends the class without a score, and the requester counts it as 1.
  const sent = (d, i) => d.rank[i] >= k ? 0 : k === 1 ? 1 : d.p[i];
  const total = ex.devices.reduce((a, d) => a + d.weight * (k === 1 ? 1 : d.sum[k]), 0);
  const sum = ex.classes.map((_, i) => ex.devices.reduce((a, d) => a + d.weight * sent(d, i), 0) / total);
  for (const d of ex.devices) panels.push([`Variant ${names(d.variant)}`, `weight ${d.weight}`, short.map((c, i) => ({ name: c, value: d.p[i], text: d.rank[i] < k ? (k === 1 ? "sent" : `${Math.round(d.p[i] * 100)} %`) : "", cls: d.rank[i] < k ? "sent" : "rest" }))]);
  const best = Math.max(...sum);
  panels.push(["Requester", "weighted sum", short.map((c, i) => ({ name: c, value: sum[i], text: sum[i] > 0 ? `${Math.round(sum[i] * 100)} %` : "", cls: sum[i] === best ? "sent" : "some" }))]);
  $("topk").replaceChildren(...panels.map(([title, note], i) => {
    const p = el("div", i === 3 ? "pane sum" : "pane");
    p.append(el("b", "", title), el("span", "muted", note), el("div", "plot"));
    return p;
  }));
  panels.forEach(([title, , items], i) => bars($("topk").children[i].lastChild, `${title}: scores of six classes`, items, { H: 205, B: 82, max: 1, turn: true }));
  const [top1, bytes] = DATA.sweep[k];
  $("k-bytes").textContent = bytes === 1 ? "1 byte" : `${bytes} bytes`;
  $("k-note").textContent = `${one(top1)} % accuracy with all seven variants`;
  const box = $("k-plot"), W = Math.max(260, box.clientWidth), H = 190, L = 44, T = 26, B = 44, lo = 78, hi = 81;
  const x = (i) => L + (i + .5) * (W - L - 8) / ks.length, y = (v) => T + (hi - v) / (hi - lo) * (H - T - B);
  const s = svg("svg", { viewBox: `0 0 ${W} ${H}`, height: H, role: "img", "aria-label": "Accuracy on Food-101 for different k. It is almost constant from k = 2 on." });
  for (let v = lo; v <= hi; v++) s.append(svg("line", { class: "grid", x1: L, x2: W - 8, y1: y(v), y2: y(v) }), svg("text", { x: L - 8, y: y(v) + 5, "text-anchor": "end" }, v));
  s.append(svg("text", { x: L, y: 12 }, "Top-1 accuracy (%)"), svg("text", { x: (L + W - 8) / 2, y: H - 4, "text-anchor": "middle" }, "k, classes that a device sends"),
    svg("polyline", { class: "curve", points: ks.map((n, i) => `${x(i)},${y(DATA.sweep[n][0])}`).join(" ") }));
  ks.forEach((n, i) => s.append(svg("circle", { class: +n === k ? "on" : "c", cx: x(i), cy: y(DATA.sweep[n][0]), r: +n === k ? 8 : 4 }), svg("text", { x: x(i), y: H - 23, "text-anchor": "middle" }, n)));
  box.replaceChildren(s);
}

// ---- diagram -----------------------------------------------------------------
[["V1", 96], ["V3", 160], ["V5", 224], ["V7", 320]].forEach(([v, px], i) => {
  const y = 12 + i * 79, m = y + 33, lost = i === 2, to = 128 + i * 24, g = $("dg-rows");
  g.append(svg("path", { class: `flow${lost ? " lost" : ""}`, d: `M160,${135 + i * 20} C220,${135 + i * 20} 220,${m} 288,${m}`, "marker-end": "url(#arr)" }),
    svg("rect", { class: `panel${lost ? " lost" : " accent"}`, x: 292, y, width: 210, height: 66, rx: 8 }),
    svg("text", { class: `title${lost ? " mut" : ""}`, x: 310, y: y + 28 }, `Variant ${v}`),
    svg("text", { class: "mut", x: 310, y: y + 51 }, lost ? "device failed" : `${px} x ${px} pixels`));
  if (lost) return;
  g.append(svg("path", { class: "flow", d: `M502,${m} C620,${m} 640,${to} 736,${to}`, "marker-end": "url(#arr)" }),
    svg("text", { class: "mut", x: 516, y: i === 3 ? m + 24 : m - 9 }, "top k classes"));
});

// ---- video -------------------------------------------------------------------
// Start with the quality that fits the screen and the connection. Go down to the small file after
// a wait of four seconds or a second interruption, unless the visitor has chosen a quality.
const video = $("video"), quality = [...$("quality").children];
let chosen = false, stalls = 0, timer;
function setQuality(file) {
  for (const b of quality) b.setAttribute("aria-pressed", b.value === file);
  if (video.getAttribute("src").endsWith(`/${file}`)) return;
  const at = video.currentTime, playing = !video.paused;
  video.src = `assets/video/${file}`;
  stalls = 0;
  if (at) video.addEventListener("loadedmetadata", () => { video.currentTime = at; }, { once: true });
  if (playing) video.play().catch(() => {});
}
for (const b of quality) b.onclick = () => { chosen = true; setQuality(b.value); };
const stepDown = () => { if (!chosen) setQuality("demo-small.mp4"); };
video.addEventListener("waiting", () => {
  if (video.seeking) return;
  clearTimeout(timer);
  timer = setTimeout(stepDown, 4000);
  if (video.currentTime > 0 && ++stalls === 2) stepDown();
});
for (const e of ["playing", "pause"]) video.addEventListener(e, () => clearTimeout(timer));
const net = navigator.connection, slow = net && (net.saveData || net.downlink < 3 || /2g|3g/.test(net.effectiveType));
setQuality(slow || video.clientWidth * devicePixelRatio < 1120 ? "demo-small.mp4" : "demo.mp4");
$("quality").hidden = false;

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
  const show = (icon, text) => { b.querySelector("use").setAttribute("href", `#i-${icon}`); b.querySelector("span").textContent = text; };
  b.onclick = async () => {
    try { await navigator.clipboard.writeText(b.nextElementSibling.textContent); show("check", "Copied"); } catch (e) { show("copy", "Not possible"); }
    setTimeout(() => show("copy", "Copy"), 1500);
  };
}
