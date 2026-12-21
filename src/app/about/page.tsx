import type { Metadata } from "next";
import Link from "next/link";
import { InfoPage } from "@/components/info-page";
import { Contact, Section } from "@/components/legal-page";
import { LEGAL } from "@/lib/legal-config";
import { addonLink } from "@/lib/links";

export const metadata: Metadata = {
  title: "About Pocketways",
  description: "Pocketways is a free budget trip planner for India. See where you can go for your budget, what it costs and when to go, and how the estimates are worked out.",
  alternates: { canonical: "/about" },
};

const TOC = [["what", "What it is"], ["costs", "How the estimates work"], ["do", "What you can do"], ["free", "Free, and how it is funded"], ["who", "Who runs it"]] as const;

export default function Page() {
  return (
    <InfoPage
      title="About Pocketways"
      toc={TOC}
      intro={<p>Pocketways answers one question: where can I go from my city for the money I have? Pick a starting city, a budget per person, the number of days and the month, and it shows the places that fit, what each trip costs, how long it takes to get there and whether it is a good time to go.</p>}
    >
      <Section id="what" n={1} title="What it is">
        <p>A free trip planner for India, built around the budget. Instead of starting from a place and finding out later that it costs too much, you start from the money and see what is possible, then open a place for a day-by-day plan, the best months, what to eat and what to skip.</p>
      </Section>

      <Section id="costs" n={2} title="How the estimates work">
        <p>Every figure is per person unless it says it is for the group, in Indian rupees. They are planning estimates from our own cost model, not quotes.</p>
        <ul>
          <li><b>Travel</b> is a round trip from your city. Flights, trains, buses and road trips are priced, and the best value (price plus the value of your time) is chosen.</li>
          <li><b>Stay</b> depends on the style you pick, the number of nights, the season (peak months cost more, off-season less) and how many share a room.</li>
          <li><b>Food, local transport and activities</b> are daily costs for the place. Local transport is shared by the group.</li>
          <li><b>Extras</b> add a small allowance on top, plus a visa allowance for some places abroad.</li>
          <li><b>Season</b> shows whether it is a good time to go, an in-between month or the weather-poor off-season.</li>
        </ul>
        <p>Where a live flight fare is available it is shown next to the estimate. Always confirm prices before you book.</p>
      </Section>

      <Section id="do" n={3} title="What you can do">
        <ul>
          <li><b>Find trips</b> on a map by budget, days, month and mood, and sort by best match, cheapest or closest.</li>
          <li><b>Ask Waymate</b>, the trip assistant, in plain words: where to go, what it costs, the best month.</li>
          <li><b>Plan around holidays</b> with <Link href="/long-weekends">long weekends</Link>, or build a route through several places with <Link href="/multi-city">multi-city</Link>.</li>
          <li><b>Plan with friends</b>: share a trip, run a poll to pick a place, or split expenses on a shared sheet.</li>
          <li><b>Save trips</b> and, if you choose, get a note when a saved place gets cheaper.</li>
          <li><b>Read the <Link href="/guides">travel guides</Link></b> for every place and for budget lists such as trips under ₹15,000 from your city.</li>
          <li><b>Take it with you</b> in the <a href={addonLink("about")} target="_blank" rel="noopener noreferrer">Firefox add-on</a>, or use it from your AI app through <Link href="/mcp">MCP</Link>.</li>
        </ul>
      </Section>

      <Section id="free" n={4} title="Free, and how it is funded">
        <p>Pocketways is free to use. Some flight booking links are affiliate links, so we may earn a small commission if you book through them, at no extra cost to you. It does not change how trips are ranked or what the estimates say. The details are in the <Link href="/disclosure">affiliate disclosure</Link>.</p>
      </Section>

      <Section id="who" n={5} title="Who runs it">
        <p>{LEGAL.product} is run by {LEGAL.operator}. Found a wrong price, a missing place or something broken? Write to <Contact />. How we handle your data is in the <Link href="/privacy">privacy policy</Link>, and common questions are answered on the <Link href="/help">help page</Link>.</p>
      </Section>
    </InfoPage>
  );
}
