"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useRole, type Role } from "./role";

const NAV = [
  ["/", "Overview"], ["/review", "Review queue"], ["/procurement", "Procurement"],
  ["/rules", "Rules"], ["/runs", "Runs"], ["/upload", "Upload data"],
];

export function Header() {
  const path = usePathname();
  const { role, setRole } = useRole();
  return (
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 pt-5">
      <Link href="/" className="text-3xl font-extrabold tracking-tight">Freshroots<span className="text-[#E8A27C]">.</span></Link>
      <nav className="order-3 flex w-full gap-1 overflow-x-auto rounded-full bg-white p-1 shadow-[0_8px_30px_rgba(31,31,31,0.06)] md:order-none md:w-auto">
        {NAV.map(([href, label]) => {
          const on = href === "/" ? path === "/" : path.startsWith(href);
          return (
            <Link key={href} href={href} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold transition ${on ? "bg-[#1F1F1F] text-white" : "hover:bg-[#F7F4EF]"}`}>
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="flex rounded-full bg-white p-1 shadow-[0_8px_30px_rgba(31,31,31,0.06)]" aria-label="Role">
        {(["Raghav", "Procurement"] as Role[]).map((r) => (
          <button key={r} onClick={() => setRole(r)} className={`rounded-full px-3 py-2 text-xs font-semibold transition ${role === r ? "bg-[#D6EAF8]" : "text-neutral-500"}`}>
            {r}
          </button>
        ))}
      </div>
    </header>
  );
}
