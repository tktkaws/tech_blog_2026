import { withGifPosters } from './article-gifs';
import {
	type Heading,
	highlightCodeBlocks,
	withHeadingIds,
	withOrderedListIds,
	withReferenceLinks,
} from './microcms';

/** Convert a microCMS body into display HTML and its table-of-contents headings. */
export async function renderArticleBody(
	body: string,
	page: URL,
): Promise<{ html: string; headings: Heading[] }> {
	const { html: htmlWithIds, headings } = withHeadingIds(body);
	const html = await withGifPosters(
		withReferenceLinks(withOrderedListIds(await highlightCodeBlocks(htmlWithIds))),
		page,
	);
	return { html, headings };
}
