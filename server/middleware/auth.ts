import { runAuthGuard } from "@agent-native/core/server";
import { defineEventHandler, setResponseHeader } from "h3";

export default defineEventHandler(async (event) => {
  const { pathname, searchParams } = event.url;
  if (pathname === "/portal" || pathname === "/portal/") {
    setResponseHeader(event, "Cache-Control", "private, no-store");
    if (searchParams.has("empresa") && event.req.headers.get("sec-fetch-site") !== "same-origin") {
      return new Response(null, { status: 302, headers: { Location: "/informacion", "Cache-Control": "private, no-store" } });
    }
  }
  return runAuthGuard(event);
});
