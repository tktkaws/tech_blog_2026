import { type CollectionEntry, getCollection } from 'astro:content';

export type TilEntry = CollectionEntry<'til'>;
export const TIL_INITIAL_LIMIT = 10;

export function filterTilByTag(entries: TilEntry[], slug: string) {
	return entries.filter((entry) => entry.data.tags.some((tag) => tag.slug === slug));
}

/** 学んだ日の新しい順。同じ日は公開日時の新しい順。 */
export async function getSortedTilEntries(): Promise<TilEntry[]> {
	return (await getCollection('til')).sort((a, b) => {
		const byDate = new Date(b.data.date).valueOf() - new Date(a.data.date).valueOf();
		if (byDate !== 0) return byDate;
		return new Date(b.data.publishedAt).valueOf() - new Date(a.data.publishedAt).valueOf();
	});
}

/** TIL で使われているタグだけを、タイトル順で返す。 */
export function getUsedTilTags(entries: TilEntry[]) {
	const bySlug = new Map<string, { title: string; slug: string }>();
	for (const entry of entries) {
		for (const tag of entry.data.tags) {
			if (!bySlug.has(tag.slug)) bySlug.set(tag.slug, { title: tag.title, slug: tag.slug });
		}
	}
	return [...bySlug.values()].sort((a, b) => a.title.localeCompare(b.title, 'ja'));
}
