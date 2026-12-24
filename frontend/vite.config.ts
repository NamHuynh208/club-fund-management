import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Bản demo (vite build --mode demo): cùng mã nguồn, vào từ demo/main.ts, phục vụ dưới /demo/
const demoEntry = {
  name: "demo-entry",
  enforce: "pre" as const,
  // src/index.css để `a {}`, `button {}` ngoài mọi layer nên đè mất text-white, w-auto... của Tailwind (chữ tối trên nền tối).
  // Trang thật giữ nguyên; bản demo xếp phần đó vào layer base. Sửa thẳng trong index.css rồi thì bỏ transform này.
  transform: (code: string, id: string) =>
    id.endsWith("/src/index.css") ? code.replace(/^\* \{/m, "@layer base {\n* {") + "\n}" : undefined,
  transformIndexHtml: { order: "pre" as const, handler: (html: string) => html.replace("/src/main.tsx", "/demo/main.ts") },
};

export default defineConfig(({ mode }) => ({
  ...(mode === "demo" && { base: "/demo/", build: { outDir: "dist/demo" } }),
  plugins: [mode === "demo" && demoEntry, react(), tailwindcss()],
  server: {
    host: true,
    allowedHosts: [".localtest.me"], // dev chung cookie Portal: mở http://quy.localtest.me:5173
    proxy: {
      "/api": "http://127.0.0.1:8000",
      "/admin": "http://127.0.0.1:8000",
    },
  },
}));