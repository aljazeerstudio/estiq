"use client";

import { createContext, useContext } from "react";
import { can } from "@/lib/permissions";
import { hasFeature } from "@/lib/plans";

const SessionContext = createContext(null);

export function SessionProvider({ value, children }) {
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** The signed-in user, workspace, permissions and subscription (see lib/auth.js publicContext). */
export function useSession() {
  const s = useContext(SessionContext);
  return {
    ...s,
    can: (module, level = "view") => can(s?.permissions, module, level),
    hasFeature: (key) => hasFeature(s?.org?.plan, key),
    currency: s?.org?.currency ?? "INR",
  };
}
