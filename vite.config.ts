import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import path from 'path';

export default defineConfig({
	base: '/Lumina/',
	plugins: [
		react(),
		VitePWA({
			registerType: 'autoUpdate',
			includeAssets: ['icons/lumina-icon__light__64.svg', 'icons/lumina-icon__light__180.png'],
			workbox: { globPatterns: ['**/*.{js,css,html,woff2}'] },
			manifest: {
				name: 'Lumina',
				short_name: 'Lumina',
				description: 'Flashcards for languages & development',
				theme_color: '#07090e',
				background_color: '#07090e',
				display: 'standalone',
				icons: [
					{ src: './icons/lumina-icon__light__192.png', sizes: '192x192', type: 'image/png' },
					{ src: './icons/lumina-icon__light__512.png', sizes: '512x512', type: 'image/png', purpose: 'any maskable' },
				],
			},
		}),
	],
	resolve: {
		alias: {
			'@': path.resolve(__dirname, 'src'),
		},
	},
	css: {
		preprocessorOptions: {
			scss: {
				loadPaths: [path.resolve(__dirname, 'src/styles/mixins')],
				additionalData: `
                @use "breakpoints" as *;
                @use "hover" as *;
                @use "font-face" as *;
            `,
			},
		},
	},
});
