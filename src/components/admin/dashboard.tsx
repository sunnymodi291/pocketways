"use client";

import {
  Activity,
  BarChart3,
  Compass,
  Filter,
  Search,
  Flame,
  Repeat,
  MousePointerClick,
  BellRing,
  Bot,
  Bug,
  Building2,
  ClipboardCheck,
  ExternalLink,
  Home,
  LayoutDashboard,
  Link2,
  MapPin,
  Menu,
  Plug,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Receipt,
  ScrollText,
  Settings,
  Vote,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import type { Catalog } from "@/lib/catalog-store";
import { useAccount } from "@/lib/use-account";
import { Logo } from "@/components/header";
import { cn } from "@/lib/utils";
import { ActivitySection } from "./activity-section";
import { AnalyticsSection } from "./analytics-section";
import { AuditSection } from "./audit-section";
import { NotificationsSection } from "./notifications-section";
import { FunnelsSection } from "./funnels-section";
import { HeatmapsSection } from "./heatmaps-section";
import { JourneysSection } from "./journeys-section";
import { RetentionSection } from "./retention-section";
import { ChangesSection, useChanges } from "./changes-section";
import { ErrorsSection } from "./errors-section";
import { WaymateSection } from "./waymate-section";
import { McpSection } from "./mcp-section";
import { ContentSection } from "./content-section";
import { DataSectionView, type DataSection } from "./data-section";
import type { Item } from "./fields";
import { OverviewSection, type Overview } from "./overview";
import { RefreshButton } from "./ui";
import { canOpen, hrefOf, keyOfHash, keyOfPath, type Key } from "./sections";
import { SettingsSection } from "./settings-section";
import { TeamSection } from "./team-section";
import { TrendingSection, useTrending, type Prefill } from "./trending";

const NAV: {
  group: string;
  items: { key: Key; label: string; blurb: string; icon: typeof Users }[];
}[] = [
  {
    group: "",
    items: [
      {
        key: "overview",
        label: "Overview",
        blurb: "How the app is doing and what needs your attention.",
        icon: LayoutDashboard,
      },
      {
        key: "analytics",
        label: "Analytics",
        blurb: "Sign-ups, what people make, popular places and email use.",
        icon: BarChart3,
      },
      {
        key: "journeys",
        label: "User journeys",
        blurb: "How people move through the site and what they click, worked out for you, with what to improve.",
        icon: MousePointerClick,
      },
      {
        key: "retention",
        label: "Retention",
        blurb: "Do people come back? Cohorts by the week they first arrived, and what first-visit behaviour brings them back.",
        icon: Repeat,
      },
      {
        key: "heatmaps",
        label: "Heatmaps",
        blurb: "Where people click on each page, drawn over the real page, including clicks on things that do nothing.",
        icon: Flame,
      },
      {
        key: "funnels",
        label: "Funnels",
        blurb: "Optional: pick your own steps and see where visitors drop off, how long they take, and who they were.",
        icon: Filter,
      },
    ],
  },
  {
    group: "Content",
    items: [
      {
        key: "destinations",
        label: "Destinations",
        blurb: "The places people can plan trips to. Add, edit or remove them.",
        icon: MapPin,
      },
      {
        key: "trending",
        label: "Trending",
        blurb:
          "Places Indian travellers are heading to around now that you have not added yet. Press Add and the guide is drafted for you to review.",
        icon: TrendingUp,
      },
      {
        key: "origins",
        label: "Home cities",
        blurb: "The cities people can start their trip from.",
        icon: Building2,
      },
      {
        key: "vibes",
        label: "Vibes",
        blurb: "The filter chips people use to pick a kind of trip.",
        icon: Sparkles,
      },
      {
        key: "changes",
        label: "Changes",
        blurb:
          "Edits waiting for approval. Nothing an editor saves shows in the app until an admin approves it.",
        icon: ClipboardCheck,
      },
      {
        key: "activity",
        label: "Editor activity",
        blurb: "Who changed what, how much was approved and how long review takes.",
        icon: Activity,
      },
    ],
  },
  {
    group: "People",
    items: [
      {
        key: "users",
        label: "Users",
        blurb: "Everyone who signed in with Google.",
        icon: Users,
      },
      {
        key: "polls",
        label: "Polls",
        blurb: "Group polls people created to pick a trip.",
        icon: Vote,
      },
      {
        key: "shares",
        label: "Shared links",
        blurb: "Public trip pages people shared.",
        icon: Link2,
      },
      {
        key: "reminders",
        label: "Reminders",
        blurb: "Trip reminders and fare alerts people asked for.",
        icon: BellRing,
      },
      {
        key: "splits",
        label: "Splits",
        blurb: "Group expense sheets people made to split trip costs.",
        icon: Receipt,
      },
      {
        key: "hubs",
        label: "Group trips",
        blurb: "Trips friends are planning together: votes, locked places and dates.",
        icon: Users,
      },
      {
        key: "team",
        label: "Editors",
        blurb:
          "People you let help with destinations, cities and vibes. Their changes need your approval.",
        icon: ShieldCheck,
      },
    ],
  },
  {
    group: "Site",
    items: [
      {
        key: "errors",
        label: "Errors",
        blurb: "Errors from the server, the daily job and visitors' browsers, grouped, with how often each happened.",
        icon: Bug,
      },
      {
        key: "waymate",
        label: "Waymate & AI",
        blurb: "How the trip assistant and the other AI features are doing: tokens used, how often they worked, what is left of the Groq allowance, and the latest calls.",
        icon: Bot,
      },
      {
        key: "mcp",
        label: "MCP for AI apps",
        blurb: "How often AI apps such as Claude and Cursor use the Pocketways server: calls, tools, apps and failures. Counts only.",
        icon: Plug,
      },
      {
        key: "notifications",
        label: "Notifications",
        blurb: "Who has notifications on, which ones are sent, and send one by hand.",
        icon: BellRing,
      },
      {
        key: "audit",
        label: "Audit log",
        blurb: "Who changed which setting, and when.",
        icon: ScrollText,
      },
      {
        key: "settings",
        label: "Settings",
        blurb: "Turn emails and features on or off.",
        icon: Settings,
      },
    ],
  },
];
// The analytics pages live together under "Insights" so each section's side list stays short.
const INSIGHTS: Key[] = ["analytics", "journeys", "funnels", "retention", "heatmaps"];
const flat = NAV.flatMap((g) => g.items);
const GROUPS: typeof NAV = [
  { group: "Overview", items: flat.filter((i) => i.key === "overview") },
  { group: "Insights", items: INSIGHTS.map((k) => flat.find((i) => i.key === k)!).filter(Boolean) },
  ...NAV.map((g) => ({ ...g, items: g.items.filter((i) => i.key !== "overview" && !INSIGHTS.includes(i.key)) })).filter((g) => g.items.length),
];
const ALL = flat;
/** Pages that show data read from the database. They get a Refresh button that loads the page's numbers again. */
const REFRESHABLE: Key[] = ["overview", "analytics", "journeys", "retention", "heatmaps", "funnels", "activity", "users", "polls", "shares", "reminders", "splits", "hubs", "errors", "waymate", "mcp", "notifications", "audit", "team"];

/** The admin dashboard: everything in the database, in one place, without opening the database. */
export function AdminDashboard({
  initial,
  role,
}: {
  initial: Catalog;
  role: "admin" | "editor";
}) {
  const [catalog, setCatalog] = useState(initial);
  const key = keyOfPath(usePathname());
  const [filter, setFilter] = useState<string | undefined>();
  const [prefill, setPrefill] = useState<Prefill | undefined>();
  const tr = useTrending(catalog.destinations.map((x) => x.name));
  const [data, setData] = useState<Overview | null>(null);
  const [menu, setMenu] = useState(false);
  const [openErrors, setOpenErrors] = useState<number | undefined>();
  const { user } = useAccount();
  const admin = role === "admin";
  const { changes, reload: reloadChanges } = useChanges();
  const waiting = (changes ?? []).filter((c) => c.status === "pending");
  // an editor's own waiting changes, so the lists can mark them and reopen them with what was sent
  const mine = (kind: "destination" | "origin" | "vibe") =>
    new Map(
      waiting
        .filter((c) => c.kind === kind && c.authorId === user?.id)
        .map((c) => [c.itemId, c.data as Item]),
    );
  const liveItem = (kind: "destination" | "origin" | "vibe", id: string) =>
    (
      (kind === "destination"
        ? catalog.destinations
        : kind === "origin"
          ? catalog.origins
          : catalog.vibes) as unknown as Item[]
    ).find((x) => x.id === id);
  /** An admin approved a change: put it in the lists on this page too. */
  const applied = (
    kind: "destination" | "origin" | "vibe",
    item: Item | null,
  ) => {
    if (!item) return;
    const field =
      kind === "destination"
        ? "destinations"
        : kind === "origin"
          ? "origins"
          : "vibes";
    setCatalog((c) => {
      const list = c[field] as unknown as Item[];
      return {
        ...c,
        [field]: (list.some((x) => x.id === item.id)
          ? list.map((x) => (x.id === item.id ? item : x))
          : [...list, item]) as never,
      };
    });
  };

  useEffect(() => {
    // an older link such as /admin#polls moves to /admin/polls
    const old = keyOfHash(location.hash);
    if (old) history.replaceState(null, "", hrefOf(old));
  }, []);
  const loadOverview = useCallback(() => {
    if (!admin) return; // editors do not get the counts
    fetch("/api/admin/data?section=overview")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d))
      .catch(() => setData(null));
  }, []);
  useEffect(loadOverview, [loadOverview, key]);
  const loadErrors = useCallback(() => {
    if (!admin) return;
    fetch("/api/admin/errors?count=1").then((r) => (r.ok ? r.json() : null)).then((d) => setOpenErrors(d?.open || undefined)).catch(() => {});
  }, [admin]);
  useEffect(loadErrors, [loadErrors, key]);
  useEffect(() => {
    if (key === "changes") reloadChanges();
  }, [key, reloadChanges]);

  const go = (k: string, opts?: { filter?: string; prefill?: Prefill }) => {
    history.pushState(null, "", hrefOf(k as Key));
    setFilter(opts?.filter);
    setPrefill(opts?.prefill);
    setMenu(false);
    window.scrollTo({ top: 0 });
  };
  const current = ALL.find((i) => i.key === key)!;
  // Refresh: show the page again from scratch, which reads its numbers anew
  const [stamp, setStamp] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(() => {
    if (key === "overview") loadOverview(); // its numbers live up here, so reading them again is enough
    loadErrors();
    setStamp((n) => n + 1);
    setRefreshing(true);
    setTimeout(() => setRefreshing(false), 700);
  }, [key, loadOverview, loadErrors]);
  const count = (k: Key): number | undefined => {
    if (k === "destinations") return catalog.destinations.length;
    if (k === "origins") return catalog.origins.length;
    if (k === "vibes") return catalog.vibes.length;
    if (k === "trending")
      return tr.configured && tr.loaded ? tr.visible.length : undefined;
    if (k === "changes") return waiting.length || undefined;
    if (k === "errors") return openErrors;
    const c = data?.counts;
    return k === "users"
      ? c?.users
      : k === "polls"
        ? c?.polls
        : k === "shares"
          ? c?.shares
          : k === "reminders"
            ? c?.reminders
            : k === "splits"
              ? c?.splits
              : k === "hubs"
                ? c?.hubs
                : undefined;
  };

const groupOf = (k: Key) => GROUPS.find((g) => g.items.some((i) => i.key === k))?.group ?? "";
  const link = (i: (typeof ALL)[number]) => {
                const n = count(i.key);
                return (
                  <li key={i.key}>
                    <Link
                      href={hrefOf(i.key)}
                      onClick={(e) => {
                        if (
                          e.button === 0 &&
                          !e.metaKey &&
                          !e.ctrlKey &&
                          !e.shiftKey &&
                          !e.altKey
                        ) {
                          e.preventDefault();
                          go(i.key);
                        }
                      }}
                      aria-current={i.key === key ? "page" : undefined}
                      className={cn(
                        "group relative flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-sm font-medium transition-all",
                        i.key === key
                          ? "bg-gradient-to-r from-primary/25 via-primary/10 to-primary/[0.03] text-foreground shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--primary)_35%,transparent)]"
                          : "text-muted-foreground hover:bg-surface-2/60 hover:text-foreground",
                      )}
                    >
                      <span className={cn("grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-200", i.key === key ? "bg-gradient-to-br from-primary to-primary/70 text-primary-foreground shadow-[0_2px_8px_-2px_color-mix(in_oklab,var(--primary)_60%,transparent)]" : "text-muted-foreground group-hover:bg-surface-2 group-hover:text-foreground")}><i.icon className="size-[15px]" /></span>{" "}
                      <span className="min-w-0 flex-1 truncate text-left">{i.label}</span>
                      {n !== undefined && (
                        <span
                          className={cn(
                            "min-w-5 rounded-full px-1.5 text-center text-[11px] leading-5 tabular-nums",
                            i.key === "changes" || i.key === "errors"
                              ? "bg-primary font-semibold text-primary-foreground" // something waiting for you
                              : i.key === key
                                ? "bg-primary/15 text-primary"
                                : "bg-surface-2 text-muted-foreground",
                          )}
                        >
                          {n > 999 ? `${(n / 1000).toFixed(1)}k` : n}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              };

  const visible = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => canOpen(role, i.key)) })).filter((g) => g.items.length);
  const nav = (
    <nav aria-label="Admin sections" className="space-y-5">
      {visible.map((g) => (
        <div key={g.group}>
          {g.items.length > 1 || g.group !== "Overview" ? <span className="mb-2 block px-2.5 text-xs font-semibold tracking-wide text-muted-foreground">{g.group}</span> : null}
          <ul className="space-y-1">{g.items.map(link)}</ul>
        </div>
      ))}
    </nav>
  );
  const [mac, setMac] = useState(false); // show the shortcut that matches the keyboard: ⌘ on Apple devices, Ctrl elsewhere
  useEffect(() => { const n = navigator as Navigator & { userAgentData?: { platform?: string } }; setMac(/mac|iphone|ipad|ipod/i.test(n.userAgentData?.platform ?? navigator.platform ?? "")); }, []);
  const [cmd, setCmd] = useState(false);
  const [q, setQ] = useState("");
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setQ(""); setCmd((c) => !c); } else if (e.key === "Escape") setCmd(false); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const found = visible.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group }))).filter((i) => (i.label + " " + i.blurb + " " + i.group).toLowerCase().includes(q.trim().toLowerCase())).slice(0, 8);
  const open = (k: Key) => { setCmd(false); go(k); };
  const palette = cmd && (
    <div className="fixed inset-0 z-50 grid place-items-start justify-items-center bg-black/40 px-4 pt-[14vh] backdrop-blur-sm" onMouseDown={() => setCmd(false)}>
      <div role="dialog" aria-label="Jump to a page" className="w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl" onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line px-4"><Search className="size-4 text-muted-foreground" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && found[0]) open(found[0].key); }} placeholder="Jump to a page…" className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-muted-foreground" />
          <kbd className="rounded border border-line px-1.5 text-[10px] text-muted-foreground">Esc</kbd></div>
        <ul className="max-h-80 overflow-y-auto p-1.5">
          {found.map((i) => (<li key={i.key}><button type="button" onClick={() => open(i.key)} className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-surface-2"><i.icon className="size-4 text-primary" /><span className="flex-1 font-medium">{i.label}</span><span className="text-xs text-muted-foreground">{i.group}</span></button></li>))}
          {!found.length && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Nothing matches.</li>}
        </ul>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="flex h-14 items-center gap-2.5 px-3 sm:gap-3 md:px-5">
          <button
            type="button"
            onClick={() => setMenu(true)}
            aria-label="Open menu"
            className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-2 md:hidden"
          >
            <Menu className="size-5" />
          </button>
          <Link
            href="/"
            aria-label="Pocketways home"
            className="group/brand flex items-center gap-2.5"
          >
            <Logo />
            <b className="text-lg font-bold tracking-tight transition-colors duration-200 group-hover/brand:text-primary">
              Pocketways
            </b>
          </Link>
                    <span className="hidden rounded-md bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold text-primary sm:inline">
            {admin ? "Admin" : "Editor"}
          </span>
          <span className="hidden min-w-0 items-center gap-2 text-sm text-muted-foreground md:flex" aria-hidden><span className="text-line">/</span><span className="truncate">{current.label}</span></span>
          <span className="ml-auto flex items-center gap-2 sm:gap-3">
            <button type="button" onClick={() => { setQ(""); setCmd(true); }} aria-label="Search the dashboard" className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-2 md:hidden"><Search className="size-5" /></button>
            <Link
              href="/"
              target="_blank"
              className="hidden h-9 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-surface-2 hover:text-primary sm:inline-flex"
            >
              View the site <ExternalLink className="size-3.5" />
            </Link>
            <Link
              href="/"
              aria-label="Back to the site"
              className="grid size-9 place-items-center rounded-lg text-muted-foreground hover:bg-surface-2 hover:text-primary sm:hidden"
            >
              <Home className="size-5" />
            </Link>
            {user && (
              <span className="flex items-center gap-2 border-l border-line pl-2 sm:pl-3">
                <span className="grid size-8 place-items-center overflow-hidden rounded-full bg-surface-2 text-xs font-bold text-primary">
                  {user.image ? (
                    /* eslint-disable-next-line @next/next/no-img-element */ <img
                      src={user.image}
                      alt=""
                      className="size-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    (user.name || "A")[0]
                  )}
                </span>
                <span className="hidden max-w-[140px] truncate text-sm font-medium lg:inline">{user.name}</span>
              </span>
            )}
          </span>
        </div>
      </header>
      {palette}

      <div className="md:grid md:grid-cols-[272px_1fr]">
        <aside className="hidden border-r border-line md:block">
          <div className="sticky top-14 flex h-[calc(100vh-3.5rem)] flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-5">
            <button type="button" onClick={() => { setQ(""); setCmd(true); }} className="flex h-9 shrink-0 items-center gap-2 rounded-lg border border-line bg-surface px-3 text-sm text-muted-foreground transition-colors hover:border-primary/50"><Search className="size-4" /> Search <kbd className="ml-auto rounded border border-line px-1.5 text-[10px] [@media(hover:none)]:hidden">{mac ? "⌘ K" : "Ctrl K"}</kbd></button>
            {nav}
          </div>
        </aside>
        <main id="main" className="mx-auto w-full min-w-0 max-w-[1480px] px-4 py-7 md:px-10">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold">{current.label}</h1>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {current.blurb}
              </p>
            </div>
            {admin && REFRESHABLE.includes(key) && <RefreshButton busy={refreshing} onClick={refresh} className="mt-1" />}
          </div>
          <div
            key={`${key}:${stamp}`}
            className="tw-slide"
            style={{ "--dx": "0px" } as React.CSSProperties}
          >
            {key === "changes" && (
              <ChangesSection
                role={role}
                changes={changes}
                live={liveItem}
                onDecided={(k, item) => {
                  applied(k, item);
                  reloadChanges();
                }}
              />
            )}
            {key === "team" && admin && <TeamSection />}
            {key === "settings" && admin && <SettingsSection />}
            {key === "analytics" && admin && <AnalyticsSection />}
            {key === "journeys" && admin && <JourneysSection />}
            {key === "retention" && admin && <RetentionSection />}
            {key === "heatmaps" && admin && <HeatmapsSection />}
            {key === "funnels" && admin && <FunnelsSection />}
            {key === "notifications" && admin && <NotificationsSection />}
            {key === "audit" && admin && <AuditSection />}
            {key === "errors" && admin && <ErrorsSection onChange={loadErrors} />}
            {key === "waymate" && admin && <WaymateSection />}
            {key === "mcp" && admin && <McpSection />}
          {key === "activity" && admin && <ActivitySection />}
            {key === "overview" && admin && (
              <OverviewSection
                catalog={catalog}
                data={data}
                go={go}
                tr={tr}
                onDestinations={(n) =>
                  setCatalog((c) => ({ ...c, destinations: n as never }))
                }
              />
            )}
            {key === "trending" && (
              <TrendingSection
                tr={tr}
                onAdd={(p) => go("destinations", { filter: "new", prefill: p })}
              />
            )}
            {key === "destinations" && (
              <ContentSection
                key="d"
                kind="destination"
                items={catalog.destinations as unknown as Item[]}
                destinations={catalog.destinations as unknown as Item[]}
                initialFilter={filter}
                prefill={prefill}
                vibeIds={catalog.vibes.map((x) => x.id)}
                onChange={(n) =>
                  setCatalog({ ...catalog, destinations: n as never })
                }
                approval={!admin}
                mine={mine("destination")}
                onSubmitted={reloadChanges}
              />
            )}
            {key === "origins" && (
              <ContentSection
                key="o"
                kind="origin"
                items={catalog.origins as unknown as Item[]}
                destinations={catalog.destinations as unknown as Item[]}
                initialFilter={filter}
                onChange={(n) =>
                  setCatalog({ ...catalog, origins: n as never })
                }
                approval={!admin}
                mine={mine("origin")}
                onSubmitted={reloadChanges}
              />
            )}
            {key === "vibes" && (
              <ContentSection
                key="v"
                kind="vibe"
                items={catalog.vibes as unknown as Item[]}
                destinations={catalog.destinations as unknown as Item[]}
                onChange={(n) => setCatalog({ ...catalog, vibes: n as never })}
                approval={!admin}
                mine={mine("vibe")}
                onSubmitted={reloadChanges}
              />
            )}
            {admin &&
              (key === "users" ||
                key === "polls" ||
                key === "shares" ||
                key === "reminders" ||
                key === "splits" ||
                key === "hubs") && (
                <DataSectionView key={key} section={key} />
              )}
          </div>
        </main>
      </div>

      <Sheet open={menu} onOpenChange={setMenu}>
        <SheetContent
          side="left"
          className="w-72 gap-0 border-line p-4 sm:max-w-xs"
        >
          <SheetTitle className="mb-4 text-base">Admin menu</SheetTitle>
          <div className="min-h-0 flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{nav}</div>
          <Link
            href="/"
            onClick={() => setMenu(false)}
            className="mt-4 flex items-center gap-2 border-t border-line pt-4 text-sm font-medium text-muted-foreground hover:text-primary"
          >
            <Home className="size-4" /> Back to the site
          </Link>
        </SheetContent>
      </Sheet>
    </div>
  );
}
