import type { Metadata } from "next";
import Link from "next/link";
import { Contact, LegalPage, Section, Table } from "@/components/legal-page";
import { PrivacyChoice } from "@/components/privacy-choice";
import { LEGAL } from "@/lib/legal-config";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Pocketways collects, why, who it is shared with, how long it is kept and how to delete it.",
  alternates: { canonical: "/privacy" },
};

const TOC = [
  ["who", "Who we are"], ["collect", "What we collect"], ["use", "How we use it"], ["google", "Google user data"],
  ["sharing", "Who we share it with"], ["choices", "Your choice about recording"], ["storage", "Cookies and local storage"], ["addon", "Browser add-on"], ["retention", "How long we keep it"],
  ["rights", "Your rights and choices"], ["security", "Security"], ["children", "Children"],
  ["transfers", "International transfers"], ["changes", "Changes"], ["contact", "Contact"],
] as const;

export default function Page() {
  return (
    <LegalPage
      title="Privacy policy"
      current="/privacy"
      toc={TOC}
      summary={
        <>
          <p>You can use Pocketways without an account. If you sign in with Google we store your name, email and photo so your trips follow you across devices.</p>
          <p>We do not sell your data, show ads, or run advertising trackers. Calendar access is optional, and we only ever create the events you ask for.</p>
          <p>You can export or delete your data yourself from the account page.</p>
        </>
      }
    >
      <Section id="who" n={1} title="Who we are">
        <p>{LEGAL.product} is a trip-planning service run by {LEGAL.operator} (&ldquo;we&rdquo;, &ldquo;us&rdquo;). We decide how and why your personal data is used, which makes us the data controller (&ldquo;data fiduciary&rdquo; under India&apos;s Digital Personal Data Protection Act, 2023). Contact details are in section 15.</p>
      </Section>

      <Section id="collect" n={2} title="What we collect">
        <Table
          head={["Data", "Details", "When"]}
          rows={[
            ["Account details", "Name, email address, profile photo link and Google account ID, supplied by Google when you sign in. Date the account was created.", "Only if you sign in"],
            ["Sessions", "A session token and its expiry so you stay signed in.", "Only if you sign in"],
            ["Google Calendar access", "An access token and refresh token, and the permission granted, so we can add events when you ask.", "Only if you allow calendar access"],
            ["Your plans", "Saved trips and itineraries you edited (as you changed them).", "Stored on your device; synced to your account if you sign in"],
            ["Trip assistant chat", "Your messages to Waymate and its answers. Kept on your device; if you sign in, also saved to your account so the chat follows you to other devices. Messages older than 7 days are dropped. Clear chat erases them; signing out wipes this device's copy; deleting your account removes it.", "Stored on your device; synced to your account if you sign in"],
            ["Price-drop tips", "Only if you turn them on: the city you fly from, the places in your saved trips, and which tips we already emailed, plus your account email. Turn off or delete any time; every email has a stop link.", "Only if you turn them on"],
            ["Notifications", "Only if you turn them on, per device: your browser's push address, linked to your account if you are signed in, so alerts can reach that device. Turn off in Account or in your browser settings; deleting your account removes it."],
            ["Reminders", "Trip reminders and fare alerts you ask for: the destination, trip dates or fare limit, and your account email so we can send them.", "Only if you ask for one"],
            ["Shared trips", "The itinerary you choose to share through a public link (destination, length and your edits). The link shows no name or email.", "Only if you create a link"],
            ["Group trips", "Trip name, the places and dates offered, what was locked in, the links to a packing list and cost sheet, and each friend's votes with an optional display name and, only if they add them, the city they start from and their budget (anyone with the link can see these) and the same random voter ID kept in their browser. Friends vote without an account. Deleted with the trip, or with your account if you started it."],
            ["Polls", "Poll title, the trips offered, when voting closes, votes, optional display names, and a random voter ID kept in your browser. When you are signed in, polls you create and votes you cast are also linked to your account, so they appear under My polls, and your first name is shown on polls you create and next to votes you cast.", "Only if you create or vote in a poll"],
            ["Technical data", "IP address, browser type and pages requested, in hosting logs. Hourly request counters tied to an IP address, used only to limit abuse.", "Automatically, when you use the site"],
            ["Messages to us", "Whatever you send if you contact us.", "Only if you contact us"],
          ]}
        />
        <p>We do not ask for your phone number, payment details or exact location. Nothing in Pocketways uses your device&apos;s location.</p>
      </Section>

      <Section id="use" n={3} title="How we use it">
        <ul>
          <li><b>To run the service:</b> sign you in, keep your saved trips and edits, and run polls and group trips.</li>
          <li><b>To do what you ask:</b> add itinerary days to your Google Calendar, show weather and photos for a destination, check flight fares.</li>
          <li><b>To keep it safe:</b> limit abuse, find and fix faults, and protect accounts.</li>
          <li><b>To improve it:</b> understand errors and general usage from server logs. We do not build advertising profiles.</li>
        </ul>
        <p>Where the law requires a legal basis (for example GDPR), we rely on performing the service you asked for, our legitimate interest in keeping it secure, and your consent for optional things such as calendar access. Under India&apos;s DPDP Act we process your data with your consent or for the limited purposes the Act allows. You can withdraw consent at any time (see section 10).</p>
      </Section>

      <Section id="google" n={4} title="Google user data">
        <p>If you sign in with Google we receive your name, email address and profile photo. If you choose to allow calendar access, we also request the <b>calendar.app.created</b> permission. It lets Pocketways create its own calendar, called &quot;Pocketways trips&quot;, and add events to that calendar only.</p>
        <ul>
          <li>We use calendar access <b>only</b> to create all-day events for the itinerary days you choose to add, in the Pocketways trips calendar. We cannot see, read, edit or delete anything in your other calendars.</li>
          <li>We do not use Google user data for advertising, and we do not sell it or give it to data brokers.</li>
          <li>No person at Pocketways reads your Google data, except where needed for security, to comply with the law, or with your consent.</li>
        </ul>
        <p>Pocketways&apos; use and transfer to any other app of information received from Google APIs will adhere to the <a href="https://developers.google.com/terms/api-services-user-data-policy" target="_blank" rel="noopener">Google API Services User Data Policy</a>, including the Limited Use requirements.</p>
        <p>You can disconnect calendar access on your <Link href="/account">account page</Link>, or revoke Pocketways under <i>Third-party access</i> in your Google Account security settings.</p>
      </Section>

      <Section id="sharing" n={5} title="Who we share it with">
        <p>We do not sell personal data. We use these providers to run the service, and they process data on our behalf:</p>
        <Table
          head={["Provider", "What for", "What they receive"]}
          rows={[
            ["Vercel", "Hosting and delivery", "Requests to the site, including IP address and browser details"],
            ["Neon", "Database", "Account, session, saved trip, edit and poll data"],
            ["Google", "Sign-in and Calendar", "Your sign-in; calendar events you ask us to create"],
            ["Unsplash", "Destination photos", "We ask for photos by destination name. Your browser then loads images from Unsplash, so Unsplash can see your IP address"],
            ["Brevo", "Reminder emails", "Your email address and the text of the reminder"],
            ["Open-Meteo", "Weather forecasts", "Destination coordinates only. Nothing about you"],
            ["Travelpayouts", "Live flight fares", "A route and month. Nothing about you"],
          ]}
        />
        <p>Links to booking, stay, map and activity sites leave Pocketways. Those sites have their own privacy policies. Flight booking links may be affiliate links (see the <Link href="/disclosure">affiliate disclosure</Link>).</p>
        <p><b>Visit counts.</b> To learn which sites bring people here and how far a visit gets, we count a visit, opening a trip, seeing a live fare, pressing a booking link, and using sharing, alert, reminder and packing-list features, each once per visit, together with one short word for where the visit came from (such as &ldquo;google&rdquo; or &ldquo;direct&rdquo;), the kind of screen (phone, tablet or computer, from its width) how many seconds into the visit the step happened, and a random word made fresh for each visit that lives only in your browser tab, so the steps of one visit can be read together. We do not use cookies for this, keep no address or account ID, and cannot tie a visit to you unless you allow it (see "Your choice about recording pages and clicks"). Nothing is counted if your browser sends Do Not Track.</p>
        <p><b>Pages and clicks.</b> To see where the site is confusing, we note which page is open, the name of each button or link pressed and roughly where on the screen the click landed (never what you type, never your account), with the same temporary per-visit word, for everyone and anonymously by default (nothing is kept on your device beyond that word, which disappears when you close the tab, and the visit is not linked to you). Only if you press Allow (see "Your choice about recording pages and clicks") is a random id also kept on your device so we can tell a returning visitor from a new one, and, if you are signed in, that visit linked to your account so the team can see how signed-in people use the product and fix what confuses them. If you are not signed in, or you did not press Allow, it stays anonymous. Team members must give a reason to see who a visit belongs to, and every such look is logged. Deleting your account erases these records. We do not use cookies for this and nothing is recorded when your browser sends Do Not Track.</p>
        <p>We may disclose data if the law requires it, or to protect the rights, safety and security of our users and the service.</p>
      </Section>

      <Section id="choices" n={6} title="Your choice about recording pages and clicks">
        <p>We count which pages are opened and which buttons are pressed for every visitor, anonymously: only a temporary word that disappears when you close the tab, never your account. Pressing Allow lets us also recognise you when you come back (a random id kept on this device) and, if you are signed in, link your visits to your account. Choosing "Keep anonymous", or ignoring the notice, keeps it anonymous. Change your mind here at any time; going back to anonymous also forgets the device id. Your browser's Do Not Track setting is always respected.</p>
        <PrivacyChoice />
      </Section>

      <Section id="storage" n={7} title="Cookies and local storage">
        <p>We use only what the service needs. There are no advertising or analytics cookies.</p>
        <Table
          head={["Name", "Purpose", "Type"]}
          rows={[
            ["Session and sign-in cookies (authjs.*)", "Keep you signed in and protect the sign-in flow from forgery", "Essential cookie, set when you sign in"],
            ["Saved trips and itinerary edits", "Remember your trips and changes on this device", "Local storage"],
            ["Theme", "Remember light or dark mode", "Local storage"],
            ["Your choice about recording pages and clicks, and (only if you allow it) a random device id", "Remember your choice, and tell a returning visitor from a new one", "Local storage"],
            ["A temporary visit word", "Read the steps of one visit together, anonymously", "Session storage, gone when you close the tab"],
            ["Poll and group-trip voter ID and name", "Recognise your vote in a poll or group trip so you can change it", "Local storage"],
          ]}
        />
        <p>You can clear these at any time in your browser settings. Clearing local storage removes saved trips that are not synced to an account.</p>
      </Section>

      <Section id="addon" n={8} title="Browser add-on">
        <p>The Pocketways Trip Planner add-on for Firefox shows the trip search and the Waymate assistant in a small popup, can show the days to the next long weekend on its toolbar icon, and can tell you when a trip you chose to watch gets cheaper or remind you about a trip you are counting down to. It needs no account and asks for no access to the sites you visit or your browsing history.</p>
        <p><b>What it sends.</b> Only what you type into it: the trip settings you search with (city, budget, number of travellers, days, month, mood, or the same words typed in the address bar after the keyword pw) and the questions you ask Waymate, together with the last few messages of that chat so it can answer in context. They go to Pocketways and are handled exactly as the same actions on the website (see sections 2 and 3), including the hourly limit on Waymate questions. If you choose to watch a trip, the add-on repeats that search once a day in the background, and a long-weekend check runs when it starts, so the same settings are sent without you opening it. As on the website, your internet address is used briefly to apply that limit.</p>
        <p><b>Notifications.</b> The add-on asks for permission to show notifications only so it can tell you when a watched trip gets cheaper or new places fit its budget, and remind you a week before, the day before and on the day of a trip you are counting down to. They are made on your device and nothing is sent to us to produce them. Stop one by pressing the bell again on that trip, or turn them off in your browser's settings for the add-on.</p>
        <p><b>What it keeps on your device.</b> Your last search settings and results, the places you saved, the trips you are watching, the trip you are counting down to with its packing ticks, and your chat with Waymate are saved in the add-on's own storage in your browser so they are there when you reopen it. We cannot see them. Use the Clear button in the chat to remove the chat, the star and bell on a place to remove it from your saved or watched lists, or remove the add-on to delete everything it stored.</p>
        <p><b>What it does not do.</b> It does not read the pages you open, does not use advertising or analytics trackers, and does not sell or share your data. Links in it open the Pocketways website, where the rest of this policy applies.</p>
        <p><b>AI apps (MCP).</b> If you connect an AI app such as Claude or Cursor to the Pocketways server (see the MCP page), the server receives what the assistant sends it, such as cities, budgets and dates, and answers from the same trip data as the website. It sets no cookies and needs no account. Your internet address is used briefly to apply an hourly limit. We keep only daily counts of which tool was called and which kind of app connected; the address, the question and the trip details are not stored.</p>
      </Section>

      <Section id="retention" n={9} title="How long we keep it">
        <ul>
          <li><b>Account, saved trips and edits:</b> until you delete your account.</li>
          <li><b>Sessions:</b> until they expire or you sign out.</li>
          <li><b>Calendar tokens:</b> until you disconnect calendar access or delete your account. Disconnecting asks Google to revoke them.</li>
          <li><b>Reminders:</b> until the trip or fare month has passed, or until you delete them.</li>
          <li><b>Shared trip links:</b> until you delete them on your account page or delete your account.</li>
          <li><b>Recorded pages and clicks:</b> {LEGAL.visitRetentionDays} days, after which they are removed automatically (this includes the temporary visit word and, if you pressed Allow, the links to your device id or account).</li>
          <li><b>Polls and votes:</b> around {LEGAL.pollRetentionDays} days after the poll is created, after which they are removed.</li>
          <li><b>Hosting logs:</b> kept by our hosting provider for a short period under its own retention settings.</li>
        </ul>
      </Section>

      <Section id="rights" n={10} title="Your rights and choices">
        <p>Depending on where you live (including under India&apos;s DPDP Act and the GDPR) you can ask us to access, correct, export or erase your personal data, object to or restrict some processing, withdraw consent, and complain to a data protection authority.</p>
        <ul>
          <li><b>Export:</b> use <i>Export my data</i> on the <Link href="/account">account page</Link>.</li>
          <li><b>Correct:</b> change your display name on the account page.</li>
          <li><b>Delete:</b> use <i>Delete account</i> on the account page. It removes your profile, sessions, synced data and Google access.</li>
          <li><b>Stop emails:</b> every reminder and price-drop email has a one-click link that removes all your reminders and turns tips off. You can also delete them on the account page.</li>
          <li><b>Remove a shared link:</b> delete it on the account page and it stops opening.</li>
          <li><b>Withdraw calendar consent:</b> use <i>Disconnect</i> next to Google Calendar on the account page.</li>
          <li><b>Polls:</b> to remove a poll before it expires, contact us with its link.</li>
        </ul>
        <p>For anything else, or if you are unhappy with how we handled a request, write to us (section 15). We reply within 30 days.</p>
      </Section>

      <Section id="security" n={11} title="Security">
        <p>The site is served over HTTPS. Data is stored in a managed database, session cookies are protected, and access to production systems is limited to the person running the service. No method of transmission or storage is completely secure, so we cannot guarantee absolute security. If a breach affects your data we will tell you and the authorities as the law requires.</p>
      </Section>

      <Section id="children" n={12} title="Children">
        <p>Pocketways is not directed at children. If you are under 18, please use it with a parent or guardian. We do not knowingly collect personal data from children. If you think a child has given us data, contact us and we will delete it.</p>
      </Section>

      <Section id="transfers" n={13} title="International transfers">
        <p>Our providers may process data in other countries, including the United States and the region where our database is hosted. Where the law requires it, we rely on the safeguards those providers offer, such as standard contractual clauses.</p>
      </Section>

      <Section id="changes" n={14} title="Changes to this policy">
        <p>We will update this page when our practices change and show the new date at the top. If a change is significant we will tell signed-in users before it takes effect.</p>
      </Section>

      <Section id="contact" n={15} title="Contact">
        <p>Questions, requests and complaints about privacy: write to <Contact />. This is also our grievance contact under the DPDP Act, 2023.</p>
      </Section>
    </LegalPage>
  );
}
