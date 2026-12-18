# Site memory

<!-- site-memory/1 -->

What this site's agents (the engineer, its repairs, the designer and the maker) decided and learned, so a mistake fixed once stays fixed.
Every build, repair and design run reads it first. It is your file: edit, add or delete any line, and add sections of your own.
One line per entry: `- date · what — why: reason (from where)`.
An owner decision that relays your words reads `- date · intent — owner's words: "…" — examples, not rules: … — why: …`: your words kept verbatim, the intent in one sentence, and what you named only as an example.

## Owner decisions
- 2026-12-18 · 项目已暂停：不要继续推进任何步骤，也不要自动上线，等 Alexander 的指示再继续。 — owner's words: "这个项目先暂停，不要继续推进任何步骤，也不要自动上线，等 Alexander 的指示再继续。" (from dijiang:turn_4fc7693277bc41908bd9)

## Never do
_(none yet)_

## Product decisions
- 2026-12-04 · Maker chose build: 1) Capability surfaces (D01–D04): on /, bind each of the four tool ids the plan froze (convert-local-file, quality-presets, browser-encode, result-and-download — why: All 14 blocking findings sit in the built front end: the four tool surfaces exist visually but are not bound to the plan's tool ids with data-capability, so the platform's real-use script finds no tool in Chromium or WebKit; and the encoder (from run_d163c341-57c-qa)
- 2026-12-04 · 引擎实际体积是 lame.iife.js 约 172 KB 加 worker 约 3 KB；首页不得再写「首次运行下载约 31 MB 引擎代码」。 — why: 2026-12-04 QA：文案与真实抓取量差约 180 倍，属站内事实冲突。 (from run_d163c341-57c-qa)
- 2026-12-04 · 首页首屏渲染实测后的九项修复已写进设计契约（visual_recipe + design_system + route_states + 正文）：560px 以下页眉不换行不溢出；手机端编码成功后投放区与预设区让位、结果卡上移到主按钮下方使 Play 落在首屏；卡片收紧到四工位加结果约 530px 使 1440×900 一屏闭环；原生 file input 视觉隐藏、由玫红实底 Choose file 按钮承担可见性；播放态播放键整枚转 — why: 首屏渲染实测报出这九项，其中手机横向溢出、手机结果在首屏外、原生文件输入外露、Play 不显示 Pause、无错误时刻是阻断项；首页只画一次，修复只能落在契约里由工程实现。 (from run_9c206606-82b)
- 2026-12-04 · 本站设计系统定为「玫红台面·白色仪器」：首屏整块 #AE1450 色田 + 一件白卡仪器（投放区/预设/运行/结果四工位，同一 tool_specs 的四个 spec 分别对应 PRD 四条承诺），签名元素只有一处：结果卡里由真实解码音频画出的波形条（同时是进度条）。字体 Sora（标题）+ Instrument Sans（正文），非近月工作区常用字体。 — why: 竞品的积分/队列（ev_075、ev_033、ev_067）要求首屏给足确定感，而 ev_059 证明本地不上传的网页转换可行但覆盖面窄；色田让品牌色成为整块田而非按钮小色块。 (from run_9c206606-82b)
- 2026-12-03 · 首屏方向定为「一色田、白色仪器」：整屏深玫红 #AE1450 色田 + 右侧白色转换器卡，签名元素是真实解码音频画出的波形条（同时是进度条与结果波形），全站不再重复。 — why: 品牌色必须在首屏成为「田」而非按钮小色块；工具与结果要占 1440×900 一屏主体；竞品的深底+霓虹（调音台皮肤）与纸面清单两个方向被否。 (from run_955c5884-f4a)

## Open issues
- 2026-12-04 · 编码链路要把源音频的全部采样送进 Web Worker：10 秒 WAV 只出 1.73 秒（14975 字节，约一秒的码率量），像是喂数据的循环在第一秒后就停了；结果区的时长必须从实际产物量出来，不能抄源文件时长。 — why: 2026-12-04 QA 实测：10.00 秒 WAV 转出的 MP3 解码只有 1.73 秒，面板却显示 Length 0:10；52 秒 MP4 只出 16 KB。 (from run_d163c341-57c-qa)
- 2026-12-03 · /refund/ 与 /acceptable-use/ 在冻结路由表与页面矩阵里存在，但上游产品方案首版只写 /、/pricing/、/contact/、/privacy/、/terms/。 — why: 首页页脚与条款页已链接这两个法律页；若不随本版上线，站内链接会 404，链接可达性检查会拦上线。需站长确认随本版上线。 (from run_2cc3746c-9a7)
- 2026-12-03 · 定价页冻结文案把 320 kbps 写进 Free 档，与 copy-freeze 及首页（免费 128/192/256 kbps，320 与 VBR 属付费档）冲突。 — why: 文案冻结阶段把 320 kbps 误列进 Free 档；设计按 copy-freeze 执行。若不改，站内会给出两套额度，事实一致性检查会判失败。需站长或文案阶段裁决后改一句。 (from run_2cc3746c-9a7)

## Lessons
- 2026-12-04 · 每个工具能力面都要在首页元素上写出 data-capability="<tool id>"（convert-local-file、quality-presets、browser-encode、result-and-download），仅写 data-tool 不算数；平台真实使用脚本按 data-capability 找工具并操作它。 — why: 2026-12-04 QA：首页四个工具控件都在，但没有任何 data-capability 属性，Chromium 与 WebKit 的真实使用步骤全部报「no tool surface」，八个 real-use-run 任务无法运行或复现。 (from run_d163c341-57c-qa)
- 2026-12-04 · 冻结文案的每一段都要在 composition_ast 里有一个对应节点（含 data-copy="opening"、data-copy="faq" 这类无 id 段落也要由 hero / faq 节点承接）；首页的「The converter」段落曾只存在于草稿而树上无节点，会被工程丢掉，已补为工具卡下方的 prose 节点。 — why: 自家复核发现草稿里排出来的一段文案在契约树上没有归属，build 按契约建站时会漏掉它。 (from run_9c206606-82b)
- 2026-12-04 · render_draft 的 html 参数必须是恰好一个 ```html 围栏包住的完整文档（<!doctype html> 到 </html>），围栏外不留任何文字、结尾不留多余标记，否则返回 design_comp_missing 且不消耗渲染额度；重发已存在的草稿时 edits 至少要有一个真实 SEARCH/REPLACE 块。 — why: 本站第一、二轮都因 html 格式被 design_comp_missing 拒绝，两轮没画成首页，第三轮才画出来。 (from run_9c206606-82b)
- 2026-12-03 · render_draft / self_check_draft 在已有草稿后不接受空的 edits 串，会报「html is required」；每次重发都要带至少一个真实 SEARCH/REPLACE 块（可做成真实小改进），或用 fresh:true 配完整 html。 — why: 第三轮用空 edits 重发首页草稿被直接拒绝，草稿未丢但浪费一轮；改带真实小改动的块后正常进入渲染流程。 (from run_955c5884-f4a)
- 2026-12-03 · 设计契约写法三条硬规矩：screen brief（home/mobile/inner）放 JSON 顶层且 inner_screen_prompts 为每条非首页路由各给 desktop+mobile；controls 规格同时写英文小标题与顶层 components 的英文键名；asset_plan 每个图位写完整兜底链（同一路径同绑定）。 — why: 前一轮只写中文键名或只放 variant_defaults，检查器连续三轮判「文档未说明主按钮/次按钮/投放区/输入框/下拉/滑杆」；screen brief 放错层级导致 JSON 解析失败。 (from run_955c5884-f4a)
- 2026-12-03 · 设计契约里必须写清控件规格时，检查器同时读两处：顶层 `components` 用英文键名（primary-button / secondary-button / not-ready-button / upload-area / text-input / select / slider），正文里再写一节同名英文小标题（primary button、secondary button、not-ready button、upload area — why: 只写中文键名或只写在 design_system.variant_defaults 里，检查器都判为「文档未说明主按钮/次按钮/投放区/输入框/下拉/滑杆」，连续三轮被同一条 finding 拦下；两处同写后 passes: true。 (from run_2cc3746c-9a7)
