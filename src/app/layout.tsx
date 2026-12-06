import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Borgen Tax · Local File",
  description: "Transfer pricing Local File documentatie",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="nl" className="h-full antialiased">
      <body className="min-h-full flex flex-col font-sans">{children}</body>
    </html>
  );
}
