import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "GIO Shield · Know what you'll really get before you buy a Solana token",
  description: "Pre-trade due diligence for Solana tokens: mint/freeze authority, holder concentration, liquidity, pool history, buy/sell flow and the Transaction Reality Check (what you'd actually receive, and what you'd get back if you sold right away). CoinGecko onchain data + read-only Solana checks.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0b0f14" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="top"><div className="wrap">
          <Link href="/" className="brand">GIO <span>Shield</span></Link>
          <nav>
            <Link href="/">Check a token</Link>
            <Link href="/samples">Samples</Link>
            <Link href="/reports">Reports</Link>
            <Link href="/method">Method</Link>
          </nav>
        </div></header>
        <main><div className="wrap">{children}</div></main>
        <footer><div className="wrap">
          Market and onchain data: <a href="https://www.coingecko.com/en/api" target="_blank" rel="noreferrer">CoinGecko API</a> (GeckoTerminal onchain endpoints). Mint and wallet reads: Solana mainnet RPC (read-only). Optional route cross-check: Jupiter quote API.
          {" "}GIO Shield reports risk signals found or not found in public data at the stated time. It never says a token is safe, never signs or sends transactions, and is not financial advice.
          {" "}· <a href="https://github.com/profit44/gio-shield" target="_blank" rel="noreferrer">Source</a> · <a href="https://github.com/profit44/gio-shield/tree/data" target="_blank" rel="noreferrer">Data branch</a>
        </div></footer>
      </body>
    </html>
  );
}
