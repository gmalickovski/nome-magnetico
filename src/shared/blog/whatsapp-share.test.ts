import assert from 'node:assert/strict';
import { test } from 'node:test';
import { blogWhatsAppShareHref } from './whatsapp-share';

test('WhatsApp gets only the public title and canonical article URL', () => {
  const destination = new URL(blogWhatsAppShareHref('nome-social', 'Nome & coração: 50%')!);
  assert.equal(destination.origin + destination.pathname, 'https://wa.me/');
  assert.deepEqual([...destination.searchParams.keys()], ['text']);
  assert.equal(destination.searchParams.get('text'), 'Nome & coração: 50%\nhttps://www.nomemagnetico.com.br/blog/nome-social');
});

test('slug delimiters cannot add a query, anchor or change the destination', () => {
  const destination = new URL(blogWhatsAppShareHref('um/a?t=x#fim', 'Título')!);
  const article = new URL(destination.searchParams.get('text')!.split('\n')[1]);
  assert.equal(article.pathname, '/blog/um%2Fa%3Ft%3Dx%23fim');
  assert.equal(article.search, '');
  assert.equal(article.hash, '');
  assert.equal(blogWhatsAppShareHref('..', 'Título'), undefined);
});
