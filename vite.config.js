import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Environment driven options (used by the Docker dev container).
// Locally everything falls back to the previous defaults.
const port = Number(process.env.VITE_PORT || 3000);
const hmrPort = Number(process.env.VITE_HMR_PORT || port);
const usePolling = process.env.VITE_USE_POLLING === "true";
const hmrHost = process.env.VITE_HMR_HOST || undefined;

const allowedHosts = (() => {
  const raw = process.env.VITE_ALLOWED_HOSTS;
  if (!raw) return true;
  if (raw === "true") return true;
  return raw
    .split(",")
    .map((host) => host.trim())
    .filter(Boolean);
})();

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: "0.0.0.0",
    port,
    strictPort: true,
    allowedHosts,
    watch: {
      // Required on Docker Desktop (Windows/macOS) to detect file changes
      usePolling,
    },
    hmr: {
      port: hmrPort,
      host: hmrHost,
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('lucide-react') || id.includes('framer-motion')) {
              return 'vendor-icons';
            }
            return 'vendor-react';
          }
          if (id.includes('/games/')) {
            return 'c64-raw-games';
          }
          if (
            id.includes('?raw') ||
            id.includes('/engine/') ||
            id.includes('/docs/')
          ) {
            return 'c64-raw-engine';
          }
          if (
            id.includes('/src/utils/frogPresets') ||
            id.includes('/src/utils/f1Presets') ||
            id.includes('/src/utils/dkPresets') ||
            id.includes('/src/utils/charsetData') ||
            id.includes('/assets/')
          ) {
            return 'c64-presets-assets';
          }
          if (id.includes('/src/data/c64Catalog')) {
            return 'c64-catalog';
          }
          if (id.includes('/src/components/monitor/')) {
            return 'c64-monitor-sims';
          }
          if (
            id.includes('/src/utils/codegen/') ||
            id.includes('/src/utils/legoCodegen') ||
            id.includes('/src/data/lego') ||
            id.includes('/src/data/classicManifestPresets')
          ) {
            return 'c64-lego';
          }
          if (
            id.includes('/src/utils/acmeAssembler') ||
            id.includes('/src/utils/c64Emulator') ||
            id.includes('/src/utils/c64AssetIR') ||
            id.includes('/src/utils/agentMeshEngine')
          ) {
            return 'c64-engine';
          }
          return undefined;
        },
      },
    },
  },
});
