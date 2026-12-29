"""压测实例入口：使用独立测试库并关闭限流中间件（不修改业务代码）。

启动：在 server 目录下执行
    .venv\\Scripts\\python.exe -m uvicorn bench.run_server:app --host 127.0.0.1 --port 8001
"""
import os

TEST_DB_URL = "mysql+pymysql://shousi:shousi@127.0.0.1:3307/shousi_test?charset=utf8mb4"
os.environ["DATABASE_URL"] = TEST_DB_URL

from app.main import create_app  # noqa: E402

app = create_app(database_url=TEST_DB_URL, testing=True)