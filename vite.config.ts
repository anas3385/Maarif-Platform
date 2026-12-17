import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import laravel from "laravel-vite-plugin";
import tailwind from "@tailwindcss/vite";
export default defineConfig({
    plugins: [
        laravel({ input: ["resources/js/app.ts"] }),
        vue({ template: { transformAssetUrls: { includeAbsolute: false } } }),
        tailwind(),
    ],
});
