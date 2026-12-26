from os import environ
from uuid import uuid4
from urllib.parse import urlparse
from playwright.sync_api import expect, sync_playwright

admin = "http://admin.localhost:4394"
public = "http://127.0.0.1:4394"


def session(browser, token, width):
    context = browser.new_context(
        viewport={"width": width, "height": 900}, color_scheme="dark"
    )
    context.add_init_script("localStorage.setItem('blog-theme','dark')")
    context.route(
        "**/*",
        lambda route: (
            route.continue_()
            if urlparse(route.request.url).hostname in ("admin.localhost", "127.0.0.1")
            else route.abort()
        ),
    )
    if token:
        context.add_cookies(
            [{"name": "nome-magnetico-auth-access-token", "value": token, "url": admin}]
        )
    return context


with sync_playwright() as pw:
    browser = pw.chromium.launch(
        executable_path=environ.get("CHROMIUM_BIN", "/usr/bin/chromium"),
        args=["--no-sandbox", "--no-proxy-server"],
    )
    for width in (390, 1440):
        editor = session(browser, "fixture-editor", width)
        reviewer = session(browser, "fixture-reviewer", width)
        visitor = session(browser, None, width)
        page = editor.new_page()
        page.goto(admin + "/")
        if width == 390:
            page.get_by_role("button", name="Blog", exact=True).click()
        else:
            page.get_by_role("link", name="Blog", description="Blog", exact=True).click()
        slug = "teste-" + uuid4().hex
        page.get_by_role("button", name="Novo rascunho").click()
        page.get_by_label("Título", exact=True).fill("Leitura do nome")
        page.get_by_label("Slug").fill(slug)
        content = page.get_by_label("Conteúdo em Markdown")
        content.fill("## Primeira versão\n\nTexto para revisão.")
        page.get_by_role("button", name="Salvar rascunho").click()
        submit = page.get_by_role("button", name="Enviar versão salva para revisão")
        submit.click()
        version1 = page.get_by_role("link", name="Examinar versão 1")
        expect(version1).to_be_visible()
        path1 = version1.get_attribute("href")
        queue = reviewer.new_page()
        queue.goto(admin + "/blog")
        queue.get_by_role("button", name="Ver fila de revisão").click()
        with queue.expect_popup() as opened:
            queue.locator(f'a[href="{path1}"]').click()
        immutable = opened.value
        expect(immutable.get_by_role("heading", name="Primeira versão")).to_be_visible()
        approval = immutable.get_by_role("button", name="Aprovar esta versão")
        expect(immutable.locator("html")).to_have_attribute("data-blog-theme", "light")
        nonces = immutable.locator("script[nonce]").evaluate_all(
            "(scripts) => scripts.map(s=>({nonce:s.nonce,approval:s.textContent.includes('approve-revision')}))"
        )
        policy = reviewer.request.get(admin + path1).headers["content-security-policy"]
        assert (
            len(nonces) == 1
            and nonces[0]["nonce"]
            and nonces[0]["approval"]
            and "nonce-" in policy
        )
        assert immutable.locator('a[href*="wa.me"],a[href*="whatsapp"]').count() == 0
        approval.click()
        expect(immutable.get_by_role("status")).to_have_text(
            "Aprovação registrada para esta versão."
        )
        payload = {
            "action": "approve",
            "post": path1.split("/")[2],
            "revision": path1.split("=")[1],
        }
        api = admin + "/api/ops/blog/revisions"
        for session_ctx in (editor, reviewer):
            assert session_ctx.request.post(api, data={**payload, "action": "publish"}).status == 400
        assert reviewer.request.post(api, data=payload).status == 200
        assert editor.request.post(api, data=payload).status == 403
        assert visitor.request.post(api, data=payload).status == 401
        assert visitor.request.get(admin + path1, max_redirects=0).status == 302
        submit.click()
        expect(
            page.get_by_text("Esta versão já foi aprovada.", exact=True)
        ).to_be_visible()
        queue.get_by_role("button", name="Atualizar fila de revisão").click()
        expect(queue.locator(f'a[href="{path1}"]')).to_have_count(0)
        content.fill("## Segunda versão\n\nTexto alterado.")
        page.get_by_role("button", name="Salvar rascunho").click()
        submit.click()
        expect(page.get_by_role("link", name="Examinar versão 2")).to_be_visible()
        immutable.reload()
        assert immutable.locator("script[nonce]").count() == 0
        expect(immutable.get_by_role("heading", name="Primeira versão")).to_be_visible()
        assert reviewer.request.post(api, data=payload).status == 409
        path2 = page.get_by_role("link", name="Examinar versão 2").get_attribute("href")
        immutable.goto(admin + path2)
        expect(immutable.get_by_role("heading", name="Segunda versão")).to_be_visible()
        expect(approval).to_be_visible()
        assert immutable.evaluate("document.documentElement.scrollWidth <= innerWidth")
        approval.click()
        expect(immutable.get_by_role("status")).to_have_text(
            "Aprovação registrada para esta versão."
        )
        assert visitor.request.get(public + "/blog/" + slug).status == 404
        assert visitor.request.get(public + path2).status == 404
        assert slug not in visitor.request.get(public + "/sitemap.xml").text()
        # Mesmo um revisor designado precisa de outra pessoa se ele enviou.
        drafts = admin + "/api/ops/blog"
        own = reviewer.request.post(drafts, data={
            "slug": "proprio-" + slug, "title": "Enviado por revisor",
            "description": "", "content_markdown": "Texto fictício.",
        }).json()["post"]
        own_revision = reviewer.request.post(api, data={
            "action": "submit", "post": own["id"], "expected": own["blog_review_token"],
        }).json()["revision"]
        immutable.goto(f"{admin}/blog/{own['id']}/previa?revisao={own_revision}")
        expect(immutable.get_by_text("Outro revisor designado deve aprovar esta versão.")).to_be_visible()
        expect(approval).to_have_count(0)
        assert reviewer.request.post(api, data={
            "action": "approve", "post": own["id"], "revision": own_revision,
        }).status == 403
        print(
            f"{width}px: envio, aprovação humana, substituição com nova revisão, prévia imutável e isolamento público OK",
            flush=True,
        )
        editor.close()
        reviewer.close()
        visitor.close()
    browser.close()
