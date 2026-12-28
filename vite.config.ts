// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// GitHub Pages publica el proyecto en https://<usuario>.github.io/Planificador-Carreras/
// El sitio se genera como página estática (sin servidor Node) con esa subruta.
const ROUTER_BASE_PATH = "/Planificador-Carreras";
const BASE_PATH = `${ROUTER_BASE_PATH}/`;

export default defineConfig({
  // Sin Nitro: no hay servidor que desplegar; solo archivos estáticos en dist/client.
  nitro: false,
  tanstackStart: {
    prerender: {
      enabled: true,
      crawlLinks: false,
    },
    router: {
      basepath: ROUTER_BASE_PATH,
      autoCodeSplitting: false,
      codeSplittingOptions: {
        defaultBehavior: [],
      },
    },
  },
  vite: {
    base: BASE_PATH,
    optimizeDeps: {
      include: [
        "@radix-ui/react-dialog",
        "@radix-ui/react-hover-card",
        "@radix-ui/react-select",
        "@radix-ui/react-slot",
        "@radix-ui/react-tooltip",
        "@tanstack/react-query",
        "@tanstack/react-router",
        "class-variance-authority",
        "clsx",
        "firebase/app",
        "firebase/auth",
        "firebase/firestore",
        "leaflet",
        "lucide-react",
        "recharts",
        "tailwind-merge",
      ],
    },
    server: {
      host: "0.0.0.0",
      port: 3000,
      allowedHosts: true,
      hmr: process.env["DISABLE_HMR"] !== "true",
      watch: process.env["DISABLE_HMR"] === "true" ? null : {},
    },
  },
});
