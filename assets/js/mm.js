/* =====================================================================
   MINDOVA MANAGEMENT — milliy qatnashchi, davomat va moliya tizimi
   Barcha raqamlar bazadagi haqiqiy yozuvlardan hisoblanadi.
   Ruxsatlar bazada (RLS + server funksiyalari) tekshiriladi; bu yerdagi
   rol tekshiruvlari faqat interfeysni soddalashtirish uchun.
   ===================================================================== */
(function () {
"use strict";
const sb = supabase.createClient("https://zrebikqvjbvuwbzcunkw.supabase.co", "sb_publishable_DszdaPjNPM3i0UbGX3lLjQ_DTjdfLcW");
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = (n) => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
const sum = (n) => nf(n) + " so‘m";
const ML = ["yan", "fev", "mar", "apr", "may", "iyn", "iyl", "avg", "sen", "okt", "noy", "dek"];
const fd = (d) => { if (!d) return "—"; const x = new Date(d); return isNaN(x) ? "—" : x.getDate() + "-" + ML[x.getMonth()] + " " + x.getFullYear(); };
const ft = (d) => { if (!d) return ""; const x = new Date(d); return String(x.getHours()).padStart(2, "0") + ":" + String(x.getMinutes()).padStart(2, "0"); };
const today = () => new Date().toISOString().slice(0, 10);
const toast = (m, t) => MUI.toast(m, t || "ok");
const errMsg = (e) => { const m = (e && (e.message || e.error_description)) || String(e); return /row-level security|permission denied/i.test(m) ? "Bu amal uchun ruxsatingiz yo‘q" : m; };

const L = {
  reg: { registered: "Ro‘yxatdan o‘tgan", confirmed: "Tasdiqlangan", cancelled: "Bekor qilingan" },
  att: { pending: "Kutilmoqda", present: "Keldi", absent: "Kelmadi" },
  pay: { unpaid: "To‘lanmagan", partial: "Qisman to‘langan", full: "To‘liq to‘langan" },
  method: { cash: "Naqd", click: "Click", payme: "Payme", bank: "Bank o‘tkazmasi", other: "Boshqa" },
  cat: { venue: "Joy ijarasi", coffee: "Coffee break", certificates: "Sertifikatlar", gifts: "Sovg‘alar", tech: "Texnik jihozlar", ads: "Reklama", other: "Boshqa" },
  role: { super_admin: "Super admin", republican: "Respublika koordinatori", regional: "Hududiy koordinator", event_manager: "Tadbir menejeri" },
};
const PILL = { reg: { registered: "info", confirmed: "ok", cancelled: "mut" }, att: { pending: "mut", present: "ok", absent: "bad" }, pay: { unpaid: "bad", partial: "warn", full: "ok" } };
const pill = (k, v) => `<span class="pill ${PILL[k][v] || "mut"}">${esc(L[k][v] || v)}</span>`;
const STATUS_C = { full: "#16A34A", partial: "#D97706", unpaid: "#DC2626", present: "#16A34A", absent: "#DC2626", pending: "#A3A8C3" };

const S = { user: null, role: null, region: null, regions: [], events: [], regs: [], pays: [], exps: [], staff: [], staffEv: [], audit: [], name: "" };
const ROLE = () => S.role;
const CAN = {
  edit: () => ["super_admin", "regional"].includes(ROLE()),
  del: () => ROLE() === "super_admin",
  pay: () => ["super_admin", "regional"].includes(ROLE()),
  money: () => ROLE() !== "event_manager",
  att: () => ["super_admin", "regional", "event_manager"].includes(ROLE()),
  exp: () => ["super_admin", "regional"].includes(ROLE()),
  staff: () => ROLE() === "super_admin",
  all: () => ["super_admin", "republican"].includes(ROLE()),
};
const regName = (id) => (S.regions.find((r) => r.id === id) || {}).name || "Hudud belgilanmagan";
const evName = (id) => (S.events.find((e) => e.id === id) || {}).title || "—";

/* ---------- ma'lumotlarni yuklash (1000 tadan sahifalab) ---------- */
async function fetchAll(table, select, build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    let q = sb.from(table).select(select).range(from, from + 999);
    if (build) q = build(q);
    const { data, error } = await q;
    if (error) throw error;
    out.push(...(data || []));
    if (!data || data.length < 1000) break;
  }
  return out;
}
async function loadAll() {
  const money = CAN.money();
  const [regions, events, regs, pays, exps, staff, staffEv] = await Promise.all([
    fetchAll("mm_regions", "*", (q) => q.order("sort")),
    fetchAll("events", "id,title,starts_at,status,region_id,price", (q) => q.order("starts_at", { ascending: false })),
    fetchAll("mm_reg_v", "*", (q) => q.order("created_at", { ascending: false })),
    money ? fetchAll("mm_payments", "*", (q) => q.order("created_at", { ascending: false })) : [],
    money ? fetchAll("mm_expenses", "*", (q) => q.order("spent_at", { ascending: false })) : [],
    CAN.all() ? fetchAll("mm_staff", "*", (q) => q.order("created_at", { ascending: false })) : [],
    CAN.all() ? fetchAll("mm_staff_events", "*") : [],
  ]);
  Object.assign(S, { regions, events, regs, pays, exps, staff, staffEv });
}
async function refresh(silent) {
  try { await loadAll(); renderAll(); if (!silent) toast("Ma’lumotlar yangilandi", "ok"); }
  catch (e) { toast("Yuklab bo‘lmadi: " + errMsg(e), "err"); }
}

/* ---------- navigatsiya ---------- */
const SECTIONS = {
  overview: ["Umumiy holat", "Milliy ko‘rsatkichlar — barcha raqamlar bazadagi yozuvlardan hisoblanadi"],
  participants: ["Qatnashchilar", "Qidirish, filtrlash, qo‘shish va tahrirlash"],
  attendance: ["Davomat", "Tadbirga kelganlarni belgilash — jonli statistika"],
  payments: ["To‘lovlar", "Kutilgan, to‘langan va qoldiq — har bir tranzaksiya alohida saqlanadi"],
  events: ["Tadbirlar", "Har bir tadbir bo‘yicha natijalar va moliya"],
  regions: ["Hududiy hisobotlar", "14 ta hudud bo‘yicha haqiqiy ko‘rsatkichlar"],
  expenses: ["Xarajatlar", "Tadbir xarajatlari va sof balans"],
  coordinators: ["Koordinatorlar", "Rollar, hududlar va tadbirlarni biriktirish"],
  settings: ["Sozlamalar", "Saytdan import, audit jurnali va rollar"],
};
const VISIBLE = {
  event_manager: ["overview", "participants", "attendance", "events"],
  regional: ["overview", "participants", "attendance", "payments", "events", "regions", "expenses"],
  republican: ["overview", "participants", "attendance", "payments", "events", "regions", "expenses", "coordinators", "settings"],
  super_admin: Object.keys(SECTIONS),
};
let CUR = "overview";
function go(s, push) {
  if (!VISIBLE[ROLE()].includes(s)) s = "overview";
  CUR = s;
  document.querySelectorAll(".section").forEach((x) => x.classList.toggle("on", x.id === "s-" + s));
  document.querySelectorAll(".nav[data-s]").forEach((x) => x.classList.toggle("on", x.dataset.s === s));
  $("pgT").textContent = SECTIONS[s][0]; $("pgD").textContent = SECTIONS[s][1];
  document.body.classList.remove("nav-open");
  if (push !== false) try { history.replaceState(null, "", "#" + s); } catch (e) {}
  window.scrollTo({ top: 0, behavior: "smooth" });
  RENDER[s] && RENDER[s]();
}

/* ---------- umumiy hisoblar ---------- */
function stats(regs, pays, exps) {
  const act = regs.filter((r) => r.reg_status !== "cancelled");
  const o = {
    total: act.length, people: new Set(act.map((r) => r.participant_id)).size,
    registered: act.filter((r) => r.reg_status === "registered").length,
    confirmed: act.filter((r) => r.reg_status === "confirmed").length,
    present: act.filter((r) => r.attendance === "present").length,
    absent: act.filter((r) => r.attendance === "absent").length,
    pending: act.filter((r) => r.attendance === "pending").length,
    full: act.filter((r) => r.pay_status === "full" && r.expected_amount > 0).length,
    partial: act.filter((r) => r.pay_status === "partial").length,
    unpaid: act.filter((r) => r.pay_status === "unpaid").length,
    expected: act.reduce((a, r) => a + r.expected_amount, 0),
    collected: act.reduce((a, r) => a + r.paid, 0),
    outstanding: act.reduce((a, r) => a + r.balance, 0),
    income: (pays || []).reduce((a, p) => a + p.amount, 0),
    expense: (exps || []).reduce((a, x) => a + x.amount, 0),
  };
  o.net = o.income - o.expense;
  o.attRate = o.present + o.absent ? Math.round((o.present / (o.present + o.absent)) * 100) : 0;
  return o;
}

/* ---------- grafiklar (SVG/HTML, kutubxonasiz) ---------- */
const tipEl = () => $("tip");
function bindTips(root) {
  root.querySelectorAll("[data-tip]").forEach((el) => {
    el.addEventListener("pointerenter", () => { const t = tipEl(); t.textContent = el.dataset.tip; t.classList.add("on"); });
    el.addEventListener("pointermove", (e) => { const t = tipEl(); t.style.left = e.clientX + 12 + "px"; t.style.top = e.clientY - 34 + "px"; });
    el.addEventListener("pointerleave", () => tipEl().classList.remove("on"));
  });
}
function hbars(el, rows, fmt) {
  const mx = Math.max(1, ...rows.map((r) => r.v));
  el.innerHTML = rows.length ? `<div class="hb">${rows.map((r) => `<div class="r" data-tip="${esc(r.l)}: ${esc(fmt ? fmt(r.v) : nf(r.v))}"><span class="l">${esc(r.l)}</span><span class="t"><span class="f" data-w="${(r.v / mx) * 100}"></span></span><span class="v">${esc(fmt ? fmt(r.v) : nf(r.v))}</span></div>`).join("")}</div>` : `<div class="empty"><b>Ma’lumot yo‘q</b>Qatnashchilar qo‘shilgach paydo bo‘ladi</div>`;
  requestAnimationFrame(() => el.querySelectorAll(".f").forEach((f) => (f.style.width = f.dataset.w + "%")));
  bindTips(el);
}
function donut(el, parts, center) {
  const total = parts.reduce((a, p) => a + p.v, 0), R = 54, C = 2 * Math.PI * R;
  let off = 0;
  const segs = total ? parts.filter((p) => p.v > 0).map((p) => { const len = (p.v / total) * C, gap = parts.filter((q) => q.v > 0).length > 1 ? 2 : 0; const s = `<circle class="seg" r="${R}" cx="70" cy="70" fill="none" stroke="${p.c}" stroke-width="20" stroke-dasharray="${Math.max(0, len - gap)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)" data-tip="${esc(p.l)}: ${nf(p.v)} (${Math.round((p.v / total) * 100)}%)"></circle>`; off += len; return s; }).join("") : `<circle r="${R}" cx="70" cy="70" fill="none" stroke="#EEF0F7" stroke-width="20"></circle>`;
  el.innerHTML = `<div class="donut"><svg viewBox="0 0 140 140" role="img" aria-label="${esc(center[1])}">${segs}<text x="70" y="68" text-anchor="middle" style="font:800 22px var(--display);fill:var(--ink)">${esc(center[0])}</text><text x="70" y="88" text-anchor="middle" style="font:600 10px var(--font);fill:var(--mut)">${esc(center[1])}</text></svg><div class="lg">${parts.map((p) => `<div><i style="background:${p.c}"></i>${esc(p.l)}<b>${nf(p.v)}</b></div>`).join("")}</div></div>`;
  bindTips(el);
}
function incomeExpense(el, rows) {
  const mx = Math.max(1, ...rows.flatMap((r) => [r.inc, r.exp]));
  el.innerHTML = rows.length ? `<div class="legend" style="margin-bottom:10px"><span><i style="background:#4F46E5"></i>Tushum</span><span><i style="background:#EA580C"></i>Xarajat</span></div><div class="gb">${rows.map((r) => `<div class="ev"><div class="l"><b>${esc(r.l)}</b><span class="num">${r.inc - r.exp >= 0 ? "+" : "−"}${sum(Math.abs(r.inc - r.exp))}</span></div><div class="t" data-tip="Tushum: ${sum(r.inc)}"><div class="f" style="background:#4F46E5" data-w="${(r.inc / mx) * 100}"></div></div><div class="t" data-tip="Xarajat: ${sum(r.exp)}"><div class="f" style="background:#EA580C" data-w="${(r.exp / mx) * 100}"></div></div></div>`).join("")}</div>` : `<div class="empty"><b>Moliyaviy yozuv yo‘q</b>To‘lov yoki xarajat kiritilgach ko‘rinadi</div>`;
  requestAnimationFrame(() => el.querySelectorAll(".f").forEach((f) => (f.style.width = f.dataset.w + "%")));
  bindTips(el);
}
function countUp(el, v, fmt) {
  const f = fmt || nf, t0 = performance.now(), d = 900;
  (function step(t) { const k = Math.min(1, (t - t0) / d), e = 1 - Math.pow(1 - k, 4); el.textContent = f(v * e); if (k < 1) requestAnimationFrame(step); else el.textContent = f(v); })(t0);
}
function kpis(el, items) {
  el.innerHTML = items.map((k) => `<div class="kpi${k.money ? " money" : ""}" style="--kc:${k.c || "var(--soft)"}"><span>${esc(k.l)}</span><b class="num" data-v="${k.v}" data-m="${k.money ? 1 : 0}">0</b>${k.s ? `<small>${esc(k.s)}</small>` : ""}</div>`).join("");
  el.querySelectorAll("b[data-v]").forEach((b) => countUp(b, +b.dataset.v, b.dataset.m === "1" ? sum : nf));
}

/* ---------- filtr yordamchilari ---------- */
function eventOptions(sel, withAll, label) {
  const cur = sel.value;
  sel.innerHTML = (withAll ? `<option value="">${label || "Barcha tadbirlar"}</option>` : "") + S.events.map((e) => `<option value="${e.id}">${esc(e.title)}${e.starts_at ? " · " + fd(e.starts_at) : ""}</option>`).join("");
  if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
}
function regionOptions(sel, withAll) {
  const cur = sel.value;
  const list = ROLE() === "regional" ? S.regions.filter((r) => r.id === S.region) : S.regions;
  sel.innerHTML = (withAll ? `<option value="">Barcha hududlar</option>` : "") + list.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join("") + (withAll && CAN.all() ? `<option value="none">Hudud belgilanmagan</option>` : "");
  if ([...sel.options].some((o) => o.value === cur)) sel.value = cur;
}
const inRange = (d, a, b) => (!a || (d && d.slice(0, 10) >= a)) && (!b || (d && d.slice(0, 10) <= b));

/* =================== UMUMIY HOLAT =================== */
function renderOverview() {
  const ev = $("ovEv").value;
  const regs = S.regs.filter((r) => !ev || r.event_id === ev);
  const pays = S.pays.filter((p) => !ev || p.event_id === ev);
  const exps = S.exps.filter((x) => !ev || x.event_id === ev);
  const o = stats(regs, pays, exps), money = CAN.money();
  const evCount = ev ? 1 : S.events.length;
  const items = [
    { l: "Jami qatnashchilar", v: o.total, s: o.people + " ta noyob shaxs", c: "#E8EAFF" },
    { l: "Jami tadbirlar", v: evCount, c: "#E6F0FF" },
    { l: "Kelganlar", v: o.present, s: "Davomat " + o.attRate + "%", c: "#DCFCE7" },
    { l: "Kelmaganlar", v: o.absent, s: o.pending + " ta kutilmoqda", c: "#FEE4E2" },
  ];
  if (money) items.push(
    { l: "To‘liq to‘laganlar", v: o.full, c: "#DCFCE7" }, { l: "Qisman to‘laganlar", v: o.partial, c: "#FEF0C7" }, { l: "To‘lamaganlar", v: o.unpaid, c: "#FEE4E2" },
    { l: "Jami tushum", v: o.income, money: 1, c: "#E8EAFF" }, { l: "Jami xarajat", v: o.expense, money: 1, c: "#FFEAD5" }, { l: "Sof balans", v: o.net, money: 1, c: o.net >= 0 ? "#DCFCE7" : "#FEE4E2" });
  kpis($("ovK"), items);
  const byReg = new Map();
  regs.filter((r) => r.reg_status !== "cancelled").forEach((r) => byReg.set(r.region_id ?? "none", (byReg.get(r.region_id ?? "none") || 0) + 1));
  const regRows = S.regions.map((r) => ({ l: r.name, v: byReg.get(r.id) || 0 })).filter((r) => r.v > 0 || CAN.all());
  if (byReg.get("none")) regRows.push({ l: "Hudud belgilanmagan", v: byReg.get("none") });
  hbars($("ovReg"), regRows.sort((a, b) => b.v - a.v));
  donut($("ovAtt"), [{ l: "Keldi", v: o.present, c: STATUS_C.present }, { l: "Kelmadi", v: o.absent, c: STATUS_C.absent }, { l: "Kutilmoqda", v: o.pending, c: STATUS_C.pending }], [o.attRate + "%", "davomat"]);
  $("ovPayC").hidden = $("ovIEC").hidden = !money;
  if (money) {
    donut($("ovPay"), [{ l: "To‘liq to‘langan", v: o.full, c: STATUS_C.full }, { l: "Qisman to‘langan", v: o.partial, c: STATUS_C.partial }, { l: "To‘lanmagan", v: o.unpaid, c: STATUS_C.unpaid }], [nf(o.full + o.partial + o.unpaid), "to‘lov holati"]);
    incomeExpense($("ovIE"), eventFin().filter((r) => !ev || r.id === ev).filter((r) => r.inc || r.exp).slice(0, 8));
  }
  renderEventTable($("ovPerf"), ev);
}
function eventFin() {
  return S.events.map((e) => ({ id: e.id, l: e.title, inc: S.pays.filter((p) => p.event_id === e.id).reduce((a, p) => a + p.amount, 0), exp: S.exps.filter((x) => x.event_id === e.id).reduce((a, x) => a + x.amount, 0) }));
}

/* =================== QATNASHCHILAR =================== */
const PS = { page: 0, per: 50, sort: "created_at", dir: -1 };
function partFiltered() {
  const q = $("pQ").value.trim().toLowerCase(), rg = $("pReg").value, ev = $("pEv").value, at = $("pAtt").value, py = $("pPay").value, st = $("pSt").value;
  let rows = S.regs.filter((r) =>
    (!q || [r.first_name, r.last_name, r.first_name + " " + r.last_name, r.last_name + " " + r.first_name, r.phone, r.telegram, r.participant_code].some((v) => v && String(v).toLowerCase().replace(/^@/, "").includes(q.replace(/^@/, "")))) &&
    (!rg || (rg === "none" ? r.region_id == null : r.region_id == rg)) && (!ev || r.event_id === ev) && (!at || r.attendance === at) && (!py || r.pay_status === py) && (!st || r.reg_status === st));
  const k = PS.sort, d = PS.dir;
  rows.sort((a, b) => { const x = a[k] ?? "", y = b[k] ?? ""; return (typeof x === "number" ? x - y : String(x).localeCompare(String(y), "uz")) * d; });
  return rows;
}
function renderParticipants() {
  const rows = partFiltered(), money = CAN.money();
  const pages = Math.max(1, Math.ceil(rows.length / PS.per)); if (PS.page >= pages) PS.page = pages - 1;
  const view = rows.slice(PS.page * PS.per, (PS.page + 1) * PS.per);
  $("pAdd").hidden = !CAN.edit();
  const th = (k, t, cls) => `<th class="s ${cls || ""}" data-k="${k}">${t}</th>`;
  $("pT").innerHTML = rows.length ? `<table><thead><tr>${th("participant_code", "ID")}${th("last_name", "Ism familiya")}${th("region_id", "Hudud")}${th("event_title", "Tadbir")}${th("created_at", "Ro‘yxat sanasi")}${th("reg_status", "Ro‘yxat")}${th("attendance", "Davomat")}${money ? th("expected_amount", "Kutilgan", "r") + th("paid", "To‘langan", "r") + th("balance", "Qoldiq", "r") + th("pay_status", "To‘lov") + "<th>Usul · sana</th>" : ""}<th></th></tr></thead><tbody>${view.map((r) => `<tr>
<td class="first" data-l="ID"><span class="dk num" style="color:var(--mut);font-size:.78rem">${esc(r.participant_code)}</span><span class="mo"><span class="nm">${esc(r.first_name)} ${esc(r.last_name)}</span><span class="sub">${esc(r.participant_code)}${r.phone ? " · " + esc(r.phone) : ""}${r.telegram ? " · @" + esc(r.telegram) : ""}</span></span></td>
<td class="dk-cell" data-l="Ism familiya"><span class="nm">${esc(r.first_name)} ${esc(r.last_name)}</span><span class="sub">${esc(r.phone || "")}${r.telegram ? " · @" + esc(r.telegram) : ""}</span></td>
<td data-l="Hudud">${esc(regName(r.region_id))}${r.district ? `<span class="sub">${esc(r.district)}</span>` : ""}</td>
<td data-l="Tadbir">${esc(r.event_title)}</td><td data-l="Ro‘yxat sanasi">${fd(r.created_at)}</td>
<td data-l="Ro‘yxat">${pill("reg", r.reg_status)}</td><td data-l="Davomat">${pill("att", r.attendance)}${r.arrived_at ? `<span class="sub">${ft(r.arrived_at)}</span>` : ""}</td>
${money ? `<td class="r num" data-l="Kutilgan">${sum(r.expected_amount)}</td><td class="r num" data-l="To‘langan">${sum(r.paid)}</td><td class="r num" data-l="Qoldiq"><b>${sum(r.balance)}</b></td><td data-l="To‘lov">${pill("pay", r.pay_status)}</td><td data-l="Usul · sana">${r.last_method ? esc(L.method[r.last_method]) + `<span class="sub">${fd(r.last_paid_at)}</span>` : "—"}</td>` : ""}
<td class="acts"><div class="rowacts">${CAN.pay() ? `<button class="btn sm" data-pay="${r.id}">To‘lov</button>` : ""}${CAN.edit() ? `<button class="btn sm" data-edit="${r.id}">Tahrirlash</button>` : ""}${CAN.del() ? `<button class="btn sm dng" data-del="${r.id}">O‘chirish</button>` : ""}</div></td></tr>`).join("")}</tbody></table>` : `<div class="empty"><b>Qatnashchi topilmadi</b>${S.regs.length ? "Filtrlarni o‘zgartiring" : CAN.edit() ? "«Qatnashchi qo‘shish» tugmasi orqali qo‘shing yoki Sozlamalar → «Saytdan import»" : "Hozircha yozuv yo‘q"}</div>`;
  $("pPg").innerHTML = rows.length ? `<span>${nf(rows.length)} ta yozuvdan ${PS.page * PS.per + 1}–${Math.min(rows.length, (PS.page + 1) * PS.per)}</span><span style="display:flex;gap:6px"><button class="btn sm" id="pPrev" ${PS.page ? "" : "disabled"}>← Oldingi</button><button class="btn sm" id="pNext" ${PS.page < pages - 1 ? "" : "disabled"}>Keyingi →</button></span>` : "";
  if ($("pPrev")) { $("pPrev").onclick = () => { PS.page--; renderParticipants(); }; $("pNext").onclick = () => { PS.page++; renderParticipants(); }; }
  $("pT").querySelectorAll("th.s").forEach((h) => (h.onclick = () => { PS.dir = PS.sort === h.dataset.k ? -PS.dir : 1; PS.sort = h.dataset.k; renderParticipants(); }));
}

/* ---------- modal ---------- */
function modal(title, body, foot) {
  const mb = $("mb");
  mb.innerHTML = `<div class="md" role="dialog" aria-modal="true"><div class="mh"><h3>${esc(title)}</h3><button class="x" type="button" aria-label="Yopish">✕</button></div><div class="mbd">${body}</div>${foot ? `<div class="mf">${foot}</div>` : ""}</div>`;
  mb.classList.add("on"); document.body.style.overflow = "hidden";
  const close = () => { mb.classList.remove("on"); mb.innerHTML = ""; document.body.style.overflow = ""; };
  mb.querySelector(".x").onclick = close;
  mb.onclick = (e) => { if (e.target === mb) close(); };
  return { el: mb, close, q: (s) => mb.querySelector(s) };
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("mb").classList.contains("on") && !document.querySelector(".m-dlg-bg")) $("mb").querySelector(".x").click(); });

function participantForm(r) {
  const isNew = !r;
  r = r || { reg_status: "registered", attendance: "pending", expected_amount: +(window.MM_DEFAULT_AMOUNT || 0), region_id: ROLE() === "regional" ? S.region : null };
  const regOpts = (ROLE() === "regional" ? S.regions.filter((x) => x.id === S.region) : S.regions).map((x) => `<option value="${x.id}" ${x.id === r.region_id ? "selected" : ""}>${esc(x.name)}</option>`).join("");
  const m = modal(isNew ? "Yangi qatnashchi" : "Qatnashchini tahrirlash · " + (r.participant_code || ""), `
<form id="pf" class="fg" novalidate>
 <label>Ism *<input name="first_name" maxlength="60" required value="${esc(r.first_name || "")}"></label>
 <label>Familiya *<input name="last_name" maxlength="60" required value="${esc(r.last_name || "")}"></label>
 <label>Telefon<input name="phone" type="tel" inputmode="tel" placeholder="+998 90 123 45 67" maxlength="20" value="${esc(r.phone || "")}"></label>
 <label>Telegram username<input name="telegram" placeholder="@username" maxlength="33" autocapitalize="none" value="${r.telegram ? "@" + esc(r.telegram) : ""}"></label>
 <label>Hudud *<select name="region_id" required>${ROLE() === "regional" ? "" : '<option value="">Tanlang</option>'}${regOpts}</select></label>
 <label>Tuman / shahar<input name="district" maxlength="80" value="${esc(r.district || "")}"></label>
 <label class="full">Tadbir *<select name="event_id" required ${isNew ? "" : "disabled"}><option value="">Tanlang</option>${S.events.map((e) => `<option value="${e.id}" ${e.id === r.event_id ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select></label>
 <label>Kutilgan to‘lov (so‘m)<input name="expected_amount" type="number" min="0" step="1000" inputmode="numeric" value="${r.expected_amount || 0}"></label>
 <label>Ro‘yxat holati<select name="reg_status">${Object.entries(L.reg).map(([k, v]) => `<option value="${k}" ${k === r.reg_status ? "selected" : ""}>${v}</option>`).join("")}</select></label>
 <label class="full">Izoh<textarea name="notes" rows="2" maxlength="1000">${esc(r.notes || "")}</textarea></label>
</form><div class="err" id="pfErr"></div>`, `<button class="btn" type="button" data-c>Bekor qilish</button><button class="btn pri" type="button" id="pfSave">Saqlash</button>`);
  m.q("[data-c]").onclick = m.close;
  const f = m.q("#pf");
  f.event_id.onchange = () => { const e = S.events.find((x) => x.id === f.event_id.value); if (e && isNew && !+f.expected_amount.value) f.expected_amount.value = e.price || window.MM_DEFAULT_AMOUNT || 0; };
  f.telegram.oninput = () => (f.telegram.value = f.telegram.value.toLowerCase().replace(/[^a-z0-9_@]/g, ""));
  m.q("#pfSave").onclick = async () => {
    const er = m.q("#pfErr"); er.textContent = "";
    const v = Object.fromEntries(new FormData(f).entries());
    const P = { first_name: v.first_name.trim(), last_name: v.last_name.trim(), phone: v.phone.trim() || null, telegram: v.telegram.trim().replace(/^@/, "") || null, region_id: v.region_id ? +v.region_id : null, district: v.district.trim() || null };
    if (!P.first_name || !P.last_name) { er.textContent = "Ism va familiyani kiriting"; return; }
    if (P.phone && !/^\+?[0-9][0-9 ()-]{6,19}$/.test(P.phone)) { er.textContent = "Telefon raqam noto‘g‘ri"; return; }
    if (P.telegram && !/^[a-z0-9_]{3,32}$/.test(P.telegram)) { er.textContent = "Telegram username noto‘g‘ri"; return; }
    if (!P.region_id) { er.textContent = "Hududni tanlang"; return; }
    if (isNew && !v.event_id) { er.textContent = "Tadbirni tanlang"; return; }
    const amt = parseInt(v.expected_amount, 10); if (!(amt >= 0)) { er.textContent = "Kutilgan to‘lov noto‘g‘ri"; return; }
    if (!isNew && amt < r.paid) { er.textContent = "Kutilgan to‘lov allaqachon to‘langan summadan (" + sum(r.paid) + ") kam bo‘lmasin"; return; }
    const btn = m.q("#pfSave"); btn.disabled = true;
    try {
      const R = { expected_amount: amt, reg_status: v.reg_status, notes: v.notes.trim() || null };
      if (isNew) {
        /* shu telefon bilan qatnashchi bormi — nusxa ko'paytirmaslik */
        let pid = null;
        if (P.phone) { const ex = S.regs.find((x) => x.phone && x.phone.replace(/\D/g, "") === P.phone.replace(/\D/g, "")); if (ex) pid = ex.participant_id; }
        if (pid) { if (S.regs.some((x) => x.participant_id === pid && x.event_id === v.event_id)) throw new Error("Bu qatnashchi tanlangan tadbirga allaqachon yozilgan"); }
        else { const { data, error } = await sb.from("mm_participants").insert([P]).select("id").single(); if (error) throw error; pid = data.id; }
        const { error } = await sb.from("mm_registrations").insert([{ ...R, participant_id: pid, event_id: v.event_id }]); if (error) throw error;
        toast("Qatnashchi qo‘shildi");
      } else {
        const a = await sb.from("mm_participants").update(P).eq("id", r.participant_id); if (a.error) throw a.error;
        const b = await sb.from("mm_registrations").update(R).eq("id", r.id); if (b.error) throw b.error;
        toast("O‘zgarishlar saqlandi");
      }
      m.close(); refresh(true);
    } catch (e) { er.textContent = /duplicate|unique/i.test(e.message || "") ? "Bu qatnashchi bu tadbirga allaqachon yozilgan" : errMsg(e); btn.disabled = false; }
  };
}
async function deleteRegistration(r) {
  const hasPay = S.pays.some((p) => p.registration_id === r.id);
  if (hasPay) { MUI.confirm({ title: "O‘chirib bo‘lmaydi", text: "Bu qatnashchida to‘lov tarixi bor. Moliyaviy hisobot buzilmasligi uchun o‘chirish o‘rniga ro‘yxat holatini «Bekor qilingan» qiling.", ok: "Tushunarli", cancel: "Yopish" }); return; }
  const others = S.regs.filter((x) => x.participant_id === r.participant_id && x.id !== r.id).length;
  if (!(await MUI.confirm({ title: "Qatnashchini o‘chirish", text: `${r.first_name} ${r.last_name} — «${r.event_title}» tadbiridagi ro‘yxati o‘chiriladi.` + (others ? "" : "\nBoshqa tadbirlari yo‘qligi sababli shaxsiy ma’lumotlari ham o‘chadi."), danger: true, typeToConfirm: "O‘CHIRISH" }))) return;
  try {
    const a = await sb.from("mm_registrations").delete().eq("id", r.id); if (a.error) throw a.error;
    if (!others) { const b = await sb.from("mm_participants").delete().eq("id", r.participant_id); if (b.error) throw b.error; }
    toast("O‘chirildi"); refresh(true);
  } catch (e) { toast(errMsg(e), "err"); }
}

/* ---------- to'lov oynasi ---------- */
function paymentModal(r) {
  const hist = S.pays.filter((p) => p.registration_id === r.id).sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
  const reversed = new Set(hist.filter((p) => p.reverses).map((p) => p.reverses));
  const can = CAN.pay() && r.reg_status !== "cancelled";
  const m = modal("To‘lov · " + r.first_name + " " + r.last_name, `
<div class="sum"><div><span>Kutilgan</span><b class="num">${sum(r.expected_amount)}</b></div><div><span>To‘langan</span><b class="num">${sum(r.paid)}</b></div><div><span>Qoldiq</span><b class="num">${sum(r.balance)}</b></div></div>
<div style="margin-bottom:14px">${pill("pay", r.pay_status)} <span style="color:var(--mut);font-size:.84rem;margin-left:6px">${esc(r.event_title)}</span></div>
${can && r.balance > 0 ? `<div class="note"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg><span>Faqat haqiqatan qabul qilingan to‘lovni yozing. Har bir to‘lov alohida tranzaksiya sifatida saqlanadi va o‘zgartirilmaydi — xato bo‘lsa «Bekor qilish» bilan teskari yozuv qilinadi.</span></div>
<form id="pyf" class="fg" novalidate>
 <label>Summa (so‘m) *<input name="amount" type="number" min="1" step="1000" inputmode="numeric" value="${r.balance}"></label>
 <label>To‘lov usuli *<select name="method">${Object.entries(L.method).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
 <label>To‘lov sanasi *<input name="paid_at" type="date" max="${today()}" value="${today()}"></label>
 <label>Izoh<input name="note" maxlength="500" placeholder="Masalan: chek raqami"></label>
</form><div class="err" id="pyErr"></div>` : r.balance <= 0 ? `<div class="note" style="background:#ECFDF3;border-color:#A6EFC4;color:#067647">To‘lov to‘liq amalga oshirilgan.</div>` : ""}
<h3 style="font-size:.95rem;margin-top:8px">Tranzaksiyalar tarixi</h3>
<div class="hist">${hist.length ? hist.map((p) => `<div class="h ${reversed.has(p.id) ? "rev" : ""}"><div class="t"><b class="num">${p.amount > 0 ? "+" : "−"}${sum(Math.abs(p.amount))}</b> · ${esc(L.method[p.method])}<small>${esc(p.code)} · ${fd(p.paid_at)}${p.note ? " · " + esc(p.note) : ""}</small></div>${can && p.amount > 0 && !reversed.has(p.id) ? `<button class="btn sm dng" data-rev="${p.id}">Bekor qilish</button>` : ""}</div>`).join("") : `<div class="empty" style="padding:18px">Hali to‘lov yozilmagan</div>`}</div>`,
    `<button class="btn" type="button" data-c>Yopish</button>${can && r.balance > 0 ? `<button class="btn pri" type="button" id="pySave">To‘lovni yozish</button>` : ""}`);
  m.q("[data-c]").onclick = m.close;
  if (m.q("#pySave")) m.q("#pySave").onclick = async () => {
    const f = m.q("#pyf"), er = m.q("#pyErr"), a = parseInt(f.amount.value, 10); er.textContent = "";
    if (!(a > 0)) { er.textContent = "Summani kiriting"; return; }
    if (a > r.balance) { er.textContent = "Summa qoldiqdan (" + sum(r.balance) + ") oshmasin"; return; }
    if (!(await MUI.confirm({ title: "To‘lovni tasdiqlang", text: `${sum(a)} · ${L.method[f.method.value]} · ${fd(f.paid_at.value)}\n${r.first_name} ${r.last_name} — ${r.event_title}`, ok: "Ha, yozish" }))) return;
    const btn = m.q("#pySave"); btn.disabled = true;
    const { error } = await sb.rpc("mm_record_payment", { p_reg: r.id, p_amount: a, p_method: f.method.value, p_date: f.paid_at.value, p_note: f.note.value.trim() || null });
    if (error) { er.textContent = errMsg(error); btn.disabled = false; return; }
    toast("To‘lov yozildi: " + sum(a)); m.close(); refresh(true);
  };
  m.el.querySelectorAll("[data-rev]").forEach((b) => (b.onclick = async () => {
    const p = hist.find((x) => x.id === b.dataset.rev);
    const reason = await promptText("To‘lovni bekor qilish", `${sum(p.amount)} (${p.code}) bekor qilinadi. Tarixda saqlanib qoladi va teskari yozuv qo‘shiladi.`, "Sabab (masalan: noto‘g‘ri summa)");
    if (!reason) return;
    const { error } = await sb.rpc("mm_reverse_payment", { p_payment: p.id, p_note: reason });
    if (error) { toast(errMsg(error), "err"); return; }
    toast("To‘lov bekor qilindi"); m.close(); refresh(true);
  }));
}
function promptText(title, text, ph) {
  return new Promise((res) => {
    const bg = document.createElement("div"); bg.className = "m-dlg-bg";
    bg.innerHTML = `<div class="m-dlg danger"><h3></h3><p></p><div class="typein"><input maxlength="300"></div><div class="acts"><button class="no" type="button">Bekor qilish</button><button class="yes" type="button" disabled>Tasdiqlash</button></div></div>`;
    bg.querySelector("h3").textContent = title; bg.querySelector("p").textContent = text;
    const i = bg.querySelector("input"), y = bg.querySelector(".yes"); i.placeholder = ph;
    i.oninput = () => (y.disabled = i.value.trim().length < 3);
    const done = (v) => { bg.remove(); res(v); };
    bg.querySelector(".no").onclick = () => done(null); y.onclick = () => done(i.value.trim());
    document.body.appendChild(bg); i.focus();
  });
}

/* =================== DAVOMAT =================== */
function renderAttendance() {
  const ev = $("aEv").value, q = $("aQ").value.trim().toLowerCase(), f = $("aF").value;
  const all = S.regs.filter((r) => r.event_id === ev && r.reg_status !== "cancelled");
  const o = stats(all, [], []);
  $("aK").innerHTML = [["Ro‘yxatda", all.length], ["Keldi", o.present], ["Kelmadi", o.absent], ["Kutilmoqda", o.pending]].map(([l, v]) => `<div class="kpi"><span>${l}</span><b class="num">${nf(v)}</b></div>`).join("");
  const pct = all.length ? Math.round((o.present / all.length) * 100) : 0;
  $("aP").innerHTML = `<div style="display:flex;justify-content:space-between;font-size:.84rem;margin-bottom:6px"><b>Kelganlar ulushi</b><span class="num">${pct}%</span></div><div class="progress"><i style="width:${pct}%"></i></div>`;
  const rows = all.filter((r) => (!f || r.attendance === f) && (!q || [r.first_name + " " + r.last_name, r.last_name + " " + r.first_name, r.phone, r.telegram, r.participant_code].some((v) => v && v.toLowerCase().includes(q.replace(/^@/, "")))))
    .sort((a, b) => (a.last_name || "").localeCompare(b.last_name || "", "uz"));
  const can = CAN.att();
  $("aL").innerHTML = !ev ? `<div class="empty"><b>Tadbirni tanlang</b></div>` : rows.length ? rows.slice(0, 300).map((r) => `<div class="att ${r.attendance}" data-id="${r.id}"><div class="who"><b>${esc(r.first_name)} ${esc(r.last_name)}</b><small>${esc(r.participant_code)} · ${esc(regName(r.region_id))}${r.phone ? " · " + esc(r.phone) : ""}${r.arrived_at ? " · keldi " + ft(r.arrived_at) : ""}${r.certificate_issued ? " · sertifikat berildi" : ""}</small></div>
<div class="acts">${can ? `<button class="btn sm ok ${r.attendance === "present" ? "on" : ""}" data-a="present">✓ Keldi</button><button class="btn sm bd ${r.attendance === "absent" ? "on" : ""}" data-a="absent">✕ Kelmadi</button>${r.attendance !== "pending" ? `<button class="btn sm" data-a="pending">Qaytarish</button>` : ""}<button class="btn sm" data-a="more">…</button>` : pill("att", r.attendance)}</div></div>`).join("") + (rows.length > 300 ? `<div class="empty">Yana ${rows.length - 300} ta — qidiruvdan foydalaning</div>` : "") : `<div class="empty"><b>Topilmadi</b>${all.length ? "Qidiruvni o‘zgartiring" : "Bu tadbirda qatnashchi yo‘q"}</div>`;
}
async function setAtt(id, status, extra) {
  const r = S.regs.find((x) => x.id === id);
  const { data, error } = await sb.rpc("mm_set_attendance", { p_reg: id, p_status: status, p_time: (extra && extra.time) || null, p_cert: extra && "cert" in extra ? extra.cert : null, p_note: (extra && extra.note) || null });
  if (error) { toast(errMsg(error), "err"); return; }
  Object.assign(r, { attendance: data.attendance, arrived_at: data.arrived_at, certificate_issued: data.certificate_issued, notes: data.notes });
  renderAttendance();
  toast(`${r.first_name} ${r.last_name}: ${L.att[status]}`, "ok");
}
function attMore(r) {
  const t = r.arrived_at ? new Date(new Date(r.arrived_at).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : "";
  const m = modal("Davomat · " + r.first_name + " " + r.last_name, `<form id="af" class="fg">
 <label>Holat<select name="st">${Object.entries(L.att).map(([k, v]) => `<option value="${k}" ${k === r.attendance ? "selected" : ""}>${v}</option>`).join("")}</select></label>
 <label>Kelgan vaqti<input type="datetime-local" name="t" value="${t}"></label>
 <label class="full" style="display:flex;gap:10px;align-items:center"><input type="checkbox" name="c" ${r.certificate_issued ? "checked" : ""}> Sertifikat berildi</label>
 <label class="full">Izoh<textarea name="n" rows="2" maxlength="1000">${esc(r.notes || "")}</textarea></label></form>`, `<button class="btn" data-c>Bekor qilish</button><button class="btn pri" id="afS">Saqlash</button>`);
  m.q("[data-c]").onclick = m.close;
  m.q("#afS").onclick = async () => { const f = m.q("#af"); m.close(); await setAtt(r.id, f.st.value, { time: f.t.value ? new Date(f.t.value).toISOString() : null, cert: f.c.checked, note: f.n.value }); };
}

/* =================== TO'LOVLAR =================== */
function renderPayments() {
  const ev = $("yEv").value, py = $("yPay").value, rg = $("yReg").value, a = $("yFrom").value, b = $("yTo").value;
  const regs = S.regs.filter((r) => r.reg_status !== "cancelled" && (!ev || r.event_id === ev) && (!py || r.pay_status === py) && (!rg || (rg === "none" ? r.region_id == null : r.region_id == rg)));
  const ids = new Set(regs.map((r) => r.id));
  const pays = S.pays.filter((p) => ids.has(p.registration_id) && inRange(p.paid_at, a, b));
  const o = stats(regs, pays, []);
  kpis($("yK"), [{ l: "Kutilgan tushum", v: o.expected, money: 1 }, { l: "Yig‘ilgan", v: o.collected, money: 1, c: "#DCFCE7" }, { l: "Qoldiq (qarz)", v: o.outstanding, money: 1, c: "#FEE4E2" }, { l: (a || b) ? "Davrdagi tushum" : "Tranzaksiyalar soni", v: (a || b) ? o.income : pays.length, money: !!(a || b) }]);
  const rmap = new Map(S.regs.map((r) => [r.id, r]));
  $("yT").innerHTML = pays.length ? `<table><thead><tr><th>Tranzaksiya</th><th>Qatnashchi</th><th>Tadbir</th><th class="r">Summa</th><th>Usul</th><th>Sana</th><th>Izoh</th></tr></thead><tbody>${pays.map((p) => { const r = rmap.get(p.registration_id) || {}; return `<tr><td class="first num" data-l="ID">${esc(p.code)}</td><td data-l="Qatnashchi"><span class="nm">${esc(r.first_name)} ${esc(r.last_name)}</span><span class="sub">${esc(r.participant_code || "")}</span></td><td data-l="Tadbir">${esc(evName(p.event_id))}</td><td class="r num" data-l="Summa" style="color:${p.amount < 0 ? "var(--bad)" : "var(--ok)"};font-weight:700">${p.amount > 0 ? "+" : "−"}${sum(Math.abs(p.amount))}</td><td data-l="Usul">${esc(L.method[p.method])}</td><td data-l="Sana">${fd(p.paid_at)}</td><td data-l="Izoh" style="white-space:normal;max-width:260px">${esc(p.note || "")}</td></tr>`; }).join("")}</tbody></table>` : `<div class="empty"><b>Tranzaksiya yo‘q</b>To‘lovni «Qatnashchilar» bo‘limidagi «To‘lov» tugmasi orqali yozing</div>`;
}

/* =================== TADBIRLAR =================== */
function renderEventTable(el, only) {
  const money = CAN.money();
  const rows = S.events.filter((e) => !only || e.id === only).map((e) => {
    const regs = S.regs.filter((r) => r.event_id === e.id), o = stats(regs, S.pays.filter((p) => p.event_id === e.id), S.exps.filter((x) => x.event_id === e.id));
    return { e, o, mgr: S.staffEv.filter((s) => s.event_id === e.id).length };
  }).filter((x) => x.o.total || CAN.all() || ROLE() === "event_manager");
  el.innerHTML = rows.length ? `<table><thead><tr><th>Tadbir</th><th>Hudud</th><th class="r">Ro‘yxatda</th><th class="r">Keldi</th><th class="r">Davomat</th>${money ? '<th class="r">Kutilgan</th><th class="r">Yig‘ilgan</th><th class="r">Xarajat</th><th class="r">Sof</th>' : ""}${el.id === "eT" && CAN.staff() ? "<th></th>" : ""}</tr></thead><tbody>${rows.map(({ e, o, mgr }) => `<tr><td class="first" data-l="Tadbir"><span class="nm">${esc(e.title)}</span><span class="sub">${fd(e.starts_at)} · ${e.status === "published" ? "Saytda" : "Yashirin"}${mgr ? " · " + mgr + " menejer" : ""}</span></td><td data-l="Hudud">${e.region_id ? esc(regName(e.region_id)) : "Respublika"}</td><td class="r num" data-l="Ro‘yxatda">${nf(o.total)}</td><td class="r num" data-l="Keldi">${nf(o.present)}</td><td class="r num" data-l="Davomat">${o.attRate}%</td>${money ? `<td class="r num" data-l="Kutilgan">${sum(o.expected)}</td><td class="r num" data-l="Yig‘ilgan">${sum(o.income)}</td><td class="r num" data-l="Xarajat">${sum(o.expense)}</td><td class="r num" data-l="Sof" style="font-weight:700;color:${o.net >= 0 ? "var(--ok)" : "var(--bad)"}">${sum(o.net)}</td>` : ""}${el.id === "eT" && CAN.staff() ? `<td class="acts"><div class="rowacts"><button class="btn sm" data-er="${e.id}">Hudud</button><button class="btn sm" data-imp="${e.id}">Saytdan import</button></div></td>` : ""}</tr>`).join("")}</tbody></table>` : `<div class="empty"><b>Tadbir yo‘q</b>${ROLE() === "event_manager" ? "Sizga hali tadbir biriktirilmagan" : "Tadbirlar admin panelda yaratiladi"}</div>`;
}
function renderEvents() { renderEventTable($("eT")); $("eAdmin").hidden = ROLE() !== "super_admin"; }
function eventRegion(e) {
  const m = modal("Tadbir hududi · " + e.title, `<label>Hudud<select id="erS"><option value="">Respublika miqyosida (barcha hududlar)</option>${S.regions.map((r) => `<option value="${r.id}" ${r.id === e.region_id ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select></label><p style="color:var(--mut);font-size:.84rem;margin-top:10px">Tadbir xarajatlari hududiy hisobotda shu hudud ostida ko‘rinadi.</p>`, `<button class="btn" data-c>Bekor qilish</button><button class="btn pri" id="erOk">Saqlash</button>`);
  m.q("[data-c]").onclick = m.close;
  m.q("#erOk").onclick = async () => { const v = m.q("#erS").value; const { error } = await sb.rpc("mm_set_event_region", { p_event: e.id, p_region: v ? +v : null }); if (error) { toast(errMsg(error), "err"); return; } m.close(); toast("Hudud saqlandi"); refresh(true); };
}
async function importEvent(e) {
  if (!(await MUI.confirm({ title: "Saytdan import", text: `«${e.title}» tadbiriga saytda ro‘yxatdan o‘tganlar qatnashchilar bazasiga qo‘shiladi.\n• Avval import qilinganlar takrorlanmaydi\n• Saytdagi yozuvlar o‘zgarmaydi\n• Admin tasdiqlagan to‘lovlar tranzaksiya sifatida qo‘shiladi\n• Hudud profildagi shahar bo‘yicha aniqlanadi (topilmasa — belgilanmagan)`, ok: "Import qilish" }))) return;
  const { data, error } = await sb.rpc("mm_import_event", { p_event: e.id });
  if (error) { toast(errMsg(error), "err"); return; }
  toast(data ? data + " ta yozuv import qilindi" : "Yangi yozuv yo‘q — hammasi avval import qilingan", data ? "ok" : "info"); refresh(true);
}

/* =================== HUDUDLAR =================== */
let REGSEL = null;
function regionStats(id) {
  const regs = S.regs.filter((r) => r.region_id === id);
  const ids = new Set(regs.map((r) => r.id));
  const evIds = new Set(S.events.filter((e) => e.region_id === id).map((e) => e.id));
  return stats(regs, S.pays.filter((p) => ids.has(p.registration_id)), S.exps.filter((x) => evIds.has(x.event_id)));
}
function renderRegions() {
  const list = ROLE() === "regional" ? S.regions.filter((r) => r.id === S.region) : S.regions;
  if (ROLE() === "regional") REGSEL = S.region;
  $("rBack").hidden = !REGSEL || ROLE() === "regional";
  $("rGrid").hidden = !!REGSEL; $("rDet").hidden = !REGSEL;
  if (!REGSEL) {
    $("rGrid").innerHTML = list.map((r) => { const o = regionStats(r.id), t = Math.max(1, o.full + o.partial + o.unpaid);
      return `<button class="reg" type="button" data-r="${r.id}"><h4>${esc(r.name)}</h4><div class="m"><span><b class="num">${nf(o.total)}</b>ro‘yxatda</span><span><b class="num">${nf(o.present)}</b>keldi</span><span><b class="num">${o.attRate}%</b>davomat</span></div><div class="p" title="To‘lov holati"><i style="width:${(o.full / t) * 100}%;background:${STATUS_C.full}"></i><i style="width:${(o.partial / t) * 100}%;background:${STATUS_C.partial}"></i><i style="width:${(o.unpaid / t) * 100}%;background:${STATUS_C.unpaid}"></i></div><div style="display:flex;justify-content:space-between;margin-top:8px;font-size:.76rem;color:var(--mut)"><span>Yig‘ilgan</span><b class="num" style="color:var(--ink)">${sum(o.collected)}</b></div></button>`; }).join("");
    return;
  }
  const o = regionStats(REGSEL);
  $("rTitle").textContent = regName(REGSEL);
  $("rStats").innerHTML = [["Ro‘yxatdan o‘tganlar", nf(o.total)], ["Tasdiqlanganlar", nf(o.confirmed)], ["Kelganlar", nf(o.present)], ["Kelmaganlar", nf(o.absent)], ["To‘liq to‘laganlar", nf(o.full)], ["Qisman to‘laganlar", nf(o.partial)], ["To‘lamaganlar", nf(o.unpaid)], ["Kutilgan tushum", sum(o.expected)], ["Yig‘ilgan to‘lovlar", sum(o.collected)], ["Qoldiq (qarz)", sum(o.outstanding)], ["Tadbir xarajatlari", sum(o.expense)], ["Sof balans", sum(o.collected - o.expense)]].map(([l, v]) => `<div><span>${l}</span><b class="num">${v}</b></div>`).join("");
  donut($("rAtt"), [{ l: "Keldi", v: o.present, c: STATUS_C.present }, { l: "Kelmadi", v: o.absent, c: STATUS_C.absent }, { l: "Kutilmoqda", v: o.pending, c: STATUS_C.pending }], [o.attRate + "%", "davomat"]);
  donut($("rPay"), [{ l: "To‘liq", v: o.full, c: STATUS_C.full }, { l: "Qisman", v: o.partial, c: STATUS_C.partial }, { l: "To‘lanmagan", v: o.unpaid, c: STATUS_C.unpaid }], [nf(o.full + o.partial + o.unpaid), "to‘lov"]);
  const byEv = new Map(); S.regs.filter((r) => r.region_id === REGSEL && r.reg_status !== "cancelled").forEach((r) => byEv.set(r.event_title, (byEv.get(r.event_title) || 0) + 1));
  hbars($("rEv"), [...byEv].map(([l, v]) => ({ l, v })).sort((a, b) => b.v - a.v));
}

/* =================== XARAJATLAR =================== */
function expFiltered() { const ev = $("xEv").value, a = $("xFrom").value, b = $("xTo").value, c = $("xCat").value; return S.exps.filter((x) => (!ev || x.event_id === ev) && (!c || x.category === c) && inRange(x.spent_at, a, b)); }
function renderExpenses() {
  const ev = $("xEv").value, a = $("xFrom").value, b = $("xTo").value;
  const exps = expFiltered(), pays = S.pays.filter((p) => (!ev || p.event_id === ev) && inRange(p.paid_at, a, b));
  const inc = pays.reduce((s, p) => s + p.amount, 0), ex = exps.reduce((s, x) => s + x.amount, 0);
  kpis($("xK"), [{ l: "Jami tushum", v: inc, money: 1, c: "#E8EAFF", s: "tasdiqlangan to‘lovlar" }, { l: "Jami xarajat", v: ex, money: 1, c: "#FFEAD5" }, { l: "Sof balans", v: inc - ex, money: 1, c: inc - ex >= 0 ? "#DCFCE7" : "#FEE4E2" }]);
  $("xAdd").hidden = !CAN.exp();
  const byCat = Object.keys(L.cat).map((k) => ({ l: L.cat[k], v: exps.filter((x) => x.category === k).reduce((s, x) => s + x.amount, 0) })).filter((x) => x.v);
  hbars($("xCatC"), byCat.sort((p, q) => q.v - p.v), sum);
  $("xT").innerHTML = exps.length ? `<table><thead><tr><th>ID</th><th>Xarajat</th><th>Tadbir</th><th>Toifa</th><th>Sana</th><th class="r">Summa</th><th>Mas’ul</th><th></th></tr></thead><tbody>${exps.map((x) => `<tr><td class="first num" data-l="ID">${esc(x.code)}</td><td data-l="Xarajat"><span class="nm">${esc(x.title)}</span>${x.note ? `<span class="sub">${esc(x.note)}</span>` : ""}</td><td data-l="Tadbir">${esc(evName(x.event_id))}</td><td data-l="Toifa">${esc(L.cat[x.category])}</td><td data-l="Sana">${fd(x.spent_at)}</td><td class="r num" data-l="Summa"><b>${sum(x.amount)}</b></td><td data-l="Mas’ul">${esc(x.responsible || "—")}</td><td class="acts"><div class="rowacts">${CAN.exp() ? `<button class="btn sm" data-xe="${x.id}">Tahrirlash</button><button class="btn sm dng" data-xd="${x.id}">O‘chirish</button>` : ""}</div></td></tr>`).join("")}<tr style="background:var(--sf2)"><td class="first" colspan="5" data-l=""><b>Jami</b></td><td class="r num" data-l="Jami"><b>${sum(ex)}</b></td><td colspan="2"></td></tr></tbody></table>` : `<div class="empty"><b>Xarajat yo‘q</b>${CAN.exp() ? "«Xarajat qo‘shish» tugmasi orqali kiriting" : ""}</div>`;
}
function expenseForm(x) {
  const isNew = !x; x = x || { spent_at: today(), category: "venue" };
  const evs = ROLE() === "regional" ? S.events.filter((e) => e.region_id === S.region) : S.events;
  if (!evs.length) { toast("Hududingizga biriktirilgan tadbir yo‘q. Super admin tadbirga hudud biriktirishi kerak.", "info"); return; }
  const m = modal(isNew ? "Yangi xarajat" : "Xarajatni tahrirlash · " + x.code, `<form id="xf" class="fg">
 <label class="full">Tadbir *<select name="event_id">${evs.map((e) => `<option value="${e.id}" ${e.id === x.event_id ? "selected" : ""}>${esc(e.title)}</option>`).join("")}</select></label>
 <label class="full">Xarajat nomi *<input name="title" maxlength="160" value="${esc(x.title || "")}" placeholder="Masalan: Zal ijarasi"></label>
 <label>Toifa *<select name="category">${Object.entries(L.cat).map(([k, v]) => `<option value="${k}" ${k === x.category ? "selected" : ""}>${v}</option>`).join("")}</select></label>
 <label>Summa (so‘m) *<input name="amount" type="number" min="1" step="1000" inputmode="numeric" value="${x.amount || ""}"></label>
 <label>Sana *<input name="spent_at" type="date" value="${x.spent_at || today()}"></label>
 <label>Mas’ul shaxs<input name="responsible" maxlength="100" value="${esc(x.responsible || "")}"></label>
 <label class="full">Izoh<input name="note" maxlength="500" value="${esc(x.note || "")}"></label></form><div class="err" id="xErr"></div>`, `<button class="btn" data-c>Bekor qilish</button><button class="btn pri" id="xS">Saqlash</button>`);
  m.q("[data-c]").onclick = m.close;
  m.q("#xS").onclick = async () => {
    const f = m.q("#xf"), er = m.q("#xErr"), v = { event_id: f.event_id.value, title: f.title.value.trim(), category: f.category.value, amount: parseInt(f.amount.value, 10), spent_at: f.spent_at.value, responsible: f.responsible.value.trim() || null, note: f.note.value.trim() || null };
    if (v.title.length < 2) { er.textContent = "Xarajat nomini kiriting"; return; }
    if (!(v.amount > 0)) { er.textContent = "Summani kiriting"; return; }
    if (!v.spent_at) { er.textContent = "Sanani kiriting"; return; }
    const q = isNew ? sb.from("mm_expenses").insert([v]) : sb.from("mm_expenses").update(v).eq("id", x.id);
    const { error } = await q; if (error) { er.textContent = errMsg(error); return; }
    toast(isNew ? "Xarajat qo‘shildi" : "Saqlandi"); m.close(); refresh(true);
  };
}

/* =================== KOORDINATORLAR =================== */
function renderCoordinators() {
  $("cAdd").hidden = !CAN.staff();
  $("cT").innerHTML = S.staff.length ? `<table><thead><tr><th>Xodim</th><th>Rol</th><th>Hudud</th><th>Tadbirlar</th><th>Holat</th><th></th></tr></thead><tbody>${S.staff.map((s) => { const evs = S.staffEv.filter((x) => x.user_id === s.user_id).map((x) => evName(x.event_id)); return `<tr><td class="first" data-l="Xodim"><span class="nm">${esc(s.full_name)}</span><span class="sub">${esc(s.phone || "")}</span></td><td data-l="Rol"><span class="pill info">${esc(L.role[s.role])}</span></td><td data-l="Hudud">${s.region_id ? esc(regName(s.region_id)) : "Barcha hududlar"}</td><td data-l="Tadbirlar" style="white-space:normal;max-width:260px">${s.role === "event_manager" ? (evs.length ? evs.map(esc).join(", ") : "—") : "—"}</td><td data-l="Holat">${s.active ? '<span class="pill ok">Faol</span>' : '<span class="pill mut">To‘xtatilgan</span>'}</td><td class="acts"><div class="rowacts">${CAN.staff() ? `<button class="btn sm" data-se="${s.user_id}">Tahrirlash</button><button class="btn sm dng" data-sd="${s.user_id}">O‘chirish</button>` : ""}</div></td></tr>`; }).join("")}</tbody></table>` : `<div class="empty"><b>Hali koordinator yo‘q</b>${CAN.staff() ? "«Koordinator qo‘shish» orqali saytda ro‘yxatdan o‘tgan foydalanuvchini tanlang" : ""}</div>`;
}
function staffForm(s) {
  const isNew = !s; s = s || { role: "regional", active: true };
  const evSel = new Set(isNew ? [] : S.staffEv.filter((x) => x.user_id === s.user_id).map((x) => x.event_id));
  const m = modal(isNew ? "Koordinator qo‘shish" : "Koordinatorni tahrirlash", `<form id="sf" class="fg">
 ${isNew ? `<label class="full">Foydalanuvchi (saytda ro‘yxatdan o‘tgan) *<input id="sfQ" placeholder="Ism, email yoki telefon bo‘yicha qidiring" autocomplete="off"></label><div class="full" id="sfR" style="display:flex;flex-direction:column;gap:6px"></div>` : `<div class="full note">${esc(s.full_name)}</div>`}
 <label class="full">Ism familiya *<input name="full_name" maxlength="100" value="${esc(s.full_name || "")}"></label>
 <label>Rol *<select name="role">${Object.entries(L.role).map(([k, v]) => `<option value="${k}" ${k === s.role ? "selected" : ""}>${v}</option>`).join("")}</select></label>
 <label>Hudud<select name="region_id"><option value="">Barcha hududlar</option>${S.regions.map((r) => `<option value="${r.id}" ${r.id === s.region_id ? "selected" : ""}>${esc(r.name)}</option>`).join("")}</select></label>
 <label>Telefon<input name="phone" maxlength="20" value="${esc(s.phone || "")}"></label>
 <label style="display:flex;gap:10px;align-items:center;margin-top:24px"><input type="checkbox" name="active" ${s.active ? "checked" : ""}> Faol</label>
 <div class="full" id="sfEv"><label>Biriktirilgan tadbirlar (tadbir menejeri uchun)</label><div style="display:flex;flex-direction:column;gap:6px;margin-top:8px;max-height:180px;overflow:auto;border:1px solid var(--line);border-radius:12px;padding:10px">${S.events.map((e) => `<label style="display:flex;gap:8px;align-items:center;font-weight:500"><input type="checkbox" value="${e.id}" ${evSel.has(e.id) ? "checked" : ""}> ${esc(e.title)}</label>`).join("") || "Tadbir yo‘q"}</div></div>
</form><div class="note" style="margin-top:14px"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/></svg><span><b>Hududiy koordinator</b> faqat o‘z hududini ko‘radi va boshqaradi. <b>Respublika koordinatori</b> hammasini ko‘radi, lekin o‘zgartira olmaydi. <b>Tadbir menejeri</b> faqat biriktirilgan tadbirlar davomatini yuritadi. <b>Super admin</b> — to‘liq huquq.</span></div><div class="err" id="sfErr"></div>`,
    `<button class="btn" data-c>Bekor qilish</button><button class="btn pri" id="sfS">Saqlash</button>`);
  m.q("[data-c]").onclick = m.close;
  const f = m.q("#sf"); let uid = s.user_id || null;
  const sync = () => { const r = f.role.value; f.region_id.disabled = r !== "regional"; if (r !== "regional") f.region_id.value = ""; m.q("#sfEv").hidden = r !== "event_manager"; };
  f.role.onchange = sync; sync();
  if (isNew) { let t; m.q("#sfQ").oninput = (e) => { clearTimeout(t); t = setTimeout(async () => { const q = e.target.value.trim(); if (q.length < 2) { m.q("#sfR").innerHTML = ""; return; }
    const { data, error } = await sb.rpc("mm_find_users", { p_q: q }); if (error) { m.q("#sfR").textContent = errMsg(error); return; }
    m.q("#sfR").innerHTML = (data || []).map((u) => `<button type="button" class="btn sm" style="justify-content:flex-start" data-u="${u.id}" data-n="${esc(u.full_name || "")}" data-p="${esc(u.phone || "")}">${esc(u.full_name || "—")} · ${esc(u.email || "")}</button>`).join("") || "<small>Topilmadi</small>";
    m.q("#sfR").querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { uid = b.dataset.u; f.full_name.value = b.dataset.n; if (!f.phone.value) f.phone.value = b.dataset.p; m.q("#sfR").innerHTML = `<div class="note">Tanlandi: ${esc(b.textContent)}</div>`; }));
  }, 250); }; }
  m.q("#sfS").onclick = async () => {
    const er = m.q("#sfErr"), role = f.role.value, region = f.region_id.value ? +f.region_id.value : null;
    if (!uid) { er.textContent = "Foydalanuvchini qidirib tanlang"; return; }
    if (f.full_name.value.trim().length < 2) { er.textContent = "Ismni kiriting"; return; }
    if (role === "regional" && !region) { er.textContent = "Hududiy koordinator uchun hududni tanlang"; return; }
    const row = { user_id: uid, role, region_id: role === "regional" ? region : null, full_name: f.full_name.value.trim(), phone: f.phone.value.trim() || null, active: f.active.checked };
    const a = isNew ? await sb.from("mm_staff").insert([row]) : await sb.from("mm_staff").update(row).eq("user_id", uid);
    if (a.error) { er.textContent = /duplicate/i.test(a.error.message) ? "Bu foydalanuvchi allaqachon xodim" : errMsg(a.error); return; }
    const want = role === "event_manager" ? [...m.el.querySelectorAll("#sfEv input:checked")].map((i) => i.value) : [];
    const d = await sb.from("mm_staff_events").delete().eq("user_id", uid); if (d.error) { er.textContent = errMsg(d.error); return; }
    if (want.length) { const i = await sb.from("mm_staff_events").insert(want.map((e) => ({ user_id: uid, event_id: e }))); if (i.error) { er.textContent = errMsg(i.error); return; } }
    toast("Saqlandi"); m.close(); refresh(true);
  };
}

/* =================== SOZLAMALAR =================== */
async function renderSettings() {
  $("stImp").innerHTML = S.events.map((e) => `<div style="display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--line)"><div style="flex:1;min-width:0"><b>${esc(e.title)}</b><small style="display:block;color:var(--mut)">${fd(e.starts_at)} · bazada ${S.regs.filter((r) => r.event_id === e.id).length} ta</small></div>${CAN.staff() ? `<button class="btn sm" data-imp="${e.id}">Import</button>` : ""}</div>`).join("") || `<div class="empty">Tadbir yo‘q</div>`;
  $("stAmtW").hidden = !CAN.staff();
  const { data } = await sb.from("mm_audit").select("*").order("at", { ascending: false }).limit(100);
  const A = { insert: "qo‘shildi", update: "o‘zgartirildi", delete: "o‘chirildi" }, E = { mm_participants: "Qatnashchi", mm_registrations: "Ro‘yxat", mm_payments: "To‘lov", mm_expenses: "Xarajat", mm_staff: "Xodim", events: "Tadbir" };
  const who = new Map(S.staff.map((s) => [s.user_id, s.full_name]));
  $("stAud").innerHTML = (data || []).length ? data.map((x) => `<div style="display:flex;gap:10px;padding:9px 0;border-bottom:1px solid var(--line);font-size:.84rem"><span class="pill ${x.action === "delete" ? "bad" : x.action === "insert" ? "ok" : "info"}">${esc(E[x.entity] || x.entity)} ${A[x.action] || x.action}</span><span style="flex:1;color:var(--mut);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(x.details && (x.details.code || x.details.first_name || x.details.title || x.details.full_name) ? (x.details.code || ((x.details.first_name || "") + " " + (x.details.last_name || "")) || x.details.title || x.details.full_name) : "")}${x.actor && who.get(x.actor) ? " · " + esc(who.get(x.actor)) : ""}</span><span style="color:var(--mut);white-space:nowrap">${fd(x.at)} ${ft(x.at)}</span></div>`).join("") : `<div class="empty">Jurnal bo‘sh</div>`;
}

/* =================== EXCEL =================== */
let XL = null;
function loadExcel() { if (window.ExcelJS) return Promise.resolve(); if (!XL) XL = new Promise((res, rej) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js"; s.onload = res; s.onerror = () => rej(new Error("Excel kutubxonasini yuklab bo‘lmadi")); document.head.appendChild(s); }); return XL; }
async function exportXlsx(name, sheets) {
  try {
    await loadExcel();
    const wb = new ExcelJS.Workbook(); wb.creator = "MINDOVA"; wb.created = new Date();
    sheets.forEach((sh) => {
      const ws = wb.addWorksheet(sh.name.slice(0, 31), { views: [{ state: "frozen", ySplit: 1 }] });
      ws.columns = sh.cols.map((c) => ({ header: c.h, key: c.k, width: c.w || 16, style: c.money ? { numFmt: '#,##0 "so‘m"' } : c.date ? { numFmt: "dd.mm.yyyy" } : {} }));
      sh.rows.forEach((r) => ws.addRow(r));
      const hr = ws.getRow(1); hr.font = { bold: true, color: { argb: "FFFFFFFF" } }; hr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF12143A" } }; hr.height = 22; hr.alignment = { vertical: "middle" };
      if (sh.rows.length) ws.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: sh.cols.length } };
      if (sh.total && sh.rows.length) {
        const t = {}; sh.cols.forEach((c, i) => { if (i === 0) t[c.k] = "JAMI"; else if (c.money || c.sum) t[c.k] = { formula: `SUM(${ws.getColumn(i + 1).letter}2:${ws.getColumn(i + 1).letter}${sh.rows.length + 1})` }; });
        const tr = ws.addRow(t); tr.font = { bold: true }; tr.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEEF0FF" } };
      }
    });
    const buf = await wb.xlsx.writeBuffer(), a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([buf], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    a.download = "mindova-" + name + "-" + today() + ".xlsx"; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
    toast("Excel fayl yuklab olindi");
  } catch (e) { toast(errMsg(e), "err"); }
}
const dt = (d) => (d ? new Date(d) : null);
const PCOLS = () => [{ h: "ID", k: "id", w: 13 }, { h: "Ism", k: "fn" }, { h: "Familiya", k: "ln" }, { h: "Telefon", k: "ph", w: 17 }, { h: "Telegram", k: "tg" }, { h: "Hudud", k: "rg", w: 26 }, { h: "Tuman/shahar", k: "ds" }, { h: "Tadbir", k: "ev", w: 30 }, { h: "Ro‘yxat sanasi", k: "rd", date: 1, w: 14 }, { h: "Ro‘yxat holati", k: "rs", w: 18 }, { h: "Davomat", k: "at", w: 13 }, { h: "Kelgan vaqti", k: "ar", w: 18 }, ...(CAN.money() ? [{ h: "Kutilgan to‘lov", k: "ex", money: 1 }, { h: "To‘langan", k: "pd", money: 1 }, { h: "Qoldiq", k: "bl", money: 1 }, { h: "To‘lov holati", k: "ps", w: 18 }, { h: "To‘lov usuli", k: "pm" }, { h: "To‘lov sanasi", k: "pt", date: 1, w: 14 }] : []), { h: "Izoh", k: "nt", w: 30 }];
const prow = (r) => ({ id: r.participant_code, fn: r.first_name, ln: r.last_name, ph: r.phone || "", tg: r.telegram ? "@" + r.telegram : "", rg: regName(r.region_id), ds: r.district || "", ev: r.event_title, rd: dt(r.created_at), rs: L.reg[r.reg_status], at: L.att[r.attendance], ar: r.arrived_at ? fd(r.arrived_at) + " " + ft(r.arrived_at) : "", ex: r.expected_amount, pd: r.paid, bl: r.balance, ps: L.pay[r.pay_status], pm: r.last_method ? L.method[r.last_method] : "", pt: dt(r.last_paid_at), nt: r.notes || "" });
const EXPORTS = {
  participants: () => exportXlsx("qatnashchilar", [{ name: "Qatnashchilar", cols: PCOLS(), rows: partFiltered().map(prow), total: CAN.money() }]),
  attendance: () => { const ev = $("aEv").value; exportXlsx("davomat", [{ name: "Davomat", cols: [{ h: "ID", k: "id", w: 13 }, { h: "Ism familiya", k: "nm", w: 26 }, { h: "Telefon", k: "ph", w: 17 }, { h: "Hudud", k: "rg", w: 26 }, { h: "Tadbir", k: "ev", w: 30 }, { h: "Davomat", k: "at" }, { h: "Kelgan vaqti", k: "ar", w: 18 }, { h: "Sertifikat", k: "ce" }, { h: "Izoh", k: "nt", w: 30 }], rows: S.regs.filter((r) => r.event_id === ev && r.reg_status !== "cancelled").map((r) => ({ id: r.participant_code, nm: r.first_name + " " + r.last_name, ph: r.phone || "", rg: regName(r.region_id), ev: r.event_title, at: L.att[r.attendance], ar: r.arrived_at ? fd(r.arrived_at) + " " + ft(r.arrived_at) : "", ce: r.certificate_issued ? "Berildi" : "", nt: r.notes || "" })) }]); },
  payments: () => { const rmap = new Map(S.regs.map((r) => [r.id, r])); const ev = $("yEv").value, a = $("yFrom").value, b = $("yTo").value; exportXlsx("tolovlar", [{ name: "To‘lovlar tarixi", total: 1, cols: [{ h: "Tranzaksiya ID", k: "id", w: 16 }, { h: "Qatnashchi ID", k: "pid", w: 13 }, { h: "Qatnashchi", k: "nm", w: 26 }, { h: "Tadbir", k: "ev", w: 30 }, { h: "Summa", k: "am", money: 1 }, { h: "Usul", k: "me" }, { h: "To‘lov sanasi", k: "dt", date: 1, w: 14 }, { h: "Izoh", k: "nt", w: 34 }], rows: S.pays.filter((p) => (!ev || p.event_id === ev) && inRange(p.paid_at, a, b)).map((p) => { const r = rmap.get(p.registration_id) || {}; return { id: p.code, pid: r.participant_code, nm: (r.first_name || "") + " " + (r.last_name || ""), ev: evName(p.event_id), am: p.amount, me: L.method[p.method], dt: dt(p.paid_at), nt: p.note || "" }; }) }, { name: "Qoldiqlar", total: 1, cols: PCOLS().filter((c) => ["id", "fn", "ln", "ph", "rg", "ev", "ex", "pd", "bl", "ps"].includes(c.k)), rows: S.regs.filter((r) => r.reg_status !== "cancelled" && (!ev || r.event_id === ev)).map(prow) }]); },
  regions: () => exportXlsx("hududiy-hisobot", [{ name: "Hududlar", total: 1, cols: [{ h: "Hudud", k: "rg", w: 28 }, { h: "Ro‘yxatdan o‘tgan", k: "t", sum: 1 }, { h: "Tasdiqlangan", k: "c", sum: 1 }, { h: "Keldi", k: "p", sum: 1 }, { h: "Kelmadi", k: "a", sum: 1 }, { h: "To‘liq to‘lagan", k: "f", sum: 1 }, { h: "Qisman", k: "pa", sum: 1 }, { h: "To‘lamagan", k: "u", sum: 1 }, { h: "Kutilgan tushum", k: "ex", money: 1 }, { h: "Yig‘ilgan", k: "co", money: 1 }, { h: "Qoldiq", k: "ou", money: 1 }, { h: "Xarajatlar", k: "xp", money: 1 }], rows: (ROLE() === "regional" ? S.regions.filter((r) => r.id === S.region) : S.regions).map((r) => { const o = regionStats(r.id); return { rg: r.name, t: o.total, c: o.confirmed, p: o.present, a: o.absent, f: o.full, pa: o.partial, u: o.unpaid, ex: o.expected, co: o.collected, ou: o.outstanding, xp: o.expense }; }) }]),
  events: () => exportXlsx("tadbirlar-moliya", [{ name: "Tadbirlar", total: 1, cols: [{ h: "Tadbir", k: "t", w: 32 }, { h: "Sana", k: "d", date: 1, w: 14 }, { h: "Hudud", k: "r", w: 24 }, { h: "Ro‘yxatda", k: "n", sum: 1 }, { h: "Keldi", k: "p", sum: 1 }, ...(CAN.money() ? [{ h: "Kutilgan", k: "ex", money: 1 }, { h: "Tushum", k: "in", money: 1 }, { h: "Xarajat", k: "xp", money: 1 }, { h: "Sof balans", k: "nt", money: 1 }] : [])], rows: S.events.map((e) => { const o = stats(S.regs.filter((r) => r.event_id === e.id), S.pays.filter((p) => p.event_id === e.id), S.exps.filter((x) => x.event_id === e.id)); return { t: e.title, d: dt(e.starts_at), r: e.region_id ? regName(e.region_id) : "Respublika", n: o.total, p: o.present, ex: o.expected, in: o.income, xp: o.expense, nt: o.net }; }) }]),
  expenses: () => exportXlsx("xarajatlar", [{ name: "Xarajatlar", total: 1, cols: [{ h: "ID", k: "id", w: 13 }, { h: "Tadbir", k: "ev", w: 30 }, { h: "Sana", k: "d", date: 1, w: 14 }, { h: "Xarajat", k: "t", w: 30 }, { h: "Toifa", k: "c", w: 18 }, { h: "Summa", k: "a", money: 1 }, { h: "Mas’ul", k: "r", w: 20 }, { h: "Izoh", k: "n", w: 30 }], rows: expFiltered().map((x) => ({ id: x.code, ev: evName(x.event_id), d: dt(x.spent_at), t: x.title, c: L.cat[x.category], a: x.amount, r: x.responsible || "", n: x.note || "" })) }]),
};

/* =================== render va hodisalar =================== */
const RENDER = { overview: renderOverview, participants: renderParticipants, attendance: renderAttendance, payments: renderPayments, events: renderEvents, regions: renderRegions, expenses: renderExpenses, coordinators: renderCoordinators, settings: renderSettings };
function renderAll() {
  ["ovEv", "pEv", "yEv", "xEv"].forEach((i) => eventOptions($(i), true));
  eventOptions($("aEv"), false);
  if (!$("aEv").value && S.events[0]) { const up = S.events.filter((e) => e.starts_at && new Date(e.starts_at) >= new Date(Date.now() - 864e5)).pop(); $("aEv").value = (up || S.events[0]).id; }
  ["pReg", "yReg"].forEach((i) => regionOptions($(i), true));
  RENDER[CUR] && RENDER[CUR]();
}
function wire() {
  document.querySelectorAll(".nav[data-s]").forEach((b) => (b.onclick = () => go(b.dataset.s)));
  $("burger").onclick = () => document.body.classList.toggle("nav-open");
  $("scrim").onclick = () => document.body.classList.remove("nav-open");
  $("refresh").onclick = () => refresh();
  $("out").onclick = async () => { await sb.auth.signOut(); location.href = "/"; };
  const on = (ids, fn, ev) => ids.forEach((i) => $(i).addEventListener(ev || "input", fn));
  on(["ovEv"], renderOverview, "change");
  on(["pQ"], () => { PS.page = 0; renderParticipants(); });
  on(["pReg", "pEv", "pAtt", "pPay", "pSt"], () => { PS.page = 0; renderParticipants(); }, "change");
  on(["aQ"], renderAttendance); on(["aEv", "aF"], renderAttendance, "change");
  on(["yEv", "yPay", "yReg", "yFrom", "yTo"], renderPayments, "change");
  on(["xEv", "xFrom", "xTo", "xCat"], renderExpenses, "change");
  $("pClr").onclick = () => { ["pQ", "pReg", "pEv", "pAtt", "pPay", "pSt"].forEach((i) => ($(i).value = "")); PS.page = 0; renderParticipants(); };
  $("pAdd").onclick = () => participantForm(null);
  $("xAdd").onclick = () => expenseForm(null);
  $("cAdd").onclick = () => staffForm(null);
  $("rBack").onclick = () => { REGSEL = null; renderRegions(); };
  $("rPrint").onclick = () => window.print();
  document.querySelectorAll("[data-x]").forEach((b) => (b.onclick = () => EXPORTS[b.dataset.x]()));
  document.addEventListener("click", (e) => {
    const t = e.target.closest("button"); if (!t) return;
    const R = (id) => S.regs.find((r) => r.id === id);
    if (t.dataset.edit) participantForm(R(t.dataset.edit));
    else if (t.dataset.pay) paymentModal(R(t.dataset.pay));
    else if (t.dataset.del) deleteRegistration(R(t.dataset.del));
    else if (t.dataset.r) { REGSEL = +t.dataset.r; renderRegions(); window.scrollTo({ top: 0, behavior: "smooth" }); }
    else if (t.dataset.er) eventRegion(S.events.find((x) => x.id === t.dataset.er));
    else if (t.dataset.imp) importEvent(S.events.find((x) => x.id === t.dataset.imp));
    else if (t.dataset.xe) expenseForm(S.exps.find((x) => x.id === t.dataset.xe));
    else if (t.dataset.xd) (async () => { const x = S.exps.find((y) => y.id === t.dataset.xd); if (!(await MUI.confirm({ title: "Xarajatni o‘chirish", text: `${x.title} — ${sum(x.amount)}`, danger: true }))) return; const { error } = await sb.from("mm_expenses").delete().eq("id", x.id); if (error) { toast(errMsg(error), "err"); return; } toast("O‘chirildi"); refresh(true); })();
    else if (t.dataset.se) staffForm(S.staff.find((x) => x.user_id === t.dataset.se));
    else if (t.dataset.sd) (async () => { const s = S.staff.find((x) => x.user_id === t.dataset.sd); if (!(await MUI.confirm({ title: "Xodimni o‘chirish", text: `${s.full_name} tizimga kirish huquqini yo‘qotadi. Kiritgan yozuvlari saqlanib qoladi.`, danger: true }))) return; const { error } = await sb.from("mm_staff").delete().eq("user_id", s.user_id); if (error) { toast(errMsg(error), "err"); return; } toast("O‘chirildi"); refresh(true); })();
    else if (t.dataset.a && t.closest(".att")) { const id = t.closest(".att").dataset.id, r = R(id); if (t.dataset.a === "more") attMore(r); else setAtt(id, t.dataset.a); }
  });
  $("stAmtS").onclick = async () => { const v = parseInt($("stAmt").value, 10); if (!(v >= 0)) { toast("Summani kiriting", "err"); return; } const { error } = await sb.from("site_settings").upsert({ key: "mm_default_amount", value: String(v) }); if (error) { toast(errMsg(error), "err"); return; } window.MM_DEFAULT_AMOUNT = v; toast("Saqlandi"); };
  setInterval(() => { if (CUR === "attendance" && !document.hidden && !$("mb").classList.contains("on")) refresh(true); }, 30000);
}

/* =================== ishga tushirish =================== */
(async function boot() {
  const { data } = await sb.auth.getSession();
  if (!data.session) { location.href = "/?login=1"; return; }
  S.user = data.session.user;
  const [r1, r2, st] = await Promise.all([sb.rpc("mm_role"), sb.rpc("mm_my_region"), sb.from("site_settings").select("value").eq("key", "mm_default_amount").maybeSingle()]);
  S.role = r1.data || null; S.region = r2.data || null;
  window.MM_DEFAULT_AMOUNT = st.data ? +st.data.value || 0 : 0;
  if (!S.role) { $("boot").remove(); $("gate").hidden = false; return; }
  if (S.role === "regional" && !S.region) { $("boot").remove(); $("gate").hidden = false; $("gateT").textContent = "Hudud biriktirilmagan. Super admin bilan bog‘laning."; return; }
  const me = await sb.from("mm_staff").select("full_name").eq("user_id", S.user.id).maybeSingle();
  S.name = (me.data && me.data.full_name) || (S.user.user_metadata && S.user.user_metadata.full_name) || S.user.email;
  $("meName").textContent = S.name; $("meAv").textContent = String(S.name).trim().slice(0, 2).toUpperCase();
  $("meRole").textContent = L.role[S.role] + (S.region ? " · " + "" : "");
  $("role").textContent = L.role[S.role];
  document.querySelectorAll(".nav[data-s]").forEach((b) => (b.hidden = !VISIBLE[S.role].includes(b.dataset.s)));
  $("adminLink").hidden = !(r1.data === "super_admin");
  $("stAmt").value = window.MM_DEFAULT_AMOUNT;
  wire();
  try { await loadAll(); } catch (e) { toast("Yuklab bo‘lmadi: " + errMsg(e), "err"); }
  if (S.region) { $("meRole").textContent = L.role[S.role] + " · " + regName(S.region); $("role").textContent = L.role[S.role] + " · " + regName(S.region); }
  renderAll();
  go((location.hash || "#overview").slice(1), false);
  $("boot").classList.add("gone"); setTimeout(() => $("boot").remove(), 450);
})().catch((e) => { console.error(e); const b = $("boot"); if (b) b.querySelector("span:last-child").textContent = "Yuklab bo‘lmadi. Sahifani yangilang."; });
})();
