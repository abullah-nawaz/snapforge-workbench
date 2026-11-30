import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SnapForge Workbench",
  description:
    "Zero-signup image conversion, compression, and Image-to-PDF with 1-hour auto-delete.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
