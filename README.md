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
| Start Command | `gunicorn --bind 0.0.0.0:$PORT app:app` |
| Environment Variable（可选） | `PYTHON_VERSION` 设为本地验证过的 `3.13.15` 或你本机使用的完整版本 |

部署成功后，将 Render 面板显示的 `https://你的服务名.onrender.com` 链接发给她。她可以直接用 iPhone Safari 或 Android Chrome 打开。建议先用手机蜂窝网络打开一次，确认外部可以访问。若有私密内容，请确认适合在可公开访问的网站上展示。私有 GitHub 仓库只限制源码访问，网站地址仍可由访客打开。[Render Web Services](https://render.com/docs/web-services)

如果只想先在同一个 Wi-Fi 下试用，Windows PowerShell 输入 `$env:HOST = '0.0.0.0'` 后重新运行 `app.py`。macOS 或 Linux 可直接运行 `HOST=0.0.0.0 .venv/bin/python app.py`。在手机输入 `http://电脑的局域网IP:5000/`，例如 `http://192.168.1.8:5000/`。Windows 用 `ipconfig` 查看当前 Wi-Fi 网卡的 IPv4 地址。两台设备需在同一个允许互访的局域网内，且电脑要保持服务运行。外网访问用 Render 的 HTTPS 链接。

## 文件结构

```text
app.py                    Flask 入口，检查本地音乐文件
requirements.txt          Python 依赖，Gunicorn 用于 Linux 部署
templates/index.html      页面结构、控件和情书弹窗
static/
├── css/style.css         布局、排版、玻璃信封和响应式样式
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
│   └── letter.js         情书正文
├── music/                自备 MP3 放在这里
└── vendor/               本地 Three.js r169、Great Vibes 字体及许可证
```

桌面初始树体用 46,000 个点。移动设备按档位用 24,000 或 14,000 个点，同时降低分辨率与 Bloom 强度。持续检测到低帧率时减少渲染负载，切到后台时暂停渲染。页面所需的前端依赖随项目提供。
