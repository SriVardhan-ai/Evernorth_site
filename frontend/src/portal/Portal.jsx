import Verification from "./Verification.jsx";
import { ShieldCheck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ChevronDown, FlaskConical, LayoutDashboard, LogOut, MessageSquare, Receipt, UserRound } from "lucide-react";
import { useSite } from "../context.jsx";
import ThemeToggle from "../components/ThemeToggle.jsx";
import { usePortal } from "./PortalData.jsx";
import Overview from "./Overview.jsx";
import Labs from "./Labs.jsx";
import Claims from "./Claims.jsx";
import Profile from "./Profile.jsx";
import ChatTab from "./ChatTab.jsx";

const TABS = [
  ["overview", "Overview", LayoutDashboard, Overview],
  ["labs", "Lab reports", FlaskConical, Labs],
  ["claims", "Claims", Receipt, Claims],
  ["profile", "Health profile", UserRound, Profile],
  ["chat", "Chat", MessageSquare, ChatTab],
  ["verification", "Verification", ShieldCheck, Verification],
];
function UserMenu() {
  const { auth } = useSite();
  const { patient: PATIENT } = usePortal();
  const initials = PATIENT.name.split(" ").map((s) => s[0]).join("");
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className="umenu" ref={ref}>
      <button className="who" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="avatar" aria-hidden="true">{initials}</span><span className="who-name">{PATIENT.name}</span><ChevronDown size={16} />
      </button>
      {open && (
        <div className="umenu-pop" role="menu">
          <p><b>{PATIENT.name}</b></p>
          <p className="muted">{auth.user?.email}</p>
          <p className="muted">Member {PATIENT.memberId}</p>
          <button role="menuitem" onClick={auth.signOut}><LogOut size={16} /> Sign out</button>
        </div>
      )}
    </div>
  );
}

export default function Portal({ tab }) {
  const { patient: PATIENT } = usePortal();
  const initials = PATIENT.name.split(" ").map((s) => s[0]).join("");
  const current = TABS.find((t) => t[0] === tab) || TABS[0];
  const Page = current[3];

  useEffect(() => { window.scrollTo(0, 0); }, [tab]);

  return (
    <div className="portal">
      <header className="ptop">
        <div className="pwrap">
          <a className="logo" href="#portal" aria-label="Member portal home">
            <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="#0C7B80" /><path d="M20 8 L28 28 L20 23 L12 28 Z" fill="#fff" /></svg>
            Evernorth
          </a>
          <span className="portal-tag">Member portal</span>
          <div className="ptop-right">
            <a className="back" href="#top"><ArrowLeft size={16} /> Back to site</a>
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
      </header>
      <p className="demo-banner">Synthetic data for demonstration. Nothing on these screens is a real person's record.</p>

      <div className="pwrap pshell">
        <nav className="pnav" aria-label="Portal sections">
          {TABS.map(([id, label, Icon]) => (
            <a key={id} href={id === "overview" ? "#portal" : `#portal-${id}`} className={id === current[0] ? "on" : ""} aria-current={id === current[0] ? "page" : undefined}>
              <Icon size={19} /> {label}
            </a>
          ))}
        </nav>
        <main className="pmain"><Page /></main>
      </div>
    </div>
  );
}
