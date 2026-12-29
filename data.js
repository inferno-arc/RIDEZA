// RIDEZA settings. Edit fares, phone numbers and text here.
const APP = {
  name: "RIDEZA",
  center: [17.3381, 77.9044], // Vikarabad town (approx.)
  zoom: 14,
  supportPhone: "", // add your real support number
  supportEmail: "", // add your real support email
  emergencyNumber: "112" // India emergency number
};

// SAMPLE fares: change to your real rates before launch
const VEHICLES = [
  { id: "bike", name: "Bike", icon: "🏍️", seats: 1, base: 20, perKm: 7, min: 25, note: "Quick solo rides" },
  { id: "auto", name: "Auto", icon: "🛺", seats: 3, base: 30, perKm: 12, min: 40, note: "Everyday travel" },
  { id: "car", name: "Car", icon: "🚕", seats: 4, base: 60, perKm: 18, min: 90, note: "Comfortable for family" }
];

// Locations are looked up on the map when tapped
const FAVOURITES = [
  { label: "Railway Station", query: "Vikarabad Junction railway station", icon: "i-pin" },
  { label: "Bus Stand", query: "Bus Stand, Vikarabad, Telangana", icon: "i-pin" },
  { label: "Ananthagiri", query: "Ananthagiri Hills, Vikarabad", icon: "i-heart" },
  { label: "Collectorate", query: "Collectorate, Vikarabad, Telangana", icon: "i-heart" }
];

const CANCEL_REASONS = [
  "Changed my plan",
  "Wrong pickup or destination",
  "Waiting time is too long",
  "Driver asked me to cancel",
  "Other"
];

// Proposed rules: confirm these before launch
const CANCEL_RULES = [
  "Free cancellation before a rider is assigned.",
  "Free cancellation within 2 minutes after assignment.",
  "A ₹10 fee may apply after 2 minutes.",
  "No fee if the rider is very late or asks you to cancel."
];

const PAGES = {
  help: {
    title: "Help & Support",
    items: [
      ["How do I book a ride?", "Choose pickup, destination and vehicle, then tap Book Ride."],
      ["Why is the fare an estimate?", "The final fare can change with the actual route and waiting time."],
      ["Can I pay online?", "Online payment is coming soon. Cash is the current option."]
    ]
  },
  safety: {
    title: "Safety",
    items: [
      ["Check the vehicle", "Match the registration number and driver name before you board."],
      ["Protect your OTP", "Share it only after you meet your rider."],
      ["Emergency", "Call 112. RIDEZA does not yet alert emergency services automatically."]
    ]
  },
    privacy: {
      title: "Privacy Policy",
      items: [
        ["Effective Date", "29 December 2026 · Applies to the RIDEZA User App operating in Vikarabad, Telangana, India."],
        ["1. Information We Collect", "When you sign in with Google and use RIDEZA, we collect:<br>• Your Google account UID, email address, and display name.<br>• Your name and 10-digit mobile number (shared with your assigned rider only after they accept your ride so they can contact you for pickup).<br>• Pickup and drop-off locations, route distance, vehicle type, estimated fare, ride status, cancellation reason, and rider ratings.<br>• Any support complaints or feedback you choose to submit."],
        ["2. Location Data", "RIDEZA requests your GPS location only when you tap the location button to set pickup. Selected pickup and destination coordinates are used to calculate distance, show routes, and match you with nearby riders. We do not track your background location when you are not actively using the app."],
        ["3. Data Stored on Your Phone", "Saved places (Home/Work), favourites, recent destinations, profile photo, emergency contact, dark mode, and language preference are stored locally on your device using browser storage (localStorage). Clearing site data or using Delete Data in Settings removes these local items."],
        ["4. Third-Party Services", "RIDEZA relies on trusted third-party services to operate:<br>• <b>Google Firebase</b> (Google Sign-In authentication and Cloud Firestore database).<br>• <b>OpenStreetMap &amp; Nominatim</b> (map display, place search, and address lookup).<br>• <b>OSRM</b> (route geometry, distance, and travel-time estimates)."],
        ["5. How We Use Your Data", "We use your information only to create and manage ride bookings, verify pickup with a one-time OTP, connect you with assigned riders, deliver notifications and coupons, resolve complaints, and improve safety and service quality. We do not sell your personal information."],
        ["6. Data Sharing", "During an active booking, your name, mobile number, pickup point, and destination are shared only with the approved RIDEZA rider who accepts your ride. Your ride history and submitted complaints may also be viewed by the RIDEZA admin team for support, verification, and safety."],
        ["7. Data Security", "Access to bookings, pickup OTPs, messages, and coupons is protected by Firebase Authentication and Firestore Security Rules so other customers cannot view your private ride details or OTP."],
        ["8. Your Choices &amp; Deletion", "You can update your name or mobile number in Edit Profile, clear local data from Settings, or request deletion of your account and booking records by contacting RIDEZA support."],
        ["9. Children's Privacy", "RIDEZA is intended for users aged 18 and above, or minors traveling with a parent or guardian's permission."],
        ["10. Policy Updates", "We may update this Privacy Policy as new features (such as online payments) are added. Continued use of the app after updates means you accept the revised policy."],
        ["11. Contact Us", "For privacy questions or data deletion requests, contact RIDEZA Support:<br>• WhatsApp: +91 70932 55198<br>• Telegram: @RidezaSupport<br>• Service area: Vikarabad, Telangana, India"],
        ["Legal Note", "This policy reflects RIDEZA's current features. We recommend a formal review by a qualified lawyer before large-scale commercial launch."]
      ]
    },
    terms: {
      title: "Terms and Conditions",
      items: [
        ["Effective Date", "29 December 2026 · By signing in to or booking a ride on RIDEZA, you agree to these Terms and Conditions."],
        ["1. Service Overview", "RIDEZA is a local ride-booking platform connecting passengers in Vikarabad, Telangana with independent Bike, Auto, and Car rider partners. RIDEZA coordinates bookings and does not own the vehicles or employ riders directly."],
        ["2. Account &amp; Eligibility", "You must sign in using a valid Google account and provide an accurate name and active 10-digit Indian mobile number. You are responsible for all activity carried out through your account and for providing truthful pickup/drop details."],
        ["3. Booking &amp; Pickup OTP", "Once an approved rider accepts your booking, you will receive a 4-digit Pickup OTP. Share this OTP only after you physically meet the rider and confirm the rider's name and vehicle registration number. If no rider accepts within 10 minutes, the request expires automatically."],
        ["4. Fares &amp; Payments", "Displayed fares are estimates based on distance, vehicle category, and any valid coupon applied. Final fare may vary if the actual route, distance, or waiting time changes. Currently, payments are made in <b>Cash</b> directly to the rider upon completing the trip. Online payments will be introduced later."],
        ["5. Coupons &amp; Rewards", "Promotional coupons are valid only until the stated expiry time, apply only as displayed, cannot be exchanged for cash, and may be modified or withdrawn by RIDEZA at any time if misused."],
        ["6. Cancellation Rules", "You may cancel before pickup with a valid reason:<br>• Free cancellation before a rider is assigned.<br>• Free cancellation within 2 minutes after assignment.<br>• A ₹10 fee may apply after 2 minutes (when enabled).<br>• No fee if the rider is significantly delayed or asks you to cancel.<br>Repeated fake bookings or abuse may lead to account suspension."],
        ["7. Rider &amp; Passenger Conduct", "Customers and riders must treat each other with respect. Harassment, abuse, smoking/intoxication, carrying illegal or dangerous items, exceeding vehicle seating limits, or damaging a rider's vehicle is strictly prohibited."],
        ["8. Safety &amp; Emergencies", "Always verify the rider details and vehicle number before boarding. Wearing a helmet is mandatory on Bike rides under Indian motor vehicle rules. In an emergency, call <b>112</b> immediately — RIDEZA does not automatically alert police or emergency services."],
        ["9. Service Availability", "RIDEZA depends on internet connectivity, GPS accuracy, third-party map services (OpenStreetMap/OSRM), and rider availability. We do not guarantee uninterrupted service or immediate rider availability at all times."],
        ["10. Liability", "RIDEZA acts as a booking facilitator. To the extent permitted by Indian law, RIDEZA is not liable for indirect losses, delays, traffic conditions, or personal items left behind in vehicles. Please contact support promptly if you lose an item or face an issue."],
        ["11. Account Suspension", "RIDEZA reserves the right to restrict or suspend any account involved in fraudulent bookings, misuse of coupons, fake complaints, abusive behaviour, or violations of these terms."],
        ["12. Governing Law", "These terms are governed by the laws of India, subject to the courts having jurisdiction in Vikarabad / Telangana."],
        ["13. Contact &amp; Complaints", "You can submit complaints inside the app (Help &amp; Support → Report a problem) or reach us at:<br>• WhatsApp: +91 70932 55198<br>• Telegram: @RidezaSupport"],
        ["Legal Note", "This document is a working agreement matched to current app features. We recommend having it reviewed by a lawyer before large-scale commercial operations."]
      ]
    }
};

const COMING_SOON = {
  rating: ["⭐", "My Rating", "Your rating will appear after real rides."],
  refer: ["🎁", "Refer and Earn", "Referral rewards are coming soon."],
  rewards: ["🏆", "My Rewards", "Rewards are coming soon."],
  notifications: ["🔔", "Notifications", "You have no notifications yet."],
  payments: ["💵", "Payment Methods", "Cash is available. Online payment is coming soon."]
};