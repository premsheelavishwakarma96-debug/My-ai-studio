import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "My AI Studio — AI Video Generator",
  description: "Create cinematic AI videos with Kling, PixVerse, Veo & Wan.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-zinc-950 text-zinc-100 antialiased">
        {children}
      </body>
    </html>
  );
}
