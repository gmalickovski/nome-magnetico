from playwright.sync_api import sync_playwright, expect
from urllib.parse import urlparse
from uuid import uuid4
import os

admin = "http://admin.localhost:4394"
public = "http://127.0.0.1:4394"
with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=os.environ.get("CHROMIUM_BIN", "/usr/bin/chromium"),
        args=["--no-sandbox", "--no-proxy-server"],
    )
    for w, h in [(390, 844), (1440, 900)]:
        ctx = browser.new_context(viewport=dict(width=w, height=h))
        ctx.route(
            "**/*",
            lambda r: (
                r.continue_()
                if urlparse(r.request.url).hostname in ("admin.localhost", "127.0.0.1")
                else r.abort()
            ),
        )
        ctx.add_cookies(
            [
                dict(
                    name="nome-magnetico-auth-access-token",
                    value="fixture-staff",
                    url=admin,
                )
            ]
        )
        page = ctx.new_page()
        page.set_default_timeout(12000)
        page.goto(admin + "/")
        if w == 390:
            page.get_by_role("button", name="Blog", exact=True).click()
        else:
            page.get_by_role("link", name="Blog", description="Blog", exact=True).click()
        expect(page).to_have_url(admin + "/blog")
        slug = "revisao-" + uuid4().hex
        title = "Rascunho " + slug
        page.get_by_role("button", name="Novo rascunho").click()
        page.get_by_label("Título", exact=True).fill(title)
        page.get_by_label("Slug").fill(slug)
        page.get_by_label("Resumo").fill("Resumo da revisão")
        page.get_by_label("Conteúdo em Markdown").fill(
            "# Título duplicado\n\n## Seção\n\nTexto"
        )
        page.get_by_role("button", name="Salvar rascunho").click()
        expect(page.get_by_role("status")).to_have_text("Rascunho salvo.")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.reload()
        page.locator("astro-island:not([ssr])").filter(
            has=page.get_by_label("Buscar por título")
        ).wait_for()
        page.get_by_label("Buscar por título").fill(title)
        page.get_by_role("listitem").filter(has_text=title).get_by_role(
            "button", name="Editar", exact=True
        ).click()
        expect(page.get_by_label("Título", exact=True)).to_have_value(title)
        page.get_by_label("Conteúdo em Markdown").fill(
            "# Título duplicado\n\n## Seção\n\nTexto revisado"
        )
        page.get_by_role("button", name="Salvar rascunho").click()
        preview = page.get_by_role("link", name="Abrir prévia salva")
        expect(preview).to_be_visible()
        path = preview.get_attribute("href")
        page.screenshot(path=f"/tmp/dev394-editor-{w}.png")
        with page.expect_popup() as opened:
            preview.click()
        tab = opened.value
        expect(tab.get_by_role("heading", name=title, exact=True)).to_be_visible()
        expect(tab.locator("h2#secao")).to_have_text("Seção")
        expect(tab.get_by_text("Texto revisado", exact=True)).to_be_visible()
        assert tab.locator("h1").count() == 1
        assert tab.evaluate("document.documentElement.scrollWidth <= innerWidth")
        published_tab = ctx.new_page()
        published_tab.goto(public + "/blog/artigo-0")
        for selector in ("h2#secao", "h2#secao + p"):
            assert (
                tab.locator(selector).inner_html()
                == published_tab.locator(selector).inner_html()
            )
        assert tab.locator("html").get_attribute(
            "data-blog-theme"
        ) == published_tab.locator("html").get_attribute("data-blog-theme")
        published_tab.close()
        tab.screenshot(path=f"/tmp/dev394-previa-{w}.png")
        res = ctx.request.get(admin + path)
        assert (
            "no-store" in res.headers["cache-control"]
            and "noindex" in res.headers["x-robots-tag"]
        )
        for where in ["/blog", "/sitemap.xml", "/blog/" + slug, path, "/ops" + path]:
            res = ctx.request.get(public + where)
            assert title not in res.text() and slug not in res.text(), where
            assert res.status == (200 if where in ["/blog", "/sitemap.xml"] else 404), (
                where,
                res.status,
            )
        api = admin + "/api/ops/blog"
        rows = ctx.request.get(api).json()["posts"]
        published = [p for p in rows if p["is_published"]]
        assert len(published) == 13
        for row in published:
            assert ctx.request.get(public + "/blog/" + row["slug"]).status == 200
        saved = ctx.request.get(api + "?id=" + path.split("/")[2]).json()["post"]
        saved.pop("blog_review_token", None)
        assert (
            ctx.request.patch(api, data={**saved, "is_published": True}).status == 400
        )
        assert (
            ctx.request.patch(
                api,
                data={
                    **saved,
                    "id": published[0]["id"],
                    "updated_at": published[0]["updated_at"],
                },
            ).status
            == 409
        )
        assert (
            ctx.request.patch(
                api, data={**saved, "updated_at": "2000-01-01T00:00:00Z"}
            ).status
            == 409
        )
        assert (
            ctx.request.post(
                api, data={}, headers={"Origin": "http://outro.example"}
            ).status
            == 403
        )
        anon = browser.new_context()
        assert anon.request.get(admin + path, max_redirects=0).status == 302
        anon.add_cookies(
            [
                dict(
                    name="nome-magnetico-auth-access-token",
                    value="fixture-customer",
                    url=admin,
                )
            ]
        )
        assert (
            "/sem-permissao"
            in anon.request.get(admin + path, max_redirects=0).headers["location"]
        )
        print(
            f"{w}x{h}: criar, listar, editar, prévia, autenticação e exclusão pública OK",
            flush=True,
        )
        ctx.close()
        anon.close()
    browser.close()
