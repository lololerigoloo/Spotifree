import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
    server: {
        host: '127.0.0.1',
        open: false,
        strictPort: true,
        headers: { 'X-Spotifree-Client': 'vite' },
        port: 5173,
    },
    plugins: [react()],
});
