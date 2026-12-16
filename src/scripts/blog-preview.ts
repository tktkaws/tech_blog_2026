import { createBundledHighlighter } from 'shiki/core';
import { createJavaScriptRegexEngine } from 'shiki/engine/javascript';
import { SITE_TITLE } from '../consts';
import {
	type Heading,
	transformCodeBlocks,
	withHeadingIds,
	withMicrocmsGifStills,
	withOrderedListIds,
	withReferenceLinks,
} from '../lib/article-html';
import './image-lightbox';

const months = [
	'Jan.',
	'Feb.',
	'Mar.',
	'Apr.',
	'May',
	'Jun.',
	'Jul.',
	'Aug.',
	'Sep.',
	'Oct.',
	'Nov.',
	'Dec.',
] as const;

const shikiThemes = {
	light: 'github-dark-high-contrast',
	dark: 'github-dark-high-contrast',
} as const;

const languageLoaders = {
	astro: () => import('@shikijs/langs/astro'),
	css: () => import('@shikijs/langs/css'),
	diff: () => import('@shikijs/langs/diff'),
	glsl: () => import('@shikijs/langs/glsl'),
	html: () => import('@shikijs/langs/html'),
	javascript: () => import('@shikijs/langs/javascript'),
	jsx: () => import('@shikijs/langs/jsx'),
	json: () => import('@shikijs/langs/json'),
	markdown: () => import('@shikijs/langs/markdown'),
	shellscript: () => import('@shikijs/langs/shellscript'),
	sql: () => import('@shikijs/langs/sql'),
	svelte: () => import('@shikijs/langs/svelte'),
	tsx: () => import('@shikijs/langs/tsx'),
	typescript: () => import('@shikijs/langs/typescript'),
	vue: () => import('@shikijs/langs/vue'),
	xml: () => import('@shikijs/langs/xml'),
	yaml: () => import('@shikijs/langs/yaml'),
};

type PreviewLang = keyof typeof languageLoaders;

const languageAlias: Record<string, PreviewLang> = {
	astro: 'astro',
	bash: 'shellscript',
	cjs: 'javascript',
	css: 'css',
	cts: 'typescript',
	diff: 'diff',
	glsl: 'glsl',
	html: 'html',
	javascript: 'javascript',
	js: 'javascript',
	jsx: 'jsx',
	json: 'json',
	markdown: 'markdown',
	md: 'markdown',
	mjs: 'javascript',
	mts: 'typescript',
	sh: 'shellscript',
	shell: 'shellscript',
	shellscript: 'shellscript',
	sql: 'sql',
	svelte: 'svelte',
	ts: 'typescript',
	tsx: 'tsx',
	typescript: 'typescript',
	vue: 'vue',
	xml: 'xml',
	yaml: 'yaml',
	yml: 'yaml',
	zsh: 'shellscript',
};

const createHighlighter = createBundledHighlighter({
	themes: {
		'github-dark-high-contrast': () => import('@shikijs/themes/github-dark-high-contrast'),
	},
	langs: languageLoaders,
	engine: () => createJavaScriptRegexEngine(),
});

type Tag = {
	title: string;
	slug: string;
};

type CatalogPost = {
	id: string;
	title: string;
	publishedAt: string;
	tags: Tag[];
};

type Draft = {
	id?: string;
	title: string;
	body: string;
	publishedAt?: string;
	createdAt?: string;
	tags: Tag[];
};

let request: AbortController | undefined;
let generation = 0;
let shown = false;

function setStatus(message: string) {
	const status = document.querySelector('[data-preview-status]');
	if (!(status instanceof HTMLElement)) return;
	status.textContent = message;
	status.hidden = message.length === 0;
}

function clearArticle() {
	document.querySelector('[data-preview-body]')?.replaceChildren();
	for (const node of document.querySelectorAll('[data-preview-title]')) {
		node.textContent = '下書きプレビュー';
	}
	document.title = `下書きプレビュー | ${SITE_TITLE}`;
	fillDates('');
	fillTags([]);
	fillToc([]);
	const related = document.querySelector('[data-preview-related]');
	if (related instanceof HTMLElement) related.hidden = true;
}

function fail(message: string) {
	shown = false;
	clearArticle();
	setStatus(message);
}

function fillDates(iso: string) {
	const date = new Date(iso);
	const valid = iso.length > 0 && !Number.isNaN(date.valueOf());
	for (const node of document.querySelectorAll('[data-preview-date]')) {
		if (!(node instanceof HTMLTimeElement)) continue;
		if (!valid) {
			node.textContent = '';
			node.removeAttribute('datetime');
			continue;
		}
		node.dateTime = date.toISOString();
		node.textContent = `${months[date.getMonth()]} ${date.getFullYear()}`;
	}
}

function fillTags(tags: Tag[]) {
	for (const list of document.querySelectorAll('[data-preview-tags]')) {
		if (!(list instanceof HTMLElement)) continue;
		list.replaceChildren();
		list.hidden = tags.length === 0;
		for (const tag of tags) {
			const item = document.createElement('li');
			const link = document.createElement('a');
			link.href = `/tags/${tag.slug}/`;
			link.className = 'tag-link';
			link.textContent = tag.title;
			item.append(link);
			list.append(item);
		}
	}
}

function fillToc(headings: Heading[]) {
	for (const container of document.querySelectorAll('[data-preview-toc]')) {
		if (!(container instanceof HTMLElement)) continue;
		container.replaceChildren();
		if (headings.length === 0) {
			container.hidden = true;
			continue;
		}
		const headingId = container.dataset.previewToc === 'menu' ? 'article-menu-toc-heading' : 'toc-heading';
		const nav = document.createElement('nav');
		nav.className = 'toc';
		nav.setAttribute('aria-labelledby', headingId);
		const title = document.createElement('p');
		title.id = headingId;
		title.className = 'toc-title text-xl font-bold mb-4';
		title.textContent = 'Contents';
		const list = document.createElement('ol');
		for (const heading of headings) {
			const item = document.createElement('li');
			item.className = `depth-${heading.depth}`;
			const link = document.createElement('a');
			link.href = `#${heading.slug}`;
			link.textContent = `- ${heading.text}`;
			item.append(link);
			list.append(item);
		}
		nav.append(title, list);
		container.append(nav);
		container.hidden = false;
	}
}

function readCatalog(): CatalogPost[] {
	const node = document.getElementById('preview-posts');
	if (!node?.textContent) return [];
	try {
		const value: unknown = JSON.parse(node.textContent);
		if (!Array.isArray(value)) return [];
		return value.flatMap((item) => {
			if (!item || typeof item !== 'object') return [];
			const record = item as Record<string, unknown>;
			if (typeof record.id !== 'string' || typeof record.title !== 'string' || typeof record.publishedAt !== 'string') {
				return [];
			}
			return [{
				id: record.id,
				title: record.title,
				publishedAt: record.publishedAt,
				tags: tagsOf(record.tags),
			}];
		});
	} catch {
		return [];
	}
}

function fillRelated(currentId: string | undefined, tags: Tag[]) {
	const region = document.querySelector('[data-preview-related]');
	const heading = region?.querySelector('h2');
	const list = region?.querySelector('ul');
	if (!(region instanceof HTMLElement) || !(heading instanceof HTMLElement) || !(list instanceof HTMLElement)) return;

	const others = readCatalog().filter((post) => post.id !== currentId);
	const slugs = new Set(tags.map((tag) => tag.slug));
	const byNewest = (a: CatalogPost, b: CatalogPost) =>
		new Date(b.publishedAt).valueOf() - new Date(a.publishedAt).valueOf();
	const tagged = others
		.filter((post) => post.tags.some((tag) => slugs.has(tag.slug)))
		.sort(byNewest)
		.slice(0, 5);
	const posts = tagged.length >= 2 ? tagged : [...others].sort(byNewest).slice(0, 5);
	if (posts.length === 0) {
		region.hidden = true;
		return;
	}

	heading.textContent = tagged.length >= 2 ? 'Related Articles' : 'Latest Articles';
	list.replaceChildren();
	for (const post of posts) {
		const item = document.createElement('li');
		item.className = 'border-b border-border-muted';
		const link = document.createElement('a');
		link.href = `/blog/${post.id}/`;
		link.className = 'article-link grid grid-cols-2 gap-x-[2%] gap-y-2 items-start px-6 sm:px-10 lg:px-12 py-4 md:grid-cols-[60%_18%_18%] md:items-center md:gap-y-0';
		const title = document.createElement('p');
		title.className = 'col-span-2 m-0 font-display text-base font-bold leading-snug md:col-span-1';
		title.textContent = post.title;
		const year = document.createElement('p');
		year.className = 'm-0 text-sm tabular-nums';
		year.textContent = String(new Date(post.publishedAt).getFullYear());
		link.append(title, year);
		if (post.tags.length > 0) {
			const tagList = document.createElement('ul');
			tagList.className = 'm-0 flex flex-wrap justify-end gap-2 p-0 list-none text-sm';
			for (const tag of post.tags) {
				const tagItem = document.createElement('li');
				tagItem.className = 'tag';
				tagItem.textContent = tag.title;
				tagList.append(tagItem);
			}
			link.append(tagList);
		} else {
			link.append(document.createElement('span'));
		}
		item.append(link);
		list.append(item);
	}
	region.hidden = false;
}

function openExternalLinks(root: ParentNode) {
	for (const link of root.querySelectorAll('a[href]')) {
		if (!(link instanceof HTMLAnchorElement)) continue;
		if (link.protocol !== 'https:' && link.protocol !== 'http:') continue;
		if (link.hostname === window.location.hostname) continue;
		link.target = '_blank';
		link.relList.add('noopener', 'noreferrer');
	}
}

function tagsOf(value: unknown): Tag[] {
	if (!Array.isArray(value)) return [];
	return value.flatMap((tag) => {
		if (!tag || typeof tag !== 'object') return [];
		const record = tag as Record<string, unknown>;
		if (typeof record.title !== 'string' || typeof record.slug !== 'string') return [];
		if (!/^[\w.-]+$/.test(record.slug)) return [];
		return [{ title: record.title, slug: record.slug }];
	});
}

function parseDraft(value: unknown): Draft | undefined {
	if (!value || typeof value !== 'object') return;
	const record = value as Record<string, unknown>;
	if (typeof record.title !== 'string' || typeof record.body !== 'string') return;
	return {
		id: typeof record.id === 'string' ? record.id : undefined,
		title: record.title,
		body: record.body,
		publishedAt: typeof record.publishedAt === 'string' ? record.publishedAt : undefined,
		createdAt: typeof record.createdAt === 'string' ? record.createdAt : undefined,
		tags: tagsOf(record.tags),
	};
}

async function highlightBody(html: string): Promise<string> {
	const langs = new Set<PreviewLang>();
	for (const match of html.matchAll(/language-([\w+#.-]+)/gi)) {
		const lang = languageAlias[match[1]?.toLowerCase() ?? ''];
		if (lang) langs.add(lang);
	}
	if (langs.size === 0) {
		return transformCodeBlocks(html, async (code) => `<pre><code>${escapeCode(code)}</code></pre>`);
	}

	const highlighter = await createHighlighter({
		themes: ['github-dark-high-contrast'],
		langs: [...langs],
	});
	return transformCodeBlocks(html, async (code, lang) => {
		const resolved = languageAlias[lang] ?? 'plaintext';
		try {
			return highlighter.codeToHtml(code, { lang: resolved, themes: shikiThemes });
		} catch {
			return `<pre><code>${escapeCode(code)}</code></pre>`;
		}
	});
}

function escapeCode(code: string): string {
	return code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function render(draft: Draft, isCurrent: () => boolean) {
	const { html, headings } = withHeadingIds(draft.body);
	const highlighted = withReferenceLinks(withOrderedListIds(await highlightBody(html)));
	if (!isCurrent()) return;
	const body = document.querySelector('[data-preview-body]');
	if (!(body instanceof HTMLElement)) return;
	body.innerHTML = withMicrocmsGifStills(highlighted);
	openExternalLinks(body);
	document.querySelector('image-lightbox')?.bindImages();

	document.title = `${draft.title} | ${SITE_TITLE}`;
	for (const node of document.querySelectorAll('[data-preview-title]')) {
		node.textContent = draft.title;
	}
	fillDates(draft.publishedAt || draft.createdAt || '');
	fillTags(draft.tags);
	fillToc(headings);
	fillRelated(draft.id, draft.tags);
}

async function load() {
	const params = new URLSearchParams(window.location.search);
	const contentId = params.get('contentId');
	const draftKey = params.get('draftKey');
	if (!contentId || !draftKey || !/^[\w-]+$/.test(contentId)) {
		fail('プレビューには contentId と draftKey が必要です。');
		return;
	}

	const serviceDomain = import.meta.env.PUBLIC_MICROCMS_SERVICE_DOMAIN;
	const apiKey = import.meta.env.PUBLIC_MICROCMS_API_KEY;
	if (!serviceDomain || !apiKey) {
		fail('プレビュー用の設定がありません。');
		return;
	}

	const generationId = ++generation;
	request?.abort();
	const current = new AbortController();
	request = current;
	const isCurrent = () => generationId === generation && !current.signal.aborted;
	setStatus(shown ? '更新中' : '読み込み中');

	try {
		const url = new URL(`https://${serviceDomain}.microcms.io/api/v1/blogs/${contentId}`);
		url.searchParams.set('draftKey', draftKey);
		url.searchParams.set('depth', '1');
		const response = await fetch(url, {
			headers: { 'X-MICROCMS-API-KEY': apiKey },
			signal: current.signal,
		});
		if (!response.ok) throw new Error('preview request failed');
		const draft = parseDraft(await response.json());
		if (!isCurrent()) return;
		if (!draft) throw new Error('preview payload');
		await render(draft, isCurrent);
		if (!isCurrent()) return;
		shown = true;
		setStatus('');
	} catch (error) {
		if (!isCurrent()) return;
		if (error instanceof DOMException && error.name === 'AbortError') return;
		fail('下書きを取得できませんでした。');
	}
}

document.addEventListener('visibilitychange', () => {
	if (document.visibilityState === 'visible') void load();
});

void load();
