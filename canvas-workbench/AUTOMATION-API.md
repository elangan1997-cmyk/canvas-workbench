# 聊天操作画布与后台批处理

1.9.59，2026-10-25。正式聊天工具名为 `canvas_workbench`，通过 DSH 的 `defineTool` / `ctx.tools.register` 注册。无需让模型编写脚本或直接修改 canvas.json。该工具不是独立公网服务；HTTP 路由挂在现有 DSH 插件服务中。

## 在聊天中使用

在 DSH 打开项目后，底部输入框和侧栏对话共用当前会话。可以直接说需求，也可以点「Agent 指令」或所选视频旁的「剪辑指令」填入示例。示例不会自动发送，也不会覆盖已有草稿。

- “把剪辑《釉光入水》V2 的 1.8 秒送到图文，和对应分镜原图并排对比。”
- “回到这张图的原片，停在当时的位置。”
- “按分镜顺序选中每个镜头的最新版，剪成一条本地短片，字幕跟着旁白走。”
- “取 PS 当前选中的图层，标成蓝色，再送到视频做参考图。”
- “把选中的图在本地转成 SVG，保留原图。”

### 让 Agent 配置模型

左侧「模型」里选择图像、视频或音频，点「让 Agent 配置」会在空白聊天框填入请求。补充公开地址和模型 ID 后发送，也可以直接在聊天里说“帮我配置视频 API，地址是 https://gateway.example/v1/videos，模型是 video-demo”。请用服务商的实际信息替换示例。

Agent 调用画布工具的 model_setup 后，当前会话会打开设置草稿。图像使用现有的图像引擎设置，视频和配音会新建模型草稿。核对服务地址、模型和协议，填写密钥后保存。配音还需要音色 ID。预填不会调用服务商。

请勿把密钥发到聊天。含密钥的整段配置可在「粘贴 API 配置」中粘贴，点「填入设置」在本机识别。只提供密钥时，请补齐缺失的服务地址和模型 ID。

### 实时画布控制

`canvas_workbench` 的 `action="control"` 接受 1 至 12 个有序步骤。只在当前对话已打开的项目执行。以下请求先切到指定版本，再传回两张图对比。

```json
{
  "action": "control",
  "steps": [
    {"op":"to_image","label":"剪辑 · 釉光入水","version":2,"times":[0.4,1.8]},
    {"op":"compare"}
  ]
}
```

| 目的 | op | 用法 |
| --- | --- | --- |
| 读取和切换 | state、images、video、fit、light、dark、save | 返回当前选区和模式。查看完整项目用 inspect 或 video_load |
| 图文和传送 | select_images、to_video、return_video、compare | 可给 element_ids，默认当前选区。单帧对比要求来源图仍在画布 |
| 图文处理 | tag_images、sort_images、vectorize、image_preset | 标色用 color。排序用 order 和可选颜色范围，默认全部图片。矢量化可指定 vector_mode。只有用户明确要求修改全局生图设置时才传 ratio 或 count |
| 取回和置入 | pull_ps、pull_ai、send_ps、send_ai | 仅操作明确指定的 Adobe 应用和选区。placed 是置入数量，queued 表示仍待处理 |
| 视频与版本 | select_video、latest_shots、to_image、layout | 可指定有序 node_ids 或 label、version。seconds 单点定位，times 批量取帧。按分镜自动选取要求所有镜头均有可播放版本 |
| 查看面板 | works、versions、voice、materials、jobs | 打开视图。换配音和重剪用 video_load、video_montage，图像任务用 submit |

指定视频时先匹配完整标题和版号。同名多个结果可用选区或完整名称区分。当前项目内的操作可被停止，已完成的步骤会保留。遇到失败或超时先检查现有成果，不要重复执行整批。切换会话、关闭插件或重启都不会重放实时指令。它不能执行任意脚本、读取密钥、永久删除文件或绕过模型调用授权。

- “把 `/绝对路径/商品图片` 中的图片批量抠图，完成后新建项目展示。”
- “把这个文件夹的图片拆成可编辑 PSD 和 AI，保留原图坐标，整批最多允许 8 次图像请求。”
- “先读取画布，把名为主图的那个对象向右移动 20，其余对象不动。”
- “只修改选中图片原图像素坐标 x=100、y=200、宽=300、高=400 的区域，区外保持原图。”
- “继续任务 `<job-id>`，只处理失败项。先告诉我哪些请求结果未知。”

图层分析随提交时的当前聊天模型；图像重建随当前画布图像引擎。任务冻结模型与引擎设置，运行途中切换聊天模型不会改变已提交任务。当前默认 dsh-codex 模型为 Image 2.5；没有另建图像 API key。

## 操作与边界

| operation | 行为 | 是否调用图像生成 |
| --- | --- | --- |
| remove_background | 本地 BiRefNet 抠图，输出透明 PNG | 否 |
| flat_psd | 把原图封装为普通单图层 PSD，文件名标明“普通转换” | 否 |
| layered_export | 当前聊天模型识别实际元素数；本地 OCR、字体与基线校准；提取独立素材和背景；导出 PSD / 原生 AI / SVG | 原图无法提取时，受整批显式额度限制 |
| edit_image | 编辑整图或指定原图像素选区，局部编辑的区外像素由原图恢复 | 是，必须显式允许且给出上限 |

AI 需要本机 Illustrator，文件含原生文字及嵌入图像；不会把所有照片自动变成矢量。普通 PSD 转换不拆层、不产生可编辑文字。普通多行文字先拆行校准；字体无法可靠匹配、旋转字或排版重叠时自动保留原字形区域并记录差异，不再要求用户接受质量近似项。原字形区域是图像层，不能冒充可编辑文字。无效坐标、损坏素材、未知请求及额度限制仍由执行器保护。

拆层前景返回先区分透明画布与实际内容，去除透明留白后等比缩小或放大，完整放入原图识别区域并居中；保留可见软边，避免横纵拉伸或裁掉主体。独立 PNG 的尺寸与实际可见边界一致，PSD/AI 共用该坐标；缓存续跑不会再次移动。一般比例差异会完成素材并记录 placementQualityIssues 供核对，不再仅因返回画布或内容比例稍有差异直接失败；可见内容比例相差超过约2.23倍时仍拦截，防止混入其他内容。背景仍要求整图比例与完整不透明，不能用前景留白方式补齐。原始返回保留；已有 raw 可在本地模式继续处理。尺寸适配不等于精准恢复：识别框与原图不准或模型内容有变化时仍须复核。

关闭拆层窗口会保留当前任务现场；再次打开同一张图直接回到原进度。整页刷新或重新打开应用后，面板按图片内容哈希匹配当前聊天工作区和旧画布中的磁盘任务，恢复累计额度及导出格式；不会自动重新分析或发起生成。历史任务列表显示失败/待提取/已完成状态，可手动切换与刷新。浏览器只保存轻量任务定位器，素材仍在所属工作区。超过最近列表的任务也可通过定位器恢复；同名不同图不会自动混用。

## 一键拆层与结构约束

面板默认“一键拆层并导出PSD”，格式可选AI/SVG；“仅分析”保留清单调整入口。HTTP分析时传autoRun:true、autoExportFormat:"psd"（或ai/svg）、openAfterExport:true；同一个后台执行器会完成分析、校准、结构预检、提取与导出，不需要每层手点继续。已保存任务用run继续，只重做失效素材；export仅生成文件，不重复提取或购买图像请求。

图层类型包含background、text、image、shape；image.extractionMode区分photo与cutout，modeLocked/geometryLocked保留用户选择。模型先输出visualKind（product/photo-panel/screenshot/graphic）及classificationReason；照片面板必须给出framingEvidence。连续台面上的商品、盛器和自然接触阴影归为透明产品层（shadowMode:preserve），不会仅因来自实拍就保留整块台面；真正有边界的矩形照片保留原场景、不调用抠图。本地直边探测不覆盖明确的商品决策。文本标签下封闭浅色胶囊生成独立roundedRect形状，PSD为矢量填充蒙版，AI/SVG为原生路径。局部隐藏内容修补近似会保留警告。结构预检新增的shape会计入实际清单。

生成背景采用一张连续的完整底图，不再混回带字原图区域，避免渐变、台面上的擦除接缝；可核实的纯色原图仍走source-flat。旧背景plateVersion会用已返回raw本地重建，不购买重复图片。高置信度OCR与模型文字存在少量差异时，交回所选聊天视觉模型对照原图决策；复查失败则自动保留原字形，OCR不会静默改写文案。重新校准保留既有素材签名和raw记录，文字补正无需重生商品或背景。

程序只对明确的本地临时错误有限恢复，损坏派生图从raw重建；不会因未知结果自动重发生成请求。图层独立失败，其他成功结果先保存。导出检查点防止发布成功后的缓存/预览失败造成同文件重复发布；签名包含实际合成像素及导出器修订。完成后自动交付，视觉近似记录为说明；真正无法生成的输入、文件或额度错误才暂停。

AI使用最终文字基线与明确的左/中/右分支，保存后重新打开检查字体、段落对齐、基线及边界。显式本机回归可运行 tests/integration/verify-ai-text-alignment.mjs，覆盖左/中/右、多行、30度旋转，不调用图像模型。2026-10-25：166项测试通过，真实14层用户图双Adobe检查、照片外遮挡区域像素检查通过；AI/PSD文字墨迹边界最大差1px。见 https://github.com/elangan1997-cmyk/canvas-workbench/blob/main/docs/LAYER-HARNESS-2026-10-25.md。

## 密集菜单与高清素材（2026-10-25 本机补丁）

密集图片按版面结构与文字分别识别。先读取本地OCR定位密集程度，再由当前聊天模型逐区确认文字；某区输出达到上限只细分该区，不重跑成功邻区。内部裁图使用原像素，最终仍是一张完整原尺寸画板。结构与分区结果逐个保存，旧失败任务沿用子任务编号；失败分析的空清单可直接继续。文字、形状与图像总上限320项，独立图像/背景上限40项；像素内存限制继续生效。

小型商品素材在裁切/重绘前，另用原像素局部上下文复查完整杯口、杯底及阴影，避免整图粗框已截断主体。用户锁定的几何保持优先。

重新校准从最初识别框重新测量，避免在上一轮已缩小的字形框上继续收缩；本地OCR须与原行近邻匹配，不能把隔行或竖排备注误配给当前文字。OCR整行补漏与独立原生文字重叠时，保留独立文字，未拆部分仍在原背景，不用整行图片压掉可编辑结果。

字体匹配分与文字内容确认分开。普通菜单文字用原图墨迹测量，价格与菜名按实际空隙拆开；OCR读序与字形尺寸矛盾时不据此移位。原生文字与原字形图片之间也检查重叠，避免半行旧字和新字同时出现。复杂底纹与大型宣传组合可以按原图保留，不能把这些图像区域称作可编辑文字；照片仍是嵌入图像，不是矢量。

模型可为明显模糊但身份可辨认的独立image设置 `resolutionPolicy:"enhance"`、`qualityReason`。在允许生成且有累计额度时，仅该素材交给当前图像引擎高清重绘，再由当前聊天模型对照核验身份、杯型、颜色、配料与构图。核验失败/未完成或返回尺寸不可用时保留原素材并记录原因，不阻断其他内容。清晰图片、品牌标识和含大量文字的宣传组合默认保留；不通过整图重绘替代文字识别。高分辨率PNG保存在任务目录，AI嵌入该PNG并使用原画布坐标与尺寸；PSD使用原画板像素密度。重绘属于近似重建，不能宣称恢复隐藏的真实摄影细节。未知生成请求仍需明确核对，不能自动重复购买。

装配复核也分区进行，输出过长时仅细分该区，成功区按像素和清单签名缓存；继续只重查变化或失败的分区。保留原图文字区域时，为已确认的原生文字留出透明缺口，避免整行原图压住可编辑价格。

装配后还会用当前聊天模型对照原图与实际合成预览，检查错价、重影、错位和擦除痕迹。已定位的原生文字/近似形状/高清素材问题自动退回原图区域并重建本地底图，最多进行两轮局部修复和复查；修复不重购图像请求。剩余差异或核验失败如实记录为说明，不能把JSON合法或文件存在当作视觉验收通过。

无扩展名聊天附件可按真实文件头识别，保留原输入，后台源副本补正确扩展名。`resume` 默认只继续未完成文件；显式 `reprocess:true` 与可选 `item_id` 可以重做已完成的指定项，保留历史文件及累计额度，原画布对象保留位置、尺寸及ID后更新结果，不不断追加副本。HTTP字段对应 `itemId`。

## 聊天工具契约

action：`capabilities`、`inspect`、`plan`、`submit`、`status`、`list`、`cancel`、`resume`、`open`、`review`、`arrange`。

1. `plan` 检查文件清单，不创建项目、不调用模型。
2. `submit` 立即返回任务 ID，后台串行执行；关闭面板、结束聊天轮次不会停止任务。
3. `status` 读取明细，可用 `wait_ms:10000` 降低轮询频率；`list` 默认返回摘要。
4. `review` 配合 `job_id`、可选 `item_id` 读取完整图层/字体候选/质量问题，并打开对应插件核对面板。`open_canvas:false` 仅读取。修正后在后台任务中继续，会复用该子任务素材和既有导出。
5. `arrange` 必须使用刚刚 `inspect` 返回的 `revision` 和对象 ID。仅支持位置、尺寸、旋转和透明度；旧版本或过期场景会拒绝调整。活跃画布先通过 iframe 执行，确认落盘后才返回成功；读取不会退回旧的缓存版本。

文件输入使用 `folder` 或 `paths`。都省略时使用当前画布选中图片；`element_ids` 可精确指定图片对象；`selected_only:false` 使用当前画布全部图片。默认不递归，默认最多 100 张、最高 500 张，单图 32MB / 2000 万像素。超出数量明确报错，不静默截断。跳过隐藏文件、AppleDouble 和符号链接。输入为栅格图片；PSD/AI 的二次处理应提供其源图片。

```json
{
  "action": "submit",
  "operation": "layered_export",
  "folder": "/绝对路径/输入图片",
  "output_parent": "/绝对路径/结果",
  "project_name": "商品拆层",
  "formats": ["psd", "ai"],
  "editable_text": true,
  "font_policy": "substitute",
  "allow_generation": true,
  "max_image_requests": 8,
  "request_id": "商品拆层-20261024-001",
  "open_canvas": true
}
```

`open_canvas` 默认 `false`；只有显式 `true` 或调用 `open` 才会在完成后自动展示结果项目，避免批量任务反复打开画布。

`request_id` 是幂等编号：同会话、同编号、同参数重复提交返回原任务；同编号变更参数报错。未提供编号时，相同任务 30 秒内也去重。模型收到响应错误应先查 `list` / `status`，不能盲目重发。

额度为**整批累计**，包含失败或未知请求，默认 0；显式 `allow_generation:true` 也必须设置正上限。恢复任务会读取所有子任务重新核算，不能通过重启或继续重置额度。未知结果默认不重发；核对后显式 `retry_unknown:true` 才允许重试。普通取消不删除结果。应用退出后未完成任务标为可恢复，不能承诺应用关闭期间仍在执行。

## 项目、状态与恢复

2026-10-24 保存规则补充：画布内新建拆层任务默认跟随**当前聊天工作目录**，过程文件位于该工作区的 `outputs/图片拆层/<任务编号>/`，最终文件位于 `assets/`。面板会显示本任务工作区。自动打开过的测试/结果画布不会改变后续新拆层的保存根目录。任务创建后固定归属，切换工作区不会搬移正在运行或历史任务；旧任务仍可在清单中恢复。成功发布到 assets 后，过程目录不再保留第二份完整 PSD/AI/SVG，逐层素材仍保留用于续跑。HTTP 新建拆层时使用 `storageScope:"workspace"` 及 `sessionId`，以宿主当前会话工作目录为准；后续读写用返回的 `storageProject` 作为 `project`。

默认追加到工作区共享的 `画布自动任务/` 项目并保存 `canvas.json`、`project.json`、`assets/`、`outputs/`；多个任务共用同一个画布项目，过程文件按 `job.id` 分目录，画布对象仍带 `dshAutomationJobId` 便于追踪。显式传 `output_project` 时才写入指定项目。源图副本、哈希、模型原始分析、校准报告和中间素材保存在 `outputs/批处理过程` / `outputs/图片拆层`。原始输入不覆盖。后台逐文件隔离错误，成功文件立即落盘；一个文件失败不阻断剩余文件。

任务清单在 `~/.dsh/canvas-workbench/automation-jobs/`，包含状态、结果、累计请求数及选定模型，不写密钥。状态可能为 `queued`、`running`、`cancelling`、`completed`、`partial`、`needs_review`、`failed`、`cancelled`、`interrupted`。部分格式导出失败后继续只重试缺失格式，不重复买素材或重建已成功 PSD。

结果展示采用持久事件与客户端确认：尚未展示的完成结果在 UI 恢复后继续展示。主动指定已有输出项目时，会保留其元数据；正在编辑的项目拒绝作为后台写入目标，避免覆盖未保存修改。

## 本地 HTTP API

前缀 `/dsh-canvas/automation/`。POST：`plan`、`submit`、`cancel`、`resume`、`open`、`review`、`canvas`（调整）。GET：`job?id=...`、`jobs?sessionId=...`、`canvas?sessionId=...`（读取）。成功响应 `{ok:true,value:...}`；错误 `{ok:false,error:...}`。HTTP 字段为 camelCase，对应聊天工具的 snake_case。

`events` / `ack`、`context`、`canvas-result` 为插件 UI 协议，不应由模型伪造完成回执。调用者应使用正式工具或操作路由。

## 验收

自动门禁：`npm run build`、`npm run check`、`npm test`。新增队列、失败隔离、恢复、额度、未知请求、幂等、场景版本、局部像素锁定、文字定位、背景清理和导出恢复回归。

显式 Adobe 实机检查（只操作导出文件的副本）：

```text
node tests/integration/verify-layered-adobe.mjs <task.json> <独立证据目录> ai
node tests/integration/verify-layered-adobe.mjs <task.json> <独立证据目录> psd
```

2026-10-24 Mac 实测：当前 DeepSeek Flash 调用正式工具完成文件夹 2 张普通转换、幂等提交、含 2 段原生文字的 PSD+AI；Photoshop 与 Illustrator 都通过改中文、改价、移动、保存重开；关闭画布后本地抠图完成并自动打开新项目。本轮未发起新生图。复杂奶茶菜单的两段低分文字进入复核，不能等同于全自动精确恢复。Windows 本轮只有静态兼容和模拟传输检查，没有新增 Adobe 实机证据。

2026-10-25 本机后续修复：画布与Agent后台共享自动质量处理，去掉强制核对及字体接受勾选；180项回归通过。原矿球图实测7层（5原生文字、产品含阴影、背景），DS分析及文字差异复查，Image2.5共2次生成；背景接缝修正与补字复用原始素材，未新增生图。PS/AI实际编辑、移动、保存重开通过，两者文字边界最大差2px。当前改动已本机部署，npm公开版仍为1.9.59；Windows无新增Adobe实机验收。

1.9.59 补充：Windows AI 导出使用真正具备5分钟超时的进程执行器，超时/异常退出不能报告成功；174项回归通过。

## 精细拆分与实用拆分（2026-10-26 本机补丁）

新建画布拆层默认“精细拆分（推荐）”；也可选“实用拆分”或“原像素保留”。旧任务按原策略恢复，不升级或重新生成已有成品。

聊天工具传 `split_mode:"detailed"`，HTTP 传 `splitMode:"detailed"`；会映射到 `reconstruction:"complete"` 和 `completionPolicy:"strict"`。`practical` 映射到完整重建加实用验收；`preserve` 优先原像素。新字段优先于同时传入的旧模式字段。未传新字段的旧 API 调用保持原默认值。

`split_mode:"painting"` / `splitMode:"painting"` 为保留原貌的绘画分层：按本图实际景深与物件归属规划完整层，只补绘被上层遮挡的内容。隐藏内容是推测，不能以此允许原图可见造型、纹理和构图变化。纯栅格插画装配后先比较原图 RGB（每通道最大差2，容许装配取整），不通过则立即保留预览并暂停，不为修正可见重绘误差反复购买图片。有原生文字时仍须通过来源图像复核。`sourceFidelity.verified`、`assemblyCheck.verified`、`paintabilityCheck.verified` 必须全部通过；文件能打开或图层能独立移动不能单独证明还原成功。

当前麦穗山河5层重绘示例因明显改变原画面被用户拒绝，已撤回交付结论。不得将它当作保留原貌拆层成功案例。现有原始返回与PSD保留供追溯。

## 原像素绘画分层与未完成草稿（2026-10-27 本机修复）

纯栅格绘画尝试将模型独立层蒙版用于分配原图可见RGB；位于上层背后的区域使用模型补画。模型蒙版未必与原图配准，不能仅凭合成像素一致宣称图层归属正确。独立核验先将透明区域合成在中性底色，避免透明像素隐藏RGB误导检查；源图像素一致与独立图层均通过才为完成。场景补画延续到框架下方；生成背景的隐藏区域使用周边边界做色彩过渡。蒙版错位、混层和修补痕迹仍可能出现。

对已通过纯栅格合成还原、但独立层未通过的绘画任务，可显式调用 `export` 并传入 `format:"psd",draft:true` 导出“未完成草稿”；文件名、任务状态和导出记录标注草稿及问题。草稿导出再次验证合成与原图一致，不增加图像请求，不把任务标为完成，也不替代质量门禁。界面提供“导出未完成的 PSD 草稿”。

导出缓存包含每个实际图层素材的内容哈希；即使两次合成图像相同，只要图层归属变化也会重建文件，避免复用旧的可编辑图层。

## 视频分镜

在当前会话绑定的画布项目中调用 canvas_workbench。先 video_load 取得 board、revision、selectedImages。用 inspect 读取未选中的其他图。用 video_save 和 base_revision 提交完整分镜，然后用新的 revision 调用 video_render。只按项目元素 ID 寻址。发生版本冲突时重新读取并核对差异。用法如下。

```json
{"action":"video_load"}
{"action":"video_save","base_revision":0,"board":{"ratio":"1:1","shots":[{"id":"shot-1","elementId":"替换为画布图片 ID","motion":"push","duration":3,"prompt":"产品开场，缓推"}]}}
{"action":"video_render","base_revision":123}
```

示例中的 0、123 分别替换为最近一次读取、写入的 revision。最多 30 镜，duration 为 0.5 到 15 秒，motion 取 still、push、pull、left、right。prompt 是镜头备注。画幅支持 16:9、9:16、1:1，输出本地无声 MP4。对话保留原有的 DSH 模型和工具配置。

客户端使用 POST /dsh-canvas/video-board，请求体为当前 cwd、project、action，写入附带 board、revision，导出或定位附带 revision。action 可取 load、save、render、reveal。

### 通过 Agent 修改视频连线画布

`video_load` 会一并返回已保存的 `board.graph`。只改镜头时，`video_save` 传完整的 `ratio` 和 `shots` 即可，**省略 graph 会保留所有原有节点和连线**。编辑节点时，请先读取最新分镜，沿用原有 ID，并随同镜头一起提交完整的 `graph.nodes` 和 `graph.edges`。只有用户要求清空连线画布时才传两个空数组。遇到版本冲突请重新读取并核对变化。

示例为全新项目的无图分镜草稿，将文字要求连接到智能分镜。已有项目请沿用读取到的画幅、镜头列表、节点和连线，填入当前的 `base_revision`。

```json
{
  "action": "video_save",
  "base_revision": 0,
  "board": {
    "ratio": "9:16",
    "shots": [],
    "graph": {
      "nodes": [
        {"id":"idea","type":"prompt","x":0,"y":0,"content":"展示从拉坯到上釉的过程"},
        {"id":"plan","type":"storyboard","x":320,"y":0,"count":2,"drafts":["泥坯在转盘上成型，俯拍","侧光下釉面流动，缓慢推近"]}
      ],
      "edges": [{"id":"idea-plan","from":"idea","to":"plan"}]
    }
  }
}
```

- 每个节点需提供 `id`、`type`、`x` 和 `y`。可选字段有 `label`、`content`、`shotId`、`sourceKey`、`count`、`time`、`duration`、`motion`、`ratio`。视频素材沿用项目中已有的 `mediaId`，成片的 `output` 只保留项目导出的文件名。
- `image` 可带一组不重复的 `elementIds`，最多 30 张，`elementId` 指向当前图片。`storyboard.drafts` 可带最多 30 条镜头文案，每条最多 2000 字符。
- 最多 200 个节点、400 条有向连线。通过 `capabilities` 的 `video.graph.targets` 查询各类节点的可接目标。一个图片节点最多有一个上游，一个项目只设一个主分镜和一个主视频输出。单图分支的 output 节点设置 `sourceKey` 为 `branch`，可独立连接参考图，渲染不改主分镜。重复连线、循环连线和失效端点会被拒绝。
- 节点内容仅作为草稿数据。保存不会运行生成模型、向外发送素材、打开文件或自动导出。用户明确要求出片后，用 `video_render` 根据已绑定图片的 `shots` 在本地导出无声 MP4。只有文案的草稿需先配上画布图片。

### 多选视频让 Agent 剪片

在视频画布按顺序勾选 2 至 12 段。通过 `video_load` 获取有序的 `selectedVideos`，按顺序提供每镜一句中文旁白。此时 `selectedVideo` 为 null。选区仅对当前会话、项目和版本有效，十分钟后需重新绑定。切换顺序或素材时先重新核对，避免旧指令剪错片。

```json
{"action":"video_montage","base_revision":123,"node_ids":["close","wide"],"montage":{"title":"釉光入水","transition":"dissolve","transition_seconds":0.42,"style":"cinema","narration":["光滑过蓝色的釉面。","水里映出一只瓶。"],"voice":true,"subtitles":true,"original_audio":"duck"}}
```

转场选项有 dissolve、fade、wipe、cut。短镜头自动限制重叠帧数。原声可用 duck 降低、keep 保留或 mute 静音。voice 开启合成配音，subtitles 用同一文案烧录字幕并导出同名 SRT。关闭两项即可只剪画面和原声。配音按实际长度对齐，长句可使镜头减速，过长则返回需修改的镜号。渲染期间可从分镜服务读取 activity、临时结果节点和有序来源，成功后一次性保存新节点和真实连线。原片仍可用于重剪。

#### 读取画布音色并换声

选中视频后执行 `video_load`。返回的 `selectedSpeech` 包含 `id`、`version`、`voice` 和数值型 `speed`（0.5 至 2）。`speechSource` 依次取画布当前选择 `canvas`、选中剪辑原参数 `montage` 或设置默认值 `default`。若用户指定「刚才试听的声音」，请确认来源为 `canvas`。需要按要求另选时只用 `voiceModels` 返回的模型版本及音色。旧版带配音的剪辑按本机 Tingting 原速读取。

以 `voiceEdit` 为调用模板。已有剪辑仅换声音时不要传 `narration`，普通单段素材则传 `node_id` 并补一条旁白，多段素材使用有序的 `node_ids` 并为每镜补一句。下面示例中的音色名称须以本机实际返回值为准。

```json
{"action":"video_montage","base_revision":124,"node_id":"montage-id","montage":{"voice":true,"subtitles":true,"speech":{"id":"local","version":"local","voice":"Reed (中文（中国大陆）)","speed":0.9}}}
```

API 合成只发送旁白文案和模型、音色、语速、音频格式。用户同意发送及可能计费后方可传顶层 `allow_remote:true`。试听授权只针对单次试听。模型已变更请重新读取，不自动重试收费操作。不要在工具参数、会话或画布写入 API Key 和服务地址。

#### 识别当前视频版本

画布把同组版本叠在一张卡片内。切换卡片上的版本会更新当前会话的选区，无需写入分镜。即使 `revision` 没变，也应在接到修改指令后重新读取 `video_load` 核对选区。返回的 `board.graph` 保留所有版本，连线仍指向真实源节点。保存时请保留未展示的节点与连线。

`video_load.selectedVideos` 每个可识别的镜头、合片、后期或剪辑节点带有 `version`，包含 `name`、`number`、`change`、`latest` 和 `latestNodeId`。单选时也可从 `selectedVideo.version` 读取。例如剪辑 V2 处于选中状态时，`latest` 可以为 false。操作用户选中的 `nodeId`，不要根据同名片名、最新节点或剪辑顺序代替它。V 编号仅在同组有意义，和提交时的项目 `base_revision` 相互独立。

#### 修改已有剪辑

单选剪辑成片时，`video_load.selectedVideo.currentMontage` 返回原始顺序 ids 和编辑参数 spec。再次执行 `video_montage` 时传入这一版的 `node_id`，省略 `node_ids`。只传变更项，narration 按整组替换。系统重新校验原片连线，使用原始素材生成独立版本。删除原片或断开连线后，请手动选回源片。

```json
{"action":"video_montage","base_revision":124,"node_id":"montage-id","montage":{"narration":["光滑过蓝色的釉面。","一只花瓶，两道蓝。"]}}
```

### 选中视频进行 Remotion 后期

先以 `video_load` 核对 `selectedVideo` 的节点 ID、片名和秒数。若用户说选中视频但没有选区，请先确认素材。后期专用的 `videoPost` 提供样式、时间单位和示例。使用已选视频和本次返回的版本直接执行下面的请求，数字和 ID 以实际回执为准。

```json
{"action":"video_post","base_revision":123,"node_id":"film-id","post":{"title":"釉光入水","style":"cinema","overlays":[{"type":"danmaku","text":"这道光，像水一样","lane":0,"start":0,"end":4},{"type":"caption","text":"水静下来，蓝才显出来","start":2,"end":4}]}}
```

`post` 接受 title、subtitle、style（cinema / clean / pop）、mute、trim_start、trim_end 和 overlays。时间为秒，文字起止从裁切后片头算。type 还支持 label，颜色可用 #RRGGBB，弹幕 lane 可选 0 到 4。选中后期节点再改，沿用 currentPost 未改字段并从原片重做。overlays 整组替换，传空数组可清除全部叠加文字。保留原节点、旧版本和原片连线。项目不接受脚本、外部素材 URL 或任意文件路径。

### 通过 Agent 生成并合成多镜视频

`video_load.videoModels` 给出默认模型及各配置的 id、version、分辨率和时长列表，不含地址和密钥。video_prepare、video_model 可以传 model_id、model_version 和 resolution，时长由对应镜头或输出节点的 duration 决定。使用 local 时省略版本和分辨率。选用 API 时需用户明确同意向指定服务发送首帧与提示词并使用额度，确认后才可同时传 allow_generation=true 和 allow_remote=true。配置已变动时需重新读取并确认。出现超时不要盲目重试。


在同一项目依次调用 `canvas_workbench`。需要明确绑定时，用上一步返回的 `project` 填写 `source_project`。把最新 `revision` 作为下一步的 `base_revision`。不并发写同一分镜。读取后若有旧项目或其他操作刚保存了画布，先核对变更再继续。

| 操作 | 需要提供的内容 | 结果 |
| --- | --- | --- |
| `video_load` | 当前项目 | 可用图片、已保存的分镜和节点 |
| `video_prepare` | 创意 `prompt`、带 `ratio` 和 `shots` 的 `board`、按镜顺序的 `motion_prompts`。每镜必须提供参考图 `elementId`、首帧描述 `prompt`、`id`、`duration` 和 `motion`。省略 graph | 为新分镜建图并返回节点 ID，不提交生成 |
| `video_frame` | `node_id` 为返回的 edit 节点，如 `edit-1`，需授权 `allow_generation=true` 和 `max_image_requests=1` | Codex 生图并绑定到图文画布、首帧节点和对应镜头 |
| `video_model` | `node_id` 为具备一张首帧和运动提示词的 output 节点，如 `out-1`，需授权 `allow_generation=true` | 按节点运行 [本机或 API 模型](../docs/LOCAL-VIDEO-MODEL.md)，将原片回填到对应节点 |
| `video_variant` | 已完成模型视频的 `node_id` 和新的运动 `prompt` | 沿用首帧，在下方连好新分支。只保存草稿，把新返回的 `nodeId` 交给 `video_model` 即可单独生成这条分支 |
| `video_join` | `node_ids` 为按播放顺序排列的 2 至 30 个不同 output 节点，如 `["out-1","out-2"]`，须为本项目同画幅 MP4 | 在 outputs 下生成无声成片，新增可播放的视频节点。素材与顺序不变时复用成片 |

镜头文字用于画面描述，运动提示词描述镜头和主体动作。首帧和模型步骤按镜逐次运行，仅在用户明确要求时提交。断点续做先查节点上的 `elementId`、`mediaId`、`output`，保留已有输出。生成期间如版本冲突，按报错内的结果 ID 找回素材，避免重复提交。单独的 `video_render` 只从静态图片生成运镜预览。
