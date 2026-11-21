import { useEffect, useState } from "react";
import { Menu, X } from "lucide-react";
import ThemeToggle from "./ThemeToggle.jsx";
import { useSite } from "../context.jsx";

const LINKS = [["Services", "#services"], ["Health plans", "#plans"], ["Find my plan", "#finder"], ["Questions", "#faq"], ["Member login", "#login"]];

export default function Navbar() {
  const { setOpen } = useSite();
  const [menu, setMenu] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  return (
    <header className={`nav ${scrolled ? "scrolled" : ""}`}>
      <div className="wrap nav-row">
        <a className="logo" href="#top" aria-label="Evernorth Health Services home">
          <svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="#0C7B80" /><path d="M20 8 L28 28 L20 23 L12 28 Z" fill="#fff" /></svg>
          Evernorth
        </a>
        <nav className={`links ${menu ? "open" : ""}`} aria-label="Main">
          {LINKS.map(([t, h]) => (
            <a key={h} href={h} onClick={() => setMenu(false)}>{t}</a>
          ))}
        </nav>
        <div className="nav-actions">
          <ThemeToggle />
          <button className="btn btn-signal nav-cta" onClick={() => setOpen(true)}>Talk to us</button>
          <button className="icon-btn menu-btn" onClick={() => setMenu(!menu)} aria-label="Menu" aria-expanded={menu}>
            {menu ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}
