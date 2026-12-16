// Place any global data in this file.
// You can import this data from anywhere in your site by using the `import` keyword.

export const SITE_TITLE = 'Thinking in the Grey';
export const SITE_DESCRIPTION = 'Webアクセシビリティやフロントエンドに関する知識をまとめた学習記録です。';

export const SITE_NAV = [
	{ href: '/', label: 'Home' },
	{ href: '/til/', label: 'TIL' },
	{ href: '/about/', label: 'About' },
] as const;

export function isCurrentNav(href: string, pathname: string): boolean {
	const normalize = (path: string) => {
		if (path === '' || path === '/') return '/';
		return path.replace(/\/+$/, '');
	};

	return normalize(href) === normalize(pathname);
}
