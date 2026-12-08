"use client";

import {
  Activity,
  BarChart3,
  BellRing,
  Bug,
  Building2,
  ClipboardCheck,
  ExternalLink,
  Home,
  LayoutDashboard,
  Link2,
  MapPin,
  Menu,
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
import { ChangesSection, useChanges } from "./changes-section";
import { ErrorsSection } from "./errors-section";
import { ContentSection } from "./content-section";
import { DataSectionView, type DataSection } from "./data-section";
import type { Item } from "./fields";
import { OverviewSection, type Overview } from "./overview";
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
const ALL = NAV.flatMap((g) => g.items);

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
              : undefined;
  };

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
                        "group relative flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors [@media(max-height:800px)]:py-1.5",
                        i.key === key
                          ? "bg-primary/10 text-primary"
                          : "text-muted-foreground hover:bg-surface-2 hover:text-foreground",
                      )}
                    >
                      {i.key === key && (
                        <span
                          aria-hidden
                          className="absolute top-2 bottom-2 left-0 w-[3px] rounded-r-full bg-primary"
                        />
                      )}
                      <i.icon className={cn("size-4 shrink-0 transition-transform", i.key !== key && "group-hover:scale-110")} />{" "}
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

  const nav = (
    <nav aria-label="Admin sections" className="space-y-6 [@media(max-height:800px)]:space-y-4">
      {NAV.map((g) => ({
        ...g,
        items: g.items.filter((i) => canOpen(role, i.key)),
      }))
        .filter((g) => g.items.length)
        .map((g) => (
          <div key={g.group || "top"}>
            {g.group && (
              <span className="mb-1.5 flex items-center gap-2 px-3 text-[11px] font-semibold tracking-wider text-muted-foreground/80 uppercase after:h-px after:flex-1 after:bg-line">
                {g.group}
              </span>
            )}
            <ul className="space-y-1">{g.items.map(link)}</ul>
          </div>
        ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-30 border-b border-line bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-[1400px] items-center gap-3 px-4">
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
          <span className="rounded-md bg-primary/15 px-1.5 py-0.5 text-[11px] font-semibold text-primary">
            {admin ? "Admin" : "Editor"}
          </span>
          <span className="ml-auto flex items-center gap-3">
            <Link
              href="/"
              target="_blank"
              className="hidden items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-primary sm:inline-flex"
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
              <span className="flex items-center gap-2">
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
                <span className="hidden max-w-[140px] truncate text-sm font-medium lg:inline">
                  {user.name}
                </span>
              </span>
            )}
          </span>
        </div>
      </header>

      <div className="mx-auto grid max-w-[1400px] gap-6 px-4 py-6 md:grid-cols-[230px_1fr]">
        <aside className="hidden md:block">
          <div className="sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto overscroll-contain pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">{nav}</div>
        </aside>
        <main id="main" className="min-w-0">
          <div className="mb-5">
            <h1 className="text-2xl font-semibold">{current.label}</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              {current.blurb}
            </p>
          </div>
          <div
            key={key}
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
            {key === "audit" && admin && <AuditSection />}
            {key === "errors" && admin && <ErrorsSection onChange={loadErrors} />}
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
                key === "splits") && (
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
