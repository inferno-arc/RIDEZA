import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import {
  getAuth,
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut
} from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import {
  getFirestore,
  collection,
  query,
  where,
  doc,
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
let msgs = [], latest = 0, coupons = [];
let otpResult = null, captcha = null, otpPhone = "", resendTimer = null, resendLeft = 0;

const age = (b) => Date.now() - (b.createdAt?.toMillis() ?? Date.now());
const label = (b) => b.status === "Searching" && age(b) >= 600000 ? "Not accepted" : b.status;
const active = () => list.find(b => OPEN.includes(label(b)));
const info = (b) => card(label(b), esc(b.pickup) + " → " + esc(b.drop) + " · ₹" + b.fare);
const fail = (e) => toast("Error: " + (e.code || e.message));

/* ===== Real Firebase Phone OTP Login ===== */
function friendlyAuthError(e) {
  const map = {
    "auth/invalid-phone-number": "Enter a valid 10-digit mobile number.",
    "auth/invalid-verification-code": "Wrong OTP. Please try again.",
    "auth/code-expired": "OTP expired. Tap Resend OTP.",
    "auth/too-many-requests": "Too many attempts. Wait a while and try again.",
    "auth/quota-exceeded": "SMS limit reached. Try again later.",
    "auth/unauthorized-domain": "This domain is not authorized in Firebase Console.",
    "auth/captcha-check-failed": "Verification failed. Please try again."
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
  box.innerHTML = `<span class="brand-mark">R</span>${html}<div id="rz-captcha"></div>`;
}

function closeRealLogin() {
  clearInterval(resendTimer);
  captcha?.clear?.();
  captcha = null;
  $("#login")?.remove();
}

function showRealLogin(err = "") {
  clearInterval(resendTimer);
  renderLoginBox(`<h2>Welcome to RIDEZA</h2><p>Enter your mobile number to continue.</p>
    <form id="rz-login-form" novalidate>
      <div class="field"><label>Mobile number</label>
      <input id="l-phone" type="tel" inputmode="numeric" maxlength="10" value="${esc(otpPhone)}" placeholder="10-digit mobile number">
      <p class="error" id="l-error">${esc(err)}</p></div>
      <button class="btn btn-primary" id="rz-send-btn">Get OTP</button>
    </form>`);
}

function showRealOtp(err = "") {
  renderLoginBox(`<h2>Enter OTP</h2><p>Sent to +91 ${esc(otpPhone)}</p>
    <form id="rz-otp-form" novalidate>
      <div class="field"><label>6-digit OTP</label>
      <input id="l-otp" type="tel" inputmode="numeric" maxlength="6" placeholder="••••••">
      <p class="error" id="o-error">${esc(err)}</p></div>
      <button class="btn btn-primary" id="rz-verify-btn">Verify</button>
    </form>
    <button class="btn btn-light" id="rz-resend-btn" data-act="rzResendOtp" ${resendLeft > 0 ? "disabled" : ""}>${resendLeft > 0 ? `Resend in ${resendLeft}s` : "Resend OTP"}</button>
    ${btn("Change number", "rzChangePhone", "btn-light")}`);
}

function startResendCooldown() {
  clearInterval(resendTimer);
  resendLeft = 30;
  resendTimer = setInterval(() => {
    resendLeft--;
    const b = $("#rz-resend-btn");
    if (!b) return clearInterval(resendTimer);
    if (resendLeft > 0) {
      b.disabled = true;
      b.textContent = `Resend in ${resendLeft}s`;
    } else {
      b.disabled = false;
      b.textContent = "Resend OTP";
      clearInterval(resendTimer);
    }
  }, 1000);
}

async function sendRealOtp(phone) {
  if (!/^[6-9]\d{9}$/.test(phone)) {
    const err = $("#l-error");
    if (err) err.textContent = "Enter a valid 10-digit mobile number.";
    return;
  }
  otpPhone = phone;
  const sendBtn = $("#rz-send-btn") || $("#rz-resend-btn");
  if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = "Sending OTP..."; }
  const errEl = $("#l-error") || $("#o-error");
  if (errEl) errEl.textContent = "";
  try {
    captcha?.clear?.();
    const wrap = $("#rz-captcha");
    wrap.innerHTML = "<div></div>";
    captcha = new RecaptchaVerifier(auth, wrap.firstChild, { size: "invisible" });
    otpResult = await signInWithPhoneNumber(auth, "+91" + phone, captcha);
    startResendCooldown();
    showRealOtp();
    toast("OTP sent");
  } catch (e) {
    const msg = friendlyAuthError(e);
    if (errEl) errEl.textContent = msg;
    if (sendBtn) { sendBtn.disabled = false; sendBtn.textContent = sendBtn.id === "rz-send-btn" ? "Get OTP" : "Resend OTP"; }
  }
}

window.addEventListener("submit", async (e) => {
  if (e.target.id === "rz-login-form") {
    e.preventDefault();
    e.stopImmediatePropagation();
    await sendRealOtp($("#l-phone").value.trim());
  }
  if (e.target.id === "rz-otp-form") {
    e.preventDefault();
    e.stopImmediatePropagation();
    const code = $("#l-otp").value.trim();
    const errEl = $("#o-error");
    if (!/^\d{6}$/.test(code)) return errEl.textContent = "Enter the 6-digit OTP.";
    const vBtn = $("#rz-verify-btn");
    vBtn.disabled = true;
    vBtn.textContent = "Verifying...";
    errEl.textContent = "";
    try {
      await otpResult.confirm(code);
      toast("Login successful");
    } catch (err) {
      errEl.textContent = friendlyAuthError(err);
      vBtn.disabled = false;
      vBtn.textContent = "Verify";
    }
  }
}, true);

ACTIONS.rzResendOtp = () => sendRealOtp(otpPhone);
ACTIONS.rzChangePhone = () => showRealLogin();
ACTIONS.doLogout = async () => {
  closeModal();
  stopBookings?.(); stopBookings = null;
  stopOtp?.(); stopOtp = null; otpId = ""; otp = "";
  stopMsgs?.(); stopMsgs = null;
  await signOut(auth).catch(fail);
  toast("Logged out");
};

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

/* ===== Ride details page ===== */
function details(b) {
  let html = distance(b) ? card(distance(b), "Straight-line distance") : "";
  html += info(b);
  if (b.status === "Rider assigned") html += card("Pickup OTP: " + (otp || "..."), "Tell this to your rider only after you meet.");
  if (b.driverPhone && OPEN.includes(b.status))
    html += card(esc(b.driverName || "Your rider"), esc((b.vehicleName || "") + " " + (b.vehicleNumber || "")) + "<br>" + esc(b.driverPhone)) +
      `<a class="btn btn-primary" href="tel:${esc(b.driverPhone)}">Call rider</a>`;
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
  const unrated = list.find(x => x.status === "Completed" && !x.rating);
  if (unrated && (view === "booking" || view === "rides"))
    $("#page-body").insertAdjacentHTML("afterbegin", card("Rate your rider",
      [1, 2, 3, 4, 5].map(n => btn(n + " ★", "rateRide", "btn-light", unrated.id + ":" + n)).join("")));
}
function show(name) { view = name; draw(); }

function startBookings(u) {
  stopBookings?.();
  const mine = query(collection(db, "bookings"), where("customerId", "==", u.uid));
  stopBookings = onSnapshot(mine, (s) => {
    const before = active()?.status;
    list = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => age(a) - age(b));
    const now = active()?.status;
    if (now && now !== before && now !== "Searching") view = "booking";
    draw();
  }, (e) => toast("Could not load rides: " + e.code));
}

async function book() {
  if (busy) return;
  await auth.authStateReady();
  if (!auth.currentUser?.phoneNumber) return showRealLogin();
  busy = true;
  try {
    if (!active()) {
      const place = (p) => ({ name: p.name, lat: p.lat, lng: p.lng });
      const a = place(state.pickup), b = place(state.drop);
      const ref = doc(collection(db, "bookings")), uid = auth.currentUser.uid;
      const me = store.get("profile", {});
      const batch = writeBatch(db);
      batch.set(ref, {
        customerId: uid, driverId: null, status: "Searching",
        vehicle: state.vehicle.name, pickup: a.name, drop: b.name,
        pickupPoint: a, dropPoint: b, km: Number(state.route.km.toFixed(1)),
        fare: fare(state.vehicle), payment: "Cash", createdAt: serverTimestamp()
      });
      batch.set(doc(db, "bookingOtp", ref.id), { customerId: uid, otp: String(Math.floor(1000 + Math.random() * 9000)) });
      batch.set(doc(db, "bookingContact", ref.id), {
        customerId: uid,
        name: me.name || "Customer",
        phone: auth.currentUser.phoneNumber.slice(-10)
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
    .then(() => toast("Thanks for rating"))
    .catch(e => toast("Could not rate: " + e.code));
};

ACTIONS.currentRide = () => show("booking");
const oldFlow = ACTIONS.flow;
ACTIONS.flow = (name) => name === "searching" ? book() : oldFlow(name);

const oldPage = showPage;
showPage = (name) => {
  if (name === "rides") return show("rides");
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
  if (u?.phoneNumber) {
    setDoc(doc(db, "customers", u.uid), { name: p.name || "", phone: u.phoneNumber }, { merge: true }).catch(fail);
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
    if (!u) return showRealLogin();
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
  if (page !== "notifications" && page !== "rewards") return;
  e.stopImmediatePropagation();
  view = null;
  page === "rewards" ? showRewards() : showNotes();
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
    if (!auth.currentUser) return showRealLogin();
    await addDoc(collection(db, "supportTickets"), { uid: auth.currentUser.uid, text, createdAt: serverTimestamp() });
    closePage();
    toast("Complaint sent");
  } catch (err) { fail(err); }
}, true);

/* ===== Auth gate (runs on app open) ===== */
onAuthStateChanged(auth, (u) => {
  stopBookings?.(); stopBookings = null;
  stopOtp?.(); stopOtp = null; otpId = ""; otp = "";
  stopMsgs?.(); stopMsgs = null;
  if (!u || !u.phoneNumber) {
    list = []; msgs = []; latest = 0;
    paintDot();
    draw();
    showRealLogin();
    return;
  }
  closeRealLogin();
  const p = store.get("profile", {});
  const phone10 = u.phoneNumber.slice(-10);
  if (p.phone !== phone10) {
    store.set("profile", { ...p, phone: phone10 });
    renderProfile();
  }
  saveMe();
  startBookings(u);
  stopMsgs = onSnapshot(query(collection(db, "messages"), where("to", "in", ["customers", u.uid])), (s) => {
    msgs = s.docs.map(d => d.data()).sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
    latest = msgs[0]?.createdAt?.seconds || 0;
    paintDot();
  }, fail);
});