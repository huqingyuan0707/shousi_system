import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

SERVER_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = SERVER_DIR.parent
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

from app import config  # noqa: E402
from app.main import create_app  # noqa: E402


@pytest.fixture(autouse=True)
def fast_pay(monkeypatch):
    """测试中把 mock 支付延迟设为 0，避免每个用例等待 300ms。"""
    monkeypatch.setitem(config.PAY_CONFIG, "mockDelayMs", 0)


@pytest.fixture()
def app(tmp_path):
    return create_app(tmp_path / "db.json")


@pytest.fixture()
def client(app):
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def db(app):
    return app.state.db


ADDRESS = {"name": "张三", "phone": "13800138000", "detail": "朝阳区望京街道 1 号院"}