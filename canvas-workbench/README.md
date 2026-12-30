# Canvas Workbench · DSH 画布插件

在 DeepSeek Harness（DSH）里并排比较设计稿、批量处理 PSD、与 Photoshop 或 Illustrator 往返，再把选中的图片做成短片。第一次使用可以先导入本地文件，不需要填写生成 API 密钥。

[中文上手教程](https://github.com/elangan1997-cmyk/canvas-workbench#readme) · [English guide](https://github.com/elangan1997-cmyk/canvas-workbench/blob/main/README.en.md) · [更新记录](https://github.com/elangan1997-cmyk/canvas-workbench/blob/main/CHANGELOG.md)

![Canvas Workbench 中的三款气泡水海报，图文与视频共用一个项目](https://raw.githubusercontent.com/elangan1997-cmyk/canvas-workbench/v1.9.66/docs/quickstart/canvas.png)

## 安装到你正在用的 DSH

**桌面版推荐用插件市场。** 在 DSH 的插件市场搜索 `canvas-workbench`，安装后完全退出并重新打开 DSH。打开一个会话，点击输入框上方的「设计模式」。看到「选择设计文件」或已有项目，就可以开始工作了。

<details>
<summary>已安装 dsh 命令行？选择对应的安装命令</summary>

先启动一次目标环境，让 DSH 建好配置。退出目标应用或停止 Web 服务，再选择下方对应的一条命令。

**DSH 桌面版**

```sh
dsh plugin --profile desktop add canvas-workbench
```

**DSH Web 版**

```sh
dsh plugin --profile web add canvas-workbench
```

安装完成后重新启动对应环境。桌面与 Web 的插件配置彼此独立。在普通项目目录运行 `npm install` 不会把插件注册到 DSH 桌面。

</details>

## 已经装过，怎么更新？

在画布右上角点「…」→「检查更新」。如果已经显示「更新到…」，可直接选择该项。更新完成后完全退出并重新启动 DSH。通过源码同步安装的副本，请继续使用[源码同步脚本](https://github.com/elangan1997-cmyk/canvas-workbench#从源码安装和开发)。

**1.9.66 只更新说明和上手教程。** 已在使用 1.9.65 的用户可以直接阅读新教程，原有项目和模型设置无需调整。

## 第一次用，先做一条 3 秒短片

1. 下载[甜橙练习稿](https://raw.githubusercontent.com/elangan1997-cmyk/canvas-workbench/v1.9.66/docs/quickstart/orange.png)，也可以使用自己的 PNG 或 JPEG。
2. 打开「设计模式」→「选择设计文件」，选图、填写项目名，点「创建并导入」。
3. 选中图片，点左侧「送视频」，再点「参考图」卡片上的「做视频」。
4. 选择「本地运镜 · 无需 API」、9:16、3 秒和「推进」。点「本地导出」，在「作品」或项目的 `outputs` 文件夹里查看 MP4。

本地运镜通过 FFmpeg 平移或缩放静态图片，输出无声视频。[查看样片](https://github.com/elangan1997-cmyk/canvas-workbench/blob/v1.9.66/docs/quickstart/orange-demo.mp4?raw=true) · [查看分镜和视频节点操作](https://github.com/elangan1997-cmyk/canvas-workbench/blob/main/canvas-workbench/src/client/features/video-generation/README.md)

## 在哪里选模型和生成参数？

| 想做的事 | 操作位置 |
| --- | --- |
| 生成图片、改图或擦除 | 左侧「模型」→「图像」 |
| 添加视频服务 | 左侧「模型」→「视频」→「添加视频模型」 |
| 选择视频画幅、分辨率和时长 | 视频画布的生成节点。先选模型，再看可用选项。 |
| 配置配音服务 | 左侧「模型」→「音频」。使用时打开视频侧栏的「配音」。 |

**让 Agent 配置** 会先填入聊天草稿。补充公开的服务地址、模型 ID 和必要的音色 ID，发送后核对设置。密钥在本机输入，别发给 Agent。

**粘贴 API 配置** 支持在本机识别一组 JSON 或环境变量。点「填入设置」，核对地址、协议、模型和密钥后保存。只有一把密钥时，仍需提供缺少的服务信息。

保存设置和连线不会生成视频。远程生图、自动分镜、视频生成或配音试听可能把素材、首帧、提示词或文本发送给相应服务商并产生费用。

## 常见问题

| 现象 | 处理方法 |
| --- | --- |
| 找不到设计模式 | 确认插件装在当前使用的桌面或 Web 配置里，完全退出 DSH 后重新启动。 |
| 导入多张图后找不到内容 | 点左侧「全览」。按住空格拖动画布，按 Shift 多选图片。 |
| 视频分辨率无法修改 | 本地运镜按画幅确定分辨率。ComfyUI 取决于工作流。使用 API 时检查所选模型是否支持目标规格。 |
| 无法本地导出视频 | 检查 DSH 是否能找到 FFmpeg 和 FFprobe，并确认 FFmpeg 支持 libx264。 |
| AI 或 PDF 只显示图标 | 首次预览可能需要联网准备 Python 依赖。Illustrator 文件请另存为开启 PDF 兼容选项的副本。 |

支持 macOS 与 Windows。npm 包不含 DSH、Adobe 应用、Python 运行时、FFmpeg、模型文件或账号。Windows 版程序已在 Wine 下测试，原生 Windows 桌面、Adobe 联动与中文系统语音仍需实机验证。

[报告问题](https://github.com/elangan1997-cmyk/canvas-workbench/issues)时请附上系统、DSH 和插件版本、操作步骤与脱敏后的报错。不要附带密钥、登录凭据或客户项目文件。

## English quick start

Install `canvas-workbench` from the DSH plugin marketplace and restart DSH. For command-line installation, use the `desktop` or `web` profile shown above. Open Design Mode (设计模式) above the chat box and import an image. Select it, click 送视频, then 做视频. FFmpeg can export a silent camera move without a model key.

Connect image, video and speech services under Models (模型). Choose video resolution and duration on the generation card. Keep API keys in local settings and review provider charges before submitting media. [Full English guide](https://github.com/elangan1997-cmyk/canvas-workbench/blob/main/README.en.md) · [MIT license](https://github.com/elangan1997-cmyk/canvas-workbench/blob/main/LICENSE)
