import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";

const policy: Plugin = {
  name: "hosted-content-policy",
  transformIndexHtml: () => [{
    tag: "meta",
    attrs: { "http-equiv": "Content-Security-Policy", content: "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'" },
    injectTo: "head-prepend",
  }],
};

export default defineConfig(({ mode }) => ({
  plugins: [react(), tailwindcss(), mode === "hosted" && policy],
  base: mode === "hosted" ? "./" : "/",
  publicDir: mode === "hosted" ? "hosted" : "public",
  server: {
    host: "127.0.0.1",
    proxy: { "/api": { target: "http://127.0.0.1:8765", changeOrigin: true } },
  },
  build: { chunkSizeWarningLimit: 900, outDir: mode === "hosted" ? "dist-hosted" : "dist" },
}));
