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
      ["Draft", "Have this reviewed by a lawyer before launch."],
      ["What this version stores", "Profile, favourites and recent places stay on this phone."],
      ["Location", "Requested only when you use the location button."],
      ["Map services", "Searches and map points are sent to OpenStreetMap and OSRM."]
    ]
  },
  terms: {
    title: "Terms and Conditions",
    items: [
      ["Draft", "Have this reviewed by a lawyer before launch."],
      ["Service", "Booking is not live yet in this version."],
      ["Fares", "Displayed fares are estimates."],
      ["Conduct", "Riders and customers must treat each other with respect."]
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