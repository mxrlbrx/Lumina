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
			includeAssets: ['favicon.ico', 'lumina-icon__light__192.png', 'lumina-icon__light__512.png'],
			manifest: {
				name: 'Lumina',
				short_name: 'Lumina',
				description: 'Flashcards for languages & development',
				theme_color: '#0f172a',
				background_color: '#ffffff',
				display: 'standalone',
				orientation: 'portrait',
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
