import { useEffect } from "react";
import { SiteProvider, useSite } from "./context.jsx";
import { useRoute } from "./hooks/useRoute.js";
import Navbar from "./components/Navbar.jsx";
import Hero from "./components/Hero.jsx";
import Services from "./components/Services.jsx";
import Plans from "./components/Plans.jsx";
import PlanFinder from "./components/PlanFinder.jsx";
import Faq from "./components/Faq.jsx";
import Footer from "./components/Footer.jsx";
import AssistantPanel from "./components/AssistantPanel.jsx";
import Portal from "./portal/Portal.jsx";
import Login from "./login/Login.jsx";
import LinkMember from "./login/LinkMember.jsx";
import { PortalContext } from "./portal/PortalData.jsx";
import { Loader2 } from "lucide-react";

function HomePage() {
  useEffect(() => { if (["", "#top"].includes(window.location.hash)) window.scrollTo(0, 0); }, []);
  return (
    <>
      <div className="util"><div className="wrap">Student demo built for the CBIT and Evernorth training programme</div></div>
      <Navbar />
      <main>
        <Hero />
        <Services />
        <Plans />
        <PlanFinder />
        <Faq />
      </main>
      <Footer />
    </>
  );
}

function Splash({ text = "Loading…" }) {
  return <div className="login"><p className="splash" role="status"><Loader2 size={28} className="spin" /> {text}</p></div>;
}

function Shell() {
  const route = useRoute();
  const { auth } = useSite();
  const wants = route.view === "portal" || route.view === "login";

  useEffect(() => {
    if (route.view === "login" && auth.signedIn && !auth.holdLogin) window.location.hash = "#portal";
  }, [route.view, auth.signedIn, auth.holdLogin]);

  let page, plain = false;
  const p = auth.portal;
  if (wants && auth.config.unavailable) return <main role="alert">Unable to connect to the member portal. <button onClick={() => location.reload()}>Retry</button></main>;
  if (auth.recovery || (wants && auth.ready && (!auth.signedIn || auth.holdLogin))) { page = <Login />; plain = true; }
  else if (wants && !auth.ready) { page = <Splash />; plain = true; }
  else if (wants && (p.status === "idle" || p.status === "loading")) { page = <Splash text="Loading your records…" />; plain = true; }
  else if (wants && p.status === "error") {
    page = <div className="login"><div className="login-wrap"><div className="lcard"><h1>We couldn't load your records</h1>
      <p className="lsub">{p.error}</p><div className="lactions spread"><button className="lbtn secondary" onClick={() => auth.signOut()}>Sign out</button>
      <button className="lbtn primary" onClick={auth.reload}>Try again</button></div></div></div></div>;
    plain = true;
  } else if (wants && p.data && !p.data.patient) { page = <LinkMember />; plain = true; }
  else if (wants) page = <PortalContext.Provider value={p.data}><Portal tab={route.tab || "overview"} /></PortalContext.Provider>;
  else page = <HomePage />;

  return (
    <>
      {page}
      <AssistantPanel hideFab={plain} />
    </>
  );
}

export default function App() {
  return (
    <SiteProvider>
      <Shell />
    </SiteProvider>
  );
}
