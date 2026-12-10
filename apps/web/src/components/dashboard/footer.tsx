import Link from "next/link";

export function Footer() {
  return (
    <footer className="flex min-h-10 flex-wrap items-center justify-center gap-x-4 gap-y-1 border-t border-border bg-card px-4 py-2 text-xs text-muted-foreground sm:h-10 sm:flex-nowrap sm:py-0">
      <span className="whitespace-nowrap">&copy; {new Date().getFullYear()} Kxai bot</span>
      <span className="text-border">·</span>
      <Link href="/terms" className="whitespace-nowrap hover:text-foreground transition-colors">Terms</Link>
      <Link href="/privacy" className="whitespace-nowrap hover:text-foreground transition-colors">Privacy</Link>
      <Link href="/cookies" className="whitespace-nowrap hover:text-foreground transition-colors">Cookies</Link>
      <Link href="/acceptable-use" className="whitespace-nowrap hover:text-foreground transition-colors">Acceptable Use</Link>
      <Link href="/dmca" className="whitespace-nowrap hover:text-foreground transition-colors">DMCA</Link>
    </footer>
  );
}
