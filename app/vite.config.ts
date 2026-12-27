import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { viteSingleFile } from "vite-plugin-singlefile";

const pwa = VitePWA({
  registerType: "autoUpdate",
  includeAssets: ["icon.svg", "icon-192.png"],
  manifest: {
    name: "투자 선행지표", short_name: "선행지표", lang: "ko", description: "섹터와 ETF에 투자할 때 참고할 선행지표",
    start_url: "./", scope: "./", display: "standalone", background_color: "#ffffff", theme_color: "#e6f2ec",
    icons: [
      { src: "icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  },
  workbox: {
    globPatterns: ["**/*.{js,css,html,svg,png}"],
    runtimeCaching: [
      { urlPattern: ({ url }) => url.pathname.endsWith("/data/snapshot.json"), handler: "NetworkFirst", options: { cacheName: "snapshot", networkTimeoutSeconds: 5 } },
      { urlPattern: /^https:\/\/fonts\.googleapis\.com\//, handler: "StaleWhileRevalidate", options: { cacheName: "font-css" } },
      { urlPattern: /^https:\/\/fonts\.gstatic\.com\//, handler: "CacheFirst", options: { cacheName: "font-files", cacheableResponse: { statuses: [0, 200] }, expiration: { maxEntries: 400, maxAgeSeconds: 31_536_000 } } },
    ],
  },
});

// preview 모드는 서비스 워커 없이 파일 하나로 만든다. 저장소 밖에서 화면만 미리 볼 때 쓴다.
export default defineConfig(({ mode }) => ({
  base: "./",
  plugins: mode === "preview" ? [react(), viteSingleFile()] : [react(), pwa],
  build: { outDir: mode === "preview" ? "dist-preview" : "dist", copyPublicDir: mode !== "preview" },
}));
