"""Smoke da prévia com Chromium, fixture local e destinos públicos interceptados."""

import os
from pathlib import Path
from uuid import uuid4
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

admin = "http://admin.localhost:4394"
public = "http://127.0.0.1:4394"
canonical = "https://www.nomemagnetico.com.br"
body = """## Começo

Número de Expressão. [Dentro](#final) e [fora da lista](/ops/users).

## Meio

[Blog](/blog). [Externo](https://example.org/).

## Final

Fim."""
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.getenv("CHROMIUM_BIN", "/usr/bin/chromium"),
        args=["--no-sandbox", "--no-proxy-server"],
    )
    for width in (390, 1440):
        ctx = browser.new_context(
            viewport={"width": width, "height": 900}, color_scheme="dark"
        )
        refs = []

        def intercept(route):
            # Exercita o onload público sem depender de Google Fonts na fixture.
            if urlparse(
                route.request.url
            ).hostname == "fonts.googleapis.com" and route.request.frame.url.startswith(
                public
            ):
                css = (
                    Path("public/fonts/blog-preview.css")
                    .read_text()
                    .replace("./", public + "/fonts/")
                )
                return route.fulfill(content_type="text/css", body=css)
            if route.request.url.startswith(canonical + "/"):
                refs.append(route.request.headers.get("referer"))
                return route.fulfill(status=200, body="Destino público de fixture")
            if urlparse(route.request.url).hostname in ("127.0.0.1", "admin.localhost"):
                return route.continue_()
            return route.abort()

        ctx.route("**/*", intercept)
        ctx.add_init_script("localStorage.setItem('blog-theme','dark')")
        ctx.add_cookies(
            [
                {
                    "name": "nome-magnetico-auth-access-token",
                    "value": "fixture-staff",
                    "url": admin,
                }
            ]
        )
        page = ctx.new_page()
        page.goto(admin + "/blog")
        expect(page.locator("html")).not_to_have_attribute("data-blog-theme", "light")
        assert (
            page.evaluate("getComputedStyle(document.body).backgroundColor")
            == "rgb(26, 26, 26)"
        )
        response = page.goto(public + "/blog/artigo-0")
        assert 'data-blog-theme="light"' in response.text()
        expect(page.locator("html")).to_have_attribute("data-blog-theme", "light")
        assert page.evaluate("""async () => {
            await document.fonts.ready;
            const link = document.querySelector('link[href^="https://fonts.googleapis.com/css"]');
            return link.media === 'all' && !!link.sheet &&
              getComputedStyle(document.querySelector('article h1')).fontFamily.includes('Cinzel') &&
              ['Cinzel','Inter'].every(name => [...document.fonts].some(f=>f.family===name && f.status==='loaded'));
        }""")
        payload = {
            "slug": "tema-" + uuid4().hex,
            "title": "Tema da prévia",
            "description": "Resumo",
            "content_markdown": body,
        }
        res = ctx.request.post(admin + "/api/ops/blog", data=payload)
        assert res.status == 201, res.text()
        path = "/blog/" + res.json()["post"]["id"] + "/previa"
        response = page.goto(admin + path)
        assert 'data-blog-theme="light"' in response.text()
        assert response.headers["referrer-policy"] == "no-referrer"
        assert (
            "noindex" in response.headers["x-robots-tag"]
            and "no-store" in response.headers["cache-control"]
        )
        assert "script-src" in response.headers["content-security-policy"]
        expect(page.locator("html")).to_have_attribute("data-blog-theme", "light")
        fonts = page.evaluate("""async () => {
            await document.fonts.ready;
            const names = [document.body, document.querySelector('article h1')].map(e=>getComputedStyle(e).fontFamily);
            const loaded = [...document.fonts].filter(f=>f.status==='loaded').map(f=>f.family);
            const css = [...document.styleSheets].filter(s=>s.href?.endsWith('/fonts/blog-preview.css') && !s.disabled && s.cssRules.length===4);
            return {names,loaded,css:css.length};
        }""")
        assert (
            fonts["css"] == 1
            and "Inter" in fonts["names"][0]
            and "Cinzel" in fonts["names"][1]
        ), fonts
        assert {"Inter", "Cinzel"}.issubset(set(fonts["loaded"])), fonts
        for link in page.locator("a[href]").all():
            href = link.get_attribute("href")
            assert href.startswith(("#", canonical + "/")), href
        expect(page.locator(".blog-breadcrumb a").first).to_have_attribute(
            "href", canonical + "/"
        )
        expect(page.locator("a[data-glossary-slug]").first).to_have_attribute(
            "href", canonical + "/glossario/numero-de-expressao"
        )
        assert page.locator('a[href^="' + canonical + '/blog/artigo-"]').count()
        for label in ("fora da lista", "Externo"):
            assert page.get_by_text(label, exact=True).get_attribute("href") is None
        page.get_by_role("link", name="Dentro", exact=True).click()
        expect(page).to_have_url(admin + path + "#final")
        if width == 390:
            page.get_by_text("Índice do artigo", exact=True).click()
        page.locator('a[href="#meio"]:visible').first.click()
        expect(page).to_have_url(admin + path + "#meio")
        page.locator(".blog-breadcrumb a").first.click()
        expect(page).to_have_url(canonical + "/")
        assert refs and all(r is None for r in refs), refs
        print(width, fonts, "tema, navegação e referrer OK", flush=True)
        ctx.close()
    browser.close()
