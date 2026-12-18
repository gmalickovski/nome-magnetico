import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { orderBlogPosts } from './order-posts';

describe('orderBlogPosts', () => {
  it('orders by publication descending, breaks ties by slug, and leaves input unchanged', () => {
    const posts = [
      { slug: 'z', published_at: '2026-12-01' },
      { slug: 'featured-old', published_at: '2026-11-01', is_featured: true },
      { slug: 'a', published_at: '2026-12-01' },
      { slug: 'new', published_at: '2026-12-16' },
      { slug: 'unknown', published_at: null },
    ];
    assert.deepEqual(orderBlogPosts(posts).map(post => post.slug), ['new', 'a', 'z', 'featured-old', 'unknown']);
    assert.equal(posts[0].slug, 'z');
  });
});
