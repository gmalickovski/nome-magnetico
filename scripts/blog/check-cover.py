"""Verifica o HTML servido pelo candidato: python scripts/blog/check-cover.py URL CAPA ALT."""
import json
import sys
from html.parser import HTMLParser
from urllib.parse import urlsplit
from urllib.request import urlopen


class Article(HTMLParser):
    def __init__(self):
        super().__init__()
        self.meta = {}
        self.images = []
        self.schemas = []
        self.schema = False

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "meta":
            self.meta[attrs.get("property") or attrs.get("name")] = attrs.get("content")
        if tag == "img":
            self.images.append((attrs.get("src"), attrs.get("alt")))
        if tag == "script":
            self.schema = attrs.get("type") == "application/ld+json"

    def handle_endtag(self, tag):
        if tag == "script":
            self.schema = False

    def handle_data(self, data):
        if self.schema:
            self.schemas.append(json.loads(data))


url, cover, alt = sys.argv[1:]
if urlsplit(url).hostname not in ("localhost", "127.0.0.1"):
    sys.exit("Use o candidato local.")
article = Article()
with urlopen(url, timeout=30) as response:
    article.feed(response.read().decode())
assert "max-image-preview:large" in article.meta["robots"]
assert article.meta["og:image"] == cover
assert article.meta["og:image:alt"] == alt
assert (cover, alt) in article.images
assert any(s.get("@type") == "BlogPosting" and s.get("image") == cover for s in article.schemas)
print("Capa, texto alternativo, robots, Open Graph e BlogPosting conferidos.")
