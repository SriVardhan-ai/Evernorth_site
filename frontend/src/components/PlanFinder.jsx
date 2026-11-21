import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Baby, Globe2, HeartPulse, Home, IndianRupee, Landmark, Stethoscope, User, Users } from "lucide-react";
import { inr, planById } from "../data/plans.js";
import { useSite } from "../context.jsx";

const WHO = [
  { id: "me", label: "Just me", Icon: User },
  { id: "couple", label: "Me and my partner", Icon: Users },
  { id: "family", label: "My family, with children", Icon: Home },
  { id: "parents", label: "My parents (60 or older)", Icon: Landmark },
];
const WANT = [
  { id: "cheapest", label: "The lowest premium", Icon: IndianRupee },
  { id: "checkups", label: "Regular check-ups", Icon: Stethoscope },
  { id: "maternity", label: "Maternity cover", Icon: Baby },
  { id: "biggest", label: "The highest cover", Icon: HeartPulse },
  { id: "abroad", label: "Treatment abroad", Icon: Globe2 },
];

function recommend(who, want) {
  if (who === "parents") return { id: "senior", lead: "It's the plan designed for ages 60 to 80." };
  if (want === "abroad") return { id: "elite", lead: "It's the only plan here that covers treatment abroad." };
  if (want === "maternity")
    return { id: "premium", lead: "It adds maternity cover and an OPD benefit.", alt: "Elite 25L doubles the maternity amount to ₹1,00,000." };
  if (want === "cheapest")
    return who === "me"
      ? { id: "essential", lead: "It has the lowest premium of any plan." }
      : { id: "select", lead: "It keeps the premium moderate while giving a bigger sum insured to share.", alt: "Essential 3L is cheaper but offers a smaller sum insured." };
  if (want === "checkups") return { id: "select", lead: "It includes a full body check-up every year." };
  if (want === "biggest")
    return who === "me"
      ? { id: "premium", lead: "It gives you ₹10,00,000 of cover with extra benefits.", alt: "Elite 25L goes up to ₹25,00,000." }
      : { id: "elite", lead: "It has the highest sum insured, at ₹25,00,000." };
  return { id: "select", lead: "It's a balanced choice." };
}

const slide = { initial: { opacity: 0, x: 40 }, animate: { opacity: 1, x: 0 }, exit: { opacity: 0, x: -40 }, transition: { duration: 0.2 } };

export default function PlanFinder() {
  const { ask } = useSite();
  const [who, setWho] = useState(null);
  const [want, setWant] = useState(null);
  const step = !who ? 0 : !want ? 1 : 2;
  const result = who && want ? recommend(who, want) : null;
  const plan = result ? planById(result.id) : null;
  const back = () => (want ? setWant(null) : setWho(null));
  const reset = () => { setWho(null); setWant(null); };

  return (
    <section className="section" id="finder">
      <div className="wrap finder">
        <div className="finder-intro">
          <h2>Not sure which plan fits?</h2>
          <p className="sub">Two quick questions. You'll get a suggestion you can take straight to the assistant.</p>
          <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={2} aria-valuenow={step} aria-label="Progress">
            <motion.span animate={{ width: `${(step / 2) * 100}%` }} transition={{ duration: 0.3 }} />
          </div>
          <p className="progress-text">{step < 2 ? `Question ${step + 1} of 2` : "Your suggestion"}</p>
        </div>

        <div className="finder-card">
          <AnimatePresence mode="wait">
            {step === 0 && (
              <motion.div key="q1" {...slide}>
                <h3>Who needs cover?</h3>
                <div className="opts">
                  {WHO.map(({ id, label, Icon }) => (
                    <button key={id} className="opt" onClick={() => setWho(id)}><Icon size={22} />{label}</button>
                  ))}
                </div>
              </motion.div>
            )}
            {step === 1 && (
              <motion.div key="q2" {...slide}>
                <h3>What matters most?</h3>
                <div className="opts">
                  {WANT.map(({ id, label, Icon }) => (
                    <button key={id} className="opt" onClick={() => setWant(id)}><Icon size={22} />{label}</button>
                  ))}
                </div>
                <button className="link-btn back" onClick={back}><ArrowLeft size={14} /> Back</button>
              </motion.div>
            )}
            {step === 2 && plan && (
              <motion.div key="res" {...slide}>
                <p className="res-kicker">We'd look at</p>
                <h3 className="res-name">{plan.name}</h3>
                <p className="res-nums"><b>{inr(plan.cover)}</b> cover · <b>{inr(plan.premium)}</b> per year</p>
                <p>{result.lead}</p>
                <ul className="ticks">{plan.features.map((f) => <li key={f}>{f}</li>)}</ul>
                {result.alt && <p className="alt">{result.alt}</p>}
                <div className="res-actions">
                  <button className="btn btn-signal" onClick={() => ask(`I'm looking for cover for ${WHO.find((w) => w.id === who).label.toLowerCase()}, and ${WANT.find((w) => w.id === want).label.toLowerCase()} matters most. Is ${plan.name} a good fit?`)}>
                    Ask the assistant about it
                  </button>
                  <button className="link-btn" onClick={reset}>Start over</button>
                </div>
                <p className="fine">This is a simple demo suggestion, not insurance advice.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
