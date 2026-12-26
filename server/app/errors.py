"""业务异常：统一由 main.py 的异常处理器转成 {"detail": message} 响应。"""
from __future__ import annotations


class AppError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code