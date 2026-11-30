import { signIn } from "next-auth/react";

import { CAL_SCOPE } from "./google-scope";
export { CAL_SCOPE };

/**
 * Sends the user to Google to grant calendar access, then back to this page.
 * It is a second Google sign-in with the extra scope (and offline access so the token can be refreshed). It deliberately does
 * not ask Google to add back permissions granted earlier (such as the old calendar.events one): that would bring back
 * the sensitive permission and the "Google has not verified this app" screen.
 */
export async function connectGoogleCalendar() {
  await signIn(
    "google",
    { callbackUrl: location.href },
    { scope: `openid email profile ${CAL_SCOPE}`, access_type: "offline", prompt: "consent" },
  );
}