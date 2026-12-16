import assert from 'node:assert/strict';
import test from 'node:test';
import { blogAuthorBioHref, resolveBlogAuthor } from './blog-author';

test('links the resolved editor and preserves the current default byline', () => {
  assert.equal(blogAuthorBioHref(resolveBlogAuthor(' Claudia Delanni Vitoria ')), '/blog/sobre#autora');
  assert.equal(blogAuthorBioHref(resolveBlogAuthor()), '/blog/sobre#autora');
});

test('does not send other or organizational authors to the editor bio', () => {
  assert.equal(blogAuthorBioHref(resolveBlogAuthor('Outra Autora')), undefined);
  assert.equal(blogAuthorBioHref(resolveBlogAuthor('Nome Magnético')), undefined);
  assert.equal(blogAuthorBioHref({ type: 'Organization', name: 'Claudia Delanni Vitoria' }), undefined);
});
