import { defineConfig } from 'vite';
// All 19 languages switch offline at runtime. Fonts are local and fetched on demand.
export default defineConfig({ build: { assetsInlineLimit: 0 } });
