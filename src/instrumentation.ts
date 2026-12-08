import type { Instrumentation } from "next";

/** Next calls this for every error the server catches while rendering or answering a request. */
export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { logError } = await import("@/lib/errors");
  await logError("server", err, request.path);
};
