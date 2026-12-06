import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "FrictionLens — UX & A/B Experimentation Studio",
  description:
    "Discover where website visitors get stuck and generate actionable A/B test ideas.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <meta name="color-scheme" content="dark" />
      </head>
      <body>
        <a href="#main-content" className="skip-link">
          Skip to main content
        </a>
        {children}
      </body>
    </html>
  );
}
