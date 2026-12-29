import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  query,
  where,
  doc,
  getDoc,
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
let list = [], view = null, last = "", shown = "", otp = "", otpId = "";
let stopBookings = null, stopOtp = null, stopMsgs = null, busy = false;
let msgs = [], latest = 0, coupons = [], verifiedPhone = "";

/* Make secondary buttons clearly visible in dark mode + star button row */
document.head.insertAdjacentHTML("beforeend", `<style>
body.dark .btn-light{background:#26283d;color:#f2f2f8}
.rate-row{display:flex;gap:6px;margin-top:10px}
.rate-row .btn{margin-top:0;padding:12px 0;font-size:14px;flex:1}
.btn-row{display:flex;gap:8px;margin-top:8px}
.btn-row .btn{margin-top:0}
</style>`);

const age = (b) => Date.now() - (b.createdAt?.toMillis() ?? Date.now());
const label = (b) => b.status === "Searching" && age(b) >= 600000 ? "Not accepted" : b.status;
const active = () => list.find(b => OPEN.includes(label(b)));
const info = (b) => card(label(b), esc(b.pickup) + " → " + esc(b.drop) + " · ₹" + b.fare + " · " + esc(b.payment || "Cash") + (b.rating ? " · ★ " + b.rating : ""));
const fmtWhen = (t) => t?.toDate ? t.toDate().toLocaleString("en-IN") : "";
const fail = (e) => toast("Error: " + (e.code || e.message));
const cleanPhone = (v) => {
  const d = String(v ?? "").replace(/\D/g, "").slice(-10);
  return /^[6-9]\d{9}$/.test(d) ? d : "";
};
const isRealUser = (u) => !!(u && !u.isAnonymous);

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

function closeLogin() {
  $("#login")?.remove();
}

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
      catch (err) {
        if (errEl) errEl.textContent = friendlyAuthError(err);
      }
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
    await setDoc(doc(db, "customers", u.uid), {
      name,
      phone: "+91" + phone,
      email: u.email || ""
    }, { merge: true });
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

ACTIONS.doLogout = async () => {
  closeModal();
  stopBookings?.(); stopBookings = null;
  stopOtp?.(); stopOtp = null; otpId = ""; otp = "";
  stopMsgs?.(); stopMsgs = null;
  verifiedPhone = "";
  await signOut(auth).catch(fail);
  toast("Logged out");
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
  const favs = store.get("favs", []).filter((_, idx) => idx !== Number(i));
  store.set("favs", favs);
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

/* ===== Rating helper (real Firestore bookings) ===== */
function rateCardHtml(b) {
  return card(
    "Rate your rider" + (b.driverName ? " · " + esc(b.driverName) : ""),
    esc(b.pickup) + " → " + esc(b.drop) + " · ₹" + b.fare +
    `<div class="rate-row">${[1, 2, 3, 4, 5].map(n => btn(n + " ★", "rateRide", "btn-light", b.id + ":" + n)).join("")}</div>`
  );
}

function buildRatingPage() {
  const unrated = list.filter(x => x.status === "Completed" && !x.rating);
  const rated = list.filter(x => Number(x.rating) >= 1 && Number(x.rating) <= 5);
  const avg = rated.length ? (rated.reduce((s, b) => s + Number(b.rating), 0) / rated.length).toFixed(1) : "";

  let html = "";
  if (unrated.length) {
    html += `<div class="section-head"><h3>Pending ratings (${unrated.length})</h3></div>` +
      unrated.map(rateCardHtml).join("");
  }
  if (rated.length) {
    html += card("Average rating you gave", `★ ${avg} from ${rated.length} completed ride${rated.length === 1 ? "" : "s"}`) +
      `<div class="section-head"><h3>Rated rides</h3></div>` +
      rated.map(b => card(
        "★".repeat(Number(b.rating)) + "☆".repeat(5 - Number(b.rating)) + ` (${b.rating}/5)` +
          (b.driverName ? " · " + esc(b.driverName) : ""),
        esc(b.pickup) + " → " + esc(b.drop) + " · ₹" + b.fare + (b.completedAt ? "<br>" + fmtWhen(b.completedAt) : "")
      )).join("");
  } else if (!unrated.length) {
    html += empty("⭐", "No ratings yet", "Complete a ride to rate your rider.");
  }
  return html;
}

/* ===== Live ride card on the home page ===== */
const live = document.createElement("div");
document.querySelector("#screen-ride .sheet h2").before(live);

function distance(b) {
  if (!b.riderLoc || !["Rider assigned", "Ride started"].includes(b.status)) return "";
  const to = b.status === "Ride started" ? b.dropPoint : b.pickupPoint;
  const r = Math.PI / 180;
  const h = Math.sin((to.lat - b.riderLoc.lat) * r / 2) ** 2 +
    Math.cos(b.riderLoc.lat * r) * Math.cos(to.lat * r) * Math.sin((to.lng - b.riderLoc.lng) * r / 2) ** 2;
  const km = (12742 * Math.asin(Math.sqrt(h))).toFixed(1);
  return b.status === "Ride started" ? km + " km to drop" : "Rider is " + km + " km away";
}

function home() {
  const b = active() || (list[0] && label(list[0]) === "Not accepted" && age(list[0]) < 900000 ? list[0] : null);
  let html = "";
  if (b) {
    const title = {
      "Searching": "Searching for a rider...",
      "Rider assigned": "Rider accepted your ride",
      "Ride started": "Ride in progress",
      "Not accepted": "No rider accepted"
    }[label(b)];
    const who = b.driverName && label(b) !== "Not accepted"
      ? esc(b.driverName) + " · " + esc(b.vehicleNumber || b.vehicle) + "<br>" : "";
    html = card(title, who + (distance(b) || esc(b.drop))) +
      (label(b) === "Not accepted" ? "" : btn("View ride", "currentRide"));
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
  let html = distance(b) ? card(distance(b), "Straight-line distance") : "";
  html += info(b);
  if (b.status === "Rider assigned") html += card("Pickup OTP: " + (otp || "..."), "Tell this to your rider only after you meet.");
  if (b.driverPhone && OPEN.includes(b.status))
    html += card(esc(b.driverName || "Your rider"), esc((b.vehicleName || "") + " " + (b.vehicleNumber || "")) + "<br>" + esc(b.driverPhone)) +
      `<a class="btn btn-primary" href="tel:${esc(b.driverPhone)}">Call rider</a>`;
  html += upiPayBox(b);
  if (["Searching", "Rider assigned"].includes(label(b))) html += btn("Cancel booking", "cancelLive", "btn-light");
  return html;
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
  if (view === "booking" && list[0]) openPage("Your ride", details(b || list[0]));
  if (view === "rides")
    openPage("My Rides", (b ? btn("View current ride", "currentRide") : "") +
      (list.map(info).join("") || empty("🧾", "No rides", "Your bookings will appear here.")));
  if (view === "rating") {
    openPage("My Rating", buildRatingPage());
    return;
  }
  const unrated = list.find(x => x.status === "Completed" && !x.rating);
  if (unrated && (view === "booking" || view === "rides"))
    $("#page-body").insertAdjacentHTML("afterbegin", rateCardHtml(unrated));
}
function show(name) { view = name; draw(); }

function startListeners(u) {
  stopBookings?.();
  stopBookings = onSnapshot(query(collection(db, "bookings"), where("customerId", "==", u.uid)), (s) => {
    const before = active()?.status;
    list = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => age(a) - age(b));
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
      const batch = writeBatch(db);
      batch.set(ref, {
        customerId: uid, driverId: null, status: "Searching",
        vehicle: state.vehicle.name, pickup: a.name, drop: b.name,
        pickupPoint: a, dropPoint: b, km: Number(state.route.km.toFixed(1)),
        fare: fare(state.vehicle), payment: payMode, createdAt: serverTimestamp()
      });
      batch.set(doc(db, "bookingOtp", ref.id), { customerId: uid, otp: String(Math.floor(1000 + Math.random() * 9000)) });
      batch.set(doc(db, "bookingContact", ref.id), {
        customerId: uid,
        name: me.name || u.displayName || "Customer",
        phone: phone10
      });
      view = "booking";
      await batch.commit();
    }
    show("booking");
  } catch (e) { toast("Booking failed: " + e.code); }
  busy = false;
}

/* ===== Cancel reasons and ratings ===== */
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
  try {
    await navigator.clipboard.writeText(upi);
    toast("UPI ID copied");
  } catch {
    toast("UPI ID: " + upi);
  }
};

const oldFlow = ACTIONS.flow;
ACTIONS.flow = (name) => name === "searching" ? book() : oldFlow(name);

const oldPage = showPage;
showPage = (name) => {
  if (name === "rides") return show("rides");
  if (name === "rating") return show("rating");
  if (name === "places") return showSavedPlaces();
  if (name === "logout") return modal(`<h3>Logout</h3><p>Do you want to logout?</p>
    ${btn("Logout", "doLogout", "btn-danger")}${btn("Cancel", "closeModal", "btn-light")}`);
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

async function showRewards() {
  openPage("My Rewards", '<div class="loader"></div>');
  try {
    const u = auth.currentUser;
    if (!isRealUser(u)) return showGoogleLogin();
    const get = (v) => getDocs(query(collection(db, "coupons"), where("customerId", "==", v)));
    const docs = [...(await get(u.uid)).docs, ...(await get(null)).docs];
    coupons = docs.map(d => ({ code: d.id, ...d.data() }))
      .filter(c => !c.expiresAt || c.expiresAt.toDate() > new Date());
    openPage("My Rewards", coupons.map((c, i) =>
      card(esc(c.code) + " · ₹" + c.off + " off", c.expiresAt ? "Until " + c.expiresAt.toDate().toLocaleString() : "No time limit") +
      btn("Use this coupon", "useCoupon", "btn-primary", i)).join("")
      || empty("🏆", "No rewards yet", "Your coupons will appear here."));
  } catch (e) { fail(e); }
}

ACTIONS.useCoupon = (i) => {
  const c = coupons[i];
  state.coupon = { off: c.off, until: c.expiresAt ? c.expiresAt.toDate().getTime() : Infinity };
  closePage();
  update();
  toast(c.code + " applied");
};

window.addEventListener("click", (e) => {
  const page = e.target.closest("[data-page]")?.dataset.page;
  if (page !== "notifications" && page !== "rewards" && page !== "rating" && page !== "places") return;
  e.stopImmediatePropagation();
  view = null;
  if (page === "rewards") return showRewards();
  if (page === "rating") return show("rating");
  if (page === "places") return showSavedPlaces();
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
  stopBookings?.(); stopBookings = null;
  stopOtp?.(); stopOtp = null; otpId = ""; otp = "";
  stopMsgs?.(); stopMsgs = null;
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
