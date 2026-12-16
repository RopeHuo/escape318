# 待办事项

## 🔴 待用户亲自完成：xAI 模型连接（阻塞关键帧出图）

状态（2026-12-16 复查）：`opencode auth list` 仍只有 OpenCode Go / OpenCode，无 xAI。

用户回电脑前自己完成（agent 不能代办：需交互式终端输入 + 密钥不能经手）：

1. 在已打开的浏览器标签（或 https://grok.com/dashboard/api-keys ）复制/新建 API Key 完整值；
2. 在 OpenCode 输入 `/connect` → 选 xAI → 粘贴 Key（不要发到聊天里）；
3. 确认 console.x.ai 账户有 credits；
4. 完成后告诉 agent「接好了」。

agent 收到通知后执行：

- [ ] 复查 `opencode auth list` 与图片模型列表（`xai` provider 是否出现）；
- [ ] 按 `art/KEYFRAME_PROMPTS.md` 用用户指定模型生成 6 张关键帧到 `art/keyframes/`；
- [ ] 对照 `art/ART_DIRECTION.md` 验收（同一主角/同一辆车、青灰+琥珀配色、无恐怖谷）。

详细步骤见 `回到电脑前完成连接.md`。

## ⏳ 后续（不阻塞）

- [ ] 关键帧定版后，按美术规范替换灰盒资产（建筑/地形/摩托与人物正式模型）
- [ ] 第二章开发：新都桥 → 理塘（在第一章验证通过后）

## ✅ 已完成

- [x] 第一章灰盒原型（成都 → 折多山）：骑行/步行/对话/抉择/结局循环，构建与实测通过
- [x] 美术规范与六条关键帧提示词存档
