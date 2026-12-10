import type { Metadata } from "next";
import "./globals.css";
import { TracingInit } from "@/components/tracing-init";

// We DELIBERATELY do NOT use next/font/google here. next/font fetches font
// files from fonts.googleapis.com at build time, which breaks offline/firewalled
// installs (corporate proxies, region-blocked deploys, transient network
// flakes during docker build — observed on Hetzner during R3 cycle-A). The
// inline style below prefers Inter when present locally and falls back to the
// platform sans stack, so the app renders correctly with or without Inter.

// Opt entire app out of static generation. Pages use runtime env, per-user
// auth, and search params — static prerender fails without them at build time.
// Pair with app/global-error.tsx so Next stops synthesising the Pages-Router
// `<Html>` fallback that breaks pure App-Router apps under force-dynamic.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Kxai bot | Dream it. Do it. Done.",
  description:
    "Tell AI what you want to do and Kxai bot gets it done. From idea to deployed app in minutes.",
  keywords: ["AI", "app builder", "code generation", "full-stack", "no-code"],
  icons: {
    icon: [
      { url: "/icon", type: "image/png", sizes: "32x32" },
      { url: "/favicon.ico", sizes: "any" },
    ],
  },
};


export const viewport = { width: "device-width", initialScale: 1 };
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Google Analytics 4 (gtag.js). The measurement ID comes from
  // NEXT_PUBLIC_GA_MEASUREMENT_ID when set; otherwise it falls back to the
  // Kxai Bot property so the tag works out of the box. If both are empty,
  // nothing is rendered.
  const gaMeasurementId =
    process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID || "G-YS67NC38CS";
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var b=localStorage.getItem("doable_brand_theme");if(b)document.documentElement.setAttribute("data-brand",b);var t=localStorage.getItem("doable_theme")||"system";var resolved=t==="system"?(window.matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):t;var cl=document.documentElement.classList;cl.remove("dark","light");cl.add(resolved);document.documentElement.style.colorScheme=resolved;}catch(e){document.documentElement.classList.add("dark");}})()`,
          }}
        />
        {gaMeasurementId ? (
          <>
            <script
              async
              src={`https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`}
            />
            <script
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer = window.dataLayer || [];function gtag(){dataLayer.push(arguments);}gtag('js', new Date());gtag('config', '${gaMeasurementId}');`,
              }}
            />
          </>
        ) : null}
      </head>
      <body
        className="font-sans antialiased"
        style={{ fontFamily: 'Inter, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' }}
      >
        <TracingInit />
        {children}
      </body>
    </html>
  );
}
