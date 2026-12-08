from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs
import json, uuid

date = "2026-12-01T12:00:00+00:00"
posts = [
    dict(
        id=str(uuid.uuid4()),
        title=f"Artigo {i}",
        slug=f"artigo-{i}",
        content_markdown="# Título duplicado\n\n## Seção\n\nTexto revisado",
        description="Resumo",
        is_published=True,
        published_at=date,
        updated_at=date,
        created_at=date,
    )
    for i in range(13)
]


class Handler(BaseHTTPRequestHandler):
    def handle_api(self):
        # Emula apenas Auth e as consultas PostgREST usadas neste fluxo.
        url = urlparse(self.path)
        q = parse_qs(url.query)
        route = url.path
        single = "vnd.pgrst.object" in self.headers.get("accept", "")
        code = 200
        if route == "/auth/v1/user":
            role = self.headers.get("authorization", "").split()[-1]
            result = dict(
                id="21111111-1111-4111-8111-11111111111"
                + ("1" if role == "fixture-staff" else "2"),
                app_metadata={},
                email="staff@example.test",
            )
        elif route.endswith("/profiles"):
            uid = q.get("id", [""])[0][3:]
            result = dict(
                id=uid,
                role="admin" if uid.endswith("1") else "customer",
                nome="Operação",
                email="staff@example.test",
            )
            if not single:
                result = [result]
        elif route.endswith("/blog_posts"):
            data = [
                p
                for p in posts
                if all(
                    str(p.get(k)).lower() == v[0][3:].lower()
                    for k, v in q.items()
                    if v[0].startswith("eq.")
                )
            ]
            if self.command in ("POST", "PATCH"):
                val = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                if self.command == "POST":
                    row = dict(
                        **val, id=str(uuid.uuid4()), updated_at=date, created_at=date
                    )
                    posts.append(row)
                    data = [row]
                else:
                    for p in data:
                        p.update(val)
            cols = q.get("select", ["*"])[0]
            if cols != "*":
                data = [{k: p.get(k) for k in cols.split(",")} for p in data]
            result = (data[0] if data else None) if single else data
        else:
            result = []
        raw = json.dumps(result).encode()
        self.send_response(code)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    do_GET = do_POST = do_PATCH = handle_api


ThreadingHTTPServer(("127.0.0.1", 4395), Handler).serve_forever()
