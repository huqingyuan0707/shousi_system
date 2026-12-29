import os
import sys
from datetime import datetime
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine

SERVER_DIR = Path(__file__).resolve().parent.parent
PROJECT_DIR = SERVER_DIR.parent
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))

from app import clock, config  # noqa: E402
from app.main import create_app  # noqa: E402
from app.models import Base, Order  # noqa: E402

TEST_DATABASE_URL = os.environ.get(
    "SHOUSI_TEST_DATABASE_URL",
    "mysql+pymysql://shousi:shousi@127.0.0.1:3307/shousi_test?charset=utf8mb4",
)


@pytest.fixture(autouse=True)
def fast_pay(monkeypatch):
    monkeypatch.setitem(config.PAY_CONFIG, "mockDelayMs", 0)
    clock.freeze(int(datetime(2026, 12, 26, 11, 0, 0).timestamp() * 1000))
    yield
    clock.freeze(None)


@pytest.fixture()
def app():
    engine = create_engine(TEST_DATABASE_URL, pool_pre_ping=True)
    Base.metadata.drop_all(engine)
    engine.dispose()
    return create_app(database_url=TEST_DATABASE_URL, testing=True)


class AuthedClient:
    def __init__(self, client: TestClient, token: str, merchant_token: str):
        self._client = client
        self.token = token
        self.merchant_token = merchant_token

    def _headers(self, merchant=False, extra=None):
        headers = {"Authorization": "Bearer " + (self.merchant_token if merchant else self.token)}
        if extra:
            headers.update(extra)
        return headers

    def get(self, url, **kwargs):
        headers = kwargs.pop("headers", {})
        merchant = kwargs.pop("merchant", False)
        headers = {**self._headers(merchant), **headers}
        return self._client.get(url, headers=headers, **kwargs)

    def post(self, url, **kwargs):
        headers = kwargs.pop("headers", {})
        merchant = kwargs.pop("merchant", "/reject" in url or url.endswith("/transition") or "/admin/" in url)
        headers = {**self._headers(merchant), **headers}
        return self._client.post(url, headers=headers, **kwargs)

    def put(self, url, **kwargs):
        headers = kwargs.pop("headers", {})
        headers = {**self._headers(), **headers}
        return self._client.put(url, headers=headers, **kwargs)

    def delete(self, url, **kwargs):
        headers = kwargs.pop("headers", {})
        headers = {**self._headers(), **headers}
        return self._client.delete(url, headers=headers, **kwargs)


@pytest.fixture()
def raw_client(app):
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def client(raw_client):
    login = raw_client.post("/api/auth/login", json={"nickname": "食客"})
    assert login.status_code == 200, login.text
    admin = raw_client.post("/api/admin/login", json={"username": "admin", "password": "shousi-admin"})
    assert admin.status_code == 200, admin.text
    return AuthedClient(raw_client, login.json()["token"], admin.json()["token"])


class DbHelper:
    def __init__(self, app):
        self.app = app

    def transaction(self):
        return self.app.state.db.transaction()

    def expire(self, order_no: str, deadline: int = 1):
        db = self.app.state.session_factory()
        try:
            row = db.get(Order, order_no)
            row.pay_deadline = deadline
            db.commit()
        finally:
            db.close()


@pytest.fixture()
def db(app):
    return DbHelper(app)


ADDRESS = {"name": "张三", "phone": "13800138000", "detail": "朝阳区望京街道 1 号院"}
