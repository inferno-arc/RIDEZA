import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut,
  deleteUser
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  query,
  where,
  doc,
  getDoc,
  deleteDoc,
  writeBatch,
  updateDoc,
  setDoc,
  addDoc,
  getDocs,
  onSnapshot,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

const app = initializeApp({
  apiKey: "AIzaSyApZE9xW2ljjsR5uy1Y_0dA-7v0FMzDJ4U",
  authDomain: "rideza-560a4.firebaseapp.com",
  projectId: "rideza-560a4",
  storageBucket: "rideza-560a4.firebasestorage.app",
  messagingSenderId: "345535283628",
  appId: "1:345535283628:web:7c05b7bb3676ca33c0ba09"
}, "customer");

const auth = getAuth(app), db = getFirestore(app);
const OPEN = ["Searching", "Rider assigned", "Ride started"];
const RATE_TAGS = ["On time", "Safe ride", "Polite", "Clean vehicle", "Helpful"];
const TIP_OPTS = [0, 10, 20, 30, 50];
const CHAT_QUICK = ["I'm at pickup", "Coming in 2 min", "Call me please", "Where are you?"];
const REF_DISCOUNT = 20;

let list = [], schedList = [], view = null, last = "", shown = "", otp = "", otpId = "";
let stopBookings = null, stopOtp = null, stopMsgs = null, stopSettings = null;
let stopChat = null, chatRideId = "", chatMsgs = [], chatSeen = 0;
let stopSched = null, stopMyRef = null, myRefUse = null, busy = false;
let msgs = [], latest = 0, coupons = [], verifiedPhone = "";
let riderMarker = null, riderRouteLine = null;
let lastOsrmKey = "", lastOsrmAt = 0, liveEta = null;
let lastTripSyncKey = "", lastTripSyncAt = 0;
const rateDraft = {};

/* Extra Telugu translations for live screens */
if (typeof TE === "object") {
  Object.assign(TE, {
    "View ride": "రైడ్ చూడండి",
    "Searching for a rider...": "రైడర్ కోసం వెతుకుతున్నాము...",
    "Rider accepted your ride": "రైడర్ మీ రైడ్‌ను అంగీకరించారు",
    "Ride in progress": "ప్రయాణం జరుగుతోంది",
    "No rider accepted": "ఏ రైడర్ అంగీకరించలేదు",
    "Call rider": "రైడర్‌కు కాల్ చేయండి",
    "Cancel booking": "బుకింగ్ రద్దు చేయండి",
    "Receipt": "రసీదు",
    "Share receipt": "రసీదు షేర్ చేయండి",
    "Try again": "మళ్ళీ ప్రయత్నించండి",
    "My Rating": "నా రేటింగ్",
    "My Rewards": "నా రివార్డ్స్",
    "Notifications": "నోటిఫికేషన్లు",
    "Ride here": "ఇక్కడికి రైడ్",
    "Remove": "తొలగించు",
    "Pay via UPI": "UPI ద్వారా చెల్లించండి",
    "Copy UPI ID": "UPI ID కాపీ చేయండి",
    "Continue with Google": "Google తో కొనసాగండి",
    "Chat with rider": "రైడర్‌తో చాట్ చేయండి",
    "Share live link": "లైవ్ లింక్ షేర్ చేయండి",
    "Stop sharing": "షేరింగ్ ఆపండి",
    "Schedule for later": "తర్వాతకు షెడ్యూల్ చేయండి",
    "Scheduled rides": "షెడ్యూల్ చేసిన రైడ్స్",
    "Submit rating": "రేటింగ్ పంపండి",
    "Refer and Earn": "రిఫర్ చేసి సంపాదించండి",
    "Send": "పంపండి"
  });
}

/* Styles for dark-mode, rating chips, tip pills, live marker & in-app chat */
document.head.insertAdjacentHTML("beforeend", `<style>
body.dark .btn-light{background:#26283d;color:#f2f2f8}
.rate-row{display:flex;gap:6px;margin-top:10px}
.rate-row .btn{margin-top:0;padding:10px 0;font-size:15px;flex:1}
.btn-row{display:flex;gap:8px;margin-top:8px;flex-wrap:wrap}
.btn-row .btn{margin-top:0;flex:1;min-width:110px}
.rz-rider-pin{width:40px;height:40px;border-radius:50%;background:#5b3df5;border:3px solid #fff;
  display:grid;place-items:center;font-size:21px;box-shadow:0 4px 14px rgba(0,0,0,.35)}
.rz-chip-row{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.rz-chip{border:1px solid var(--line);background:var(--card);color:var(--ink);border-radius:999px;
  padding:7px 12px;font-size:12px;font-weight:600;cursor:pointer}
.rz-chip.on{background:#5b3df5;color:#fff;border-color:#5b3df5}
.rz-badge-dot{display:inline-block;background:#ff2d3d;color:#fff;font-size:11px;font-weight:700;
  border-radius:999px;padding:1px 7px;margin-left:6px;vertical-align:middle}
.rz-chat-list{display:flex;flex-direction:column;gap:8px;min-height:220px;max-height:54vh;
  overflow-y:auto;padding:10px;border:1px solid var(--line);border-radius:14px;background:var(--card)}
.rz-msg{max-width:82%;padding:9px 12px;border-radius:14px;font-size:14px;line-height:1.35;word-break:break-word}
.rz-msg.me{align-self:flex-end;background:#5b3df5;color:#fff;border-bottom-right-radius:4px}
.rz-msg.them{align-self:flex-start;background:rgba(128,128,150,.18);color:var(--ink);border-bottom-left-radius:4px}
.rz-msg small{display:block;font-size:10px;opacity:.72;margin-top:3px}
.rz-chat-form{display:flex;gap:8px;margin-top:10px}
.rz-chat-form input{flex:1;padding:12px 14px;border-radius:12px;border:1px solid var(--line);
  background:var(--card);color:var(--ink);font-size:14px}
.rz-chat-form button{margin-top:0;width:auto;padding:0 18px}
.rz-ref-note{background:rgba(18,168,112,.14);color:#12a870;border:1px solid rgba(18,168,112,.35);
  border-radius:12px;padding:9px 12px;font-size:13px;font-weight:600;margin-bottom:10px}
</style>`);

const age = (b) => Date.now() - (b.createdAt?.toMillis?.() ?? Date.now());
const label = (b) => b.status === "Searching" && age(b) >= 600000 ? "Not accepted" : b.status;
const active = () => list.find(b => OPEN.includes(label(b)));
const info = (b) => card(
  label(b),
  esc(b.pickup) + " → " + esc(b.drop) + " · ₹" + b.fare + " · " + esc(b.payment || "Cash") +
    (b.rating ? " · ★ " + b.rating : "") + (b.tip ? " · Tip ₹" + b.tip : "")
);
const fmtWhen = (t) => {
  if (!t) return "";
  if (t.toDate) return t.toDate().toLocaleString("en-IN");
  const d = new Date(t);
  return isNaN(d) ? "" : d.toLocaleString("en-IN");
};
const fmtTime = (t) => {
  if (!t?.toDate) return "";
  return t.toDate().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
};
const fail = (e) => toast("Error: " + (e.code || e.message));
const cleanPhone = (v) => {
  const d = String(v ?? "").replace(/\D/g, "").slice(-10);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
};
const isRealUser = (u) => !!(u && !u.isAnonymous);
const randToken = (n = 18) => {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let out = "";
  const buf = new Uint8Array(n);
  if (crypto?.getRandomValues) crypto.getRandomValues(buf);
  else for (let i = 0; i < n; i++) buf[i] = Math.floor(Math.random() * 256);
  for (let i = 0; i < n; i++) out += chars[buf[i] % chars.length];
  return out;
};
const straightKm = (a, b) => {
  const r = Math.PI / 180;
  const h = Math.sin((b.lat - a.lat) * r / 2) ** 2 +
    Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin((b.lng - a.lng) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};

/* ===== Schedule for later button ===== */
if ($("#btn-book") && !$('[data-act="scheduleOpen"]')) {
  $("#btn-book").insertAdjacentHTML("beforebegin",
    btn("Schedule for later", "scheduleOpen", "btn-light"));
}

/* ===== Live Rider Marker + OSRM Route & Real ETA ===== */
function clearRiderLayer() {
  if (typeof map === "undefined" || !map) return;
  if (riderMarker) { map.removeLayer(riderMarker); riderMarker = null; }
  if (riderRouteLine) { map.removeLayer(riderRouteLine); riderRouteLine = null; }
  liveEta = null;
  lastOsrmKey = "";
}

function updateRiderMarker(b) {
  if (typeof map === "undefined" || !map || !window.L) return;
  if (!b || !b.riderLoc || !["Rider assigned", "Ride started"].includes(b.status)) {
    clearRiderLayer();
    return;
  }
  const ico = { Bike: "🏍️", Auto: "🛺", Car: "🚕" }[b.vehicle] || "🏍️";
  const ll = [b.riderLoc.lat, b.riderLoc.lng];
  let isNew = false;
  if (!riderMarker) {
    isNew = true;
    riderMarker = L.marker(ll, {
      icon: L.divIcon({ className: "", html: `<div class="rz-rider-pin">${ico}</div>`, iconSize: [40, 40], iconAnchor: [20, 20] })
    }).addTo(map);
  } else {
    riderMarker.setLatLng(ll);
  }
  const target = b.status === "Ride started" ? b.dropPoint : b.pickupPoint;
  if (target?.lat != null && target?.lng != null) {
    if (isNew) {
      try { map.fitBounds([ll, [target.lat, target.lng]], { padding: [50, 50], maxZoom: 16 }); } catch {}
    }
    fetchRiderEta(b, target);
  }
}

async function fetchRiderEta(b, target) {
  const key = `${b.id}:${b.status}:${b.riderLoc.lat.toFixed(3)},${b.riderLoc.lng.toFixed(3)}`;
  const now = Date.now();
  if (key === lastOsrmKey || (now - lastOsrmAt < 20000 && lastOsrmKey.startsWith(b.id + ":" + b.status))) return;
  lastOsrmKey = key;
  lastOsrmAt = now;
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${b.riderLoc.lng},${b.riderLoc.lat};${target.lng},${target.lat}?overview=full&geometries=geojson`;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 7000);
    const res = await fetch(url, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error("osrm");
    const d = await res.json();
    const r = d.routes?.[0];
    if (!r) throw new Error("no-route");
    const coords = r.geometry.coordinates.map(([x, y]) => [y, x]);
    const act = active();
    if (!act || act.id !== b.id || !["Rider assigned", "Ride started"].includes(act.status)) return;
    if (riderRouteLine) riderRouteLine.setLatLngs(coords);
    else riderRouteLine = L.polyline(coords, { color: "#12a870", weight: 5, dashArray: "8 8" }).addTo(map);
    liveEta = {
      id: b.id,
      status: b.status,
      km: r.distance / 1000,
      min: Math.max(1, Math.round(r.duration / 60)),
      road: true
    };
    home();
    if (view === "booking") draw();
  } catch {
    const km = straightKm(b.riderLoc, target);
    liveEta = {
      id: b.id,
      status: b.status,
      km,
      min: Math.max(1, Math.round((km / 25) * 60)),
      road: false
    };
  }
}

/* ===== Share Live Trip Link (publicTrips/{token}, no login needed) ===== */
const tripTokenKey = (id) => "rz_trip_" + id;
const getTripToken = (id) => { try { return localStorage.getItem(tripTokenKey(id)) || ""; } catch { return ""; } };
const setTripToken = (id, tok) => {
  try {
    if (tok) localStorage.setItem(tripTokenKey(id), tok);
    else localStorage.removeItem(tripTokenKey(id));
  } catch {}
};

async function syncPublicTrip(b, force = false) {
  const u = auth.currentUser;
  if (!isRealUser(u) || !b) return;
  const tok = getTripToken(b.id);
  if (!tok) return;
  if (!OPEN.includes(b.status)) {
    setTripToken(b.id, "");
    deleteDoc(doc(db, "publicTrips", tok)).catch(() => {});
    return;
  }
  const syncKey = `${b.id}:${b.status}:${b.riderLoc?.lat?.toFixed(4) || ""}:${b.riderLoc?.lng?.toFixed(4) || ""}:${b.driverName || ""}`;
  const now = Date.now();
  if (!force && (syncKey === lastTripSyncKey || now - lastTripSyncAt < 5000)) return;
  lastTripSyncKey = syncKey;
  lastTripSyncAt = now;
  try {
    await setDoc(doc(db, "publicTrips", tok), {
      customerId: u.uid,
      status: b.status,
      vehicle: b.vehicle || "",
      pickup: b.pickup || "",
      drop: b.drop || "",
      pickupPoint: b.pickupPoint || null,
      dropPoint: b.dropPoint || null,
      riderLoc: b.riderLoc || null,
      driverName: b.driverName || "",
      vehicleNumber: b.vehicleNumber || "",
      fare: b.fare ?? 0,
      updatedAt: serverTimestamp()
    }, { merge: true });
  } catch {}
}

ACTIONS.shareLive = async (id) => {
  const b = list.find(x => x.id === id);
  const u = auth.currentUser;
  if (!b || !isRealUser(u)) return;
  let tok = getTripToken(b.id);
  if (!tok) {
    tok = randToken(18);
    setTripToken(b.id, tok);
  }
  toast("Preparing live link...");
  await syncPublicTrip(b, true);
  const link = `https://inferno-arc.github.io/track.html?t=${tok}`;
  await share(`Track my live RIDEZA trip (${b.vehicle} to ${b.drop}):\n${link}`);
  if (view === "booking") draw();
};

ACTIONS.stopShareLive = async (id) => {
  const tok = getTripToken(id);
  setTripToken(id, "");
  if (tok) await deleteDoc(doc(db, "publicTrips", tok)).catch(() => {});
  toast("Live trip link stopped");
  if (view === "booking") draw();
};

/* ===== Dynamic Fares from Admin settings/app ===== */
function applyRemoteFares(s) {
  if (!s?.fares || typeof VEHICLES === "undefined") return;
  VEHICLES.forEach(v => {
    const f = s.fares[v.id];
    if (!f) return;
    if (Number(f.base) >= 0) v.base = Number(f.base);
    if (Number(f.perKm) >= 0) v.perKm = Number(f.perKm);
    if (Number(f.min) >= 0) v.min = Number(f.min);
  });
  update();
}

/* ===== Google Sign-In + Mobile Number Gate ===== */
function friendlyAuthError(e) {
  const map = {
    "auth/popup-closed-by-user": "Sign-in cancelled. Tap again to continue.",
    "auth/cancelled-popup-request": "Sign-in cancelled. Tap again to continue.",
    "auth/popup-blocked": "Popup blocked. Trying redirect...",
    "auth/unauthorized-domain": "Add inferno-arc.github.io in Firebase Authorized domains.",
    "auth/network-request-failed": "No internet connection. Try again.",
    "auth/account-exists-with-different-credential": "Account exists with another sign-in method."
  };
  return map[e.code] || ("Error: " + (e.code || e.message));
}

function renderLoginBox(html) {
  let box = $("#login");
  if (!box) {
    box = document.createElement("div");
    box.id = "login";
    box.className = "login";
    document.body.appendChild(box);
  }
  box.innerHTML = `<span class="brand-mark">R</span>${html}`;
}
function closeLogin() { $("#login")?.remove(); }

function showGoogleLogin(err = "") {
  const gIcon = `<svg width="20" height="20" viewBox="0 0 24 24" style="vertical-align:middle;margin-right:8px"><path fill="#4285F4" d="M22.5 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h5.9a5.04 5.04 0 01-2.18 3.31v2.75h3.53c2.07-1.9 3.25-4.7 3.25-8.09z"/><path fill="#34A853" d="M12 23c2.95 0 5.42-.98 7.23-2.64l-3.53-2.75c-.98.66-2.23 1.05-3.7 1.05-2.85 0-5.26-1.92-6.12-4.5H2.23v2.84A11 11 0 0012 23z"/><path fill="#FBBC05" d="M5.88 14.16a6.6 6.6 0 010-4.32V7H2.23a11 11 0 000 10l3.65-2.84z"/><path fill="#EA4335" d="M12 5.34c1.6 0 3.04.55 4.18 1.63l3.13-3.13C17.42 2.09 14.95 1 12 1A11 11 0 002.23 7l3.65 2.84c.86-2.58 3.27-4.5 6.12-4.5z"/></svg>`;
  renderLoginBox(`<h2>Welcome to RIDEZA</h2>
    <p>Sign in with Google to book rides safely.</p>
    <p class="error" id="l-error" style="margin-bottom:14px">${esc(err)}</p>
    <button class="btn" id="rz-google-btn" data-act="rzGoogleLogin"
      style="display:flex;align-items:center;justify-content:center;background:#fff;color:#1f1f1f;border:1.5px solid #dadce0;box-shadow:0 4px 12px rgba(0,0,0,.08)">
      ${gIcon}<span>Continue with Google</span>
    </button>`);
}

function showPhoneStep(name = "", phone = "", err = "") {
  renderLoginBox(`<h2>One last step</h2>
    <p>Add your mobile number so your rider can call you at pickup.</p>
    <form id="rz-phone-form" novalidate>
      <div class="field"><label>Your name</label>
      <input id="l-name" maxlength="40" value="${esc(name)}" placeholder="Full name"></div>
      <div class="field"><label>Mobile number</label>
      <input id="l-phone" type="tel" inputmode="numeric" maxlength="10" value="${esc(phone)}" placeholder="10-digit mobile number"></div>
      <p class="error" id="l-error">${esc(err)}</p>
      <button class="btn btn-primary" id="rz-save-phone">Save &amp; Continue</button>
    </form>
    ${btn("Use another Google account", "doLogout", "btn-light")}`);
}

ACTIONS.rzGoogleLogin = async () => {
  const gBtn = $("#rz-google-btn");
  const errEl = $("#l-error");
  if (gBtn) gBtn.disabled = true;
  if (errEl) errEl.textContent = "";
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  try {
    await signInWithPopup(auth, provider);
  } catch (e) {
    if (e.code === "auth/popup-blocked" || e.code === "auth/operation-not-supported-in-this-environment") {
      try { return await signInWithRedirect(auth, provider); }
      catch (err) { if (errEl) errEl.textContent = friendlyAuthError(err); }
    } else {
      if (errEl) errEl.textContent = friendlyAuthError(e);
    }
    if (gBtn) gBtn.disabled = false;
  }
};

window.addEventListener("submit", async (e) => {
  if (e.target.id !== "rz-phone-form") return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const u = auth.currentUser;
  if (!isRealUser(u)) return showGoogleLogin();
  const name = $("#l-name").value.trim();
  const phone = cleanPhone($("#l-phone").value.trim());
  const errEl = $("#l-error");
  if (name.length < 2) return errEl.textContent = "Enter your name.";
  if (!phone) return errEl.textContent = "Enter a valid 10-digit mobile number.";
  const sBtn = $("#rz-save-phone");
  sBtn.disabled = true;
  sBtn.textContent = "Saving...";
  errEl.textContent = "";
  try {
    const p = store.get("profile", {});
    await setDoc(doc(db, "customers", u.uid), { name, phone: "+91" + phone, email: u.email || "" }, { merge: true });
    verifiedPhone = phone;
    store.set("profile", { ...p, uid: u.uid, name, phone });
    renderProfile();
    closeLogin();
    startListeners(u);
    toast("Welcome, " + name);
  } catch (err) {
    errEl.textContent = "Could not save: " + (err.code || err.message);
    sBtn.disabled = false;
    sBtn.textContent = "Save & Continue";
  }
}, true);

function clearListeners() {
  stopBookings?.(); stopBookings = null;
  stopOtp?.(); stopOtp = null; otpId = ""; otp = "";
  stopMsgs?.(); stopMsgs = null;
  stopSettings?.(); stopSettings = null;
  stopChat?.(); stopChat = null; chatRideId = ""; chatMsgs = [];
  stopSched?.(); stopSched = null; schedList = [];
  stopMyRef?.(); stopMyRef = null; myRefUse = null;
  clearRiderLayer();
}

ACTIONS.doLogout = async () => {
  closeModal();
  clearListeners();
  verifiedPhone = "";
  await signOut(auth).catch(fail);
  toast("Logged out");
};

/* ===== Real Delete Account ===== */
ACTIONS.wipe = async () => {
  const u = auth.currentUser;
  if (!isRealUser(u)) { store.clear(); location.reload(); return; }
  if (active()) return toast("Cancel or finish your active ride first");
  try {
    await deleteDoc(doc(db, "customers", u.uid));
    await deleteUser(u);
    store.clear();
    location.reload();
  } catch (e) {
    closeModal();
    if (e.code === "auth/requires-recent-login") {
      toast("For safety, log out and log in again, then delete account.");
    } else {
      fail(e);
    }
  }
};

/* ===== Saved Places (Home, Work + all ♡ saved destinations) ===== */
function showSavedPlaces() {
  const hw = ["Home", "Work"].map(k => {
    const p = store.get("place_" + k, null);
    return card(k, p ? esc(p.name) : "Not saved. Choose a destination on the Ride screen first.") +
      `<div class="btn-row">
        ${p ? btn("Ride to " + k, "goPlace", "btn-primary", k) : ""}
        ${p ? btn("Remove", "delPlace", "btn-light", k) : ""}
      </div>` +
      btn("Save current destination as " + k, "savePlace", "btn-light", k);
  }).join("");

  const favs = store.get("favs", []);
  const favHtml = `<div class="section-head"><h3>Saved destinations (${favs.length})</h3></div>` +
    (favs.length
      ? favs.map((f, i) =>
          card(esc(f.label), esc(f.name || f.label)) +
          `<div class="btn-row">
            ${btn("Ride here", "goFav", "btn-primary", i)}
            ${btn("Remove", "delFav", "btn-light", i)}
          </div>`).join("")
      : card("No saved destinations yet", "Choose a route on the Ride screen and tap ♡ Save destination."));

  openPage("Saved Places", hw + favHtml);
}

ACTIONS.saveFav = () => {
  const d = state.drop;
  if (!d) return toast("Choose a destination first");
  const lbl = d.name.split(",")[0].trim();
  const favs = store.get("favs", []).filter(f => f.label !== lbl);
  store.set("favs", [{ label: lbl, name: d.name, lat: d.lat, lng: d.lng }, ...favs].slice(0, 10));
  renderPlaces();
  toast("Saved to Saved Places");
};
ACTIONS.goFav = (i) => {
  const f = store.get("favs", [])[i];
  if (!f) return;
  closePage();
  $('[data-screen="ride"]').click();
  setPlace("drop", { name: f.name || f.label, lat: f.lat, lng: f.lng });
};
ACTIONS.delFav = (i) => {
  store.set("favs", store.get("favs", []).filter((_, idx) => idx !== Number(i)));
  renderPlaces();
  showSavedPlaces();
  toast("Removed");
};
ACTIONS.savePlace = (k) => {
  if (!state.drop) return toast("Choose a destination on the Ride screen first");
  store.set("place_" + k, state.drop);
  showSavedPlaces();
  toast(k + " saved");
};
ACTIONS.delPlace = (k) => {
  localStorage.removeItem("rz_place_" + k);
  showSavedPlaces();
  toast(k + " removed");
};

/* ===== Rating helper with Feedback Tags + Optional Tip ===== */
function getDraft(id) {
  if (!rateDraft[id]) rateDraft[id] = { stars: 0, tags: new Set(), tip: 0 };
  return rateDraft[id];
}

function rateCardHtml(b) {
  const d = getDraft(b.id);
  return `<div class="card" id="rate-card-${esc(b.id)}">
    <strong>Rate your rider${b.driverName ? " · " + esc(b.driverName) : ""}</strong>
    <p>${esc(b.pickup)} → ${esc(b.drop)} · ₹${b.fare}</p>
    <div class="rate-row">${[1, 2, 3, 4, 5].map(n =>
      btn(n + " ★", "pickStar", d.stars === n ? "btn-primary" : "btn-light", b.id + ":" + n)
    ).join("")}</div>
    <div style="font-size:12px;opacity:.75;margin-top:10px">Feedback tags (optional):</div>
    <div class="rz-chip-row">${RATE_TAGS.map(t =>
      `<button type="button" class="rz-chip ${d.tags.has(t) ? "on" : ""}" data-act="toggleTag" data-arg="${esc(b.id + "|" + t)}">${esc(t)}</button>`
    ).join("")}</div>
    <div style="font-size:12px;opacity:.75;margin-top:10px">Add a tip for your rider (pay cash/UPI directly):</div>
    <div class="rz-chip-row">${TIP_OPTS.map(amt =>
      `<button type="button" class="rz-chip ${d.tip === amt ? "on" : ""}" data-act="pickTip" data-arg="${esc(b.id + ":" + amt)}">${amt === 0 ? "No tip" : "₹" + amt}</button>`
    ).join("")}</div>
    ${btn("Submit rating", "submitRating", "btn-primary", b.id)}
  </div>`;
}

function refreshRateCard(id) {
  const b = list.find(x => x.id === id);
  const el = document.getElementById("rate-card-" + id);
  if (b && el) el.outerHTML = rateCardHtml(b);
}

ACTIONS.pickStar = (arg) => {
  const [id, n] = arg.split(":");
  getDraft(id).stars = Number(n);
  refreshRateCard(id);
};
ACTIONS.toggleTag = (arg) => {
  const i = arg.indexOf("|");
  const id = arg.slice(0, i), tag = arg.slice(i + 1);
  const d = getDraft(id);
  if (d.tags.has(tag)) d.tags.delete(tag);
  else d.tags.add(tag);
  refreshRateCard(id);
};
ACTIONS.pickTip = (arg) => {
  const [id, amt] = arg.split(":");
  getDraft(id).tip = Number(amt);
  refreshRateCard(id);
};
ACTIONS.submitRating = async (id) => {
  const d = getDraft(id);
  if (!d.stars) return toast("Please tap 1 to 5 stars first");
  const payload = { rating: d.stars };
  const note = [...d.tags].join(", ");
  if (note) payload.ratingNote = note;
  if (d.tip > 0) payload.tip = d.tip;
  try {
    await updateDoc(doc(db, "bookings", id), payload);
    delete rateDraft[id];
    toast(d.tip > 0 ? `Thanks! Tip ₹${d.tip} noted for rider.` : "Thanks for rating!");
  } catch (e) {
    toast("Could not rate: " + e.code);
  }
};

function buildRatingPage() {
  const unrated = list.filter(x => x.status === "Completed" && !x.rating);
  const rated = list.filter(x => Number(x.rating) >= 1 && Number(x.rating) <= 5);
  const avg = rated.length ? (rated.reduce((s, b) => s + Number(b.rating), 0) / rated.length).toFixed(1) : "";

  let html = "";
  if (unrated.length) {
    html += `<div class="section-head"><h3>Pending ratings (${unrated.length})</h3></div>` + unrated.map(rateCardHtml).join("");
  }
  if (rated.length) {
    html += card("Average rating you gave", `★ ${avg} from ${rated.length} completed ride${rated.length === 1 ? "" : "s"}`) +
      `<div class="section-head"><h3>Rated rides</h3></div>` +
      rated.map(b => card(
        "★".repeat(Number(b.rating)) + "☆".repeat(5 - Number(b.rating)) + ` (${b.rating}/5)` +
          (b.driverName ? " · " + esc(b.driverName) : ""),
        esc(b.pickup) + " → " + esc(b.drop) + " · ₹" + b.fare +
          (b.tip ? " · Tip ₹" + b.tip : "") +
          (b.ratingNote ? "<br>" + esc(b.ratingNote) : "") +
          (b.completedAt ? "<br>" + fmtWhen(b.completedAt) : "")
      )).join("");
  } else if (!unrated.length) {
    html += empty("⭐", "No ratings yet", "Complete a ride to rate your rider.");
  }
  return html;
}

/* ===== Ride Receipt + Share ===== */
function receiptText(b) {
  return [
    "RIDEZA Ride Receipt",
    "Booking ID: " + b.id,
    "Date: " + (fmtWhen(b.completedAt || b.createdAt) || "—"),
    "Status: " + b.status,
    "Vehicle: " + (b.vehicle || "—"),
    "Pickup: " + (b.pickup || "—"),
    "Drop: " + (b.drop || "—"),
    "Distance: " + (b.km ?? "—") + " km",
    b.couponCode ? `Coupon: ${b.couponCode} (-₹${b.discount || 0})` : "",
    b.referralCode ? `Referral (${b.referralCode}): -₹${b.discount || 0}` : "",
    "Total Fare: ₹" + (b.fare ?? 0),
    b.tip ? "Tip: ₹" + b.tip : "",
    "Payment: " + (b.payment || "Cash"),
    b.driverName ? "Rider: " + b.driverName + (b.vehicleNumber ? " (" + b.vehicleNumber + ")" : "") : ""
  ].filter(Boolean).join("\n");
}

ACTIONS.viewReceipt = (id) => {
  const b = list.find(x => x.id === id);
  if (!b) return;
  openPage("Ride Receipt",
    `<div class="card">
      <span class="badge">${esc(b.status)}</span>
      ${row("Booking ID", esc(b.id.slice(0, 10)))}
      ${row("Date", esc(fmtWhen(b.completedAt || b.createdAt) || "—"))}
      ${row("Vehicle", esc(b.vehicle || "—"))}
      ${row("Pickup", esc(b.pickup || "—"))}
      ${row("Drop", esc(b.drop || "—"))}
      ${row("Distance", esc(b.km ?? "—") + " km")}
      ${b.originalFare && b.discount ? row("Original fare", "₹" + b.originalFare) : ""}
      ${b.couponCode ? row("Coupon (" + esc(b.couponCode) + ")", "-₹" + (b.discount || 0)) : ""}
      ${b.referralCode ? row("Referral (" + esc(b.referralCode) + ")", "-₹" + (b.discount || 0)) : ""}
      ${row("Total Fare", "₹" + b.fare)}
      ${b.tip ? row("Rider tip", "₹" + b.tip) : ""}
      ${row("Payment", esc(b.payment || "Cash"))}
      ${b.driverName ? row("Rider", esc(b.driverName)) : ""}
      ${b.vehicleNumber ? row("Vehicle No.", esc(b.vehicleNumber)) : ""}
      ${b.rating ? row("Your rating", "★".repeat(Number(b.rating)) + (b.ratingNote ? " · " + esc(b.ratingNote) : "")) : ""}
    </div>` +
    btn("Share receipt", "shareReceipt", "btn-primary", id) +
    btn("Close", "currentRide", "btn-light")
  );
};
ACTIONS.shareReceipt = (id) => {
  const b = list.find(x => x.id === id);
  if (b) share(receiptText(b));
};

/* ===== Try Again / Switch Vehicle when no rider accepts ===== */
ACTIONS.tryAgain = (arg) => {
  const [id, vehName] = arg.split(":");
  const b = list.find(x => x.id === id);
  if (!b || !b.pickupPoint || !b.dropPoint) return;
  state.pickup = { name: b.pickup, lat: b.pickupPoint.lat, lng: b.pickupPoint.lng };
  state.drop = { name: b.drop, lat: b.dropPoint.lat, lng: b.dropPoint.lng };
  $("#pickup-label").textContent = b.pickup;
  $("#drop-label").textContent = b.drop;
  state.vehicle = VEHICLES.find(v => v.name === (vehName || b.vehicle)) || VEHICLES[0];
  updateRoute();
  setTimeout(() => { if (state.route && state.vehicle) showFlow("confirm"); }, 600);
};

/* ===== In-App Chat with Rider (bookings/{id}/messages) ===== */
function unreadChatCount() {
  const u = auth.currentUser;
  if (!u) return 0;
  return chatMsgs.filter(m => m.senderId !== u.uid && (m.createdAt?.toMillis?.() || 0) > chatSeen).length;
}

function attachChatListener(rideId) {
  if (rideId === chatRideId) return;
  stopChat?.(); stopChat = null;
  chatRideId = rideId;
  chatMsgs = [];
  chatSeen = Number(localStorage.getItem("cChatSeen_" + rideId) || 0);
  if (!rideId) return;
  stopChat = onSnapshot(collection(db, "bookings", rideId, "messages"), (s) => {
    chatMsgs = s.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.createdAt?.toMillis?.() || Date.now()) - (b.createdAt?.toMillis?.() || Date.now()));
    if (view === "chat") {
      chatSeen = Date.now();
      localStorage.setItem("cChatSeen_" + rideId, String(chatSeen));
      paintChatList();
    } else if (view === "booking") {
      draw();
    }
  }, () => {});
}

function paintChatList() {
  const el = $("#rz-chat-list");
  if (!el) return;
  const uid = auth.currentUser?.uid;
  el.innerHTML = chatMsgs.length
    ? chatMsgs.map(m => `<div class="rz-msg ${m.senderId === uid ? "me" : "them"}">
        ${esc(m.text)}<small>${m.senderId === uid ? "You" : "Rider"} · ${fmtTime(m.createdAt) || "now"}</small>
      </div>`).join("")
    : `<p style="opacity:.6;text-align:center;margin:auto">No messages yet. Say hello to your rider.</p>`;
  el.scrollTop = el.scrollHeight;
}

ACTIONS.openChat = () => {
  const b = active();
  if (!b || !["Rider assigned", "Ride started"].includes(b.status)) return toast("Chat opens once a rider accepts.");
  view = "chat";
  attachChatListener(b.id);
  chatSeen = Date.now();
  localStorage.setItem("cChatSeen_" + b.id, String(chatSeen));
  openPage("Chat with " + (b.driverName || "rider"),
    `<div class="rz-chat-list" id="rz-chat-list"></div>
     <div class="rz-chip-row">${CHAT_QUICK.map(q =>
       `<button type="button" class="rz-chip" data-act="sendQuickChat" data-arg="${esc(q)}">${esc(q)}</button>`
     ).join("")}</div>
     <form id="rz-chat-form" class="rz-chat-form" autocomplete="off">
       <input id="rz-chat-input" maxlength="300" placeholder="Type a message...">
       <button class="btn btn-primary" type="submit">Send</button>
     </form>
     ${btn("Back to ride", "currentRide", "btn-light")}`
  );
  paintChatList();
};

async function sendChatText(text) {
  const b = active();
  const u = auth.currentUser;
  const clean = String(text || "").trim().slice(0, 300);
  if (!b || !isRealUser(u) || !clean) return;
  try {
    await addDoc(collection(db, "bookings", b.id, "messages"), {
      senderId: u.uid,
      senderRole: "customer",
      text: clean,
      createdAt: serverTimestamp()
    });
  } catch (e) {
    toast("Message failed: " + (e.code || e.message));
  }
}

ACTIONS.sendQuickChat = (text) => sendChatText(text);

window.addEventListener("submit", async (e) => {
  if (e.target.id !== "rz-chat-form") return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const inp = $("#rz-chat-input");
  const txt = inp?.value || "";
  if (!txt.trim()) return;
  inp.value = "";
  await sendChatText(txt);
}, true);

/* ===== Live ride card on the home page ===== */
const live = document.createElement("div");
document.querySelector("#screen-ride .sheet h2").before(live);

function distance(b) {
  if (!b.riderLoc || !["Rider assigned", "Ride started"].includes(b.status)) return "";
  if (liveEta && liveEta.id === b.id && liveEta.status === b.status) {
    const tag = liveEta.road ? "road" : "approx";
    return b.status === "Ride started"
      ? `~${liveEta.min} min to drop · ${liveEta.km.toFixed(1)} km (${tag})`
      : `Rider ~${liveEta.min} min away · ${liveEta.km.toFixed(1)} km (${tag})`;
  }
  const to = b.status === "Ride started" ? b.dropPoint : b.pickupPoint;
  const km = straightKm(b.riderLoc, to);
  const etaMin = Math.max(1, Math.round((km / 25) * 60));
  return b.status === "Ride started"
    ? `~${etaMin} min to drop · ${km.toFixed(1)} km`
    : `Rider ~${etaMin} min away · ${km.toFixed(1)} km`;
}

function home() {
  const act = active();
  const b = act || (list[0] && label(list[0]) === "Not accepted" && age(list[0]) < 900000 ? list[0] : null);
  updateRiderMarker(act);
  if (act) syncPublicTrip(act);
  let html = "";
  if (b) {
    const st = label(b);
    const title = {
      "Searching": "Searching for a rider...",
      "Rider assigned": "Rider accepted your ride",
      "Ride started": "Ride in progress",
      "Not accepted": "No rider accepted"
    }[st];
    const who = b.driverName && st !== "Not accepted"
      ? esc(b.driverName) + " · " + esc(b.vehicleNumber || b.vehicle) + "<br>" : "";
    if (st === "Not accepted") {
      const alt = b.vehicle === "Bike" ? "Auto" : "Bike";
      html = card(title, "No " + esc(b.vehicle) + " rider accepted within 10 minutes.") +
        `<div class="btn-row">
          ${btn("Try again", "tryAgain", "btn-primary", b.id + ":" + b.vehicle)}
          ${btn("Try " + alt, "tryAgain", "btn-light", b.id + ":" + alt)}
        </div>`;
    } else {
      html = card(title, who + (distance(b) || esc(b.drop))) + btn("View ride", "currentRide");
    }
  }
  if (html !== shown) live.innerHTML = shown = html;
}

/* ===== Direct UPI Payment to Rider ===== */
function upiPayBox(b) {
  if (b.payment !== "UPI" || !["Rider assigned", "Ride started"].includes(b.status)) return "";
  if (!b.driverUpi) {
    return card("Pay via UPI", "Your rider hasn't added a UPI ID yet. Ask for their PhonePe/GPay number or pay ₹" + b.fare + " in cash.");
  }
  const link = "upi://pay?pa=" + encodeURIComponent(b.driverUpi) +
    "&pn=" + encodeURIComponent(b.driverName || "RIDEZA Rider") +
    "&am=" + encodeURIComponent(String(b.fare)) +
    "&cu=INR&tn=" + encodeURIComponent("RIDEZA ride");
  const qr = "https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=" + encodeURIComponent(link);
  return card(
    "Pay ₹" + b.fare + " via UPI",
    `Rider UPI ID: <b>${esc(b.driverUpi)}</b><br>
     <img src="${qr}" alt="UPI QR" onerror="this.style.display='none'" style="display:block;width:190px;height:190px;margin:12px auto;border-radius:12px;background:#fff;padding:8px">
     <small>Pay after meeting your rider or at drop. Rider checks their UPI app to confirm.</small>`
  ) +
  `<a class="btn btn-primary" style="text-decoration:none" href="${esc(link)}">Pay ₹${b.fare} via UPI</a>` +
  btn("Copy UPI ID", "copyUpi", "btn-light", esc(b.driverUpi));
}

/* ===== Ride details page ===== */
function details(b) {
  const isOpen = OPEN.includes(b.status);
  const canChat = ["Rider assigned", "Ride started"].includes(b.status);
  const unread = canChat ? unreadChatCount() : 0;
  const liveTok = getTripToken(b.id);

  let html = distance(b) ? card(distance(b), liveEta?.road ? "Live road route ETA" : "Estimated distance & arrival") : "";
  html += info(b);
  if (b.passengerName) html += card("Passenger", esc(b.passengerName));
  if (b.status === "Rider assigned") html += card("Pickup OTP: " + (otp || "..."), "Tell this to your rider only after you meet.");
  if (b.driverPhone && isOpen) {
    html += card(esc(b.driverName || "Your rider"), esc((b.vehicleName || "") + " " + (b.vehicleNumber || "")) + "<br>" + esc(b.driverPhone)) +
      `<div class="btn-row">
        <a class="btn btn-primary" style="text-decoration:none" href="tel:${esc(b.driverPhone)}">Call rider</a>
        ${canChat ? `<button class="btn btn-light" data-act="openChat">Chat with rider${unread ? `<span class="rz-badge-dot">${unread}</span>` : ""}</button>` : ""}
      </div>`;
  }
  if (isOpen) {
    html += `<div class="btn-row">
      ${btn(liveTok ? "Share live link again" : "Share live link", "shareLive", "btn-light", b.id)}
      ${liveTok ? btn("Stop sharing", "stopShareLive", "btn-light", b.id) : ""}
    </div>`;
  }
  html += upiPayBox(b);
  if (b.status === "Cancelled" && b.cancelledBy === "rider") {
    html += card("Cancelled by rider", esc(b.cancelReason || "Please book again."));
  }
  if (b.status === "Completed") html += btn("Receipt", "viewReceipt", "btn-light", b.id);
  if (["Searching", "Rider assigned"].includes(label(b))) html += btn("Cancel booking", "cancelLive", "btn-light");
  return html;
}

function scheduledRidesHtml() {
  const upcoming = schedList.filter(s => s.status === "Scheduled");
  if (!upcoming.length) return "";
  return `<div class="section-head"><h3>Scheduled rides (${upcoming.length})</h3></div>` +
    upcoming.map(s => card(
      `${esc(s.vehicle)} · ${esc(fmtWhen(s.scheduledFor))}`,
      `${esc(s.pickup)} → ${esc(s.drop)} · ₹${s.fare} · ${esc(s.payment || "Cash")}` +
        (s.passengerName ? `<br>Passenger: ${esc(s.passengerName)}` : "") +
        btn("Cancel scheduled ride", "cancelSched", "btn-light", s.id)
    )).join("");
}

function draw() {
  const b = active();
  last = list.map(label).join();
  home();
  if (b && b.id !== otpId) {
    otpId = b.id; otp = ""; stopOtp?.();
    stopOtp = onSnapshot(doc(db, "bookingOtp", b.id), (s) => {
      otp = s.data()?.otp || "";
      if (view === "booking") draw();
    }, () => {});
  }
  if (b && ["Rider assigned", "Ride started"].includes(b.status)) {
    attachChatListener(b.id);
  } else if (chatRideId) {
    attachChatListener("");
  }
  if (view === "chat") return;
  if (view === "booking" && list[0]) openPage("Your ride", details(b || list[0]));
  if (view === "rides") {
    openPage("My Rides",
      (b ? btn("View current ride", "currentRide") : "") +
      scheduledRidesHtml() +
      (list.map(r => info(r) + (r.status === "Completed" ? btn("Receipt", "viewReceipt", "btn-light", r.id) : "")).join("")
        || (!schedList.some(s => s.status === "Scheduled") ? empty("🧾", "No rides", "Your bookings will appear here.") : ""))
    );
  }
  if (view === "rating") {
    openPage("My Rating", buildRatingPage());
    return;
  }
  const unrated = list.find(x => x.status === "Completed" && !x.rating);
  if (unrated && (view === "booking" || view === "rides"))
    $("#page-body").insertAdjacentHTML("afterbegin", rateCardHtml(unrated));
}
function show(name) { view = name; draw(); }

/* ===== Schedule Ride for Later (scheduledRides) ===== */
ACTIONS.scheduleOpen = () => {
  if (!state.pickup || !state.drop || !state.route || !state.vehicle) {
    return toast("Choose pickup, destination, and vehicle first");
  }
  const minDt = new Date(Date.now() + 15 * 60000);
  const maxDt = new Date(Date.now() + 7 * 86400000);
  const toLocal = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  const est = Math.max(state.vehicle.min, Math.round(state.vehicle.base + state.vehicle.perKm * state.route.km));
  modal(`<h3>Schedule ${esc(state.vehicle.name)}</h3>
    <p>${esc(state.pickup.name)} → ${esc(state.drop.name)} · Est. ₹${est}</p>
    <form id="rz-sched-form">
      <div class="field"><label>Pickup date &amp; time</label>
        <input id="rz-sched-at" type="datetime-local" min="${toLocal(minDt)}" max="${toLocal(maxDt)}" value="${toLocal(new Date(Date.now() + 60 * 60000))}" required>
      </div>
      <p class="error" id="rz-sched-err"></p>
      <button class="btn btn-primary" type="submit">Confirm schedule</button>
    </form>
    ${btn("Close", "closeModal", "btn-light")}`);
};

window.addEventListener("submit", async (e) => {
  if (e.target.id !== "rz-sched-form") return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const errEl = $("#rz-sched-err");
  const val = $("#rz-sched-at")?.value;
  const dt = new Date(val);
  if (isNaN(dt) || dt.getTime() < Date.now() + 10 * 60000) {
    if (errEl) errEl.textContent = "Pick a time at least 15 minutes from now.";
    return;
  }
  await auth.authStateReady();
  const u = auth.currentUser;
  if (!isRealUser(u)) { closeModal(); return showGoogleLogin(); }
  const me = store.get("profile", {});
  const phone10 = verifiedPhone || cleanPhone(me.phone);
  if (!phone10) { closeModal(); return showPhoneStep(me.name || u.displayName || "", ""); }
  const payMode = document.querySelector('input[name="payment"]:checked')?.value === "upi" ? "UPI" : "Cash";
  const origFare = Math.max(state.vehicle.min, Math.round(state.vehicle.base + state.vehicle.perKm * state.route.km));
  const place = (p) => ({ name: p.name, lat: p.lat, lng: p.lng });
  try {
    const docData = {
      customerId: u.uid,
      status: "Scheduled",
      vehicle: state.vehicle.name,
      pickup: state.pickup.name,
      drop: state.drop.name,
      pickupPoint: place(state.pickup),
      dropPoint: place(state.drop),
      km: Number(state.route.km.toFixed(1)),
      fare: origFare,
      payment: payMode,
      scheduledFor: dt,
      name: me.name || u.displayName || "Customer",
      phone: phone10,
      createdAt: serverTimestamp()
    };
    if (state.passenger?.name) docData.passengerName = state.passenger.name;
    await addDoc(collection(db, "scheduledRides"), docData);
    closeModal();
    toast("Ride scheduled! View it in My Rides.");
  } catch (err) {
    if (errEl) errEl.textContent = "Could not schedule: " + (err.code || err.message);
  }
}, true);

ACTIONS.cancelSched = async (id) => {
  try {
    await updateDoc(doc(db, "scheduledRides", id), { status: "Cancelled" });
    toast("Scheduled ride cancelled");
  } catch (e) {
    toast("Could not cancel: " + e.code);
  }
};

/* ===== Working Referral System ===== */
async function ensureMyReferralCode(u) {
  let code = store.get("refCode", "");
  if (code) {
    const existing = await getDoc(doc(db, "referrals", code)).catch(() => null);
    if (existing?.exists() && existing.data().ownerId === u.uid) return code;
  }
  const qSnap = await getDocs(query(collection(db, "referrals"), where("ownerId", "==", u.uid))).catch(() => null);
  if (qSnap && !qSnap.empty) {
    code = qSnap.docs[0].id;
    store.set("refCode", code);
    return code;
  }
  for (let i = 0; i < 4; i++) {
    const candidate = "RZ" + Math.random().toString(36).slice(2, 7).toUpperCase();
    try {
      await setDoc(doc(db, "referrals", candidate), {
        ownerId: u.uid,
        code: candidate,
        createdAt: serverTimestamp()
      });
      store.set("refCode", candidate);
      return candidate;
    } catch {}
  }
  return code || "";
}

async function showReferPage() {
  const u = auth.currentUser;
  if (!isRealUser(u)) return showGoogleLogin();
  openPage("Refer and Earn", '<div class="loader"></div>');
  try {
    const code = await ensureMyReferralCode(u);
    const usesSnap = await getDocs(query(collection(db, "referralUses"), where("referrerId", "==", u.uid)));
    const joined = usesSnap.size;
    const rewarded = usesSnap.docs.filter(d => d.data().rewardGranted).length;
    const myUse = myRefUse;
    const redeemHtml = myUse
      ? card("Friend's code applied: " + esc(myUse.code),
          myUse.usedOnBooking
            ? "₹" + REF_DISCOUNT + " discount used on your ride."
            : "₹" + REF_DISCOUNT + " off will apply automatically on your next ride!")
      : `<div class="card"><strong>Have a friend's referral code?</strong>
          <p>Get ₹${REF_DISCOUNT} off your next ride.</p>
          <form id="rz-ref-form" style="margin-top:8px">
            <div class="field"><input id="rz-ref-input" maxlength="12" placeholder="e.g. RZ1A2B3" style="text-transform:uppercase"></div>
            <p class="error" id="rz-ref-err"></p>
            <button class="btn btn-primary" type="submit">Apply code</button>
          </form>
        </div>`;

    openPage("Refer and Earn",
      card("Your referral code: " + esc(code || "—"),
        `Share with friends in Vikarabad. They get ₹${REF_DISCOUNT} off their first ride, and you earn a ₹${REF_DISCOUNT} coupon reward after approval!`) +
      btn("Share my code", "invite", "btn-primary") +
      card("Friends joined: " + joined, `Rewards granted: ${rewarded} · Pending: ${Math.max(0, joined - rewarded)}`) +
      redeemHtml
    );
  } catch (e) {
    fail(e);
  }
}

window.addEventListener("submit", async (e) => {
  if (e.target.id !== "rz-ref-form") return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const errEl = $("#rz-ref-err");
  const code = ($("#rz-ref-input")?.value || "").trim().toUpperCase();
  if (code.length < 4) { if (errEl) errEl.textContent = "Enter a valid referral code."; return; }
  const u = auth.currentUser;
  if (!isRealUser(u)) return showGoogleLogin();
  try {
    const snap = await getDoc(doc(db, "referrals", code));
    if (!snap.exists()) { if (errEl) errEl.textContent = "Referral code not found."; return; }
    const ownerId = snap.data().ownerId;
    if (ownerId === u.uid) { if (errEl) errEl.textContent = "You cannot use your own code."; return; }
    await setDoc(doc(db, "referralUses", u.uid), {
      refereeId: u.uid,
      referrerId: ownerId,
      code,
      usedOnBooking: null,
      rewardGranted: false,
      createdAt: serverTimestamp()
    });
    toast(`₹${REF_DISCOUNT} off applied to your next ride!`);
    showReferPage();
  } catch (err) {
    if (errEl) errEl.textContent = err.code === "permission-denied"
      ? "You already applied a referral code."
      : "Could not apply: " + (err.code || err.message);
  }
}, true);

if (typeof FLOW === "object" && FLOW.confirm) {
  const prevConfirm = FLOW.confirm[1];
  FLOW.confirm[1] = () => {
    const bonus = myRefUse && !myRefUse.usedOnBooking && !(state.coupon?.until > Date.now())
      ? `<div class="rz-ref-note">🎁 Referral code ${esc(myRefUse.code)}: ₹${REF_DISCOUNT} off will apply automatically when you book!</div>`
      : "";
    return bonus + prevConfirm();
  };
}

function startListeners(u) {
  stopBookings?.();
  stopBookings = onSnapshot(query(collection(db, "bookings"), where("customerId", "==", u.uid)), (s) => {
    const before = active()?.status;
    list = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => age(a) - age(b));
    list.forEach(r => {
      if (!OPEN.includes(r.status) && getTripToken(r.id)) syncPublicTrip(r, true);
    });
    const now = active()?.status;
    if (now && now !== before && now !== "Searching") view = "booking";
    draw();
  }, (e) => toast("Could not load rides: " + e.code));

  stopMsgs?.();
  stopMsgs = onSnapshot(query(collection(db, "messages"), where("to", "in", ["customers", u.uid])), (s) => {
    msgs = s.docs.map(d => d.data()).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    latest = msgs[0]?.createdAt?.seconds || 0;
    paintDot();
  }, fail);

  stopSettings?.();
  stopSettings = onSnapshot(doc(db, "settings", "app"), (s) => {
    if (s.exists()) applyRemoteFares(s.data());
  }, () => {});

  stopSched?.();
  stopSched = onSnapshot(query(collection(db, "scheduledRides"), where("customerId", "==", u.uid)), (s) => {
    schedList = s.docs.map(d => ({ id: d.id, ...d.data() }))
      .sort((a, b) => {
        const ta = a.scheduledFor?.toMillis?.() || new Date(a.scheduledFor || 0).getTime();
        const tb = b.scheduledFor?.toMillis?.() || new Date(b.scheduledFor || 0).getTime();
        return ta - tb;
      });
    if (view === "rides") draw();
  }, () => {});

  stopMyRef?.();
  stopMyRef = onSnapshot(doc(db, "referralUses", u.uid), (s) => {
    myRefUse = s.exists() ? s.data() : null;
  }, () => {});
}

async function book() {
  if (busy) return;
  await auth.authStateReady();
  const u = auth.currentUser;
  if (!isRealUser(u)) return showGoogleLogin();
  const me = store.get("profile", {});
  const phone10 = verifiedPhone || cleanPhone(me.phone);
  if (!phone10) return showPhoneStep(me.name || u.displayName || "", "");
  busy = true;
  try {
    if (!active()) {
      const place = (p) => ({ name: p.name, lat: p.lat, lng: p.lng });
      const a = place(state.pickup), b = place(state.drop);
      const ref = doc(collection(db, "bookings")), uid = u.uid;
      const payMode = document.querySelector('input[name="payment"]:checked')?.value === "upi" ? "UPI" : "Cash";
      const origFare = Math.max(state.vehicle.min, Math.round(state.vehicle.base + state.vehicle.perKm * state.route.km));
      const validCoupon = state.coupon && state.coupon.until > Date.now() && state.coupon.id ? state.coupon : null;
      const useRefBonus = !validCoupon && myRefUse && !myRefUse.usedOnBooking;
      const discount = validCoupon
        ? Math.min(origFare, Number(validCoupon.off || 0))
        : (useRefBonus ? Math.min(origFare, REF_DISCOUNT) : 0);
      const finalFare = Math.max(0, origFare - discount);
      const riderContactName = state.passenger?.name || me.name || u.displayName || "Customer";
      const riderContactPhone = state.passenger?.phone || phone10;

      const bookingDoc = {
        customerId: uid, driverId: null, status: "Searching",
        vehicle: state.vehicle.name, pickup: a.name, drop: b.name,
        pickupPoint: a, dropPoint: b, km: Number(state.route.km.toFixed(1)),
        fare: finalFare, originalFare: origFare, discount, payment: payMode, createdAt: serverTimestamp()
      };
      if (validCoupon) bookingDoc.couponCode = validCoupon.code;
      if (useRefBonus) bookingDoc.referralCode = myRefUse.code;
      if (state.passenger?.name) bookingDoc.passengerName = state.passenger.name;

      const batch = writeBatch(db);
      batch.set(ref, bookingDoc);
      batch.set(doc(db, "bookingOtp", ref.id), { customerId: uid, otp: String(Math.floor(1000 + Math.random() * 9000)) });
      batch.set(doc(db, "bookingContact", ref.id), {
        customerId: uid,
        name: riderContactName,
        phone: riderContactPhone
      });
      if (validCoupon) {
        batch.set(doc(db, "couponRedemptions", validCoupon.id + "_" + uid), {
          couponId: validCoupon.id,
          code: validCoupon.code,
          customerId: uid,
          bookingId: ref.id,
          usedAt: serverTimestamp()
        });
      }
      if (useRefBonus) {
        batch.update(doc(db, "referralUses", uid), { usedOnBooking: ref.id });
      }
      view = "booking";
      await batch.commit();
      if (validCoupon) { state.coupon = null; update(); }
      if (state.passenger && typeof setPassenger === "function") setPassenger(null);
    }
    show("booking");
  } catch (e) {
    toast("Booking failed: " + (e.code === "permission-denied" ? "Coupon already used or invalid" : e.code));
  }
  busy = false;
}

/* ===== Cancel reasons ===== */
ACTIONS.cancelLive = () => modal("<h3>Why are you cancelling?</h3>" +
  CANCEL_REASONS.map(r => btn(r, "cancelWhy", "btn-light", esc(r))).join("") +
  btn("Go back", "closeModal"));

ACTIONS.cancelWhy = (reason) => {
  closeModal();
  const b = active();
  if (b) updateDoc(doc(db, "bookings", b.id), { status: "Cancelled", cancelReason: reason })
    .catch(e => toast("Could not cancel: " + e.code));
};

ACTIONS.rateRide = (arg) => {
  const [id, n] = arg.split(":");
  updateDoc(doc(db, "bookings", id), { rating: Number(n) })
    .then(() => toast("Thanks for rating!"))
    .catch(e => toast("Could not rate: " + e.code));
};

ACTIONS.currentRide = () => show("booking");
ACTIONS.copyUpi = async (upi) => {
  try { await navigator.clipboard.writeText(upi); toast("UPI ID copied"); }
  catch { toast("UPI ID: " + upi); }
};

const oldFlow = ACTIONS.flow;
ACTIONS.flow = (name) => name === "searching" ? book() : oldFlow(name);

const oldPage = showPage;
showPage = (name) => {
  if (name === "rides") return show("rides");
  if (name === "rating") return show("rating");
  if (name === "places") return showSavedPlaces();
  if (name === "refer") return showReferPage();
  if (name === "logout") return modal(`<h3>Logout</h3><p>Do you want to logout?</p>
    ${btn("Logout", "doLogout", "btn-danger")}${btn("Cancel", "closeModal", "btn-light")}`);
  if (name === "delete") return modal(`<h3>Delete Account?</h3><p>This permanently deletes your RIDEZA profile, login, and saved places from this phone.</p>
    ${btn("Delete my account", "wipe", "btn-danger")}${btn("Keep my account", "closeModal", "btn-light")}`);
  oldPage(name);
};

document.addEventListener("click", (e) => {
  if (e.target.closest("#page-back, [data-screen]")) { view = null; draw(); }
}, true);
setInterval(() => { if (list.map(label).join() !== last) draw(); else home(); }, 5000);

/* ===== Admin connect (customer) ===== */
function saveMe() {
  const u = auth.currentUser, p = store.get("profile", {});
  const phone10 = cleanPhone(p.phone);
  if (isRealUser(u)) {
    verifiedPhone = phone10 || verifiedPhone;
    setDoc(doc(db, "customers", u.uid), {
      name: p.name || u.displayName || "",
      phone: phone10 ? "+91" + phone10 : "",
      email: u.email || ""
    }, { merge: true }).catch(fail);
  }
}

function paintDot() {
  const unread = latest > Number(localStorage.getItem("cSeen") || 0);
  document.querySelectorAll('[data-page="notifications"]').forEach(b => {
    const dot = b.querySelector(".cDot");
    if (unread && !dot) {
      b.style.position = "relative";
      b.insertAdjacentHTML("beforeend", '<span class="cDot" style="position:absolute;top:6px;right:6px;width:11px;height:11px;border-radius:50%;background:#ff2d3d"></span>');
    } else if (!unread && dot) dot.remove();
  });
}

function showNotes() {
  openPage("Notifications", msgs.map(m => card("RIDEZA", esc(m.text))).join("")
    || empty("🔔", "No notifications", "Messages will appear here."));
  localStorage.setItem("cSeen", latest);
  paintDot();
}

/* Single-use coupons: filters out already-used coupon IDs */
async function showRewards() {
  openPage("My Rewards", '<div class="loader"></div>');
  try {
    const u = auth.currentUser;
    if (!isRealUser(u)) return showGoogleLogin();
    const get = (v) => getDocs(query(collection(db, "coupons"), where("customerId", "==", v)));
    const usedSnap = await getDocs(query(collection(db, "couponRedemptions"), where("customerId", "==", u.uid)));
    const usedIds = new Set(usedSnap.docs.map(d => d.data().couponId));
    const docs = [...(await get(u.uid)).docs, ...(await get(null)).docs];
    coupons = docs.map(d => ({ id: d.id, code: d.data().code || d.id, ...d.data() }))
      .filter(c => !usedIds.has(c.id) && (!c.expiresAt || c.expiresAt.toDate() > new Date()));
    openPage("My Rewards", coupons.map((c, i) =>
      card(esc(c.code) + " · ₹" + c.off + " off", (c.expiresAt ? "Until " + c.expiresAt.toDate().toLocaleString("en-IN") : "No time limit") + " · Single use") +
      btn("Use this coupon", "useCoupon", "btn-primary", i)).join("")
      || empty("🏆", "No rewards available", "New coupons will appear here."));
  } catch (e) { fail(e); }
}

ACTIONS.useCoupon = (i) => {
  const c = coupons[i];
  if (!c) return;
  state.coupon = { id: c.id, code: c.code, off: c.off, until: c.expiresAt ? c.expiresAt.toDate().getTime() : Infinity };
  closePage();
  update();
  toast(c.code + " applied (single use)");
};

window.addEventListener("click", (e) => {
  const page = e.target.closest("[data-page]")?.dataset.page;
  if (!["notifications", "rewards", "rating", "places", "refer"].includes(page)) return;
  e.stopImmediatePropagation();
  view = null;
  if (page === "rewards") return showRewards();
  if (page === "rating") return show("rating");
  if (page === "places") return showSavedPlaces();
  if (page === "refer") return showReferPage();
  showNotes();
}, true);

/* ===== Complaints go to admin ===== */
window.addEventListener("submit", async (e) => {
  if (e.target.id === "profile-form") return setTimeout(saveMe, 1500);
  if (e.target.id !== "report-form") return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const text = $("#report-text").value.trim();
  if (text.length < 10) return toast("Write at least 10 characters");
  try {
    await auth.authStateReady();
    if (!isRealUser(auth.currentUser)) return showGoogleLogin();
    await addDoc(collection(db, "supportTickets"), { uid: auth.currentUser.uid, text, createdAt: serverTimestamp() });
    closePage();
    toast("Complaint sent");
  } catch (err) { fail(err); }
}, true);

/* ===== Auth gate (runs on app open) ===== */
getRedirectResult(auth).catch((e) => showGoogleLogin(friendlyAuthError(e)));

onAuthStateChanged(auth, async (u) => {
  clearListeners();
  verifiedPhone = "";

  if (!isRealUser(u)) {
    list = []; msgs = []; latest = 0;
    paintDot();
    draw();
    showGoogleLogin();
    return;
  }

  renderLoginBox(`<h2>Loading...</h2><p>Setting up your account.</p><div class="loader"></div>`);
  const localP = store.get("profile", {});
  const sameUser = localP.uid === u.uid;
  let name = (sameUser ? localP.name : "") || u.displayName || "";
  let phone = sameUser ? cleanPhone(localP.phone) : "";

  try {
    const snap = await getDoc(doc(db, "customers", u.uid));
    if (snap.exists()) {
      const c = snap.data();
      name = c.name || name;
      phone = cleanPhone(c.phone) || phone;
    }
  } catch (e) { /* fall back to local profile if offline */ }

  if (!phone) {
    showPhoneStep(name, "");
    return;
  }

  verifiedPhone = phone;
  store.set("profile", { ...(sameUser ? localP : {}), uid: u.uid, name, phone });
  renderProfile();
  closeLogin();
  saveMe();
  startListeners(u);
});
