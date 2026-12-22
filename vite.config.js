import { defineConfig } from "vite";
import { resolve } from "path";

export default defineConfig({
  clearScreen: false,
  server: {
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  build: {
    target: ["es2021", "chrome105", "safari13"],
    minify: !process.env.TAURI_ENV_DEBUG ? "esbuild" : false,
    sourcemap: !!process.env.TAURI_ENV_DEBUG,
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        island: resolve(__dirname, "island.html"),
        lockscreen: resolve(__dirname, "lockscreen.html"),
        desktop_layer: resolve(__dirname, "desktop_layer.html"),
        tray_mixer: resolve(__dirname, "tray_mixer.html"),
        sound_widget: resolve(__dirname, "sound_widget.html"),
        beat_glow: resolve(__dirname, "beat_glow.html"),
        keycap_pet: resolve(__dirname, "keycap_pet.html"),
        onboarding: resolve(__dirname, "onboarding.html"),
        widgets_overlay: resolve(__dirname, "widgets_overlay.html"),
      },
    },
  },
});
