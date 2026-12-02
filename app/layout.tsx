import type { Metadata, Viewport } from "next";
import { SYSTEM_DARK_QUERY, THEME_STORAGE_KEY } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: "NavIndia - AI Navigation System",
  description: "High-precision highway route planning across India with real road networks and ML travel time predictions",
};

export const viewport: Viewport = {
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
};

const initializeTheme = `(() => {
  let preference;
  try { preference = window.localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)}); } catch {}
  const dark = preference === "dark" || (preference !== "light" && window.matchMedia(${JSON.stringify(SYSTEM_DARK_QUERY)}).matches);
  document.documentElement.classList.toggle("dark", dark);
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full w-full overflow-hidden no-scrollbar" suppressHydrationWarning>
      <head>
        <script id="navindia-theme" dangerouslySetInnerHTML={{ __html: initializeTheme }} />
      </head>
      <body className="h-full w-full overflow-hidden no-scrollbar antialiased selection:bg-blue-500 selection:text-white" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
