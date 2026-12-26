"""导出 FastAPI OpenAPI 文档，供前端生成 TypeScript 契约。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SERVER = ROOT / "server"
sys.path.insert(0, str(SERVER))

from app.main import create_app  # noqa: E402


def main() -> None:
    app = create_app(database_url="sqlite:///" + (SERVER / "data" / "openapi-export.db").resolve().as_posix(), testing=True)
    out = ROOT / "docs" / "openapi.json"
    out.write_text(json.dumps(app.openapi(), ensure_ascii=False, indent=2), encoding="utf-8")
    print(out)


if __name__ == "__main__":
    main()
