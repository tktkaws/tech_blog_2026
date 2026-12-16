export type Heading = {
	depth: 2 | 3;
	slug: string;
	text: string;
};

/** Add sequential fragment identifiers to ordered-list items in article content. */
export function withOrderedListIds(html: string): string {
	let counter = 0;
	const lists: string[] = [];
	return html.replace(/<\/?(?:ol|ul)\b[^>]*>|<li\b[^>]*>/gi, (tag) => {
		const list = tag.match(/^<(\/?)(ol|ul)\b/i);
		if (list) {
			if (list[1]) lists.pop();
			else lists.push(list[2].toLowerCase());
			return tag;
		}
		if (lists.at(-1) !== 'ol') return tag;
		counter += 1;
		if (/\bid\s*=/i.test(tag)) return tag;
		return tag.replace(/>$/, ` id="ref-${counter}">`);
	});
}

const referenceSkipTags = new Set(['a', 'code', 'pre', 'script', 'style', 'textarea']);

/** Turn citation text such as `[1]` into a link to `id="ref-1"`. */
export function withReferenceLinks(html: string): string {
	const targets = new Set([...html.matchAll(/\bid=(["'])ref-(\d+)\1/gi)].map((match) => match[2]));
	if (targets.size === 0 || !/\[\d+\]/.test(html)) return html;

	let result = '';
	let cursor = 0;
	const skip = new Map<string, number>();
	const pattern = /<!--[\s\S]*?-->|<\/?([a-zA-Z][\w:-]*)\b[^>]*>|\[(\d+)\]/g;

	for (const match of html.matchAll(pattern)) {
		const start = match.index ?? 0;
		result += html.slice(cursor, start);
		cursor = start + match[0].length;

		const number = match[2];
		if (number) {
			const inSkipped = [...skip.values()].some((depth) => depth > 0);
			result += !inSkipped && targets.has(number) ? `<a href="#ref-${number}">[${number}]</a>` : match[0];
			continue;
		}

		result += match[0];
		const name = match[1]?.toLowerCase();
		if (!name || !referenceSkipTags.has(name)) continue;
		if (match[0].startsWith('</')) skip.set(name, Math.max(0, (skip.get(name) ?? 0) - 1));
		else if (!match[0].endsWith('/>')) skip.set(name, (skip.get(name) ?? 0) + 1);
	}

	return result + html.slice(cursor);
}

/** Extract h2/h3 headings and ensure each has an id for in-page links. */
export function withHeadingIds(html: string): { html: string; headings: Heading[] } {
	const headings: Heading[] = [];
	let counter = 0;

	const htmlWithIds = html.replace(
		/<h([23])([^>]*)>([\s\S]*?)<\/h\1>/gi,
		(_full, level: string, attrs: string, inner: string) => {
			const depth = Number(level) as 2 | 3;
			const text = inner.replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
			const idMatch = attrs.match(/\bid=["']([^"']+)["']/i);
			let slug = idMatch?.[1];
			let nextAttrs = attrs;

			if (!slug) {
				counter += 1;
				slug = `heading-${counter}`;
				nextAttrs = attrs.trim() ? `${attrs} id="${slug}"` : ` id="${slug}"`;
			}

			if (text) {
				headings.push({ depth, slug, text });
			}

			return `<h${level}${nextAttrs}>${inner}</h${level}>`;
		},
	);

	return { html: htmlWithIds, headings };
}

function decodeHtmlEntities(text: string): string {
	return text
		.replace(/&nbsp;/g, ' ')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#39;/g, "'")
		.replace(/&amp;/g, '&');
}

function languageFromAttrs(...attrs: string[]): string {
	const match = attrs.join(' ').match(/language-([\w+#.-]+)/i);
	return match?.[1]?.toLowerCase() ?? 'plaintext';
}

/** Highlight `<pre><code>` blocks. `highlight` receives decoded source and the language class. */
export async function transformCodeBlocks(
	html: string,
	highlight: (code: string, lang: string) => Promise<string>,
): Promise<string> {
	const codeBlockPattern = /(?:<div\b([^>]*\bdata-filename\s*=\s*(?:"[^"]*"|'[^']*')[^>]*)>\s*)?<pre([^>]*)>\s*<code([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi;
	const matches = [...html.matchAll(codeBlockPattern)];

	if (matches.length === 0) {
		return html;
	}

	const replacements = await Promise.all(
		matches.map(async (match) => {
			const [full, wrapperAttrs, preAttrs = '', codeAttrs = '', rawCode = ''] = match;
			const lang = languageFromAttrs(preAttrs, codeAttrs);
			let highlighted = await highlight(decodeHtmlEntities(rawCode), lang);
			if (wrapperAttrs !== undefined) {
				const filename = wrapperAttrs.match(/\bdata-filename\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
				const title = decodeHtmlEntities(filename?.[1] ?? filename?.[2] ?? '').trim();
				if (title) {
					const safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
					highlighted = `<div class="code-block"><span class="code-block__filename">${safeTitle}</span>${highlighted}</div>`;
				}
				highlighted = `<div${wrapperAttrs}>${highlighted}`;
			}
			return { full, highlighted };
		}),
	);

	let result = html;
	for (const { full, highlighted } of replacements) {
		result = result.replace(full, () => highlighted);
	}

	return result;
}

function stillImageUrl(value: string): { still: string; original: string } | undefined {
	const original = decodeHtmlEntities(value);
	let url: URL;
	try {
		url = new URL(original);
	} catch {
		return;
	}
	if (url.hostname !== 'images.microcms-assets.io') return;
	const isGif = /(?:\.|%2e)gif$/i.test(url.pathname) || url.searchParams.get('fm') === 'gif';
	if (!isGif) return;
	url.searchParams.delete('auto');
	url.searchParams.set('fm', 'png');
	url.searchParams.set('frame', '1');
	return { still: url.href, original };
}

function encodeAttr(value: string): string {
	return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

/** Point microCMS GIF images at the first frame, and keep the GIF address for playback. */
export function withMicrocmsGifStills(html: string): string {
	return html.replace(/<img\b[^>]*?>/gi, (tag) => {
		const srcMatch = tag.match(/\bsrc\s*=\s*(["'])([^"']+)\1/i);
		if (!srcMatch) return tag;
		const image = stillImageUrl(srcMatch[2]);
		if (!image) return tag;
		let next = tag.replace(srcMatch[0], `src="${encodeAttr(image.still)}"`);
		if (!/\bdata-gif-src\s*=/i.test(next)) {
			next = next.replace(/<img\b/i, `<img data-gif-src="${encodeAttr(image.original)}"`);
		}
		return next.replace(/\bsrcset\s*=/i, 'data-gif-srcset=');
	});
}
