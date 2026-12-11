"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SessionProvider } from "next-auth/react";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { ThemeProvider } from "@/lib/theme";
import { useState } from "react";
import { Toaster } from "sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AccountSync } from "./account-sync";
import { AnimatedFavicon } from "./animated-favicon";
import { ChatWidget } from "./chat-sheet";
import { InstallChip } from "./install";
import { NotifyAsk } from "./notify-ask";
import { PushNudge } from "./push-nudge";
import { OfflineSupport } from "./offline-support";
import { RouteProgress } from "./route-progress";
import { SignInHost } from "./sign-in";
import { SignupNotice } from "./signup-notice";

export function Providers({ children }: { children: React.ReactNode }) {
  const [qc] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 30_000, retry: 1 } } }));
  return (
    <ThemeProvider>
      {/* SessionProvider wraps everything that reads the session, including AccountSync */}
      <SessionProvider>
        <QueryClientProvider client={qc}>
          <NuqsAdapter>
            <TooltipProvider delayDuration={200}>{children}</TooltipProvider>
          </NuqsAdapter>
        </QueryClientProvider>
        <AccountSync />
        <NotifyAsk />
        <PushNudge />
        <ChatWidget />
      </SessionProvider>
      <RouteProgress />
      <OfflineSupport />
      <AnimatedFavicon />
      <InstallChip />
      <SignInHost />
      <SignupNotice />
      <Toaster position="bottom-center" />
    </ThemeProvider>
  );
}