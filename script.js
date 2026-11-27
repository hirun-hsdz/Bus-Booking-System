"use strict";

const API_CONFIG = {
  BASE_URL: "https://api.freeprojectapi.com/api/BusBooking/searchBus",
  API_KEY: "https://api.freeprojectapi.com/api/BusBooking/searchBus",
  BUS_SEARCH_ENDPOINT: "/buses/search",
  BOOKING_ENDPOINT: "/bookings",
  PAYMENT_ENDPOINT: "/payments",
};
const isLive = () => !API_CONFIG.BASE_URL.includes("YOUR_");

/* ---------- helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (s) =>
  String(s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const fmt = (n) => "LKR " + Number(n).toLocaleString("en-LK");
const hm = (m) => {
  m = ((m % 1440) + 1440) % 1440;
  return (
    String(Math.floor(m / 60)).padStart(2, "0") +
    ":" +
    String(m % 60).padStart(2, "0")
  );
};
const dur = (m) =>
  Math.floor(m / 60) + "h " + String(m % 60).padStart(2, "0") + "m";
const today = () => new Date().toISOString().slice(0, 10);
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {
      /* storage blocked */
    }
  },
};
function toast(msg, type = "") {
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  $("#toasts").append(t);
  setTimeout(() => t.remove(), 3600);
}
function rng(str) {
  // small seeded RNG so demo data is stable per route/date
  let h = 2166136261;
  for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822519);
    h ^= h >>> 13;
    return (h >>> 0) / 4294967296;
  };
}

/* ---------- demo data ---------- */
const KM_FROM_COLOMBO = {
  Colombo: 0,
  Kandy: 115,
  Galle: 125,
  Matara: 160,
  Jaffna: 400,
  Anuradhapura: 200,
  Badulla: 230,
  Trincomalee: 260,
  Ella: 200,
};
const CITIES = Object.keys(KM_FROM_COLOMBO);
const OPERATORS = [
  "Nil Express",
  "Lanka Cruiser",
  "Red Royal",
  "Island Blue",
  "White Lagoon",
  "Black Country Lines",
];
const TYPES = {
  Luxury: {
    mult: 1.6,
    color: "#5B4BDB",
    amen: ["Wi-Fi", "Reclining seats", "USB"],
  },
  "Semi-Luxury": { mult: 1.2, color: "#FF5A36", amen: ["AC", "USB", "Water"] },
  Normal: { mult: 0.85, color: "#FFB703", amen: ["Fans", "Luggage"] },
};
const LADIES_SEATS = [1, 2, 3, 4];
const km = (a, b) =>
  Math.max(
    60,
    a === b
      ? 0
      : a === "Colombo" || b === "Colombo"
        ? Math.abs(KM_FROM_COLOMBO[a] - KM_FROM_COLOMBO[b])
        : Math.abs(KM_FROM_COLOMBO[a] - KM_FROM_COLOMBO[b]),
  );
const busArt = (c) =>
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 150"><rect width="300" height="150" rx="14" fill="${c}"/><rect x="30" y="40" width="240" height="68" rx="14" fill="#fff"/><rect x="30" y="86" width="240" height="8" fill="${c}"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${44 + i * 34}" y="50" width="26" height="26" rx="5" fill="#bfe3ff"/>`).join("")}<rect x="226" y="50" width="34" height="34" rx="6" fill="#7dd3fc"/><circle cx="76" cy="112" r="14" fill="#111"/><circle cx="220" cy="112" r="14" fill="#111"/></svg>`,
  );

function demoBuses(from, to, date) {
  const r = rng(from + to + date),
    names = Object.keys(TYPES),
    out = [];
  for (let i = 0; i < 9; i++) {
    const type = names[Math.floor(r() * 3)],
      dep = Math.floor((300 + r() * 1080) / 15) * 15,
      mins = Math.round((km(from, to) / 42) * 60);
    out.push({
      id: `${from}-${to}-${date}-${i}`.replace(/\s/g, "_"),
      operator: OPERATORS[Math.floor(r() * OPERATORS.length)],
      rating: (4 + r()).toFixed(1),
      type,
      ac: type !== "Normal" || r() > 0.6,
      from,
      to,
      date,
      departure: dep,
      arrival: dep + mins,
      duration: mins,
      price: Math.round((km(from, to) * 4.2 * TYPES[type].mult) / 50) * 50,
    });
  }
  return out;
}
const bookings = () => store.get("Hirun Express_bookings", []);
function demoSeats(busId) {
  const r = rng(busId),
    booked = new Set();
  for (let n = 1; n <= 40; n++) if (r() < 0.3) booked.add(n);
  bookings()
    .filter((b) => b.busId === busId && b.status !== "Cancelled")
    .forEach((b) => b.seats.forEach((s) => booked.add(s)));
  return { booked: [...booked], ladies: LADIES_SEATS };
}
const seatsLeft = (b) => b.seatsAvailable ?? 40 - demoSeats(b.id).booked.length;

/* =====================================================================
   2. API FUNCTIONS (live API first, friendly fallback to demo mode)
   ===================================================================== */
async function request(path, options = {}) {
  const headers = {
    "Content-Type": "application/json",
    ...(API_CONFIG.API_KEY.includes("YOUR_")
      ? {}
      : { "X-API-Key": API_CONFIG.API_KEY }),
  };
  const res = await fetch(API_CONFIG.BASE_URL + path, { ...options, headers });
  if (!res.ok) throw new Error("API responded " + res.status);
  return res.json();
}
let warned = false;
async function withFallback(live, demo) {
  if (!isLive()) return demo();
  try {
    return await live();
  } catch (e) {
    if (!warned) {
      toast("Live API unavailable. Using demo data.", "warn");
      warned = true;
    }
    return demo();
  }
}
const searchBuses = (from, to, date, passengers) =>
  withFallback(
    async () =>
      (
        await request(
          `${API_CONFIG.BUS_SEARCH_ENDPOINT}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${date}&passengers=${passengers}`,
        )
      ).buses,
    async () => {
      await new Promise((r) => setTimeout(r, 700));
      return demoBuses(from, to, date);
    },
  );
const getBusDetails = (id) =>
  withFallback(
    () =>
      request(`${API_CONFIG.BUS_SEARCH_ENDPOINT}/${encodeURIComponent(id)}`),
    async () => S.buses.find((b) => b.id === id),
  );
const getAvailableSeats = (id) =>
  withFallback(
    () =>
      request(
        `${API_CONFIG.BUS_SEARCH_ENDPOINT}/${encodeURIComponent(id)}/seats`,
      ),
    async () => demoSeats(id),
  );
const createBooking = (booking) =>
  withFallback(
    async () =>
      (
        await request(API_CONFIG.BOOKING_ENDPOINT, {
          method: "POST",
          body: JSON.stringify(booking),
        })
      ).booking,
    async () => booking,
  );
const getBookingDetails = (ref) =>
  withFallback(
    async () =>
      (
        await request(
          `${API_CONFIG.BOOKING_ENDPOINT}/${encodeURIComponent(ref)}`,
        )
      ).booking,
    async () => bookings().find((b) => b.ref === ref),
  );
const cancelBooking = (ref) =>
  withFallback(
    async () =>
      (
        await request(
          `${API_CONFIG.BOOKING_ENDPOINT}/${encodeURIComponent(ref)}/cancel`,
          { method: "POST" },
        )
      ).booking,
    async () => ({
      ...bookings().find((b) => b.ref === ref),
      status: "Cancelled",
    }),
  );

/* =====================================================================
   3. APP STATE + NAVIGATION
   ===================================================================== */
const S = {
  search: null,
  buses: [],
  bus: null,
  seats: [],
  taken: [],
  ladies: LADIES_SEATS,
  pax: null,
  last: null,
};
function show(name, scrollId) {
  $$(".view").forEach((v) => (v.hidden = v.id !== "v-" + name));
  $$(".menu a").forEach((a) =>
    a.classList.toggle("on", a.dataset.go === name && !a.dataset.scroll),
  );
  $("#menu").classList.remove("open");
  $("#burger").setAttribute("aria-expanded", "false");
  if (scrollId)
    setTimeout(() => document.getElementById(scrollId)?.scrollIntoView(), 40);
  else scrollTo(0, 0);
  if (name === "bookings") renderBookings();
}
function fieldCheck(rules, form) {
  // rules: {id: value => true | "message"}
  let ok = true;
  for (const id in rules) {
    const r = rules[id]($("#" + id).value),
      el = $(`[data-err="${id}"]`, form);
    if (el) el.textContent = r === true ? "" : r;
    $("#" + id).classList.toggle("bad", r !== true);
    if (r !== true) ok = false;
  }
  return ok;
}

/* ---------- home ---------- */
function initHome() {
  const opts = CITIES.map((c) => `<option>${c}</option>`).join("");
  $("#from").innerHTML = opts;
  $("#to").innerHTML = opts;
  $("#to").value = "Kandy";
  $("#date").min = today();
  $("#date").value = today();
  $("#routes").innerHTML = CITIES.slice(1)
    .map(
      (c) =>
        `<button class="card route hover" data-route="${c}"><div><b>Colombo → ${c}</b><span>${dur(Math.round((km("Colombo", c) / 42) * 60))}</span></div><div class="price">${fmt(Math.round((km("Colombo", c) * 4.2 * 0.85) / 50) * 50)}</div></button>`,
    )
    .join("");
  $("#operators").innerHTML = OPERATORS.map(
    (o, i) =>
      `<article class="card hover"><h3>${o}</h3><p>⭐ ${(4.2 + i * 0.1).toFixed(1)} · ${["Luxury", "Semi-Luxury", "Normal"][i % 3]} coaches</p></article>`,
  ).join("");
}
function animateStats() {
  const io = new IntersectionObserver((es) =>
    es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const el = e.target,
        end = +el.dataset.count,
        t0 = performance.now();
      (function tick(t) {
        const p = Math.min(1, (t - t0) / 1200);
        el.textContent =
          Math.round(end * p).toLocaleString() +
          (end > 1e5 && p === 1 ? "+" : "");
        if (p < 1) requestAnimationFrame(tick);
      })(t0);
    }),
  );
  $$("[data-count]").forEach((el) => io.observe(el));
}
async function runSearch(e) {
  e?.preventDefault();
  const from = $("#from").value,
    to = $("#to").value,
    date = $("#date").value,
    pax = +$("#pax").value,
    err = $("#searchErr");
  err.textContent = "";
  if (from === to)
    return (err.textContent =
      "Choose different departure and destination cities.");
  if (!date || date < today())
    return (err.textContent = "Pick a travel date from today onwards.");
  if (!(pax >= 1 && pax <= 6))
    return (err.textContent = "Passengers must be between 1 and 6.");
  S.search = { from, to, date, pax };
  $("#resTitle").textContent = `${from} → ${to}`;
  $("#resSub").textContent = `${date} · ${pax} passenger${pax > 1 ? "s" : ""}`;
  $("#busList").innerHTML =
    '<div class="skel"></div><div class="skel"></div><div class="skel"></div>';
  show("search");
  S.buses = await searchBuses(from, to, date, pax);
  const max = Math.max(...S.buses.map((b) => b.price), 500);
  $("#fPrice").min = 0;
  $("#fPrice").max = max;
  $("#fPrice").value = max;
  renderBuses();
}

/* ---------- results ---------- */
const slot = (m) => {
  const h = Math.floor(m / 60) % 24;
  return h >= 5 && h < 12
    ? "m"
    : h < 17 && h >= 12
      ? "a"
      : h >= 17 && h < 21
        ? "e"
        : "n";
};
function renderBuses() {
  $("#fPriceVal").textContent = fmt($("#fPrice").value);
  const t = $("#fTime").value,
    ty = $("#fType").value;
  const list = S.buses
    .filter(
      (b) =>
        b.price <= +$("#fPrice").value &&
        (!t || slot(b.departure) === t) &&
        (!ty || b.type === ty),
    )
    .sort((a, b) =>
      $("#fSort").value === "price"
        ? a.price - b.price
        : a.departure - b.departure,
    );
  $("#busList").innerHTML = list.length
    ? list
        .map(
          (b) => `
    <article class="card bus"><img src="${busArt(TYPES[b.type]?.color || "#5B4BDB")}" alt="${esc(b.type)} coach">
      <div><b>${esc(b.operator)}</b> <span class="pill">${esc(b.type)}</span><span class="pill">${b.ac ? "AC" : "Non-AC"}</span><span class="pill">⭐ ${esc(b.rating)}</span>
        <div class="times"><div><b>${hm(b.departure)}</b><small>${esc(b.from)}</small></div><div class="dur">${dur(b.duration)}</div><div><b>${hm(b.arrival)}</b><small>${esc(b.to)}</small></div></div>
        <small>${seatsLeft(b)} seats available</small></div>
      <div class="buy"><div class="price">${fmt(b.price)}</div><small>per seat</small><br><button class="btn" data-bus="${esc(b.id)}">View Seats</button></div></article>`,
        )
        .join("")
    : '<div class="card empty"><b>🚏</b>No buses match these filters. Raise the price limit or clear a filter.</div>';
}

/* ---------- seats ---------- */
async function openSeats(id) {
  S.bus = (await getBusDetails(id)) || S.buses.find((b) => b.id === id);
  S.seats = [];
  const info = await getAvailableSeats(id);
  S.taken = info.booked;
  S.ladies = info.ladies || LADIES_SEATS;
  $("#seatSub").textContent =
    `${S.bus.operator} · ${S.bus.from} → ${S.bus.to} · ${S.bus.date} ${hm(S.bus.departure)} · pick ${S.search.pax} seat${S.search.pax > 1 ? "s" : ""}`;
  renderSeats();
  show("seats");
}
function renderSeats() {
  let h = "";
  for (let r = 0; r < 10; r++) {
    h += '<div class="seat-row">';
    for (let c = 0; c < 5; c++) {
      if (c === 2) {
        h += "<span></span>";
        continue;
      }
      const n = r * 4 + (c > 2 ? c - 1 : c) + 1,
        booked = S.taken.includes(n),
        sel = S.seats.includes(n);
      h += `<button class="seat ${S.ladies.includes(n) ? "ladies" : ""} ${sel ? "selected" : ""}" data-seat="${n}" ${booked ? "disabled" : ""} title="Seat ${n}${S.ladies.includes(n) ? " (ladies only)" : ""} · ${fmt(S.bus.price)}" aria-pressed="${sel}" aria-label="Seat ${n}${booked ? " booked" : ""}">${n}</button>`;
    }
    h += "</div>";
  }
  $("#seatMap").innerHTML = h;
  const sorted = [...S.seats].sort((a, b) => a - b),
    need = S.search.pax;
  $("#seatSum").innerHTML =
    `<dt>Bus</dt><dd>${esc(S.bus.operator)} · ${esc(S.bus.type)}</dd><dt>Departure</dt><dd>${S.bus.date} · ${hm(S.bus.departure)}</dd><dt>Seats (${sorted.length}/${need})</dt><dd>${sorted.join(", ") || "None selected"}</dd><dt>Price per seat</dt><dd>${fmt(S.bus.price)}</dd>`;
  $("#seatTotal").textContent = fmt(S.seats.length * S.bus.price);
  $("#toPassenger").disabled = sorted.length !== need;
}
function toggleSeat(n) {
  if (S.taken.includes(n)) return;
  if (S.seats.includes(n)) S.seats = S.seats.filter((x) => x !== n);
  else {
    if (S.seats.length >= S.search.pax)
      return toast(
        `You searched for ${S.search.pax} passenger(s). Unselect a seat first.`,
        "warn",
      );
    if (S.ladies.includes(n)) toast("Seat " + n + " is ladies-only.", "warn");
    S.seats.push(n);
  }
  renderSeats();
}

/* ---------- passenger ---------- */
const RULES = {
  pn: (v) =>
    /^[A-Za-z][A-Za-z .'-]{2,}$/.test(v.trim()) ||
    "Enter your full name (letters only, 3+ characters).",
  pid: (v) =>
    /^(\d{9}[VvXx]|\d{12}|[A-Za-z]{1,2}\d{6,8})$/.test(v.trim()) ||
    "Enter a valid NIC (123456789V or 12 digits) or passport number.",
  pp: (v) =>
    /^(\+94|0)7\d{8}$/.test(v.replace(/\s/g, "")) ||
    "Enter a Sri Lankan mobile number like 0771234567.",
  pe: (v) =>
    /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()) ||
    "Enter a valid email address.",
};
function submitPassenger(e) {
  e.preventDefault();
  if (!fieldCheck(RULES, e.target)) return;
  S.pax = {
    name: $("#pn").value.trim(),
    id: $("#pid").value.trim(),
    phone: $("#pp").value.trim(),
    email: $("#pe").value.trim(),
  };
  renderCheckout();
  show("checkout");
}
function renderCheckout() {
  const b = S.bus;
  $("#paySum").innerHTML =
    `<dt>Bus</dt><dd>${esc(b.operator)} · ${esc(b.type)}</dd><dt>Route</dt><dd>${esc(b.from)} → ${esc(b.to)}</dd><dt>Departure</dt><dd>${b.date} · ${hm(b.departure)}</dd><dt>Passenger</dt><dd>${esc(S.pax.name)}</dd><dt>Seats</dt><dd>${[...S.seats].sort((x, y) => x - y).join(", ")}</dd>`;
  $("#payTotal").textContent = fmt(S.seats.length * b.price);
  $("#payErr").textContent = "";
}

/* ---------- payment (DEMO) ---------- */
const CARD_RULES = {
  cardNo: (v) =>
    /^\d{16}$/.test(v.replace(/\s/g, "")) || "Enter a 16-digit card number.",
  cardExp: (v) => {
    const m = /^(\d{2})\/(\d{2})$/.exec(v.trim());
    return (
      (m &&
        +m[1] >= 1 &&
        +m[1] <= 12 &&
        new Date(2000 + +m[2], +m[1]) > new Date()) ||
      "Use a future date as MM/YY."
    );
  },
  cardCvv: (v) => /^\d{3,4}$/.test(v) || "Enter the 3 or 4 digit CVV.",
};
async function submitPayment(e) {
  e.preventDefault();
  const method = $('[name="method"]:checked').value,
    btn = $("#payBtn");
  if (method === "card" && !fieldCheck(CARD_RULES, e.target)) return;
  btn.disabled = true;
  btn.classList.add("busy");
  $("#payErr").textContent = "";
  // DEMO: this delay stands in for a real gateway call to API_CONFIG.PAYMENT_ENDPOINT on your server.
  await new Promise((r) => setTimeout(r, 1500));
  ["cardNo", "cardExp", "cardCvv"].forEach((id) => ($("#" + id).value = "")); // never keep card data
  const booking = {
    ref: "VYG-" + Math.random().toString(36).slice(2, 8).toUpperCase(),
    busId: S.bus.id,
    bus: {
      operator: S.bus.operator,
      type: S.bus.type,
      ac: S.bus.ac,
      from: S.bus.from,
      to: S.bus.to,
      date: S.bus.date,
      departure: S.bus.departure,
      arrival: S.bus.arrival,
    },
    seats: [...S.seats].sort((a, b) => a - b),
    passenger: S.pax,
    total: S.seats.length * S.bus.price,
    method,
    status: method === "card" ? "Confirmed" : "Pending",
    created: new Date().toISOString(),
  };
  const saved = { ...booking, ...((await createBooking(booking)) || {}) };
  store.set("Hirun Express_bookings", [
    saved,
    ...bookings().filter((b) => b.ref !== saved.ref),
  ]);
  btn.disabled = false;
  btn.classList.remove("busy");
  S.last = saved;
  $("#ticketBox").innerHTML = ticketHTML(saved);
  toast("Booking " + saved.ref + " created.");
  show("confirm");
}

/* ---------- ticket ---------- */
function barcode(ref) {
  const r = rng(ref);
  let x = 4,
    s = "";
  while (x < 120) {
    const w = 1 + Math.floor(r() * 3);
    if (r() > 0.4)
      s += `<rect x="${x}" y="8" width="${w}" height="90" fill="#172033"/>`;
    x += w + 1;
  }
  return `<svg class="barcode" viewBox="0 0 130 120" role="img" aria-label="Ticket barcode">${s}<text x="65" y="114" font-size="9" text-anchor="middle" fill="#172033">${esc(ref)}</text></svg>`;
}
function ticketHTML(b) {
  return `<article class="ticket"><div class="t-head"><b>🚌 Hirun Express e-ticket</b><div>Ref <b>${esc(b.ref)}</b></div></div>
  <div class="t-body"><div><div class="t-route">${esc(b.bus.from)} → ${esc(b.bus.to)}</div><div class="t-grid">
    <div><small>Date</small><b>${esc(b.bus.date)}</b></div><div><small>Departure / Arrival</small><b>${hm(b.bus.departure)} / ${hm(b.bus.arrival)}</b></div>
    <div><small>Operator</small><b>${esc(b.bus.operator)}</b></div><div><small>Bus</small><b>${esc(b.bus.type)} · ${b.bus.ac ? "AC" : "Non-AC"}</b></div>
    <div><small>Passenger</small><b>${esc(b.passenger.name)}</b></div><div><small>NIC / Passport</small><b>${esc(b.passenger.id)}</b></div>
    <div><small>Seats</small><b>${b.seats.join(", ")}</b></div><div><small>Total</small><b>${fmt(b.total)}</b></div>
    <div><small>Booked on</small><b>${new Date(b.created).toLocaleString("en-LK")}</b></div><div><small>Status</small><span class="badge ${esc(b.status)}">${esc(b.status)}</span></div>
  </div></div>${barcode(b.ref)}</div>
  <div class="t-foot">Demo ticket: not valid for travel. Arrive 20 minutes early with your ID.</div></article>`;
}
function downloadTicket() {
  const b = S.last;
  if (!b) return;
  const txt = [
    `Hirun Express E-TICKET (DEMO)`,
    `Reference: ${b.ref}`,
    `Route: ${b.bus.from} -> ${b.bus.to}`,
    `Date: ${b.bus.date}  Dep ${hm(b.bus.departure)}  Arr ${hm(b.bus.arrival)}`,
    `Operator: ${b.bus.operator} (${b.bus.type})`,
    `Passenger: ${b.passenger.name} (${b.passenger.id})`,
    `Seats: ${b.seats.join(", ")}`,
    `Total: ${fmt(b.total)}`,
    `Status: ${b.status}`,
    `Booked: ${b.created}`,
  ].join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([txt], { type: "text/plain" }));
  a.download = b.ref + ".txt";
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- my bookings ---------- */
const canCancel = (b) =>
  ["Confirmed", "Pending"].includes(b.status) &&
  new Date(b.bus.date + "T00:00").getTime() + b.bus.departure * 6e4 >
    Date.now() + 2 * 36e5;
function renderBookings() {
  const q = $("#refSearch").value.trim().toUpperCase(),
    list = bookings().filter((b) => b.ref.includes(q));
  $("#bookingList").innerHTML = list.length
    ? list
        .map(
          (
            b,
          ) => `<article class="card brow"><div><b>${esc(b.bus.from)} → ${esc(b.bus.to)}</b> <span class="badge ${esc(b.status)}">${esc(b.status)}</span><br><small>${esc(b.ref)} · ${esc(b.bus.date)} ${hm(b.bus.departure)} · Seats ${b.seats.join(", ")} · ${fmt(b.total)}</small></div>
    <div><button class="btn ghost small" data-detail="${esc(b.ref)}">View details</button> ${canCancel(b) ? `<button class="btn danger small" data-cancel="${esc(b.ref)}">Cancel</button>` : ""}</div></article>`,
        )
        .join("")
    : `<div class="card empty"><b>🧳</b>${q ? "No booking matches that reference." : "No bookings yet. Search for a route to book your first trip."}</div>`;
}
async function showDetail(ref) {
  const b = await getBookingDetails(ref);
  if (!b) return toast("Booking not found.", "error");
  S.last = b;
  $("#detailBody").innerHTML =
    ticketHTML(b) +
    '<div class="actions"><button class="btn" data-print>Print</button><button class="btn ghost" data-download>Download</button></div>';
  $("#detailDlg").showModal();
}
async function doCancel(ref) {
  if (!confirm("Cancel booking " + ref + "? Seats will be released.")) return;
  const updated = await cancelBooking(ref);
  store.set(
    "Hirun Express_bookings",
    bookings().map((b) =>
      b.ref === ref ? { ...b, ...updated, status: "Cancelled" } : b,
    ),
  );
  renderBookings();
  toast("Booking " + ref + " cancelled.");
}

/* ---------- auth + contact (demo, no passwords stored) ---------- */
function updateAuth() {
  const u = store.get("Hirun Express_user", null);
  $("#authBtn").textContent = u
    ? "Hi, " + u.name.split(" ")[0] + " · Logout"
    : "Login / Register";
}
function authSubmit(e, register) {
  e.preventDefault();
  const rules = register
    ? {
        rn: (v) => v.trim().length > 2 || "Enter your name.",
        re:
          RULES.pe &&
          ((v) =>
            /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || "Enter a valid email."),
        rp: (v) => v.length >= 8 || "Use at least 8 characters.",
      }
    : {
        le: (v) =>
          /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || "Enter a valid email.",
        lp: (v) => v.length >= 1 || "Enter your password.",
      };
  if (!fieldCheck(rules, e.target)) return;
  const email = (register ? $("#re") : $("#le")).value.trim().toLowerCase(),
    users = store.get("Hirun Express_users", []);
  if (register) {
    users.push({ name: $("#rn").value.trim(), email });
    store.set("Hirun Express_users", users);
  }
  const user = users.find((u) => u.email === email);
  if (!user)
    return toast("No account for that email. Register first.", "error");
  store.set("Hirun Express_user", user);
  updateAuth();
  $("#authDlg").close();
  e.target.reset();
  toast("Welcome, " + user.name + "!");
}
function submitContact(e) {
  e.preventDefault();
  if (
    !fieldCheck(
      {
        cn: (v) => v.trim().length > 1 || "Enter your name.",
        ce: (v) =>
          /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) || "Enter a valid email.",
        cm: (v) => v.trim().length > 4 || "Write a short message.",
      },
      e.target,
    )
  )
    return;
  e.target.reset();
  toast("Message sent (demo). We will reply soon.");
}

/* =====================================================================
   4. EVENTS
   ===================================================================== */
document.addEventListener("click", (e) => {
  const t = e.target,
    g = t.closest("[data-go]");
  if (g) {
    e.preventDefault();
    show(g.dataset.go, g.dataset.scroll);
    return;
  }
  if (t.closest("[data-route]")) {
    $("#from").value = "Colombo";
    $("#to").value = t.closest("[data-route]").dataset.route;
    runSearch();
  } else if (t.closest("[data-bus]"))
    openSeats(t.closest("[data-bus]").dataset.bus);
  else if (t.closest("[data-seat]"))
    toggleSeat(+t.closest("[data-seat]").dataset.seat);
  else if (t.closest("[data-detail]"))
    showDetail(t.closest("[data-detail]").dataset.detail);
  else if (t.closest("[data-cancel]"))
    doCancel(t.closest("[data-cancel]").dataset.cancel);
  else if (t.closest("[data-close]")) t.closest("dialog").close();
  else if (t.closest("[data-print]")) printTicket();
  else if (t.closest("[data-download]")) downloadTicket();
  else if (t.closest("[data-tab]")) {
    const reg = t.dataset.tab === "register";
    $$(".tab").forEach((x) => x.classList.toggle("on", x === t));
    $("#loginForm").hidden = reg;
    $("#regForm").hidden = !reg;
  }
});
function printTicket() {
  document.body.classList.add("printing");
  print();
  document.body.classList.remove("printing");
}
$("#searchForm").addEventListener("submit", runSearch);
$("#swap").addEventListener("click", () => {
  const a = $("#from").value;
  $("#from").value = $("#to").value;
  $("#to").value = a;
});
["fPrice", "fTime", "fType", "fSort"].forEach((id) =>
  $("#" + id).addEventListener("input", renderBuses),
);
$("#toPassenger").addEventListener("click", () => {
  $("#ps").value = [...S.seats].sort((a, b) => a - b).join(", ");
  show("passenger");
});
$("#paxForm").addEventListener("submit", submitPassenger);
$("#payForm").addEventListener("submit", submitPayment);
$$('[name="method"]').forEach((r) =>
  r.addEventListener("change", () =>
    $$("[data-panel]").forEach(
      (p) =>
        (p.hidden = p.dataset.panel !== $('[name="method"]:checked').value),
    ),
  ),
);
$("#printBtn").addEventListener("click", printTicket);
$("#dlBtn").addEventListener("click", downloadTicket);
$("#refSearch").addEventListener("input", renderBookings);
$("#contactForm").addEventListener("submit", submitContact);
$("#loginForm").addEventListener("submit", (e) => authSubmit(e, false));
$("#regForm").addEventListener("submit", (e) => authSubmit(e, true));
$("#authBtn").addEventListener("click", () => {
  if (store.get("Hirun Express_user", null)) {
    store.set("Hirun Express_user", null);
    updateAuth();
    toast("Logged out.");
  } else $("#authDlg").showModal();
});
$("#burger").addEventListener("click", () => {
  const o = $("#menu").classList.toggle("open");
  $("#burger").setAttribute("aria-expanded", o);
});
$("#themeBtn").addEventListener("click", () => {
  const dark = document.documentElement.dataset.theme !== "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("#themeBtn").textContent = dark ? "☀️" : "🌙";
  store.set("Hirun Express_theme", dark ? "dark" : "light");
});

/* ---------- init ---------- */
(function init() {
  const dark =
    store.get(
      "Hirun Express_theme",
      matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light",
    ) === "dark";
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  $("#themeBtn").textContent = dark ? "☀️" : "🌙";
  initHome();
  animateStats();
  updateAuth();
  if (!isLive())
    console.info("Hirun Express: API not configured, running in demo mode.");
})();
