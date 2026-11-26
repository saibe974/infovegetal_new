import { fileURLToPath } from 'node:url';
import { wayfinder } from '@laravel/vite-plugin-wayfinder';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { codeInspectorPlugin } from 'code-inspector-plugin';
import laravel from 'laravel-vite-plugin';
import { defineConfig } from 'vite';

export default defineConfig({
    plugins: [
        // Dev uniquement : Alt+Shift + survol affiche le fichier du composant, clic l'ouvre dans l'éditeur.
        codeInspectorPlugin({
            bundler: 'vite',
            editor: 'code',
            // Reste actif après un clic : la case « Inspecter » de la Debugbar pilote l'activation.
            autoToggle: false,
            injectTo: fileURLToPath(new URL('./resources/js/app.tsx', import.meta.url)),
        }),
        laravel({
            input: ['resources/css/app.css', 'resources/js/app.tsx'],
            ssr: 'resources/js/ssr.tsx',
            refresh: true,
        }),
        react(),
        tailwindcss(),
        wayfinder({
            formVariants: true,
        }),
    ],
    esbuild: {
        jsx: 'automatic',
    },
    server: {
        host: 'localhost',
        watch: {
            // Wayfinder writes modules before prepending their imports.
            awaitWriteFinish: { stabilityThreshold: 300, pollInterval: 100 },
        },
        cors: {
            origin: 'http://localhost:8000',
        },
        hmr: {
            host: 'localhost',
        },
    },
});
