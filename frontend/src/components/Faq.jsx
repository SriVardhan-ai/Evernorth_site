import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus } from "lucide-react";

const ITEMS = [
  ["Is this the real Evernorth website?", "No. It's a student project built for the CBIT and Evernorth training programme. Plan names, prices and policy data are sample data."],
  ["How do I check my policy?", "Open the assistant and say \"Check my policy\" along with your registered phone number. In this demo, the numbers 9876543210, 9123456789 and 8765432109 have sample policies."],
  ["Can the assistant compare plans for me?", "Yes. Ask it to compare any two plans, or describe your family and what you need, and it will recommend one from the plan documents."],
  ["What happens if my claim is rejected?", "Tell the assistant. It can raise a support ticket and hand your case to a person."],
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
