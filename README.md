# Canvas Workbench · DSH 图文与视频画布

**简体中文** · [English](README.en.md) · [安装与更新](#安装与更新) · [npm](https://www.npmjs.com/package/canvas-workbench) · [版本记录](CHANGELOG.md)

把几张设计稿拖进 DeepSeek Harness（DSH），并排看效果。挑中一张就能改图、送去 Photoshop 精修，或接到视频画布做成短片。图文和视频共用同一个项目，展开聊天记录时，画布会保持原来的位置和缩放。

![图文画布实拍，甜橙、青柠和白桃三张海报并排放置，左侧可选对比、全览和送视频](docs/quickstart/canvas.png)

**第一次用？** 可以先拿下面的海报试一下。导入、排版和对比都不需要 API 密钥。电脑上装有 FFmpeg 时，还能直接导出一条无声短片。

## 安装与更新

| 使用环境 | 操作 |
| --- | --- |
| DSH 桌面版 | 在插件市场搜索 `canvas-workbench` 并安装。完全退出并重启 DSH，在聊天输入框上方打开「设计模式」。 |
| DSH Web 版 | 运行 `dsh plugin --profile web add canvas-workbench`，再重启 Web 服务。 |
| 已通过市场或 npm 安装 | 在画布右上角打开「…」，选择「检查更新」或「更新到…」，完成后重启 DSH。 |

桌面与 Web 使用不同的插件配置。只装在 Web 里，桌面不会跟着启用。命令行安装和排错见 [安装指南](canvas-workbench/README.md)。从源码安装的用户请使用[源码同步说明](#从源码安装和开发)。

## 跟着做一遍，从三张海报到一条短片

下载练习图，或直接用自己的设计稿。示例是专门为本教程绘制的 PNG，可以保存到本机练习。

[甜橙海报](docs/quickstart/orange.png?raw=true) · [青柠海报](docs/quickstart/lime.png?raw=true) · [白桃海报](docs/quickstart/peach.png?raw=true) · [查看 3 秒样片](docs/quickstart/orange-demo.mp4?raw=true)

1. **导入设计稿。** 打开「设计模式」，点「选择设计文件」，一次选中三张图。输入项目名“夏日气泡水”，点「创建并导入」。已有项目可以直接用左侧「导入」。
2. **比较方案。** 按住 Shift 选中两张图，点左侧「对比」。按住空格拖动可以平移画布，找不到素材时点「全览」。看到项目名旁的「已保存」再切换项目。
3. **把定稿送到视频。** 点空白处取消多选，单独选中甜橙海报，点「送视频」。在视频画布上找到「参考图」卡片，点卡片底部的「做视频」。
4. **导出第一条短片。** 在「单图视频」里选「本地运镜 · 无需 API」，画幅选 9:16，时长选 3 秒，运镜选「推进」，再点「本地导出」。完成后到顶部「作品」查看，也可以打开项目的 `outputs` 文件夹。

![视频画布实拍，甜橙参考图已连接单图视频，画幅 9 比 16，时长 3 秒，运镜为推进](docs/quickstart/video.png)

这条样片由本机 FFmpeg 导出，规格为 720 × 1280、24 帧/秒。运镜会移动或缩放整张图，边缘可能裁切。要让画面里的气泡升起、果片转动，可以换成图生视频模型，再写动作提示词。

## 让 Agent 帮你改稿

先选中希望处理的素材，再把要求写进画布下方的对话框。可以从这三句话开始。

**想先看分镜，控制生成费用**

> 用我选中的甜橙海报做一个 6 秒竖屏广告。先给我两个镜头的构图、时长和运镜，搭好分镜和连线，等我确认后再生成。

**只改其中一个镜头**

> 保留第一版和第二镜。给第一镜做一个新版本，镜头固定，只让果片轻轻转动。先告诉我会用哪个模型，等我确认。

**从短片回到平面稿**

> 把当前视频第 1.5 秒的画面送回图文画布，和原来的海报并排对比。帮我检查罐身文字、颜色和边缘有没有变化。

「Agent 指令」可以把示例填入草稿。发送后，Agent 使用当前会话的模型和可用工具。批量处理、选区控制和版本操作见 [画布自动化指南](canvas-workbench/AUTOMATION-API.md)。

## 模型怎么配

在左侧「模型」中连接服务。做视频时，每条片子的画幅、分辨率和时长在**画布的生成节点**里选。

| 你想做什么 | 去哪里设置 | 使用时留意 |
| --- | --- | --- |
| 生成图片、局部改图、擦除 | 模型 → 图像 | 选择已接入的图像引擎。聊天里的比例和数量会影响生成任务。 |
| 把静态图片做成短片 | 单图视频 → 本地运镜 | 本机 FFmpeg 负责导出，分辨率跟随画幅。 |
| 让画面中的主体动起来 | 模型 → 视频 | 选择已配置的 API 或本机 ComfyUI。切换模型后检查可选时长和分辨率，未知模型以服务商说明为准。 |
| 给镜头加旁白 | 模型 → 音频，然后打开视频侧栏「配音」 | 远程配音可能需要音色 ID。本地朗读取决于系统安装的语音。 |

![模型设置实拍，图像、视频、音频共用一个入口，可让 Agent 配置或在本机粘贴 API 配置](docs/quickstart/models.png)

**手上只有服务商给的一段配置？** 点「粘贴 API 配置」，核对识别出的内容，再点「填入设置」并保存。如果只有密钥，还需要补充服务地址和模型 ID。

**想让 Agent 帮忙？** 在相应的模型页点「让 Agent 配置」，在聊天草稿中补充公开的服务地址、模型 ID 或音色 ID。发送后，核对 Agent 预填的设置，最后在本机输入密钥并保存。**不要把密钥发进聊天或公开问题单。**

保存模型和连接节点不会触发视频生成。使用远程生图、自动分镜、视频生成或配音试听时，相关提示词、素材、首帧或文本可能会发往服务商并产生费用。提交前请核对模型和内容。

## 常用操作与限制

- **批量看稿。** 支持图片、PSD、SVG、PDF 和 Illustrator 文件。PSD 在画布中先显示预览。多选图片后导出，可得到分开的 PNG。需要继续编辑源图层时请保留原稿。
- **精修和交付。** 可编辑选区、去背景、识别文字、重建图层或导出 PSD、AI、SVG。文字、字体和遮挡区域需要人工核对。Adobe 往返需本机安装对应的 Photoshop 或 Illustrator。
- **本机工具。** 去背景、OCR 和文档预览等功能可能在首次使用时下载 Python 依赖或模型。预览 Illustrator 文件时，请用开启 PDF 兼容选项保存的副本。
- **兼容性。** 支持 macOS 和 Windows。Windows 版程序已在 Wine 中完成文件处理与画布交互测试。原生 Windows 桌面、真实 Adobe 联动和中文系统语音仍需真机验证。

## 遇到问题

| 现象 | 先检查哪里 |
| --- | --- |
| 找不到「设计模式」 | 检查插件是否装在正在用的桌面或 Web 环境，完全退出后重新启动。 |
| 导入多份 PSD 后找不到画面 | 点「全览」定位素材。首次建立预览时等导入进度结束，再拖动和缩放。 |
| 视频分辨率是灰色 | 看节点当前选的模型。本地运镜由画幅决定，本机 ComfyUI 由工作流决定。 |
| 点击「本地导出」失败 | 检查 DSH 能否找到 FFmpeg 和 FFprobe，确认 FFmpeg 支持 libx264。 |
| API 连接失败 | 核对服务地址、协议、模型 ID 和密钥。反馈问题时隐去凭据与个人路径。 |

[提交问题](https://github.com/elangan1997-cmyk/canvas-workbench/issues) 时请附上操作步骤、系统、DSH 与插件版本，以及脱敏后的报错信息。

## 从源码安装和开发

<details>
<summary>查看源码同步与构建命令</summary>

先克隆仓库。源码同步会改动本机 DSH 的插件副本，已有市场安装的用户请先确认正在使用的配置，避免混用两种安装方式。

```sh
git clone https://github.com/elangan1997-cmyk/canvas-workbench.git
cd canvas-workbench
```

完全退出 DSH 后，在仓库根目录运行对应平台的脚本。macOS 的同步脚本会处理全局、桌面、Web 和活动配置。

| 平台 | 只检查 | 同步并检查 |
| --- | --- | --- |
| macOS | `./sync-local-plugins.sh --check` | `./sync-local-plugins.sh` |
| Windows PowerShell | `.\install-windows.cmd -CheckOnly` | `.\install-windows.cmd` |

开发时，从仓库根目录再进入同名的插件子目录。运行 npm 测试需要能解析宿主提供的 DSH 依赖。

```sh
cd canvas-workbench
npm ci
npm run build
npm run check
npm test
npm run package:npm
```

`src/client/` 的分段源码会构建成 `lib/client.js`，宿主直接加载 `src/host/`。npm 发布目录是 `canvas-workbench/dist-npm/canvas-workbench/`。

</details>

[视频节点操作](canvas-workbench/src/client/features/video-generation/README.md) · [本机视频工具](docs/LOCAL-VIDEO-MODEL.md) · [Adobe 桥接协议](canvas-workbench/adobe-bridge/PROTOCOL.md) · [Windows 测试清单](WINDOWS-TEST-CHECKLIST.md) · [MIT 许可](LICENSE)
