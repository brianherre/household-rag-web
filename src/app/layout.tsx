// The page shell only: no auth or API code here (client components handle both).
import type { Metadata } from "next";
import { Geist } from "next/font/google";

import "./globals.css";
import { Providers } from "./providers";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Household manuals",
  description: "Ask questions about your household's appliance manuals.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="h-full bg-white text-zinc-900">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
