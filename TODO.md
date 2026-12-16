# 待办事项

## 🟢 xAI 模型连接（已完成，关键帧生成中）

状态（2026-12-16 复查）：`opencode auth list` 已出现 `xAI`（stored）；图片模型列表出现
`xai/grok-imagine-image-2.0`（SpaceXSI，active），另有旧版 `xai/grok-imagine-image`；
对话模型有 `xai/grok-4.7`。注意：不要再用 `opencode/grok-imagine-image-2.0`（走 OpenCode API 余额）。

- [x] 复查 `opencode auth list` 与图片模型列表（`xai` provider 已出现）；
- [x] 按 `art/KEYFRAME_PROMPTS.md` 用 `xai/grok-imagine-image-2.0` 生成 6 张关键帧到
      `art/keyframes/`（实际存为 `.jpg`，非提示词里写的 `.png`）；
- [x] 对照 `art/ART_DIRECTION.md` 初版验收：同一主角（黑夹克、乱发、胡茬）与石墨绿 ADV
      （硬边箱、油箱包）六张一致，青灰+琥珀为主色，构图均有前/中/远层次，06 可作视觉锚点。
      待用户确认两点偏差：① 画风偏写实照片而非「雕塑化」；② 03 背景为现代悬索桥非泸定铁索桥；
      ③ 05 骑行未戴头盔、04 右下角有室内摩托入镜。

连接操作说明见 `回到电脑前完成连接.md`（已完成，仅存档）。

## ⏳ 后续（不阻塞）

- [ ] 关键帧定版后，按美术规范替换灰盒资产（建筑/地形/摩托与人物正式模型）
- [ ] 第二章开发：新都桥 → 理塘（在第一章验证通过后）

## ✅ 已完成

- [x] 第一章灰盒原型（成都 → 折多山）：骑行/步行/对话/抉择/结局循环，构建与实测通过
- [x] 美术规范与六条关键帧提示词存档
