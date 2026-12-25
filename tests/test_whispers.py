import os
import tempfile
import unittest
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from flask import Flask
from PIL import Image

from whispers import install_whispers


BASE = "/api/whispers"
HEADER = {"X-Whispers-Request": "1"}
KEY = "local-test-key-only-never-used-in-production"
SECRET = "a-separate-local-test-session-signing-key"


def fixture(format_name):
    data = BytesIO()
    with Image.new("RGB", (24, 16), "red") as first, Image.new("RGB", (24, 16), "blue") as second:
        options = {"save_all": True, "append_images": [second], "duration": 110, "loop": 0} if format_name == "GIF" else {}
        first.save(data, format_name, **options)
    return data.getvalue()


class WhispersTest(unittest.TestCase):
    def setUp(self):
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.database = Path(self.folder.name) / "test.sqlite3"
        self.app = self.new_app()
        self.first = self.app.test_client()
        self.second = self.app.test_client()

    def new_app(self, key=KEY, secret=SECRET):
        app = Flask(__name__)
        app.testing = True
        with patch.dict(os.environ, {
            "BOARD_ACCESS_KEY": key, "BOARD_SESSION_SECRET": secret,
            "BOARD_DB_PATH": str(self.database), "RENDER": "", "BOARD_COOKIE_SECURE": "",
        }):
            install_whispers(app)
        return app

    def unlock(self, client):
        response = client.post(BASE + "/session", json={"key": KEY}, headers=HEADER)
        self.assertEqual(response.status_code, 200)
        return response

    def send(self, client, sender="me", body="", image=None):
        form = {"sender": sender, "body": body}
        if image is not None:
            form["image"] = (BytesIO(image), "sticker.png")
        response = client.post(BASE + "/messages", data=form, content_type="multipart/form-data", headers=HEADER)
        response.request.environ["wsgi.input"].close()
        return response

    def test_two_sessions_restart_and_server_time(self):
        self.unlock(self.first)
        since = datetime.now(timezone.utc)
        text = "圣诞快乐 ❤️🫂\nMerry Christmas 2026"
        response = self.send(self.first, body=text.replace("\n", "\r\n"))
        self.assertEqual(response.status_code, 201)
        saved = response.json
        self.assertEqual(saved["body"], text)
        stamp = datetime.fromisoformat(saved["created_at"].replace("Z", "+00:00"))
        self.assertAlmostEqual((stamp - since).total_seconds(), 0, delta=2)
        self.assertEqual(self.second.get(BASE + "/messages").status_code, 401)
        self.unlock(self.second)
        self.assertEqual(self.second.get(BASE + "/messages").json["messages"], [saved])

        reply = self.send(self.second, sender="baby", body="收到 😘").json
        self.assertEqual(self.first.get(BASE + "/messages").json["messages"], [reply, saved])
        reopened = self.new_app().test_client()
        self.unlock(reopened)
        self.assertEqual(reopened.get(BASE + "/messages").json["messages"], [reply, saved])

    def test_image_formats_and_private_image_route(self):
        self.unlock(self.first)
        for format_name, subtype in [("PNG", "png"), ("JPEG", "jpeg"), ("WEBP", "webp"), ("GIF", "gif")]:
            with self.subTest(format_name=format_name):
                data = fixture(format_name)
                body = "" if format_name == "GIF" else "给你 🎄"
                response = self.send(self.first, body=body, image=data)
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json["body"], body)
                image_url = response.json["image_url"]
                self.assertEqual(self.second.get(image_url).status_code, 401)
                image = self.first.get(image_url)
                self.assertEqual(image.mimetype, f"image/{subtype}")
                self.assertIn("no-store", image.headers["Cache-Control"])
                self.assertEqual(image.data, data)
                if format_name == "GIF":
                    with Image.open(BytesIO(image.data)) as animation:
                        self.assertEqual(animation.n_frames, 2)

    def test_input_checks_and_session_lock(self):
        missing_header = self.first.post(BASE + "/session", json={"key": KEY})
        self.assertEqual(missing_header.status_code, 403)
        wrong = self.first.post(BASE + "/session", json={"key": "wrong"}, headers=HEADER)
        self.assertEqual(wrong.status_code, 401)
        cookie = self.unlock(self.first).headers["Set-Cookie"]
        self.assertIn("HttpOnly", cookie)
        self.assertIn("SameSite=Strict", cookie)
        self.assertEqual(self.send(self.first, body=" \n\u200d\ufe0f ").status_code, 400)
        self.assertEqual(self.send(self.first, sender="someone", body="hi").status_code, 400)
        self.assertEqual(self.send(self.first, body="🎁" * 2001).status_code, 400)
        self.assertEqual(self.send(self.first, image=b"<svg/>").status_code, 400)
        self.assertEqual(self.send(self.first, image=b"0" * (5 * 1024 * 1024 + 1)).status_code, 400)
        self.assertEqual(self.send(self.first, image=b"0" * (6 * 1024 * 1024)).status_code, 413)
        wide = BytesIO()
        with Image.new("RGB", (2049, 2)) as picture:
            picture.save(wide, "PNG")
        self.assertEqual(self.send(self.first, image=wide.getvalue()).status_code, 400)
        self.assertEqual(self.first.post(BASE + "/lock", headers=HEADER).status_code, 200)
        self.assertEqual(self.first.get(BASE + "/messages").status_code, 401)

    def test_pagination_does_not_drop_messages(self):
        self.unlock(self.first)
        sequence = [self.send(self.first, body=str(i)).json["id"] for i in range(53)]
        path = BASE + "/messages"
        latest = self.first.get(path).json
        self.assertTrue(latest["more"])
        first = [m["id"] for m in latest["messages"]]
        older = self.first.get(path, query_string={"before": first[-1]}).json
        second = [m["id"] for m in older["messages"]]
        tail = self.first.get(path, query_string={"before": second[-1]}).json
        self.assertEqual(first + second + [m["id"] for m in tail["messages"]], sequence[::-1])
        catch_up = self.first.get(path, query_string={"after": sequence[0]}).json
        self.assertTrue(catch_up["more"])
        self.assertEqual([m["id"] for m in catch_up["messages"]], sequence[1:26][::-1])


if __name__ == "__main__":
    unittest.main()
