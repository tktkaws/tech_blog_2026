import { bundledLanguages, codeToHtml } from 'shiki';
import { transformCodeBlocks } from './article-html';

export { type Heading, withHeadingIds, withOrderedListIds, withReferenceLinks } from './article-html';

// Same pair as astro.config.mjs markdown.shikiConfig.themes.
// Kept here so article HTML can be highlighted without loading the Astro config.
const shikiThemes = {
	light: 'github-dark-high-contrast',
	dark: 'github-dark-high-contrast',
} as const;

/** Strip HTML tags and collapse whitespace for meta descriptions. */
export function plainTextExcerpt(html: string, maxLength = 120): string {
	const text = html
		.replace(/<[^>]*>/g, ' ')
		.replace(/\s+/g, ' ')
		.trim();

	if (text.length <= maxLength) {
		return text;
	}

	return `${text.slice(0, maxLength).trimEnd()}…`;
}

/** Highlight microCMS `<pre><code>` blocks with Shiki. */
export async function highlightCodeBlocks(html: string): Promise<string> {
	return transformCodeBlocks(html, async (code, lang) => {
		const resolved = lang in bundledLanguages ? lang : 'plaintext';
		try {
			return await codeToHtml(code, {
				lang: resolved,
				themes: shikiThemes,
			});
		} catch {
			return await codeToHtml(code, {
				lang: 'plaintext',
				themes: shikiThemes,
			});
		}
	});
}
