import { agentNative } from "@agent-native/core/vite";
import "dotenv/config";
import { reactRouter } from "@react-router/dev/vite";
import { defineConfig } from "vite";

const reactRouterPlugins = reactRouter as unknown as () => any[];
const agentNativePlugins = agentNative as unknown as (
  options?: Parameters<typeof agentNative>[0],
) => any[];
export default defineConfig({
  server: {
    fs: {
      deny: [".certification-seal-masters/**", "**/.certification-seal-masters/**", "server/seal-masters/**", "**/server/seal-masters/**", "server/certification-seal-data.ts"],
    },
  },
  optimizeDeps: {
    entries: [
      "app/entry.client.tsx",
      "app/root.tsx",
      "app/components/layout/{Layout,Sidebar}.tsx",
      "app/components/chat/ChatRouteContent.tsx",
      "app/routes/{home,chat.$threadId}.tsx",
    ],
  },
  plugins: [
    {
      name: "preview-module-cache-control",
      apply: "serve",
      config: () => ({ server: { headers: { "Cache-Control": "no-store" } } }),
    },
    ...reactRouterPlugins(),
    ...agentNativePlugins({
      ssrStubs: ["shiki"],
    }),
  ],
});
