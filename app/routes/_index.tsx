import { redirectDocument } from "react-router";

export function loader() {
  return redirectDocument("/informacion", { headers: { "Cache-Control": "no-store" } });
}
