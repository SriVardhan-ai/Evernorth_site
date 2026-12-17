// DEMO ONLY. There is no real authentication here; the checks run in the browser.
export const DEMO = {
  email: "ananya.rao@example.com", phone: "9876543210", memberId: "EVN-SL-48213",
  password: "Demo@1234", otp: "123456",
};

const norm = (v) => v.trim().toLowerCase().replace(/\s+/g, "");

export function phoneDigits(v) {
  const s = norm(v).replace(/[-()]/g, "");
  if (/^\+91\d{10}$/.test(s)) return s.slice(3);
  if (/^91\d{10}$/.test(s)) return s.slice(2);
  if (/^\d{10}$/.test(s)) return s;
  return null;
}

/** "email" | "phone" | "member" | null */
export function kindOf(raw) {
  const v = norm(raw);
  if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return "email";
  if (phoneDigits(raw)) return "phone";
  if (/^evn-[a-z]{2}-\d{5}$/.test(v)) return "member";
  return null;
}

export function isDemoAccount(raw) {
  const kind = kindOf(raw);
  if (kind === "email") return norm(raw) === DEMO.email;
  if (kind === "phone") return phoneDigits(raw) === DEMO.phone;
  if (kind === "member") return norm(raw) === DEMO.memberId.toLowerCase();
  return false;
}

export function maskIdentity(raw) {
  const kind = kindOf(raw);
  const v = raw.trim();
  if (kind === "email") { const [u, d] = v.split("@"); return `${u.slice(0, 2)}•••@${d}`; }
  if (kind === "phone") return `••••••${phoneDigits(raw).slice(-4)}`;
  return v;
}
