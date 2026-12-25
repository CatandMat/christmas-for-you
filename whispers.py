import hmac
import os
import re
import sqlite3
from contextlib import closing
from datetime import timedelta
from io import BytesIO
from pathlib import Path
from uuid import uuid4

from flask import Blueprint, Response, current_app, request, session, url_for
from PIL import Image


board = Blueprint("whispers", __name__, url_prefix="/api/whispers")
MAX_IMAGE_BYTES = 5 * 1024 * 1024
MAX_TEXT = 2000
PAGE_SIZE = 25
IMAGE_TYPES = {"PNG": "image/png", "JPEG": "image/jpeg", "WEBP": "image/webp", "GIF": "image/gif"}
FIELDS = "id, sender, body, image_key, image_width, image_height, created_at"
BLANK = re.compile(r"[\s\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufe0e\ufe0f]")


def install_whispers(app, *, local_preview=False):
    key = os.getenv("BOARD_ACCESS_KEY", "")
    secret = os.getenv("BOARD_SESSION_SECRET", "")
    on_render = bool(os.getenv("RENDER"))
    configured_path = os.getenv("BOARD_DB_PATH")
    database = Path(configured_path or Path(app.instance_path) / "whispers.sqlite3").resolve()
    app.config.update(
        SECRET_KEY=secret or None,
        SESSION_COOKIE_NAME="christmas_whispers",
        SESSION_COOKIE_HTTPONLY=True,
        SESSION_COOKIE_SECURE=on_render or os.getenv("BOARD_COOKIE_SECURE") == "1",
        SESSION_COOKIE_SAMESITE="Strict",
        SESSION_REFRESH_EACH_REQUEST=False,
        PERMANENT_SESSION_LIFETIME=timedelta(days=7),
        BOARD_ACCESS_KEY=key,
        BOARD_SESSION_PROOF=None,
        BOARD_DB_PATH=database,
    )
    app.register_blueprint(board)
    if not (key or secret):
        return
    minimum_key_length = 2 if local_preview and not on_render else 32
    if not (minimum_key_length <= len(key) <= 128 and len(secret) >= 32 and key != secret):
        raise RuntimeError(
            f"Set distinct BOARD_ACCESS_KEY ({minimum_key_length}–128 characters) "
            "and BOARD_SESSION_SECRET (32+ characters)."
        )
    if database.is_relative_to(Path(app.static_folder).resolve()):
        raise RuntimeError("BOARD_DB_PATH must be outside the static directory.")
    if on_render and (not configured_path or not Path(configured_path).is_absolute() or not database.parent.is_dir()):
        raise RuntimeError("Set BOARD_DB_PATH inside an existing Render persistent disk mount.")
    database.parent.mkdir(parents=True, exist_ok=True)
    with app.app_context(), closing(connect()) as db, db:
        db.execute("PRAGMA journal_mode = WAL")
        db.execute("""
            CREATE TABLE IF NOT EXISTS messages (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                sender TEXT NOT NULL CHECK (sender IN ('me', 'baby')),
                body TEXT NOT NULL,
                image_key TEXT UNIQUE,
                image_mime TEXT,
                image_bytes BLOB,
                image_width INTEGER,
                image_height INTEGER,
                created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
                CHECK (body <> '' OR image_key IS NOT NULL)
            )
        """)
        db.execute("CREATE INDEX IF NOT EXISTS messages_created ON messages (created_at DESC, id DESC)")
    # Rotating either environment secret invalidates previously issued cookies.
    app.config["BOARD_SESSION_PROOF"] = hmac.digest(secret.encode(), key.encode(), "sha256").hex()


def connect():
    db = sqlite3.connect(current_app.config["BOARD_DB_PATH"], timeout=8)
    db.row_factory = sqlite3.Row
    return db


@board.before_request
def check_access():
    proof = current_app.config["BOARD_SESSION_PROOF"]
    if proof is None:
        return {"error": "留言板尚未配置。"}, 503
    if request.method == "POST":
        # A cross-origin form cannot send this header, and the API grants no CORS access.
        if request.headers.get("X-Whispers-Request") != "1":
            return {"error": "请从本站打开留言板后重试。"}, 403
        request.max_content_length = MAX_IMAGE_BYTES + 32 * 1024 if request.endpoint == "whispers.create" else 2048
        request.max_form_memory_size = 128 * 1024
        request.max_form_parts = 4
    if request.endpoint != "whispers.unlock" and not hmac.compare_digest(session.get("whispers", ""), proof):
        return {"error": "请输入两人的共享口令。"}, 401


@board.after_request
def protect_response(response):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Cross-Origin-Resource-Policy"] = "same-origin"
    return response


@board.errorhandler(413)
def too_large(_error):
    return {"error": "上传内容超过大小限制，图片最多 5 MiB。"}, 413


@board.post("/session")
def unlock():
    data = request.get_json(silent=True)
    key = data.get("key") if isinstance(data, dict) else None
    expected = current_app.config["BOARD_ACCESS_KEY"].encode()
    if not isinstance(key, str) or not hmac.compare_digest(key.encode(errors="replace"), expected):
        return {"error": "口令不正确，请再试一次。"}, 401
    session.clear()
    session.permanent = True
    session["whispers"] = current_app.config["BOARD_SESSION_PROOF"]
    return {"ok": True}


@board.post("/lock")
def lock():
    session.clear()
    return {"ok": True}


def message_json(row):
    message = {name: row[name] for name in ("id", "sender", "body", "created_at", "image_width", "image_height")}
    if row["image_key"]:
        message["image_url"] = url_for("whispers.image", key=row["image_key"])
    else:
        message["image_url"] = None
    return message


@board.get("/messages")
def messages():
    before, after = request.args.get("before"), request.args.get("after")
    cursor = before if before is not None else after
    if (before is not None and after is not None) or (cursor is not None and not re.fullmatch(r"[1-9][0-9]{0,17}", cursor)):
        return {"error": "留言分页参数无效。"}, 400
    with closing(connect()) as db:
        params = []
        where = ""
        order = "ASC" if after else "DESC"
        if cursor is not None:
            anchor = db.execute("SELECT created_at, id FROM messages WHERE id = ?", (cursor,)).fetchone()
            if anchor is None:
                return {"error": "找不到对应的留言。"}, 404
            comparison = ">" if after else "<"
            where = f"WHERE (created_at, id) {comparison} (?, ?)"
            params.extend(anchor)
        rows = db.execute(
            f"SELECT {FIELDS} FROM messages {where} ORDER BY created_at {order}, id {order} LIMIT ?",
            (*params, PAGE_SIZE + 1),
        ).fetchall()
    page = rows[:PAGE_SIZE]
    if after:
        page.reverse()
    return {"messages": [message_json(row) for row in page], "more": len(rows) > PAGE_SIZE}


def read_image(upload):
    data = upload.stream.read(MAX_IMAGE_BYTES + 1)
    if len(data) > MAX_IMAGE_BYTES:
        raise ValueError("图片最多 5 MiB。")
    try:
        with Image.open(BytesIO(data), formats=list(IMAGE_TYPES)) as picture:
            width, height = picture.size
            if not (0 < width <= 2048 and 0 < height <= 2048):
                raise ValueError("图片宽高各不得超过 2048 像素。")
            mime = IMAGE_TYPES[picture.format]
            # Bound decoding work before loading each frame, and preserve original GIF/WebP animation.
            frame_limit = min(240, 60_000_000 // (width * height))
            for frame in range(frame_limit + 1):
                try:
                    picture.seek(frame)
                except EOFError:
                    break
                if frame == frame_limit:
                    raise ValueError("动图帧数或总像素过多，请缩小图片后重试。")
                picture.load()
    except (OSError, SyntaxError, Image.DecompressionBombError, OverflowError, EOFError) as error:
        raise ValueError("请选择有效的 PNG、JPG、WebP 或 GIF 图片。") from error
    return str(uuid4()), mime, data, width, height


@board.post("/messages")
def create():
    if request.mimetype != "multipart/form-data":
        return {"error": "留言格式无效。"}, 415
    sender = request.form.get("sender")
    body = request.form.get("body", "").replace("\r\n", "\n").replace("\r", "\n").strip()
    if sender not in ("me", "baby"):
        return {"error": "请选择留言身份。"}, 400
    if len(body) > MAX_TEXT:
        return {"error": "每条留言最多 2000 个字符。"}, 400
    if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", body):
        return {"error": "留言含有不支持的控制字符。"}, 400
    if not BLANK.sub("", body):
        body = ""
    uploads = request.files.getlist("image")
    if len(uploads) > 1:
        return {"error": "每条留言可发送一张图片。"}, 400
    if not (body or uploads):
        return {"error": "写点什么，或添加一张表情包。"}, 400
    try:
        image_fields = read_image(uploads[0]) if uploads else (None,) * 5
    except ValueError as error:
        return {"error": str(error)}, 400
    with closing(connect()) as db, db:
        saved = db.execute(
            "INSERT INTO messages (sender, body, image_key, image_mime, image_bytes, image_width, image_height) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (sender, body, *image_fields),
        )
        row = db.execute(f"SELECT {FIELDS} FROM messages WHERE id = ?", (saved.lastrowid,)).fetchone()
    return message_json(row), 201


@board.get("/images/<uuid:key>")
def image(key):
    with closing(connect()) as db:
        row = db.execute("SELECT image_mime, image_bytes FROM messages WHERE image_key = ?", (str(key),)).fetchone()
    if row is None:
        return {"error": "图片不存在。"}, 404
    return Response(row["image_bytes"], mimetype=row["image_mime"], headers={"Content-Security-Policy": "sandbox"})
