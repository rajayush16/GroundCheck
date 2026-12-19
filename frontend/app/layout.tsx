import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "GroundCheck | Answer verification",
  description: "Check individual AI answer claims against a policy reference.",
};

// Apply an explicit preference before paint. CSS follows the system otherwise.
const themeScript = `
  try {
    const theme = localStorage.getItem("groundcheck-theme");
    if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
  } catch {}
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body>{children}</body>
    </html>
  );
}
