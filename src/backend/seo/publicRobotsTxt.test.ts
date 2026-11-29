import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PUBLIC_ROBOTS_TXT } from './publicRobotsTxt.ts';

describe('publicRobotsTxt', () => {
  it('preserva Sitemap e disallows da área logada', () => {
    assert.match(PUBLIC_ROBOTS_TXT, /Sitemap: https:\/\/www\.nomemagnetico\.com\.br\/sitemap\.xml/);
    assert.match(PUBLIC_ROBOTS_TXT, /Disallow: \/app\//);
    assert.doesNotMatch(
      PUBLIC_ROBOTS_TXT,
      /^User-agent: \*\nAllow: \/\nDisallow: \/\s*$/m
    );
  });

  it('todo grupo de robô mantém a área logada bloqueada (DEV-361)', () => {
    // Grupo = linhas User-agent seguidas das regras. O robô obedece só ao grupo mais específico.
    const groups: { agents: string[]; rules: string[] }[] = [];
    let readingAgents = false;
    for (const line of PUBLIC_ROBOTS_TXT.split(/\r?\n/).map((l) => l.trim())) {
      if (!line || line.startsWith('#') || line.startsWith('Sitemap:')) continue;
      if (line.startsWith('User-agent:')) {
        if (!readingAgents) groups.push({ agents: [], rules: [] });
        groups.at(-1)!.agents.push(line.slice('User-agent:'.length).trim());
        readingAgents = true;
      } else {
        groups.at(-1)!.rules.push(line);
        readingAgents = false;
      }
    }

    assert.ok(!groups.some((g) => g.agents.some((a) => a === 'Googlebot' || a === 'Bingbot')));
    for (const group of groups) {
      if (group.rules.includes('Disallow: /')) continue;
      for (const path of ['/app/', '/admin/', '/api/', '/auth/']) {
        assert.ok(group.rules.includes(`Disallow: ${path}`), `${group.agents.join()} sem ${path}`);
      }
    }
  });
});
