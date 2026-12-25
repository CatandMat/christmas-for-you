import os
from pathlib import Path

from flask import Flask, render_template, url_for

from whispers import install_whispers


app = Flask(__name__)
host = os.getenv("HOST", "127.0.0.1")
install_whispers(app, local_preview=__name__ == "__main__" and host in {"127.0.0.1", "::1"})
MUSIC_FILE = "music/christmas.mp3"


@app.get("/")
def index():
    # 只有放入有效的本地文件时，页面才会显示音乐控制。
    music = Path(app.root_path) / "static" / MUSIC_FILE
    music_url = None
    if music.is_file() and music.stat().st_size > 0:
        music_url = url_for("static", filename=MUSIC_FILE)
    return render_template("index.html", music_url=music_url)


if __name__ == "__main__":
    app.run(host=host, port=int(os.getenv("PORT", "5000")))
