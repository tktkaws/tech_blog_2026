import { parse, type DefaultTreeAdapterTypes } from 'parse5';

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;

export type OpenGraphImage = {
	url: string;
	width?: number;
	height?: number;
};

export type OpenGraph = {
	title: string;
	image: OpenGraphImage | null;
};

const cache = new Map<string, Promise<OpenGraph | null>>();

function isElement(node: Node): node is Element {
	return 'tagName' in node && 'attrs' in node;
}

function attribute(element: Element, name: string): string {
	return element.attrs.find((item) => item.name === name)?.value.trim() ?? '';
}

function walk(node: Node, visit: (element: Element) => void) {
	if (isElement(node)) visit(node);
	if (!('childNodes' in node)) return;
	for (const child of node.childNodes) walk(child, visit);
}

function absoluteHttpUrl(value: string, base: string): string | null {
	if (!value) return null;
	try {
		const url = new URL(value, base);
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
		return url.href;
	} catch {
		return null;
	}
}

function positiveNumber(value: string): number | undefined {
	const number = Number(value);
	return Number.isFinite(number) && number > 0 ? number : undefined;
}

function readOpenGraph(html: string, pageUrl: string): OpenGraph {
	const meta = new Map<string, string>();
	walk(parse(html), (element) => {
		if (element.tagName === 'title' && !meta.has('title')) {
			const text = element.childNodes
				.filter((child) => child.nodeName === '#text')
				.map((child) => child.value)
				.join('')
				.replace(/\s+/g, ' ')
				.trim();
			if (text) meta.set('title', text);
			return;
		}
		if (element.tagName !== 'meta') return;
		const key = (attribute(element, 'property') || attribute(element, 'name')).toLowerCase();
		const content = attribute(element, 'content');
		if (key && content && !meta.has(key)) meta.set(key, content);
	});

	const imageUrl = absoluteHttpUrl(
		meta.get('og:image') || meta.get('og:image:url') || meta.get('twitter:image') || meta.get('twitter:image:src') || '',
		pageUrl,
	);
	const width = positiveNumber(meta.get('og:image:width') || meta.get('twitter:image:width') || '');
	const height = positiveNumber(meta.get('og:image:height') || meta.get('twitter:image:height') || '');

	return {
		title: meta.get('og:title') || meta.get('title') || '',
		image: imageUrl ? { url: imageUrl, width, height } : null,
	};
}

async function loadOpenGraph(pageUrl: string): Promise<OpenGraph | null> {
	let target: URL;
	try {
		target = new URL(pageUrl);
	} catch {
		return null;
	}
	if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;

	try {
		const response = await fetch(target, {
			redirect: 'follow',
			signal: AbortSignal.timeout(8000),
			headers: {
				accept: 'text/html,application/xhtml+xml',
				'user-agent': 'Mozilla/5.0 (compatible; TILCard/1.0; +https://thinking-in-the-grey.pages.dev/)',
			},
		});
		if (!response.ok) return null;
		const type = response.headers.get('content-type') ?? '';
		if (!type.includes('text/html') && !type.includes('application/xhtml')) return null;
		const html = (await response.text()).slice(0, 500_000);
		return readOpenGraph(html, response.url || target.href);
	} catch {
		return null;
	}
}

export function fetchOpenGraph(pageUrl: string): Promise<OpenGraph | null> {
	const cached = cache.get(pageUrl);
	if (cached) return cached;
	const pending = loadOpenGraph(pageUrl);
	cache.set(pageUrl, pending);
	return pending;
}
