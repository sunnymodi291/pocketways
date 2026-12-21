import Link from "next/link";
import { Logo } from "@/components/header";
import { LEGAL } from "@/lib/legal-config";
import { addonLink } from "@/lib/links";

type Item = { href: string; label: string; external?: boolean };

const GROUPS: { title: string; links: Item[] }[] = [
  { title: "Explore", links: [
    { href: "/guides", label: "Guides" },
    { href: "/long-weekends", label: "Long weekends" },
    { href: "/multi-city", label: "Multi-city" },
    { href: "/mcp", label: "MCP for AI apps" },
  ] },
  { title: "Help", links: [
    { href: "/help", label: "Help and FAQ" },
    { href: "/about", label: "About" },
    // a mail link when an address is set, otherwise the contact section of the privacy policy
    LEGAL.email ? { href: `mailto:${LEGAL.email}`, label: "Contact", external: false } : { href: "/privacy#contact", label: "Contact" },
  ] },
  { title: "Legal", links: [
    { href: "/privacy", label: "Privacy" },
    { href: "/terms", label: "Terms" },
    { href: "/disclosure", label: "Affiliate disclosure" },
  ] },
];

const cls = "transition-colors duration-200 hover:text-primary";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line py-8 text-[13px] text-muted-foreground print:hidden">
      <div className="mx-auto grid max-w-[960px] gap-8 px-4 lg:grid-cols-[1fr_auto] lg:gap-16">
        <div>
          <Link href="/" aria-label="Pocketways home" className="inline-flex items-center gap-3">
            <Logo className="size-10 rounded-xl" icon="size-5" />
            <span className="text-[20px] leading-none font-bold tracking-tight text-foreground">Pocketways</span>
          </Link>
          <p className="mt-3 max-w-[360px] leading-relaxed">Budget trips across India. Costs are estimates; always confirm before booking.</p>
          <a href={addonLink("footer")} target="_blank" rel="noopener noreferrer"
            className="mt-4 flex max-w-[360px] items-center gap-3 rounded-xl border border-line bg-surface px-3.5 py-3 transition-colors duration-200 hover:border-primary">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/firefox.svg" alt="" width={36} height={36} className="size-9 shrink-0" />
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold text-foreground">Get the Firefox add-on</span>
              <span className="block text-[12px] leading-snug">Search trips, save places and get price alerts from your toolbar. Free.</span>
            </span>
          </a>
          <p className="mt-4 text-[12px]">© {new Date().getFullYear()} Pocketways</p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-7 sm:grid-cols-3 sm:gap-x-12">
          {GROUPS.map((g) => (
            <div key={g.title}>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-foreground/70">{g.title}</p>
              <ul className="mt-2.5 space-y-2">
                {g.links.map((l) => (
                  <li key={l.href}>
                    {l.href.startsWith("mailto:")
                      ? <a href={l.href} className={cls}>{l.label}</a>
                      : <Link href={l.href} target="_blank" rel="noopener noreferrer" className={cls}>{l.label}</Link>}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
