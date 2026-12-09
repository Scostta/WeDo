import type { Metadata, Viewport } from "next";
import { Montserrat } from "next/font/google";
import { WedoLoader } from "@/components/WedoLoader";
import "./globals.css";

const montserrat = Montserrat({
  variable: "--font-montserrat",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: { default: "WeDo", template: "%s · WeDo" },
  description: "Reparte las tareas de casa, la familia o un viaje.",
  applicationName: "WeDo",
  appleWebApp: { capable: true, title: "WeDo", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/favicon-32.png", sizes: "32x32", type: "image/png" },
    ],
    apple: "/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#7435DC",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="es" className={montserrat.variable}>
      <body>
        {/* First in the HTML: seen before any JS, hidden once the first screen is ready. */}
        <WedoLoader />
        {children}
      </body>
    </html>
  );
}
