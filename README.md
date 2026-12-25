# Christmas For You

一棵为她点亮的圣诞树。银白树体、七圈螺旋光带、金色星环、极光和降雪都由代码实时生成。开场约 6.8 秒，右上角可以跳过。页面默认静音，树顶五角星藏着一个彩蛋。

## 在电脑上运行

使用 Python 3.10 或更新版本，推荐 Python 3.13。在项目根目录，也就是 `app.py` 所在的文件夹，打开终端。

**Windows PowerShell**

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe app.py
```

**macOS / Linux**

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/python app.py
```

在浏览器打开 [本地预览](http://127.0.0.1:5000/)。保持终端运行，按 `Ctrl+C` 停止服务。如 5000 端口已被占用，先设置 `PORT` 环境变量，再用新端口访问。

桌面可以拖动旋转、滚轮缩放，手机可以滑动旋转、双指缩放。支持 Fullscreen API 的浏览器会显示全屏按钮。使用较新的 Chrome、Edge、Firefox 或 Safari，可在 WebGL 2 可用时打开三维场景。WebGL 2 不可用时，页面会展示动态星光预览，情书和彩蛋仍可打开。

## 启用「我们的悄悄话」

安装依赖后，在运行 `app.py` 前设置下面两个环境变量。每条生成命令都会产生一份独立随机值。把 `BOARD_ACCESS_KEY` 发给对方，两人用同一个口令解锁。发送时可选择「我」或「宝宝」。

**Windows PowerShell**

```powershell
$env:BOARD_ACCESS_KEY = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
$env:BOARD_SESSION_SECRET = .\.venv\Scripts\python.exe -c "import secrets; print(secrets.token_urlsafe(32))"
.\.venv\Scripts\python.exe app.py
```

**macOS / Linux**

```bash
export BOARD_ACCESS_KEY="$(.venv/bin/python -c 'import secrets; print(secrets.token_urlsafe(32))')"
export BOARD_SESSION_SECRET="$(.venv/bin/python -c 'import secrets; print(secrets.token_urlsafe(32))')"
.venv/bin/python app.py
```

生成后把两份值分别保存在密码管理器里。重新开终端时，可以从中取回原值设置环境变量。更换任一密钥会让浏览器重新解锁，数据库仍可继续读取。两项都未设置时，圣诞树网站仍可打开，留言板会提示尚未配置。

只在本机通过 `python app.py` 预览时，可以用短口令。PowerShell 可在启动前执行 `$env:BOARD_ACCESS_KEY = 'CK'`，浏览器里输入大写 `CK`。仍需设置独立的 `BOARD_SESSION_SECRET`。在局域网或 Render 上使用时，口令至少需要 32 个字符。

| 环境变量 | 用途 |
| --- | --- |
| `BOARD_ACCESS_KEY` | 共享口令。直接运行 `app.py` 且仅监听本机时允许 2–128 个字符，其他部署方式要求 32–128 个字符。 |
| `BOARD_SESSION_SECRET` | 服务端会话签名密钥。单独生成，至少 32 个字符。 |
| `BOARD_DB_PATH` | SQLite 文件路径。本地默认使用 `instance/whispers.sqlite3`。Render 上填写持久磁盘内的绝对路径。 |
| `BOARD_COOKIE_SECURE` | 在 Render 之外通过 HTTPS 部署时设为 `1`。Render 自动启用。仅本机或局域网 HTTP 调试时可留空。 |

首次配置后，服务会自动建库。留言、UTC 发送时间和图片原始数据在同一事务中写入 SQLite。时间在页面上统一转换为北京时间。成功发送后立即出现在当前网页，另一台设备打开留言板时约每 5 秒同步一次。更早的留言可从列表末尾加载。

每条留言支持最多 2000 个字符和一张 PNG、JPG、WebP 或 GIF，图片最多 5 MiB，宽高各不超过 2048 像素。动图还会校验帧数和总像素，符合限制的动图保留原动画。图片通过需解锁的接口读取。会话有效期为 7 天，也可点「锁定」结束当前浏览器的会话。共享口令的保护范围是留言板，原有圣诞树和情书仍按原方式访问。

若要迁移本地历史，请先停止旧服务，确认数据库连接已关闭，再把 `whispers.sqlite3` 复制到新服务配置的持久路径。正在运行的数据库请用 SQLite 的备份接口，避免遗漏 WAL 中的写入。

## 换成自己的情书和祝福

| 想改什么 | 改哪里 |
| --- | --- |
| 情书正文 | `static/js/letter.js`，编辑反引号之间的文字，用空行分段 |
| 底部英文祝福、中文祝福和按钮文案 | `static/js/config.js` 中的 `title`、`subtitle` 和 `giftLabel` |
| 爱心中央的英文 | `static/js/config.js` 中的 `loveMessage` |
| 旋转速度 | `static/js/config.js` 中的 `rotationSeconds`，数值越大越慢 |
| 树体配色和粒子数量 | `static/js/config.js` 中的 `tree` 和 `quality` |
| 浏览器标签页标题 | `templates/index.html` 里的 `<title>` |

保存并刷新浏览器。若改完后仍看到旧内容，可以用 `Ctrl+F5` 或 `⌘⇧R` 强制刷新。

## 添加背景音乐

将你自制或有权使用的 MP3 文件命名为 `christmas.mp3`，放到 `static/music/` 下，然后刷新网页。右上角会出现音乐按钮，点一下播放，再点暂停。网站检测到文件后才显示按钮。部署时，把音乐文件一并提交到仓库即可。

## 上传到 GitHub

1. 在 GitHub 创建一个空仓库。可以选 **Private**，并在连接 Render 时授权访问该仓库。
2. 安装 Git，在项目根目录打开终端。替换下方 `YOUR-NAME` 和 `YOUR-REPO` 后执行。

```bash
git init -b main
git add .
git commit -m "Create Christmas For You"
git remote add origin https://github.com/YOUR-NAME/YOUR-REPO.git
git push -u origin main
```

若 Git 第一次要求设置提交作者，可运行 `git config user.name "你的名字"` 和 `git config user.email "你的邮箱"`，然后重新提交。推送时按 Git 提示完成 GitHub 登录。后续改完内容后，执行 `git add .`、`git commit -m "Update gift"`、`git push` 即可更新仓库。[GitHub 上传指南](https://docs.github.com/en/migrations/importing-source-code/using-the-command-line-to-import-source-code/adding-locally-hosted-code-to-github)

## 部署到 Render 并用手机打开

1. 登录 Render，选择 **New → Web Service**，连接 GitHub 仓库的 `main` 分支。
2. 语言选择 **Python 3**。如果 `app.py` 就在仓库根目录，**Root Directory** 留空。
3. 填写构建和启动命令，然后创建服务。[Render Flask 部署指南](https://render.com/docs/deploy-flask)

| Render 设置 | 填写内容 |
| --- | --- |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `gunicorn --bind 0.0.0.0:$PORT --workers 1 --threads 4 app:app` |
| 实例 | 一个付费 Web Service 实例 |
| 持久磁盘挂载路径 | `/var/data` |
| 环境变量 | `BOARD_DB_PATH=/var/data/whispers.sqlite3`，再设置 `BOARD_ACCESS_KEY` 和 `BOARD_SESSION_SECRET` |
| 可选环境变量 | `PYTHON_VERSION` 可固定到 3.13 系列中 Render 支持的完整版本 |

4. 在 Render 的 **Disk** 页添加持久磁盘，确认挂载路径和 `BOARD_DB_PATH` 对应，再完成部署。Render 的默认文件系统会在重启或重新部署时清空。数据库只有放在持久磁盘的挂载路径下才能跨部署保留。磁盘需要付费 Web Service。 [Render 持久磁盘文档](https://render.com/docs/disks)

部署成功后，两个人访问 Render 面板显示的同一个 HTTPS 网址。可用一台电脑和一台连接蜂窝网络的手机分别解锁，从两端各发一条留言和一个 GIF，确认另一端自动出现。随后刷新页面，再从 Render 重启服务，检查历史和发送时间。 [Render Web Services](https://render.com/docs/web-services)

如果只想先在同一个 Wi-Fi 下试用，Windows PowerShell 输入 `$env:HOST = '0.0.0.0'` 后重新运行 `app.py`。macOS 或 Linux 可直接运行 `HOST=0.0.0.0 .venv/bin/python app.py`。在手机输入 `http://电脑的局域网IP:5000/`，例如 `http://192.168.1.8:5000/`。Windows 用 `ipconfig` 查看当前 Wi-Fi 网卡的 IPv4 地址。两台设备需在同一个允许互访的局域网内，且电脑要保持服务运行。外网访问用 Render 的 HTTPS 链接。

## 文件结构

```text
app.py                    Flask 入口，检查本地音乐文件
whispers.py               留言 API、会话验证、图片校验和 SQLite 持久化
requirements.txt          Python 依赖，Gunicorn 用于 Linux 部署
templates/index.html      页面结构、控件和情书弹窗
templates/whispers.html   留言板组件
tests/test_whispers.py    留言、上传、权限和持久化的接口测试
static/
├── css/style.css         布局、排版、玻璃信封和响应式样式
├── css/whispers.css      留言板样式和移动端布局
├── js/
│   ├── main.js           页面入口、开场和帧循环
│   ├── scene.js          WebGL 场景、镜头和设备性能适配
│   ├── tree.js           树体、光带、挂饰和三维星星
│   ├── particles.js      GPU 粒子、星空和地面金色星环
│   ├── snow.js           带深度的雪花
│   ├── aurora.js         极光、山脊和远处水面
│   ├── bloom.js          发光后期处理
│   ├── interaction.js    手势、彩蛋、情书、音乐和全屏
│   ├── fallback.js       轻量星光预览
│   ├── config.js         祝福、配色和性能设置
│   ├── letter.js         情书正文
│   └── whispers.js       编辑、预览、发送、历史和跨设备同步
├── music/                自备 MP3 放在这里
└── vendor/               本地 Three.js r169、Great Vibes 字体及许可证
```

桌面初始树体用 46,000 个点。移动设备按档位用 24,000 或 14,000 个点，同时降低分辨率与 Bloom 强度。持续检测到低帧率时减少渲染负载，切到后台时暂停渲染。页面所需的前端依赖随项目提供。

## 运行留言板接口测试

```bash
python -m unittest discover -s tests -v
```

请使用安装了项目依赖的 Python。测试使用临时 SQLite 数据库。
