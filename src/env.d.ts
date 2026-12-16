/// <reference types="astro/client" />

interface ImportMetaEnv {
	readonly PUBLIC_MICROCMS_SERVICE_DOMAIN?: string;
	readonly PUBLIC_MICROCMS_API_KEY?: string;
}

type ColorScheme = 'light' | 'dark';

interface ColorSchemeController {
	STORAGE_KEY: string;
	resolve: () => ColorScheme;
	apply: (scheme: ColorScheme) => void;
	toggle: () => void;
}

interface Window {
	__colorScheme?: ColorSchemeController;
}
