import "./globals.css";
import type { ReactNode } from "react";
import { Header } from "@/components/header";
import { RoleProvider } from "@/components/role";

export const metadata = { title: "Freshroots Demand Planner" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;800&display=swap" />
      </head>
      <body className="font-sans antialiased">
        <RoleProvider>
          <Header />
          <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
        </RoleProvider>
      </body>
    </html>
  );
}
