/**
 * The pages with a fixed address, in one place: the sitemap and the admin heatmap picker both read it, so a new page only
 * has to be added here. Screens inside a page (the trip list after a search, say) are marked in the app with data-view="name"
 * and show up in the heatmap picker on their own once someone clicks in them.
 */
export const STATIC_PAGES = ["/", "/guides", "/long-weekends", "/multi-city", "/split", "/account", "/privacy", "/terms", "/disclosure", "/about", "/help"] as const;
/** the screens that open from an address like /#results, so the heatmap can show them even before anyone has clicked */
export const PAGE_VIEWS = ["/#results"] as const;
