import { redirectDocument } from "react-router";

export function loader() {
  return redirectDocument("/login", { headers: { "Cache-Control": "no-store" } });
}
