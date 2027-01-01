import { defineConfig } from "vite";
export default defineConfig({
  publicDir: "../web/public",
  base: "./",
  build: { target: "safari16", modulePreload: { polyfill: false } },
});
