import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GroundCheck | Answer verification",
  description: "Check individual AI answer claims against a policy reference.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
