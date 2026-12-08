"use client";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

export type Role = "Raghav" | "Procurement";
const Ctx = createContext<{ role: Role; setRole: (r: Role) => void }>({ role: "Raghav", setRole: () => {} });

export function RoleProvider({ children }: { children: ReactNode }) {
  const [role, setRoleState] = useState<Role>("Raghav");
  useEffect(() => {
    try {
      const v = localStorage.getItem("role");
      if (v === "Raghav" || v === "Procurement") setRoleState(v);
    } catch {}
  }, []);
  const setRole = (r: Role) => {
    setRoleState(r);
    try { localStorage.setItem("role", r); } catch {}
  };
  return <Ctx.Provider value={{ role, setRole }}>{children}</Ctx.Provider>;
}
export const useRole = () => useContext(Ctx);
