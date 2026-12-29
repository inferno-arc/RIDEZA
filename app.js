// RIDEZA Phase 1 logic
const $ = (s) => document.querySelector(s);
const $$ = (s) => document.querySelectorAll(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));

// Local storage (replace with Firestore later)
const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem("rz_" + k)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("rz_" + k, JSON.stringify(v)); } catch { toast("Could not save on this phone"); } },
  clear() { try { Object.keys(localStorage).filter(k => k.startsWith("rz_")).forEach(k => localStorage.removeItem(k)); } catch {} }
};

const state = { pickup: null, drop: null, vehicle: null, route: null, loading: false, picking: null, results: [], stars: 0 };
let map, layer, routeSeq = 0, toastTimer;

/* ---------- Basics ---------- */
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2600);
}
function openPage(title, html) {
  if (!$("#page").classList.contains("open")) history.pushState({ page: true }, "");
  $("#page-title").textContent = title;
  $("#page-body").innerHTML = html;
  $("#page-body").scrollTop = 0;
  $("#page").classList.add("open");
  $("#page").setAttribute("aria-hidden", "false");
}
function hidePage() {
  $("#page").classList.remove("open");
  $("#page").setAttribute("aria-hidden", "true");
}
function closePage() { history.state?.page ? history.back() : hidePage(); }
function modal(html) { $("#modal-box").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
const btn = (text, act, cls = "btn-primary", arg = "") =>
  `<button class="btn ${cls}" data-act="${act}" data-arg="${arg}">${text}</button>`;
const card = (title, text) => `<div class="card"><strong>${title}</strong><p>${text}</p></div>`;
const empty = (icon, title, text) => `<div class="empty"><b>${icon}</b><h3>${title}</h3><p>${text}</p></div>`;
const row = (a, b) => `<div class="row"><span>${a}</span><strong>${b}</strong></div>`;

/* ---------- Map and locations ---------- */
function initMap() {
  if (!window.L) { $("#map").innerHTML = empty("🗺️", "Map unavailable", "Check your internet and reload."); return; }
  map = L.map("map", { zoomControl: false }).setView(APP.center, APP.zoom);
  L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap" }).addTo(map);
  layer = L.layerGroup().addTo(map);
  map.on("click", async (e) => {
    const type = state.picking;
    if (!type) return;
    state.picking = null;
    const { lat, lng } = e.latlng;
    setPlace(type, { lat, lng, name: await placeName(lat, lng) });
  });
}

async function getJSON(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 9000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}

async function placeName(lat, lng) {
  try {
    const d = await getJSON(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
    return d.display_name.split(",").slice(0, 3).join(",");
  } catch { return `Point ${lat.toFixed(4)}, ${lng.toFixed(4)}`; }
}

function setPlace(type, place) {
  state[type] = place;
  $(`#${type}-label`).textContent = place.name;
  if (type === "drop") {
    const list = store.get("recents", []).filter(p => p.name !== place.name);
    store.set("recents", [place, ...list].slice(0, 4));
    renderPlaces();
  }
  updateRoute();
}

function locate() {
  if (!navigator.geolocation) return toast("Location is not supported. Choose manually.");
  toast("Finding your location…");
  navigator.geolocation.getCurrentPosition(
    async ({ coords }) => {
      const { latitude: lat, longitude: lng } = coords;
      setPlace("pickup", { lat, lng, name: await placeName(lat, lng) });
    },
    () => toast("Location not available. Choose pickup manually."),
    { enableHighAccuracy: true, timeout: 12000 }
  );
}

function openPicker(type, query = "") {
  openPage(type === "pickup" ? "Choose pickup" : "Choose destination", `
    <form id="search-form" data-type="${type}">
      <div class="field"><input id="search-input" value="${esc(query)}" placeholder="Type a place name" autocomplete="off"></div>
      <button class="btn btn-primary">Search</button>
    </form>
    ${btn("📍 Set on map", "pickMap", "btn-light", type)}
    ${type === "pickup" ? btn("🎯 Use my current location", "useGps", "btn-light") : ""}
    <div id="results" class="list"></div>`);
  if (query) search(query, type);
}

async function search(q, type) {
  const box = $("#results");
  if (q.trim().length < 3) { box.innerHTML = `<p class="error">Type at least 3 letters.</p>`; return; }
  box.innerHTML = `<div class="loader"></div>`;
  try {
    const text = /vikarabad/i.test(q) ? q : `${q}, Vikarabad`;
    const data = await getJSON(`https://nominatim.openstreetmap.org/search?format=json&limit=6&countrycodes=in&viewbox=77.75,17.45,78.05,17.22&q=${encodeURIComponent(text)}`);
    state.results = data.map(d => ({ lat: +d.lat, lng: +d.lon, name: d.display_name.split(",").slice(0, 3).join(",") }));
    box.innerHTML = state.results.length
      ? state.results.map((p, i) => `<button data-act="pickResult" data-arg="${type}:${i}">📍 ${esc(p.name)}</button>`).join("")
      : empty("🔍", "No places found", "Try another name or use Set on map.");
  } catch { box.innerHTML = empty("📡", "Search failed", "Check internet or use Set on map."); }
}

/* ---------- Route and fare ---------- */
async function updateRoute() {
  const { pickup: a, drop: b } = state;
  const seq = ++routeSeq;
  state.route = null;
  state.loading = !!(a && b);
  draw();
  update();
  if (!a || !b) return;
  let route;
  try {
    const d = await getJSON(`https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`);
    const r = d.routes[0];
    route = { km: r.distance / 1000, min: Math.ceil(r.duration / 60), line: r.geometry.coordinates.map(([x, y]) => [y, x]) };
  } catch {
    const rad = Math.PI / 180;
    const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 +
      Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2;
    route = { km: 12742 * Math.asin(Math.sqrt(h)) * 1.3, min: null, line: null };
  }
  if (seq !== routeSeq) return;
  state.route = route;
  state.loading = false;
  draw();
  update();
}

function draw() {
  if (!map) return;
  layer.clearLayers();
  const points = [];
  [["pickup", "#12a870"], ["drop", "#e5484d"]].forEach(([key, color]) => {
    const p = state[key];
    if (!p) return;
    points.push([p.lat, p.lng]);
    L.circleMarker([p.lat, p.lng], { radius: 9, color: "#fff", weight: 3, fillColor: color, fillOpacity: 1 }).addTo(layer);
  });
  if (state.route?.line) L.polyline(state.route.line, { color: "#5b3df5", weight: 5 }).addTo(layer);
  if (points.length === 2) map.fitBounds(state.route?.line || points, { padding: [40, 40] });
  else if (points.length) map.setView(points[0], 15);
}

const fare = (v) => Math.max(0, Math.max(v.min, Math.round(v.base + v.perKm * state.route.km)) -
  (state.coupon?.until > Date.now() ? state.coupon.off : 0));

function update() {
  $("#vehicles").innerHTML = VEHICLES.map(v => `
    <button class="vehicle ${state.vehicle?.id === v.id ? "selected" : ""}" data-act="vehicle" data-arg="${v.id}">
      <span class="vehicle-art">${v.icon}</span>
      <span class="vehicle-info"><strong>${v.name}</strong><small>${v.note} · ${v.seats} seat${v.seats > 1 ? "s" : ""}</small></span>
      <span class="fare">${state.route ? "₹" + fare(v) : "—"}</span>
    </button>`).join("");

  const box = $("#trip-summary");
  box.hidden = !(state.loading || state.route);
  if (state.loading) box.innerHTML = "Calculating route…";
  else if (state.route) box.innerHTML =
    row("Distance", `${state.route.km.toFixed(1)} km${state.route.line ? "" : " (approx.)"}`) +
    row("Trip time", state.route.min ? `about ${state.route.min} min` : "Not available") +
    row("Rider arrival", "Shown when riders go live") +
    (state.vehicle ? row("Estimated fare", "₹" + fare(state.vehicle)) : "") +
    btn("♡ Save destination", "saveFav", "btn-light");

  const book = $("#btn-book");
  const ready = state.route && state.vehicle;
  book.disabled = !ready;
  book.textContent = ready ? `Book ${state.vehicle.name} · ₹${fare(state.vehicle)}`
    : !state.pickup ? "Choose pickup location"
    : !state.drop ? "Select destination"
    : state.loading ? "Calculating…" : "Choose your ride";
}

function renderPlaces() {
  const favs = [...store.get("favs", []), ...FAVOURITES];
  $("#favourites").innerHTML = favs.map((f, i) =>
    `<button data-act="fav" data-arg="${i}"><svg class="i"><use href="#${f.icon || "i-heart"}"/></svg>${esc(f.label)}</button>`).join("");
  const recents = store.get("recents", []);
  $("#recents").innerHTML = recents.length
    ? recents.map((p, i) => `<button data-act="recent" data-arg="${i}"><svg class="i"><use href="#i-clock"/></svg>${esc(p.name)}</button>`).join("")
    : `<p class="item">No recent destinations yet</p>`;
}

/* ---------- Booking screens (previews only) ---------- */
const badge = `<p style="text-align:center;margin-bottom:12px"><span class="badge">SCREEN PREVIEW · no real booking</span></p>`;
const rider = () => card("Rider details", "") +
  `<div class="card">${row("Driver name", "—")}${row("Vehicle", state.vehicle.name)}${row("Registration no.", "—")}${row("Rider rating", "—")}</div>`;
const trip = () => `<div class="card">
  ${row("Pickup", esc(state.pickup.name))}${row("Drop", esc(state.drop.name))}
  ${row("Vehicle", state.vehicle.name)}${row("Estimated fare", "₹" + fare(state.vehicle))}${row("Payment", "Cash")}</div>`;
const tools = () => btn("Share trip details", "share", "btn-light") + btn("Emergency SOS", "sos", "btn-danger");

const FLOW = {
  confirm: ["Confirm booking", () => trip() + card("Cancellation rules (proposed)", CANCEL_RULES.join("<br>")) + btn("Confirm booking", "flow", "btn-primary", "searching")],
  searching: ["Searching for a rider", () => badge + `<div class="loader"></div>` + card("Booking is not live yet", "No request has been sent to any rider.") + trip() + btn("Preview: rider assigned", "flow", "btn-primary", "assigned") + btn("Cancel ride", "cancel", "btn-light")],
  assigned: ["Rider assigned", () => badge + rider() + trip() + tools() + btn("Preview: ride details and OTP", "flow", "btn-primary", "otp") + btn("Cancel ride", "cancel", "btn-light")],
  otp: ["Ride details", () => badge + `<div class="card"><p>Share this OTP only after meeting your rider. The rider verifies it to start.</p><div class="otp">– – – –</div></div>` + rider() + trip() + btn("Preview: ride in progress", "flow", "btn-primary", "progress")],
  progress: ["Ride in progress", () => badge + card("Live tracking", "Appears when real rider GPS is connected.") + trip() + tools() + btn("Report a problem", "report", "btn-light") + btn("Preview: ride completed", "flow", "btn-primary", "completed")],
  completed: ["Ride completed", () => badge + empty("🏁", "Ride completed screen", "The final fare and receipt will appear here.") + trip() + btn("Preview: rate your rider", "flow", "btn-primary", "rate")],
  rate: ["Rate your rider", () => badge + `<div class="card"><div class="stars">${[1,2,3,4,5].map(n => `<button data-act="star" data-arg="${n}" aria-label="${n} stars">★</button>`).join("")}</div>
    <div class="field"><textarea rows="3" maxlength="300" placeholder="Your feedback (optional)"></textarea></div></div>` + btn("Submit feedback", "feedback")]
};
function showFlow(name) { state.stars = 0; openPage(FLOW[name][0], FLOW[name][1]()); }

/* ---------- Safety and support ---------- */
function tripText() {
  return state.pickup && state.drop
    ? `RIDEZA trip plan\nPickup: ${state.pickup.name}\nDrop: ${state.drop.name}\nMap: https://maps.google.com/?q=${state.pickup.lat},${state.pickup.lng}`
    : "";
}
async function share(text) {
  if (!text) return toast("Choose pickup and destination first");
  try {
    if (navigator.share) await navigator.share({ text });
    else { await navigator.clipboard.writeText(text); toast("Copied. Paste it in any chat."); }
  } catch (e) { if (e.name !== "AbortError") toast("Sharing is not available here"); }
}
function sos() {
  modal(`<h3>Emergency SOS</h3><p>This opens your phone dialer. RIDEZA does not alert anyone automatically.</p>
    <a class="btn btn-danger" style="text-decoration:none" href="tel:${APP.emergencyNumber}">Call ${APP.emergencyNumber}</a>
    ${btn("Share trip details", "share", "btn-light")}${btn("Close", "closeModal", "btn-light")}`);
}
function reportForm() {
  openPage("Report a problem", `<form id="report-form"><div class="field"><label>What went wrong?</label>
    <textarea id="report-text" rows="5" maxlength="500"></textarea><p class="error" id="report-error"></p></div>
    <button class="btn btn-primary">Share report</button></form>
    <p class="version">Reports are not sent automatically. Share it with support.</p>`);
}

/* ---------- Profile pages ---------- */
function renderProfile() {
  const p = store.get("profile", {});
  $("#profile-name").textContent = p.name || "Guest user";
  $("#profile-phone").textContent = p.phone ? "+91 " + p.phone : "Add your mobile number";
  $("#avatar").innerHTML = p.photo ? `<img src="${esc(p.photo)}" alt="Profile photo">` : `<svg class="i"><use href="#i-user"/></svg>`;
}

function ridesPage(tab = "Completed") {
  const rides = store.get("rides", []).filter(r => r.status === tab);
  openPage("My Rides",
    `<div class="pay-options">${["Completed", "Cancelled"].map(t => btn(t, "rides", t === tab ? "btn-primary" : "btn-light", t)).join("")}</div>` +
    (rides.length ? rides.map(r => `<div class="card"><span class="badge">${esc(r.status)}</span>
      ${row("Booking ID", esc(r.id))}${row("Date and time", esc(r.date))}${row("Pickup", esc(r.pickup))}
      ${row("Drop", esc(r.drop))}${row("Fare", "₹" + esc(r.fare))}${row("Payment", esc(r.payment))}</div>`).join("")
    : empty("🧾", `No ${tab.toLowerCase()} rides`, "Your real bookings will appear here.")));
}

function showPage(name) {
  if (COMING_SOON[name]) {
    const [icon, title, text] = COMING_SOON[name];
    return openPage(title, empty(icon, title, text));
  }
  if (PAGES[name]) {
    const pg = PAGES[name];
    let extra = "";
    if (name === "help") extra = btn("Report a problem", "report") +
      (APP.supportPhone ? `<a class="btn btn-light" href="tel:${APP.supportPhone}">Call support</a>` : card("Customer support", "Contact number coming soon."));
    if (name === "safety") extra = tools() + btn("Report a problem", "report", "btn-light");
    return openPage(pg.title, pg.items.map(([a, b]) => card(a, b)).join("") + extra);
  }
  if (name === "rides") return ridesPage();
  if (name === "edit-profile") {
    const p = store.get("profile", {});
    return openPage("Edit profile", `<form id="profile-form" novalidate>
      <div class="field"><label>Name</label><input id="f-name" maxlength="40" value="${esc(p.name)}"></div>
      <div class="field"><label>Mobile number</label><input id="f-phone" type="tel" inputmode="numeric" maxlength="10" value="${esc(p.phone)}"></div>
      <div class="field"><label>Profile photo</label><input id="f-photo" type="file" accept="image/*"></div>
      <p class="error" id="form-error"></p><button class="btn btn-primary">Save</button></form>`);
  }
  if (name === "settings") return openPage("Settings",
    btn("Clear recent destinations", "clearRecents", "btn-light") + btn("Clear saved favourites", "clearFavs", "btn-light"));
  if (name === "logout") return modal(`<h3>Logout</h3><p>You are not signed in yet. Login will arrive with Firebase.</p>${btn("Close", "closeModal", "btn-light")}`);
  if (name === "delete") return modal(`<h3>Delete data?</h3><p>There is no online account yet. This removes your profile and places from this phone.</p>
    ${btn("Delete from this phone", "wipe", "btn-danger")}${btn("Keep my data", "closeModal", "btn-light")}`);
}

function savePhoto(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = c.height = 200;
      const s = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 200, 200);
      URL.revokeObjectURL(img.src);
      resolve(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = reject;
    img.src = URL.createObjectURL(file);
  });
}

/* ---------- Actions ---------- */
const ACTIONS = {
  vehicle: (id) => { state.vehicle = VEHICLES.find(v => v.id === id); update(); },
  fav: (i) => {
    const f = [...store.get("favs", []), ...FAVOURITES][i];
    f.lat ? setPlace("drop", { name: f.label, lat: f.lat, lng: f.lng }) : openPicker("drop", f.query);
  },
  recent: (i) => setPlace("drop", store.get("recents", [])[i]),
  saveFav: () => {
    const d = state.drop;
    const favs = store.get("favs", []).filter(f => f.label !== d.name.split(",")[0]);
    store.set("favs", [{ label: d.name.split(",")[0], lat: d.lat, lng: d.lng }, ...favs].slice(0, 5));
    renderPlaces();
    toast("Saved to favourites");
  },
  pickResult: (arg) => { const [type, i] = arg.split(":"); closePage(); setPlace(type, state.results[i]); },
  pickMap: (type) => {
    if (!map) return toast("Map is unavailable");
    state.picking = type;
    closePage();
    window.scrollTo(0, 0);
    toast("Tap the map to choose the point");
  },
  useGps: () => { closePage(); locate(); },
  flow: showFlow,
  cancel: () => modal(`<h3>Cancel ride</h3><p>${CANCEL_RULES.join("<br>")}</p>
    <div class="field"><label>Reason</label><select>${CANCEL_REASONS.map(r => `<option>${r}</option>`).join("")}</select></div>
    ${btn("Cancel ride", "doCancel", "btn-danger")}${btn("Go back", "closeModal", "btn-light")}`),
  doCancel: () => { closeModal(); closePage(); toast("Preview closed. No booking existed."); },
  star: (n) => { state.stars = +n; $$(".stars button").forEach((b, i) => b.classList.toggle("on", i < n)); },
  feedback: () => {
    if (!state.stars) return toast("Choose a star rating");
    closePage();
    toast("Preview only. Feedback was not sent.");
  },
  share: () => share(tripText()),
  sos, closeModal,
  report: reportForm,
  rides: ridesPage,
  clearRecents: () => { store.set("recents", []); renderPlaces(); toast("Recent destinations cleared"); },
  clearFavs: () => { store.set("favs", []); renderPlaces(); toast("Saved favourites cleared"); },
  wipe: () => { store.clear(); location.reload(); }
};

document.addEventListener("click", (e) => {
  const act = e.target.closest("[data-act]");
  if (act) return ACTIONS[act.dataset.act](act.dataset.arg);
  const page = e.target.closest("[data-page]");
  if (page) return showPage(page.dataset.page);
  const nav = e.target.closest("[data-screen]");
  if (nav) {
    $$(".nav-btn").forEach(b => b.classList.toggle("active", b === nav));
    $$(".screen").forEach(s => s.classList.toggle("active", s.id === "screen-" + nav.dataset.screen));
    window.scrollTo(0, 0);
    if (map) setTimeout(() => map.invalidateSize(), 50);
  }
  if (e.target.id === "modal") closeModal();
});

document.addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  if (form.id === "search-form") search($("#search-input").value, form.dataset.type);
  if (form.id === "report-form") {
    const text = $("#report-text").value.trim();
    if (text.length < 10) $("#report-error").textContent = "Write at least 10 characters.";
    else share("RIDEZA problem report:\n" + text);
  }
  if (form.id === "profile-form") {
    const name = $("#f-name").value.trim();
    const phone = $("#f-phone").value.trim();
    const error = $("#form-error");
    if (name.length < 2) return error.textContent = "Enter your name.";
    if (!/^[6-9]\d{9}$/.test(phone)) return error.textContent = "Enter a valid 10-digit mobile number.";
    const profile = { ...store.get("profile", {}), name, phone };
    try {
      const file = $("#f-photo").files[0];
      if (file) profile.photo = await savePhoto(file);
    } catch { return error.textContent = "That photo could not be read."; }
    store.set("profile", profile);
    renderProfile();
    closePage();
    toast("Profile saved on this phone");
  }
});

$$('input[name="payment"]').forEach(input => input.addEventListener("change", () => {
  if (input.value === "online") {
    $('input[value="cash"]').checked = true;
    toast("Online payment is coming soon");
  }
}));
$("#btn-pickup").onclick = () => openPicker("pickup");
$("#btn-drop").onclick = () => openPicker("drop");
$("#btn-locate").onclick = locate;
$("#btn-sos").onclick = sos;
$("#btn-book").onclick = () => showFlow("confirm");
$("#page-back").onclick = closePage;
window.addEventListener("popstate", hidePage);

initMap();
renderPlaces();
renderProfile();
update();

/* ========== RIDEZA ADD-ON 1 ========== */
document.head.insertAdjacentHTML("beforeend", `<style>
.splash{position:fixed;inset:0;z-index:200;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;background:linear-gradient(145deg,#7b5cff,#241382);transition:opacity .4s}
.splash b{font-size:42px;letter-spacing:5px;animation:up .6s ease}
.splash.hide{opacity:0;pointer-events:none}
.offline{position:fixed;top:0;left:0;right:0;z-index:150;padding:7px;text-align:center;font-size:12px;background:#e5484d;color:#fff}
body.dark{--ink:#f2f2f8;--muted:#a0a3b8;--line:#2d2f45;--bg:#11121c;--card:#1a1b29;--primary:#9b85ff;--primary-soft:#2a2550}
body.dark .bottom-nav,body.dark .modal-box,body.dark .field input,body.dark .field textarea,body.dark .field select,body.dark .fab,body.dark .btn-small{background:#1a1b29}
body.dark .vehicle.selected .vehicle-art{background:#1a1b29}
body.dark .toast{background:#35374f}
</style>`);

/* Splash */
document.body.insertAdjacentHTML("beforeend", `<div class="splash" id="splash"><b>RIDEZA</b><p>Your City. Your Ride.</p></div>`);
setTimeout(() => {
  $("#splash").classList.add("hide");
  setTimeout(() => $("#splash").remove(), 500);
}, 1400);

/* Offline warning */
function netStatus() {
  $("#offline")?.remove();
  if (!navigator.onLine) document.body.insertAdjacentHTML("beforeend", `<div class="offline" id="offline">No internet connection</div>`);
}
window.addEventListener("online", netStatus);
window.addEventListener("offline", netStatus);
netStatus();

/* Dark mode */
const applyTheme = () => document.body.classList.toggle("dark", store.get("dark", false));
ACTIONS.theme = () => { store.set("dark", !store.get("dark", false)); applyTheme(); };
applyTheme();

/* New profile menu items */
$(".menu").insertAdjacentHTML("afterbegin", `
  <button data-page="places"><svg class="i"><use href="#i-pin"/></svg><span>Saved Places</span></button>
  <button data-page="contact"><svg class="i"><use href="#i-shield"/></svg><span>Emergency Contact</span></button>`);

/* Home and Work */
function placesPage() {
  openPage("Saved Places", ["Home", "Work"].map(k => {
    const p = store.get("place_" + k, null);
    return card(k, p ? esc(p.name) : "Not saved. Choose a destination on the Ride screen first.") +
      (p ? btn("Ride to " + k, "goPlace", "btn-primary", k) : "") +
      btn("Save current destination as " + k, "savePlace", "btn-light", k);
  }).join(""));
}
ACTIONS.savePlace = (k) => {
  if (!state.drop) return toast("Choose a destination first");
  store.set("place_" + k, state.drop);
  placesPage();
  toast(k + " saved");
};
ACTIONS.goPlace = (k) => {
  closePage();
  $('[data-screen="ride"]').click();
  setPlace("drop", store.get("place_" + k, null));
};

/* Emergency contact */
function contactPage() {
  const c = store.get("contact", {});
  openPage("Emergency Contact", `<form id="contact-form" novalidate>
    <div class="field"><label>Name</label><input id="c-name" maxlength="40" value="${esc(c.name)}"></div>
    <div class="field"><label>Mobile number</label><input id="c-phone" type="tel" inputmode="numeric" maxlength="10" value="${esc(c.phone)}"></div>
    <p class="error" id="c-error"></p><button class="btn btn-primary">Save contact</button></form>`);
}
document.addEventListener("submit", (e) => {
  if (e.target.id !== "contact-form") return;
  const name = $("#c-name").value.trim(), phone = $("#c-phone").value.trim();
  if (name.length < 2 || !/^[6-9]\d{9}$/.test(phone)) return $("#c-error").textContent = "Enter a name and valid 10-digit number.";
  store.set("contact", { name, phone });
  closePage();
  toast("Emergency contact saved");
});

/* Better SOS */
function sosPlus() {
  sos();
  const c = store.get("contact", null);
  if (!c) return;
  const msg = encodeURIComponent("I need help. " + (tripText() || "Please call me."));
  $("#modal-box a").insertAdjacentHTML("afterend",
    `<a class="btn btn-light" style="text-decoration:none" href="sms:+91${esc(c.phone)}?body=${msg}">SMS ${esc(c.name)}</a>`);
}
ACTIONS.sos = sosPlus;
$("#btn-sos").onclick = sosPlus;

/* Connect new pages */
const oldShowPage = showPage;
showPage = (name) => {
  if (name === "places") return placesPage();
  if (name === "contact") return contactPage();
  oldShowPage(name);
  if (name === "settings") $("#page-body").insertAdjacentHTML("afterbegin", btn("Dark mode on / off", "theme"));
};

/* ========== RIDEZA ADD-ON 2: LOGIN STYLES (Real OTP in live-booking.js) ========== */
document.head.insertAdjacentHTML("beforeend", `<style>
.login{position:fixed;inset:0;z-index:90;max-width:480px;margin:auto;overflow-y:auto;background:var(--bg);padding:70px 22px 30px}
.login .brand-mark{margin-bottom:18px}
.login h2{font-size:26px;margin-bottom:6px}
.login>p{color:var(--muted);margin-bottom:24px}
</style>`);
document.head.insertAdjacentHTML("beforeend", `<style>
.login{position:fixed;inset:0;z-index:90;max-width:480px;margin:auto;overflow-y:auto;background:var(--bg);padding:70px 22px 30px}
.login .brand-mark{margin-bottom:18px}
.login h2{font-size:26px;margin-bottom:6px}
.login>p{color:var(--muted);margin-bottom:24px}
</style>`);

function loginScreen(html) {
  $("#login")?.remove();
  document.body.insertAdjacentHTML("beforeend",
    `<div class="login" id="login"><span class="brand-mark">R</span>${html}</div>`);
}

function showLogin() {
  loginScreen(`<h2>Welcome to RIDEZA</h2><p>Enter your mobile number to continue.</p>
  <form id="login-form" novalidate>
    <div class="field"><label>Mobile number</label>
    <input id="l-phone" type="tel" inputmode="numeric" maxlength="10">
    <p class="error" id="l-error"></p></div>
    <button class="btn btn-primary">Get OTP</button>
  </form>`);
}

function showOtp(phone) {
  loginScreen(`<h2>Enter OTP</h2><p>Demo only, no SMS is sent. Use 1234.</p>
  <form id="otp-form" data-phone="${phone}" novalidate>
    <div class="field"><input id="l-otp" type="tel" inputmode="numeric" maxlength="4">
    <p class="error" id="o-error"></p></div>
    <button class="btn btn-primary">Verify</button>
  </form>
  ${btn("Change number", "changeNumber", "btn-light")}`);
}

document.addEventListener("submit", (e) => {
  if (e.target.id === "login-form") {
    const phone = $("#l-phone").value.trim();
    if (!/^[6-9]\d{9}$/.test(phone)) return $("#l-error").textContent = "Enter a valid 10-digit number.";
    showOtp(phone);
  }
  if (e.target.id === "otp-form") {
    if ($("#l-otp").value !== "1234") return $("#o-error").textContent = "Wrong OTP.";
    store.set("profile", { ...store.get("profile", {}), phone: e.target.dataset.phone });
    store.set("loggedIn", true);
    $("#login").remove();
    renderProfile();
    toast("Demo login successful");
  }
});

ACTIONS.changeNumber = showLogin;
ACTIONS.doLogout = () => { store.set("loggedIn", false); closeModal(); showLogin(); };

const pageBeforeLogin = showPage;
showPage = (name) => {
  if (name === "logout") return modal(`<h3>Logout</h3><p>Do you want to logout?</p>
    ${btn("Logout", "doLogout", "btn-danger")}${btn("Cancel", "closeModal", "btn-light")}`);
  pageBeforeLogin(name);
};

if (!store.get("loggedIn", false)) showLogin();

/* ========== RIDEZA ADD-ON 3: TELUGU ========== */
const TE = {
  "Your City. Your Ride.": "మీ నగరం. మీ ప్రయాణం.",
  "Where are you going?": "మీరు ఎక్కడికి వెళ్తున్నారు?",
  "PICKUP": "పికప్",
  "DESTINATION": "గమ్యం",
  "Choose pickup location": "పికప్ స్థలాన్ని ఎంచుకోండి",
  "Search destination": "గమ్యాన్ని వెతకండి",
  "Select destination": "గమ్యాన్ని ఎంచుకోండి",
  "Select destination and ride": "గమ్యం, వాహనం ఎంచుకోండి",
  "Favourites": "ఇష్టమైనవి",
  "Recent destinations": "ఇటీవలి గమ్యాలు",
  "No recent destinations yet": "ఇంకా ఇటీవలి గమ్యాలు లేవు",
  "Choose your ride": "వాహనాన్ని ఎంచుకోండి",
  "Payment": "చెల్లింపు",
  "Cash": "నగదు",
  "Online (soon)": "ఆన్‌లైన్ (త్వరలో)",
  "Bike": "బైక్",
  "Auto": "ఆటో",
  "Car": "కారు",
  "Ride": "రైడ్",
  "Profile": "ప్రొఫైల్",
  "My Profile": "నా ప్రొఫైల్",
  "Edit": "మార్చు",
  "My Rides": "నా రైడ్స్",
  "Saved Places": "సేవ్ చేసిన స్థలాలు",
  "Emergency Contact": "అత్యవసర కాంటాక్ట్",
  "Help & Support": "సహాయం",
  "Safety": "భద్రత",
  "Settings": "సెట్టింగ్స్",
  "Logout": "లాగౌట్",
  "Search": "వెతకండి",
  "Save": "సేవ్ చేయండి",
  "Welcome to RIDEZA": "RIDEZA కు స్వాగతం",
  "Enter your mobile number to continue.": "కొనసాగడానికి మీ మొబైల్ నంబర్ ఇవ్వండి.",
  "Mobile number": "మొబైల్ నంబర్",
  "Get OTP": "OTP పొందండి"
};

function toTelugu(node) {
  if (node.nodeType === 3) {
    const key = node.nodeValue.replace(/\s+/g, " ").trim();
    const book = key.match(/^Book (Bike|Auto|Car) · ₹(\d+)$/);
    if (book) node.nodeValue = `${TE[book[1]]} బుక్ చేయండి · ₹${book[2]}`;
    else if (TE[key]) node.nodeValue = TE[key];
  } else node.childNodes.forEach(toTelugu);
}

$(".menu").insertAdjacentHTML("afterbegin",
  `<button data-act="lang"><svg class="i"><use href="#i-doc"/></svg><span>భాష / Language</span></button>`);

ACTIONS.lang = () => {
  store.set("lang", store.get("lang", "en") === "en" ? "te" : "en");
  location.reload();
};

if (store.get("lang", "en") === "te") {
  toTelugu(document.body);
  new MutationObserver((changes) => changes.forEach(c => {
    if (c.type === "characterData") toTelugu(c.target);
    else c.addedNodes.forEach(toTelugu);
  })).observe(document.body, { childList: true, subtree: true, characterData: true });
}

/* ========== RIDEZA ADD-ON 4 ========== */
function notify(text) {
  const list = store.get("notes", []);
  list.unshift({ text, date: new Date().toLocaleString("en-IN") });
  store.set("notes", list.slice(0, 20));
}

function saveRide(status) {
  if (!state.pickup || !state.drop || !state.vehicle || !state.route) return;
  const rides = store.get("rides", []);
  rides.unshift({
    id: "DEMO-" + Date.now().toString().slice(-6),
    status,
    date: new Date().toLocaleString("en-IN"),
    pickup: state.pickup.name,
    drop: state.drop.name,
    fare: status === "Completed" ? fare(state.vehicle) : 0,
    payment: "Cash"
  });
  store.set("rides", rides);
  notify("Demo ride " + status.toLowerCase());
}

/* Ride for someone else */
$("#btn-book").insertAdjacentHTML("beforebegin",
  btn("Book for someone else", "passenger", "btn-light"));

function setPassenger(p) {
  state.passenger = p;
  $('[data-act="passenger"]').textContent = p ? "Riding: " + p.name : "Book for someone else";
}

ACTIONS.passenger = () => modal(`<h3>Who is riding?</h3>
  <form id="passenger-form" novalidate>
    <div class="field"><label>Name</label><input id="p-name" maxlength="40"></div>
    <div class="field"><label>Mobile number</label><input id="p-phone" type="tel" inputmode="numeric" maxlength="10"></div>
    <p class="error" id="p-error"></p>
    <button class="btn btn-primary">Save</button>
  </form>
  ${btn("I am riding", "myself", "btn-light")}`);
ACTIONS.myself = () => { setPassenger(null); closeModal(); };

const confirmBefore = FLOW.confirm[1];
FLOW.confirm[1] = () => (state.passenger
  ? card("Passenger", esc(state.passenger.name) + " · +91 " + state.passenger.phone)
  : "") + confirmBefore();

const textBefore = tripText;
tripText = () => {
  const text = textBefore();
  return text && state.passenger ? text + "\nPassenger: " + state.passenger.name : text;
};

/* Save demo rides and ratings */
const flowBefore = ACTIONS.flow;
ACTIONS.flow = (name) => {
  if (name === "completed") saveRide("Completed");
  flowBefore(name);
  if (name === "completed") setPassenger(null);
};

const cancelBefore = ACTIONS.doCancel;
ACTIONS.doCancel = () => { saveRide("Cancelled"); setPassenger(null); cancelBefore(); };

const feedbackBefore = ACTIONS.feedback;
ACTIONS.feedback = () => {
  if (state.stars) store.set("ratings", [...store.get("ratings", []), state.stars]);
  feedbackBefore();
};

/* Menu pages */
ACTIONS.invite = () => share("Try RIDEZA! My code: " + store.get("refCode", ""));

const extraPages = {
  rating() {
    const r = store.get("ratings", []);
    openPage("My Rating", r.length
      ? card("Average rating you gave", "★ " + (r.reduce((a, b) => a + b, 0) / r.length).toFixed(1) + " from " + r.length + " demo rides")
      : empty("⭐", "No ratings yet", "Finish a demo ride and rate it."));
  },
  payments() {
    openPage("Payment Methods",
      card("Cash", "Current payment method") +
      `<form id="pay-form" novalidate>
        <div class="field"><label>UPI ID (for later)</label>
        <input id="upi" value="${esc(store.get("upi", ""))}" placeholder="name@bank">
        <p class="error" id="upi-error"></p></div>
        <button class="btn btn-primary">Save UPI ID</button>
      </form>
      <p class="version">Saved on this phone only. No money is collected.</p>`);
  },
  refer() {
    let code = store.get("refCode", "");
    if (!code) {
      code = "RZ" + Math.random().toString(36).slice(2, 7).toUpperCase();
      store.set("refCode", code);
    }
    openPage("Refer and Earn",
      card("Your code", code) + card("Rewards", "Referral rewards are not active yet.") +
      btn("Share my code", "invite"));
  },
  rewards() {
    const done = store.get("rides", []).filter(r => r.status === "Completed").length;
    openPage("My Rewards", card("Demo points: " + done * 10, "10 points for each completed demo ride. Points have no money value."));
  },
  notifications() {
    const list = store.get("notes", []);
    openPage("Notifications", list.length
      ? list.map(n => card(esc(n.text), esc(n.date))).join("")
      : empty("🔔", "No notifications", "Ride updates will appear here."));
  }
};

const pageBefore4 = showPage;
showPage = (name) => extraPages[name] ? extraPages[name]() : pageBefore4(name);

document.addEventListener("submit", (e) => {
  if (e.target.id === "passenger-form") {
    const name = $("#p-name").value.trim(), phone = $("#p-phone").value.trim();
    if (name.length < 2 || !/^[6-9]\d{9}$/.test(phone))
      return $("#p-error").textContent = "Enter a name and valid 10-digit number.";
    setPassenger({ name, phone });
    closeModal();
  }
  if (e.target.id === "pay-form") {
    const upi = $("#upi").value.trim();
    if (!/^[\w.-]{2,}@[a-zA-Z]{2,}$/.test(upi))
      return $("#upi-error").textContent = "Enter a valid UPI ID.";
    store.set("upi", upi);
    toast("UPI ID saved");
  }
});
/* ========== RIDEZA ADD-ON 5: SUPPORT ========== */
const WA = "917093255198", TG = "RidezaSupport";

const pageBeforeSupport = showPage;
showPage = (name) => {
  pageBeforeSupport(name);
  if (name === "help") $("#page-body").insertAdjacentHTML("afterbegin",
    `<a class="btn btn-primary" style="text-decoration:none" href="https://wa.me/${WA}?text=Hi%20RIDEZA%20support">WhatsApp support</a>
     <a class="btn btn-light" style="text-decoration:none" href="https://t.me/${TG}">Telegram support</a>`);
};