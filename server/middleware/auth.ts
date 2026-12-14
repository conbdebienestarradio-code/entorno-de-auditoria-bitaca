import { runAuthGuard } from "@agent-native/core/server";
import { defineEventHandler, redirect, setResponseHeader } from "h3";

export default defineEventHandler(async (event) => {
  const { pathname, searchParams } = event.url;
  if (pathname === "/portal" || pathname === "/portal/") {
    setResponseHeader(event, "Cache-Control", "private, no-store");
    if (searchParams.has("empresa") && searchParams.getAll("vista").includes("expediente") && event.req.headers.get("sec-fetch-site") !== "same-origin") {
      return redirect("/informacion", 302);
    }
  }
  return runAuthGuard(event);
});
