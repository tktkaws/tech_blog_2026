import assert from 'node:assert/strict';
import test from 'node:test';
import { withOrderedListIds, withReferenceLinks } from '../src/lib/article-html.ts';

test('citation markers link to the matching ordered-list id', () => {
	const html = withReferenceLinks(
		withOrderedListIds('<p>基準です[1]。補足は[2]です。</p><ol><li>一つ</li><li>二つ</li></ol>'),
	);
	assert.match(html, /<p>基準です<a href="#ref-1">\[1\]<\/a>。補足は<a href="#ref-2">\[2\]<\/a>です。<\/p>/);
	assert.match(html, /<li id="ref-1">一つ<\/li>/);
});

test('markers without a matching reference stay as text', () => {
	const html = withReferenceLinks(withOrderedListIds('<p>配列[1]と[3]</p><ol><li>一つ</li></ol>'));
	assert.match(html, /配列<a href="#ref-1">\[1\]<\/a>と\[3\]/);
});

test('existing citation links, code, and attributes are left unchanged', () => {
	const source = [
		'<p>既出<a href="#ref-1">[1]</a>と<code>[2]</code></p>',
		'<pre><code>list[1]</code></pre>',
		'<p><a href="https://example.com">外部[1]</a></p>',
		'<img alt="図[1]" src="a.png">',
		'<ol><li>一つ</li><li>二つ</li></ol>',
	].join('');
	const html = withReferenceLinks(withOrderedListIds(source));
	assert.equal(html.match(/<a href="#ref-1">/g)?.length, 1);
	assert.match(html, /<code>\[2\]<\/code>/);
	assert.match(html, /<code>list\[1\]<\/code>/);
	assert.match(html, /外部\[1\]/);
	assert.match(html, /alt="図\[1\]"/);
});
