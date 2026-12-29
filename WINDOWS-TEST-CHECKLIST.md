# Windows 初级版验收清单

请在干净的 Windows 10 或 Windows 11 用户账户中测试。

## 安装

- [ ] 先启动一次 DSH Desktop，再退出
- [ ] 解压 ZIP 后运行 `windows-installer/install.ps1`
- [ ] 安装器显示两层插件均已同步
- [ ] 重启 DSH 后设计模式和画布入口出现
- [ ] `windows-installer/health-check.ps1` 不报缺文件

## 源码安装器（v1.8.0 起，仓库根 `install-windows.cmd` / `install-windows.ps1`）

- [ ] `git clone` 仓库后双击 `install-windows.cmd`：同步 canvas-workbench（+dsh-codex）到全部 Profile、退出码 0
- [ ] 中文用户名（`%USERPROFILE%` 含中文）时安装与检查都不乱码
- [ ] DSH 运行中执行：明确报"请先退出 DSH"而不是半途失败；`-Force` 可强制
- [ ] 再次运行显示"已是最新，跳过复制"
- [ ] `install-windows.cmd -CheckOnly`：副本一致 / profile 注入 / DSH HTTP 三项检查通过
- [ ] 替换旧副本前，`.dsh\canvas-suite\plugin-backups\<时间戳>\` 里有备份

## 可选视频组件与配音

用仓库根目录的 `install-windows.cmd -CheckOnly` 检查文件。视频组件默认放在 `%USERPROFILE%\.dsh\canvas-workbench`。若设置了 `DSH_HOME`，则使用 `%DSH_HOME%\canvas-workbench`。安装器只检查这些组件的路径和包清单，不启动渲染器。缺少可选组件不影响基础画布安装。

将支持 libx264 的 `ffmpeg.exe` 和 `ffprobe.exe` 放入上述目录的 `bin` 子目录或加入系统 `PATH`。查找 FFmpeg 时优先使用 `PATH`，查找 FFprobe 时优先使用 FFmpeg 所在目录。调整环境变量后请重新启动 DSH。

使用 Remotion 时，在上述工作台目录保存 UTF-8 格式的 `remotion-runtime.json`。将示例中的路径换成本机实际路径，JSON 中每个反斜杠写两次。

```json
{
  "node": "C:\\Program Files\\nodejs\\node.exe",
  "browser": "D:\\视频工具\\chrome-headless-shell-win64\\chrome-headless-shell.exe",
  "modules": "D:\\视频工具\\Remotion 项目\\node_modules"
}
```

`modules` 目录应包含 `react`、`react-dom`、`remotion`、`@remotion/bundler` 和 `@remotion/renderer`。三个 Remotion 包使用同一版本。更多说明见[本地视频模型](docs/LOCAL-VIDEO-MODEL.md)。

- [ ] 在测试账户中分别检查未配置、配置不完整和配置完整三种情况。缺少 FFprobe、浏览器或 `react-dom` 时能定位缺项，其他安装检查正常时退出码为 0。
- [ ] 分别从 `PATH` 和工作台 `bin` 读取工具。在含中文和空格的临时项目中导入两个视频，确认两者都能播放、读取时长并提取画面。
- [ ] 在视频节点选择模型、分辨率和时长，保存后重开项目，确认参数保留。使用视频 API 时取消发送，确认没有创建远程任务。
- [ ] 在分栏和全屏下分别切换深浅色。展开聊天记录，核对节点编号、输入框和弹窗对比度。在版本页点「定位到画布」，检查选中视频的标题和版本按钮是否可见。
- [ ] 在安装了 Windows SAPI 中文语音的电脑上，选择「本机配音」，用同一句中文试听两种语速，确认能听出速度变化。无可用中文音色时应有提示，不应自动使用付费 API。
- [ ] 同时选中两个视频，要求 Agent 用 Remotion 合成一条带配音、转场和字幕的成片。换音色或语速再生成一版，核对每句字幕与旁白起始时间、导出的 SRT 和画布连线，确认能切回第一版。

## 视频删除与还原

仅在临时项目副本中测试，保留项目外的原始素材。

- [ ] 按回车不会直接删除视频。选中一个版本，选择「仅从画布移除」，确认该版连线消失、磁盘文件保留，撤销后版本和连线恢复。
- [ ] 选择「删除视频文件」后先取消，确认文件和连线不变。再次操作并确认「移入回收站」，仅该版 MP4 和同名剪辑字幕移入当前项目的视频回收站，其他版本仍能播放。
- [ ] 重开项目，从左侧「回收站」还原该版，核对版本号、入边、视频及字幕。同名文件已存在时，应保留现有文件和回收记录。
- [ ] 单独导入的视频删除后空节点保留，项目外原片不变。若视频被其他节点或合片引用，界面应说明原因并阻止删除文件。

## 基础画布

- [ ] 新建项目无需手输路径
- [ ] 导入已有项目可打开 Windows 文件夹选择器
- [ ] 外部拖入一张图片只出现一张
- [ ] 连续粘贴两张图片都能出现
- [ ] 移动、缩放、删除后切换聊天再回来状态不复活
- [ ] 刷新和重启后恢复上次项目及画布内容
- [ ] 多选两张图片发送至聊天，输入框显示 2 张附件
- [ ] 点击“导出 PNG”得到可打开图片
- [ ] “打开项目文件夹”和“在文件夹中显示”调用资源管理器

## 链接文件和降级

- [ ] 拖入 PSD/AI/SVG/PDF 不让画布白屏
- [ ] 无预览转换器时显示占位预览而非永久加载
- [ ] 未安装 Python 时基础画布仍正常
- [ ] 未安装 Adobe 时点击编辑给出明确错误，画布仍正常
- [ ] 已关联 Photoshop/Illustrator 时能打开对应源文件

## 反馈材料

请附上 Windows 版本、DSH 版本、失败截图、复现步骤和日志：

```text
%USERPROFILE%\.dsh\logs\dsh-canvas-windows.log
```

## Adobe 桥接（v1.8 分支；2026-09-18 起）

在装有 Photoshop / Illustrator 的 Windows 10/11 上逐项验证（代码层已做 Windows 适配：路径分隔符自适应、
远程驱动走 PowerShell COM `-EncodedCommand`、CEP 开关注册表、提权安装走 UAC；
**以下均未实机验证过**——macOS 侧已有 4 项注入 isWindows 的单测 + `check-windows-compat.mjs` 静态检查覆盖结构正确性）：

- [ ] DSH 启动后 `~/.dsh/canvas-workbench/adobe-bridge/bridge.json` 出现且 20 秒内刷新 `updatedAt`
- [ ] DSH 启动后 `%USERPROFILE%\.dsh\canvas-workbench\adobe-bridge\scripts\` 有 7 个 .jsx（启动自动同步，无需手点）
- [ ] CEP 面板：`%APPDATA%\Adobe\CEP\extensions\com.dsh.canvasbridge\` 存在；注册表 `HKCU\Software\Adobe\CSXS.6~12` 各有 `PlayerDebugMode=1`；重启 PS ≤2024 / AI 后「窗口 → 扩展(旧版/扩展功能) → DSH 画布桥接」打开，状态灯读到 bridge.json
- [ ] 菜单脚本：画布「更多 → 🔐 安装 PS / AI 菜单面板」弹 **UAC**，确认后重启 PS/AI 可见「文件 → 脚本」DSH 项；UAC 点「否」报「已取消授权（UAC）」不崩溃
- [ ] **远程驱动（PowerShell COM，重点）**：画布「取 Ps 图层」→ PowerShell 无报错、图 3 秒内上画布；若失败看 bridge-log.jsonl，并用 `powershell -NoProfile -Command "(New-Object -ComObject Photoshop.Application).DoJavaScriptFile('<一个测试jsx>')"` 手动复现（host 侧实际走 `-EncodedCommand`，中文/空格路径不受引号转义影响）
- [ ] 画布「→Ps」→ 运行中的 PS 直接置入并归位；PSD（顶层含组）落地为前缀项、图片落地为组
- [ ] 中文项目路径：项目在含中文/空格的目录时收件/发件/置入都正常（openDocSafe 有 ASCII 副本兜底）
- [ ] 长路径：项目在 %USERPROFILE% 深层目录（总长 > 260 字符）时观察是否异常

## 1.9.58 新增拆层与后台任务（2026-10-25）

代码/模拟检查已通过；下列项目仍需 Windows 10/11 与真实 Adobe 实机验收。

- [ ] npm 更新到 canvas-workbench@1.9.58，重启 DSH 后显示设计模式与后台任务入口
- [ ] 当前聊天模型通过 canvas_workbench 批量处理中文、空格目录；完成自动建立结果画布
- [ ] 矩形照片保留完整场景与原位置，不走去背景；文字标签具有独立圆角形状图层
- [ ] PSD/AI 左、中、右对齐、多行、旋转文字实际重开位置一致，字体缺失明确提示
- [ ] AI 图像已嵌入，Photoshop/Illustrator 的文字与形状可编辑，改动后保存重开正常
- [ ] 当前聊天工作目录归档；关闭面板及重启后恢复原任务、原额度与已成功素材
- [ ] 本地临时失败自动恢复；未安装 Adobe 或 COM 失败不报告 AI 导出成功；未知图像请求不盲目重发
- [ ] 仅用抠图时走本地去背景；拆层模型请求受整批额度限制

模拟证据及限制见 docs/RELEASE-1.9.58.md。UNC和扩展长路径目前验证到规格文件传输，实际Adobe文件读写需逐项核实。
