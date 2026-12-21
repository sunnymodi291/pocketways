import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/info-page";
import { Contact, Section } from "@/components/legal-page";
import { addonLink } from "@/lib/links";

export const metadata: Metadata = {
  title: "Help and FAQ",
  description: "Answers to common questions about Pocketways: how prices work, whether you need an account, sharing trips, price alerts, the Firefox add-on and using it from AI apps.",
  alternates: { canonical: "/help" },
};

const TOC = [["start", "Getting started"], ["prices", "Prices and results"], ["account", "Account and saving"], ["more", "Add-on and AI apps"], ["contact", "Still need help?"]] as const;

function Q({ q, children }: { q: string; children: React.ReactNode }) {
  return (
    <details className="group rounded-xl border border-line bg-surface px-4 py-3 open:border-primary/40">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-[15px] font-semibold text-foreground [&::-webkit-details-marker]:hidden">
        {q}
        <span aria-hidden className="text-lg leading-none text-muted-foreground transition-transform duration-200 group-open:rotate-45">+</span>
      </summary>
      <div className="mt-2 space-y-2 text-[14px] leading-relaxed text-muted-foreground">{children}</div>
    </details>
  );
}

export default function Page() {
  return (
    <InfoPage
      title="Help and FAQ"
      toc={TOC}
      intro={<p>Quick answers to the questions we hear most. If yours is not here, write to us at the bottom of the page.</p>}
    >
      <Section id="start" n={1} title="Getting started">
        <div className="space-y-2.5">
          <Q q="How do I find a trip?">
            <p>Choose your starting city, a budget per person and the number of days, then press Find trips. Pick a mood such as beach or mountains to narrow it down. You can also type it in the bar at the top, for example “4 days, ₹25k, October, beaches”.</p>
          </Q>
          <Q q="Does “budget” mean per person or for everyone?">
            <p>Per person. If you set the number of travellers, the cost per person usually goes down a little because rooms and local transport are shared, and the total for the group is shown too.</p>
          </Q>
          <Q q="What is Waymate?">
            <p>The trip assistant. Ask it things like “Where can I go for 3 days under ₹10k from Mumbai?” and it answers with places you can open. It has a limit of 15 questions an hour and can make mistakes, so check prices.</p>
          </Q>
        </div>
      </Section>

      <Section id="prices" n={2} title="Prices and results">
        <div className="space-y-2.5">
          <Q q="Are the prices real?">
            <p>They are planning estimates from our cost model: travel, stay, food, local transport, activities and a small allowance for extras. Where a live flight fare is available it is shown beside the estimate. Prices change, so confirm before you book. <Link href="/about#costs">How the estimates work</Link>.</p>
          </Q>
          <Q q="Why does a place say it is not a good time to go?">
            <p>Each place has best months, in-between months and an off-season when the weather is poor. Off-season trips are cheaper, but the labels tell you what you are trading.</p>
          </Q>
          <Q q="I found a wrong price or a missing place.">
            <p>Please tell us, with the city you start from and the place. Contact details are at the bottom of this page.</p>
          </Q>
          <Q q="How do I share a trip?">
            <p>Use the WhatsApp or copy-link buttons on a trip. The link carries your city, budget, days and month, so the other person sees the same costs.</p>
          </Q>
        </div>
      </Section>

      <Section id="account" n={3} title="Account and saving">
        <div className="space-y-2.5">
          <Q q="Do I need an account?">
            <p>No. Searching, the map, the guides and Waymate work without one. Signing in with Google lets you keep saved trips across devices and use polls, split sheets and reminders.</p>
          </Q>
          <Q q="How do price-drop alerts work?">
            <p>They are optional. Turn on email reminders in your account, choose the city you fly from, and we email you when a place in your saved trips is clearly cheaper than usual. You can switch them off at any time.</p>
          </Q>
          <Q q="How do I delete my data?">
            <p>Your rights and how to use them are in the <Link href="/privacy#rights">privacy policy</Link>. You can also write to us.</p>
          </Q>
        </div>
      </Section>

      <Section id="more" n={4} title="Add-on and AI apps">
        <div className="space-y-2.5">
          <Q q="Is there a Firefox add-on?">
            <p>Yes: a toolbar popup with trip search, saved places, watched trips and Waymate. It shows the days to the next long weekend on its icon and opens with Ctrl+Alt+P. It keeps your saved places and chat on your device. <a href={addonLink("help")} target="_blank" rel="noopener noreferrer">Get it on Firefox Add-ons</a>.</p>
          </Q>
          <Q q="Can I use Pocketways from Claude, ChatGPT or Cursor?">
            <p>Yes, through MCP. Open the <Link href="/mcp">MCP page</Link> for the steps for each app. Some apps, for example free ChatGPT accounts, do not allow custom connectors.</p>
          </Q>
        </div>
      </Section>

      <Section id="contact" n={5} title="Still need help?">
        <p>Write to <Contact />. Include what you were doing and, if you can, a screenshot. See also the <Link href="/privacy">privacy policy</Link>, <Link href="/terms">terms</Link> and <Link href="/about">about page</Link>.</p>
      </Section>
    </InfoPage>
  );
}
