import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  test: {
    // Las pruebas cubren el Coach IA como si el servidor estuviera disponible.
    // En la build estática de GitHub Pages queda desactivado por defecto.
    env: { VITE_COACH_AI_ENABLED: "true" },
    environment: "jsdom",
    globals: true,
    setupFiles: ["./src/test/setup.ts"],
    include: ["src/**/*.{test,spec}.{ts,tsx}"],
  },
  resolve: {
    alias: { "@": path.resolve(__dirname, "./src") },
  },
});
