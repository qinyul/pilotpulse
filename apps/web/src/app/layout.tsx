import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'PilotPulse — On-Demand Talent & Pilot Request Hub',
  description: 'Full-stack TypeScript + Python monorepo boilerplate for PilotPulse',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
