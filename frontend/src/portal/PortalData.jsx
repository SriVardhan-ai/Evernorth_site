import { createContext, useContext } from "react";

export const PortalContext = createContext(null);
/** The signed-in member's records: { patient, risk, vitals, nextSteps, labs, claims, profile }. */
export const usePortal = () => useContext(PortalContext);
