import { marked, type Token } from 'marked';

function plain(token: Token): string {
  if (token.type === 'html') return '';
  if ('tokens' in token && token.tokens) return token.tokens.map(plain).join('');
  if ('items' in token) return token.items.map(plain).join(' ');
  return 'text' in token ? String(token.text) : ' ';
}

export function excerpt(markdown?: string | null): string {
  const text = marked.lexer(markdown ?? '').map(plain).join(' ').replace(/\s+/g, ' ').trim();
  if (text.length <= 160) return text;
  return text.slice(0, 161).replace(/\s+\S*$/, '').slice(0, 160);
}
