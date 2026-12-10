import Link from "next/link";

export function Footer() {
  return (
    <footer className="flex h-10 flex-nowrap items-center justify-center gap-x-1.5 border-t border-border bg-card px-2 text-[11px] text-muted-foreground sm:gap-x-4 sm:px-4 sm:text-xs">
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
