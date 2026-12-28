import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js";
import { getAuth, signInAnonymously } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { getFirestore, collection, query, where, doc, writeBatch, updateDoc, onSnapshot, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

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
let list = [], view = null, last = "", shown = "", otp = "", otpId = "", stopOtp, listening = false, busy = false;

const age = (b) => Date.now() - (b.createdAt?.toMillis() ?? Date.now());
const label = (b) => b.status === "Searching" && age(b) >= 600000 ? "Not accepted" : b.status;
const active = () => list.find(b => OPEN.includes(label(b)));
const info = (b) => card(label(b), esc(b.pickup) + " → " + esc(b.drop) + " · ₹" + b.fare);

/* Live ride card on the home page */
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
    const title = { "Searching": "Searching for a rider...", "Rider assigned": "Rider accepted your ride",
      "Ride started": "Ride in progress", "Not accepted": "No rider accepted" }[label(b)];
    const who = b.driverName && label(b) !== "Not accepted"
      ? esc(b.driverName) + " · " + esc(b.vehicleNumber || b.vehicle) + "<br>" : "";
    html = card(title, who + (distance(b) || esc(b.drop))) +
      (label(b) === "Not accepted" ? "" : btn("View ride", "currentRide"));
  }
  if (html !== shown) live.innerHTML = shown = html;
}

/* Ride details page */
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
    stopOtp = onSnapshot(doc(db, "bookingOtp", b.id), (s) => { otp = s.data()?.otp || ""; if (view === "booking") draw(); }, () => {});
  }
  if (view === "booking" && list[0]) openPage("Your ride", details(b || list[0]));
  if (view === "rides")
    openPage("My Rides", (b ? btn("View current ride", "currentRide") : "") +
      (list.map(info).join("") || empty("🧾", "No rides", "Your bookings will appear here.")));
}
function show(name) { view = name; draw(); }

async function start() {
  await auth.authStateReady();
  if (!auth.currentUser) await signInAnonymously(auth);
  if (listening) return;
  listening = true;
  const mine = query(collection(db, "bookings"), where("customerId", "==", auth.currentUser.uid));
  onSnapshot(mine, (s) => {
    const before = active()?.status;
    list = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => age(a) - age(b));
    const now = active()?.status;
    if (now && now !== before && now !== "Searching") view = "booking";
    draw();
  }, (e) => toast("Could not load rides: " + e.code));
}

async function book() {
  if (busy) return;
  busy = true;
  try {
    await start();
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
      batch.set(doc(db, "bookingContact", ref.id), { customerId: uid, name: me.name || "Customer", phone: me.phone || "" });
      view = "booking";
      await batch.commit();
    }
    show("booking");
  } catch (e) { toast("Booking failed: " + e.code); }
  busy = false;
}

ACTIONS.cancelLive = () => {
  const b = active();
  if (b) updateDoc(doc(db, "bookings", b.id), { status: "Cancelled" })
    .catch(e => toast("Could not cancel: " + e.code));
};
ACTIONS.currentRide = () => show("booking");
const oldFlow = ACTIONS.flow;
ACTIONS.flow = (name) => name === "searching" ? book() : oldFlow(name);
const oldPage = showPage;
showPage = (name) => name === "rides" ? show("rides") : oldPage(name);
document.addEventListener("click", (e) => {
  if (e.target.closest("#page-back, [data-screen]")) { view = null; draw(); }
}, true);
setInterval(() => { if (list.map(label).join() !== last) draw(); else home(); }, 5000);
draw();
start().catch(e => toast("Login failed: " + e.code));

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

const drawBeforeRating = draw;
draw = () => {
  drawBeforeRating();
  const b = list.find(x => x.status === "Completed" && !x.rating);
  if (b && (view === "booking" || view === "rides"))
    $("#page-body").insertAdjacentHTML("afterbegin", card("Rate your rider",
      [1, 2, 3, 4, 5].map(n => btn(n + " ★", "rateRide", "btn-light", b.id + ":" + n)).join("")));
};
draw(); 

/* ===== Phone OTP verification ===== */
import { RecaptchaVerifier, linkWithPhoneNumber, PhoneAuthProvider, signInWithCredential }
  from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";

let otpResult, captcha;
const bookNow = book;
book = async () => {
  await auth.authStateReady();
  const phone = auth.currentUser?.phoneNumber;
  if (phone) {
    store.set("profile", { ...store.get("profile", {}), phone: phone.slice(-10) });
    return bookNow();
  }
  modal(`<h3>Verify your number</h3>
    <div class="field"><input id="v-phone" type="tel" maxlength="10" placeholder="10-digit mobile number"></div>
    ${btn("Send OTP", "sendOtp")}${btn("Close", "closeModal", "btn-light")}`);
};

ACTIONS.sendOtp = async () => {
  const n = $("#v-phone").value.trim();
  if (!/^[6-9]\d{9}$/.test(n)) return toast("Enter a valid number");
  try {
    await start();
    captcha?.clear();
    $("#rz-captcha")?.remove();
    document.body.insertAdjacentHTML("beforeend", '<div id="rz-captcha"></div>');
    captcha = new RecaptchaVerifier(auth, "rz-captcha", { size: "invisible" });
    otpResult = await linkWithPhoneNumber(auth.currentUser, "+91" + n, captcha);
    modal(`<h3>Enter OTP</h3>
      <div class="field"><input id="v-code" type="tel" maxlength="6"></div>
      ${btn("Verify", "checkOtp")}${btn("Close", "closeModal", "btn-light")}`);
  } catch (e) { toast("OTP not sent: " + e.code); }
};

ACTIONS.checkOtp = async () => {
  try {
    await otpResult.confirm($("#v-code").value.trim());
    await auth.currentUser.getIdToken(true);
    closeModal();
    toast("Number verified. Tap Book again.");
    closePage();
  } catch (e) {
    const old = PhoneAuthProvider.credentialFromError(e);
    if (!old) return toast("Wrong OTP or error: " + e.code);
    await signInWithCredential(auth, old);
    location.reload();
  }
};

/* ===== Admin connect (customer) ===== */
import { onAuthStateChanged as cUser } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js";
import { setDoc as cSet, addDoc as cAdd, getDocs as cList } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";

let msgs = [], latest = 0, stopMsgs;
const fail = (e) => toast("Error: " + e.code);

function saveMe() {
  const u = auth.currentUser, p = store.get("profile", {});
  if (u) cSet(doc(db, "customers", u.uid), { name: p.name || "", phone: u.phoneNumber || p.phone || "" }).catch(fail);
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

cUser(auth, (u) => {
  stopMsgs?.();
  if (!u) return;
  saveMe();
  stopMsgs = onSnapshot(query(collection(db, "messages"), where("to", "in", ["customers", u.uid])), (s) => {
    msgs = s.docs.map(d => d.data()).sort((a, b) => b.createdAt?.seconds - a.createdAt?.seconds);
    latest = msgs[0]?.createdAt?.seconds || 0;
    paintDot();
  }, fail);
});

function showNotes() {
  openPage("Notifications", msgs.map(m => card("RIDEZA", esc(m.text))).join("")
    || empty("🔔", "No notifications", "Messages will appear here."));
  localStorage.setItem("cSeen", latest);
  paintDot();
}

let coupons = [];
async function showRewards() {
  openPage("My Rewards", '<div class="loader"></div>');
  try {
    const get = (v) => cList(query(collection(db, "coupons"), where("customerId", "==", v)));
    const docs = [...(await get(auth.currentUser.uid)).docs, ...(await get(null)).docs];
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

/* Complaints go to admin */
window.addEventListener("submit", async (e) => {
  if (e.target.id === "profile-form") return setTimeout(saveMe, 1500);
  if (e.target.id !== "report-form") return;
  e.preventDefault();
  e.stopImmediatePropagation();
  const text = $("#report-text").value.trim();
  if (text.length < 10) return toast("Write at least 10 characters");
  try {
    await start();
    await cAdd(collection(db, "supportTickets"), { uid: auth.currentUser.uid, text, createdAt: serverTimestamp() });
    closePage();
    toast("Complaint sent");
  } catch (err) { fail(err); }
}, true);

/* ===== Notification dot (customer) ===== */
import { onSnapshot as cLive } from "https://www.gstatic.com/firebasejs/13.5.1/firebase-firestore.js";
let cLatest = 0;
const cIsBell = b => [...b.attributes].some(a => /notif|bell/i.test(a.value));
function cPaint() {
  const unread = cLatest > Number(localStorage.getItem("cSeen") || 0);
  document.querySelectorAll("button,a,[role=button]").forEach(b => {
    if (!cIsBell(b)) return;
    const dot = b.querySelector(".cDot");
    if (unread && !dot) {
      if (getComputedStyle(b).position === "static") b.style.position = "relative";
      const s = document.createElement("span");
      s.className = "cDot";
      s.style.cssText = "position:absolute;top:4px;right:4px;width:11px;height:11px;border-radius:50%;background:#ff2d3d";
      b.appendChild(s);
    } else if (!unread && dot) dot.remove();
  });
}
cUser(cAuth(), u => {
  if (!u) return;
  cLive(cQuery(cCol(cDb(), "messages"), cWhere("to", "in", ["customers", u.uid])), s => {
    cLatest = Math.max(0, ...s.docs.map(d => d.data().createdAt?.seconds || 0));
    cPaint();
  });
});
window.addEventListener("click", e => {
  const b = e.target.closest("button,a,[role=button]");
  if ((b && cIsBell(b)) || /^notifications$/i.test(e.target.textContent.trim())) {
    localStorage.setItem("cSeen", cLatest);
    cPaint();
  }
}, true);
new MutationObserver(cPaint).observe(document.body, { childList: true, subtree: true });