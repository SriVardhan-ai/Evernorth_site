import { useEffect, useState } from "react";

function parse() {
  const hash = window.location.hash;
  const m = hash.match(/^#portal(?:-(\w+))?$/);
  if (m) return { view: "portal", tab: m[1] || "overview" };
  if (hash === "#login") return { view: "login", tab: null };
  return { view: "home", tab: null };
}

/** Tiny hash router with plain names: #login, #portal, #portal-labs. Anything else is the home page. */
export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () =>
      setRoute((prev) => {
        const next = parse();
        return next.view === prev.view && next.tab === prev.tab ? prev : next;
      });
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
