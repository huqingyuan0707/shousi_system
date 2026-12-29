"""压测准备：快照 shousi_test 数据并把 guomao/foie 库存临时调高（仅对 shousi_test 生效）。"""
import json
import os
import sys

import pymysql


def conn(db: str):
    return pymysql.connect(
        host="127.0.0.1", port=3307, user="shousi", password="shousi",
        database=db, charset="utf8mb4", autocommit=True,
        cursorclass=pymysql.cursors.DictCursor,
    )


def main(out_dir: str) -> None:
    with conn("shousi_test") as c:
        cur = c.cursor()
        cur.execute("SELECT DATABASE() AS db")
        assert cur.fetchone()["db"] == "shousi_test"
        cur.execute("SELECT * FROM store_stock ORDER BY store_id, dish_id")
        stock = cur.fetchall()
        cur.execute("SELECT COUNT(*) AS n FROM orders")
        orders_n = cur.fetchone()["n"]
        cur.execute("SELECT COUNT(*) AS n FROM users")
        users_n = cur.fetchone()["n"]
        with open(os.path.join(out_dir, "safety_snapshot.json"), "w", encoding="utf-8") as f:
            json.dump({"db": "shousi_test", "store_stock": stock, "orders": orders_n, "users": users_n}, f, ensure_ascii=False, indent=2)
        cur.execute("UPDATE store_stock SET remaining=10000 WHERE store_id='guomao' AND dish_id='foie'")
        cur.execute("SELECT remaining FROM store_stock WHERE store_id='guomao' AND dish_id='foie'")
        print("shousi_test snapshot saved: orders=", orders_n, "users=", users_n,
              "| guomao/foie remaining ->", cur.fetchone()["remaining"])
    with conn("shousi") as c:
        cur = c.cursor()
        cur.execute("SELECT COUNT(*) AS n FROM orders")
        orders_n = cur.fetchone()["n"]
        cur.execute("SELECT COUNT(*) AS n FROM users")
        users_n = cur.fetchone()["n"]
        with open(os.path.join(out_dir, "prod_snapshot.json"), "w", encoding="utf-8") as f:
            json.dump({"orders": orders_n, "users": users_n}, f)
        print("shousi (业务库) before: orders=", orders_n, "users=", users_n)


if __name__ == "__main__":
    main(sys.argv[1])