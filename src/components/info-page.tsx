import Link from "next/link";
import { Header } from "./header";
import { SectionNav } from "./section-nav";
import { SiteFooter } from "./site-footer";

/** Layout for the plain information pages (About, Help): title, intro, a sticky list of sections and the numbered sections. */
export function InfoPage({ title, intro, toc, children }: {
  title: string;
  intro: React.ReactNode;
  /** [id, label] for each <Section> below, in order */
  toc: readonly (readonly [string, string])[];
  children: React.ReactNode;
}) {
  return (
    <>
      <Header />
      <main id="main" className="mx-auto w-full max-w-[960px] px-4 pt-[92px]">
        <p className="mb-4 text-[13px] text-muted-foreground"><Link href="/" className="hover:text-primary">Home</Link> › {title}</p>
        <h1 className="text-[clamp(1.8rem,4vw,2.4rem)] font-semibold tracking-tight">{title}</h1>
        <div className="mt-2 max-w-[640px] text-[15px] leading-relaxed text-muted-foreground">{intro}</div>
        <div className="mt-8 grid gap-8 lg:grid-cols-[200px_1fr]">
          <SectionNav items={toc} orientation="vertical" className="sticky top-[92px] hidden self-start lg:flex" />
          <div className="min-w-0 pb-4">{children}</div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
