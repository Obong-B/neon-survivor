import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NEON SURVIVOR",
  description: "Vampire Survivors style roguelike",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
