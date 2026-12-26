"""把后端菜单数据同步到小程序本地数据层，并复制菜品图片。

用法（项目根目录执行）：
    server/.venv/Scripts/python.exe scripts/sync_miniprogram_data.py

生成：
    miniprogram/data/menu.js        （CATEGORIES / DISHES / COUPONS，含库存、上下架、食材介绍）
    miniprogram/assets/dishes/*.jpg （从 web/assets/dishes 复制）
"""
from __future__ import annotations

import json
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "server"))

from app import data as server_data  # noqa: E402

CATEGORY_ICON = {
    "chef": "🍣",
    "nigiri": "🍣",
    "sashimi": "🐟",
    "roll": "🍥",
    "temaki": "🌯",
    "appetizer": "🥗",
    "drink": "🥤",
}


def main() -> None:
    dishes = []
    for d in server_data.DISHES:
        item = dict(d)
        item.setdefault("icon", CATEGORY_ICON.get(d.get("categoryId"), "🍣"))
        dishes.append(item)

    payload = {
        "CATEGORIES": server_data.CATEGORIES,
        "DISHES": dishes,
        "COUPONS": server_data.COUPONS,
    }
    target = ROOT / "miniprogram" / "data" / "menu.js"
    target.parent.mkdir(parents=True, exist_ok=True)
    body = (
        "// 本文件由 scripts/sync_miniprogram_data.py 从 server/app/data.py 自动生成，请勿手工修改。\n"
        "// 金额单位：分；categoryId、specGroups、stock、onSale、ingredients 与后端保持一致。\n"
        + "const CATEGORIES = "
        + json.dumps(payload["CATEGORIES"], ensure_ascii=False, indent=2)
        + ";\n\n"
        + "const DISHES = "
        + json.dumps(payload["DISHES"], ensure_ascii=False, indent=2)
        + ";\n\n"
        + "const COUPONS = "
        + json.dumps(payload["COUPONS"], ensure_ascii=False, indent=2)
        + ";\n\nmodule.exports = { CATEGORIES, DISHES, COUPONS };\n"
    )
    target.write_text(body, encoding="utf-8")
    print("written", target)

    src = ROOT / "web" / "assets" / "dishes"
    dst = ROOT / "miniprogram" / "assets" / "dishes"
    dst.mkdir(parents=True, exist_ok=True)
    count = 0
    for img in src.glob("*.jpg"):
        shutil.copy2(img, dst / img.name)
        count += 1
    print("copied images:", count)


if __name__ == "__main__":
    main()