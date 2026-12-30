# Canvas Workbench for DeepSeek Harness

[简体中文](README.md) · **English** · [Install or update](#install-or-update) · [npm](https://www.npmjs.com/package/canvas-workbench) · [Changelog](CHANGELOG.md)

Compare poster designs in DeepSeek Harness (DSH), pick a favorite and turn it into a short video. The image and video canvases share one project. You can expand the chat history without moving the artwork or changing your zoom.

![Three original soda posters on the image canvas, with Compare, Fit and Send to Video in the left toolbar](docs/quickstart/canvas.png)

**Try it without an API key.** Import the sample posters, compare them and export your choice. If FFmpeg is installed, you can also make the three-second camera move shown below. The screenshots use the Chinese interface. Key button labels appear in Chinese alongside the English instructions.

## Install or update

| Environment | What to do |
| --- | --- |
| DSH Desktop | Find `canvas-workbench` in the plugin marketplace, install it, then fully quit and restart DSH. Turn on Design Mode (设计模式) above the chat box. |
| DSH Web | Run `dsh plugin --profile web add canvas-workbench` and restart the web service. |
| Existing marketplace or npm installation | Open the canvas **…** menu and choose Check for updates (检查更新) or Update to (更新到…). Restart DSH after updating. |

Desktop and Web use separate plugin profiles. Installing into Web alone will leave Desktop unchanged. See the [package guide](canvas-workbench/README.md) for profile-specific commands. Source installations use the [sync scripts](#source-installation-and-development).

## Turn three posters into one short video

Save the original practice images or use your own artwork.

[Orange poster](docs/quickstart/orange.png?raw=true) · [Lime poster](docs/quickstart/lime.png?raw=true) · [Peach poster](docs/quickstart/peach.png?raw=true) · [Three-second MP4](docs/quickstart/orange-demo.mp4?raw=true)

1. **Import.** Open Design Mode, choose 选择设计文件 and select all three posters. Name the project and click 创建并导入. For an existing project, use Import (导入).
2. **Compare.** Hold Shift to select two images, then click Compare (对比). Hold Space and drag to pan. Use Fit all (全览) if you lose sight of the artwork. Check for 已保存 next to the project name before switching projects.
3. **Send one image to video.** Click the background to clear the selection, select the orange poster and choose 送视频. On the Reference image (参考图) card, click Make video (做视频).
4. **Export.** On the Single-image video (单图视频) card, select Local camera motion (本地运镜 · 无需 API). Set the aspect ratio to 9:16, duration to three seconds and motion to Push in (推进). Click Local export (本地导出). Find the clip under Works (作品) or in the project's `outputs` folder.

![The orange poster connected to the single-image video card, set to a three-second vertical push-in](docs/quickstart/video.png)

The sample is a silent 720 × 1280 H.264 clip at 24 fps. Local camera moves pan or scale a still image and may crop the edges. To animate the fruit or bubbles in the scene, choose an image-to-video model and describe the movement.

## Ask the agent to revise a design

Select the relevant artwork or clip first. Try one of these requests in the canvas chat.

**Plan before generating**

> Use the selected orange poster to plan a six-second vertical ad. Give me two shots with framing, duration and camera direction. Connect the storyboard nodes, then wait for my approval before generating anything.

**Change one shot**

> Keep version one and the second shot. Plan an alternate opening shot with a locked camera and a slowly rotating orange slice. Tell me which model you'd use and wait for confirmation.

**Check a frame against the original**

> Send the frame at 1.5 seconds back to the image canvas. Compare it with the original poster and check the lettering, color and edges of the can.

Agent commands (Agent 指令) insert examples into a draft. Once you send a message, the agent uses the model and tools available to the current conversation. See the [automation guide](canvas-workbench/AUTOMATION-API.md) for batch jobs, selections and version control.

## Connect a model

Use Models (模型) on the left to connect a service. Choose the aspect ratio, resolution and duration **on the video generation card** for each clip.

| Task | Where to start | What to check |
| --- | --- | --- |
| Generate or edit images | Models → Image (图像) | Choose an engine, then check the aspect ratio and number of variations in chat. |
| Pan or zoom a still | Single-image video → Local camera motion | FFmpeg handles export. The aspect ratio determines the resolution. |
| Animate a subject | Models → Video (视频) | Select a configured API or local ComfyUI workflow. Review the available durations and sizes when switching models. Check provider limits for an unrecognized model. |
| Add narration | Models → Audio (音频), then Voice-over (配音) | Remote speech may require a voice ID. System speech depends on installed voices. |

![Model settings with Image, Video and Audio tabs, agent-assisted setup and local configuration paste](docs/quickstart/models.png)

**Have a configuration snippet?** Paste it into 粘贴 API 配置, review the fields and choose 填入设置. Complete any missing fields before saving. A key alone may be missing the service address and model ID.

**Prefer guidance?** Click 让 Agent 配置. Add the public endpoint, model ID or voice ID to the draft and send it. Review the proposed settings, enter the key locally and save. **Keep keys out of chat and public issues.**

Saving a model or connecting nodes will not start video generation. Remote image generation, automatic storyboarding, video generation and speech previews may send selected images, first frames, prompts or text to a provider and incur charges.

## Working with design files

- **Image review.** Import images, PSD, SVG, PDF or Illustrator files. PSDs appear as previews. Export multiple selected images as separate PNGs. Keep the source files for layer editing.
- **Retouching and handoff.** Edit a selection, remove a background, recognize text, rebuild layers or export PSD, AI and SVG files. Review fonts, text and reconstructed areas. Adobe integration requires the corresponding Photoshop or Illustrator installation.
- **Local tools.** Some previews, OCR and background removal may download Python dependencies or models on first use. Save a PDF-compatible copy of an Illustrator document for previews.
- **Platforms.** The plugin supports macOS and Windows. Windows executables were tested under Wine. Native Windows Desktop, live Adobe integration and Chinese system voices still need verification on Windows hardware.

## Troubleshooting

| Symptom | First check |
| --- | --- |
| Design Mode is missing | Confirm that the plugin is installed in the active Desktop or Web profile. Fully quit and relaunch DSH. |
| The artwork is off screen | Click 全览. Allow large PSD previews to finish loading before judging responsiveness. |
| Resolution is disabled | Local motion uses the aspect ratio. A local ComfyUI workflow controls its own output size. |
| Local export fails | Check that DSH can find FFmpeg and FFprobe and that FFmpeg includes libx264. |
| API connection fails | Check the endpoint, protocol, model ID and key. Redact credentials and local paths before sharing logs. |

When [reporting an issue](https://github.com/elangan1997-cmyk/canvas-workbench/issues), include reproduction steps, OS, DSH and plugin versions, and a sanitized error message.

## Source installation and development

<details>
<summary>Source sync and build commands</summary>

Clone the repository. Source sync changes the installed plugin copies, so check which profile you use before switching installation methods.

```sh
git clone https://github.com/elangan1997-cmyk/canvas-workbench.git
cd canvas-workbench
```

Quit DSH before syncing. Run the appropriate script at the repository root. The macOS script covers global, Desktop, Web and active profiles.

| Platform | Check only | Sync and check |
| --- | --- | --- |
| macOS | `./sync-local-plugins.sh --check` | `./sync-local-plugins.sh` |
| Windows PowerShell | `.\install-windows.cmd -CheckOnly` | `.\install-windows.cmd` |

For development, enter the plugin subdirectory from the repository root. Tests need access to the host's DSH dependencies.

```sh
cd canvas-workbench
npm ci
npm run build
npm run check
npm test
npm run package:npm
```

The client build assembles `src/client/` into `lib/client.js`. The host loads `src/host/` directly. The npm build is written to `canvas-workbench/dist-npm/canvas-workbench/`.

</details>

[Video nodes](canvas-workbench/src/client/features/video-generation/README.md) · [Local video tools](docs/LOCAL-VIDEO-MODEL.md) · [Adobe bridge](canvas-workbench/adobe-bridge/PROTOCOL.md) · [Windows checklist](WINDOWS-TEST-CHECKLIST.md) · [MIT license](LICENSE)
