import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import { Literata, Geist_Mono } from "next/font/google";
import { ConvexClientProvider } from "@/components/ConvexClientProvider";
import "./globals.css";

const literata = Literata({
  subsets: ["latin"],
  style: ["normal", "italic"],
  axes: ["opsz"],
  variable: "--font-literata",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata: Metadata = {
  title: {
    default: "Be-ing — Read the hard books",
    template: "%s · Be-ing",
  },
  description:
    "A reading room for difficult books. Every technical term glossed in context — read philosophy from the public domain library, or bring your own books.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${literata.variable} ${geistMono.variable}`}>
      <body className="bg-paper font-serif text-ink antialiased">
        <ClerkProvider
          appearance={{
            variables: {
              colorPrimary: "#20222B",
              colorBackground: "#FFFDF7",
              colorText: "#20222B",
              colorTextSecondary: "#5D6070",
              colorDanger: "#A03123",
              colorSuccess: "#586E54",
              borderRadius: "0.25rem",
              fontFamily: "var(--font-literata), Georgia, serif",
            },
          }}
        >
          <ConvexClientProvider>{children}</ConvexClientProvider>
        </ClerkProvider>
      </body>
    </html>
  );
}
