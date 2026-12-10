/** Asks the page to offer notifications at a good moment (right after someone saves a trip or sets a fare alert). Does nothing on the server. */
export const nudgePush = (reason: "trip" | "alert") => {
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("tw:nudge", { detail: reason }));
};
