import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAssistant } from "./hooks/useAssistant.js";
import { useAuthState } from "./auth.js";

const Ctx = createContext(null);
export const useSite = () => useContext(Ctx);

export function SiteProvider({ children }) {
  const auth = useAuthState();
  const assistant = useAssistant(auth.getAccessToken);
  const [open, setOpen] = useState(false);
  const [queued, setQueued] = useState(null);
  const [inlineChat, setInlineChat] = useState(false);

  // Never leave a member's assistant session running after they sign out.
  const wasIn = useRef(false);
  useEffect(() => {
    if (wasIn.current && !auth.signedIn) assistant.disconnect();
    wasIn.current = auth.signedIn;
  }, [auth.signedIn]);

  // Open the assistant and ask something. If no call is running yet, hold the question
  // until the visitor picks chat or voice.
  const ask = useCallback(
    (question) => {
      setOpen(true);
      if (assistant.status === "connected") assistant.sendMessage(question);
      else setQueued(question);
    },
    [assistant.status, assistant.sendMessage]
  );

  const value = useMemo(
    () => ({ assistant, open, setOpen, ask, queued, setQueued, inlineChat, setInlineChat, auth }),
    [assistant, open, ask, queued, inlineChat, auth]
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
