export const inr = (n) => "₹" + n.toLocaleString("en-IN");

export const PLANS = [
  {
    id: "essential", name: "Essential 3L", cover: 300000, premium: 8499,
    audience: ["individual"], maternity: null, opd: null,
    blurb: "Simple, affordable cover for one person.",
    features: ["Cashless at network hospitals", "Day-care procedures covered", "Ambulance up to ₹1,500 per event"],
  },
  {
    id: "select", name: "Select 5L", cover: 500000, premium: 14999,
    audience: ["individual", "family"], maternity: null, opd: null,
    blurb: "A balanced plan with a yearly check-up.",
    features: ["1 full body check-up a year", "No-claim bonus up to 50%", "10% off Evernorth Home Delivery"],
  },
  {
    id: "premium", name: "Premium 10L", cover: 1000000, premium: 24999,
    audience: ["family"], maternity: 50000, opd: 10000,
    blurb: "Higher cover with maternity and OPD benefits.",
    features: ["Maternity cover of ₹50,000", "OPD benefit of ₹10,000 a year", "Priority claims desk"],
  },
  {
    id: "elite", name: "Elite 25L", cover: 2500000, premium: 42999,
    audience: ["family"], maternity: 100000, opd: 25000,
    blurb: "Top cover, including treatment abroad.",
    features: ["Cover abroad and air ambulance", "Maternity ₹1,00,000, OPD ₹25,000", "Dedicated relationship manager"],
  },
  {
    id: "senior", name: "Senior Care 10L", cover: 1000000, premium: 31999,
    audience: ["senior"], maternity: null, opd: null,
    blurb: "Designed for ages 60 to 80.",
    features: ["For ages 60 to 80", "Home nursing, doctor-at-home visits", "Cardiac and bone density screening"],
  },
];

export const MAX_COVER = Math.max(...PLANS.map((p) => p.cover));
export const planById = (id) => PLANS.find((p) => p.id === id);

export const SUGGESTIONS = ["Show my latest lab report", "Check my policy", "Show my claims"];
