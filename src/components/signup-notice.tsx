"use client";

import { useEffect } from "react";
import { toast } from "sonner";

/** When the admin has closed sign-ups, a new person who tries to sign in lands on /?signups=closed. Says so once, then tidies the address. */
export function SignupNotice() {
  useEffect(() => {
    const u = new URL(location.href);
    if (u.searchParams.get("signups") !== "closed") return;
    toast("New sign-ups are closed right now. If you already have an account, sign in with that Google account.", { duration: 9000 });
    u.searchParams.delete("signups");
    history.replaceState(null, "", u.pathname + u.search + u.hash);
  }, []);
  return null;
}
