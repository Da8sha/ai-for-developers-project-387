import { defineConfig } from "vite";

export default defineConfig({
  server: {
    port: Number(process.env.PORT ?? 5173),
    proxy: {
      "/api": {
        target: "http://localhost:3000",
        changeOrigin: true,
      },
    },
  },
  preview: {
    port: Number(process.env.PORT ?? 4173),
    host: "127.0.0.1",
    strictPort: true,
  },
  build: {
    outDir: "dist",
  },
});
