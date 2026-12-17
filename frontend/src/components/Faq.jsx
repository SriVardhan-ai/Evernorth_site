import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";

const ITEMS = [
  ["Is this the real Evernorth website?", "No. It's a student project built for the CBIT and Evernorth training programme. Plan names, prices and policy data are sample data."],
  ["How do I check my policy?", "Sign in and ask the assistant to show your policy."],
  ["Where can I compare plans?", "Open Plans to compare sample coverage and premiums."],
  ["What happens if my claim is rejected?", "Open Claims in the member portal to review the details."],
  ["Does it give medical advice?", "No. It answers questions about plans, policies and claims only. For anything medical, speak to your doctor."],
];

export default function Faq() {
  const [open, setOpen] = useState(0);
  return (
    <section className="section tinted" id="faq">
      <div className="wrap faq">
        <h2>Questions people ask</h2>
        <ul>
          {ITEMS.map(([q, a], i) => {
            const on = open === i;
            return (
              <li key={q} className={on ? "faq-item on" : "faq-item"}>
                <h3>
                  <button aria-expanded={on} onClick={() => setOpen(on ? -1 : i)}>
                    {q}
                    <motion.span animate={{ rotate: on ? 45 : 0 }} transition={{ duration: 0.2 }}><Plus size={20} /></motion.span>
                  </button>
                </h3>
                <AnimatePresence initial={false}>
                  {on && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.25 }} className="faq-a"
                    >
                      <p>{a}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
