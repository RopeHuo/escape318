# 关键帧生成提示词（待重跑）

状态：已完成。2026-12-16 前两次失败均为 `opencode/...` 走 OpenCode API 余额为空所致；
接通用户自己的 xAI 账户（`auth list` 有 xAI/stored）后，改用 `xai/grok-imagine-image-2.0`
生成六张全部成功，实际文件为 `.jpg`（`01-dawn-departure-chengdu.jpg` 等），非下文写的 `.png`。
验收见 `TODO.md`；待用户确认画风偏差（偏写实而非雕塑化）。

统一风格（每张prompt前缀）：

> Cinematic film still from a high-end stylized-realistic 3D narrative game, sculptural
> character design (not photorealistic, no uncanny digital humans), soft film grain,
> 16:9 composition, muted teal-grey palette with one warm amber accent. Consistent hero:
> Zhou Ye, a tired 31-year-old Chinese man, short black hair, light stubble, dark circles
> under eyes, black textile motorcycle jacket; matte graphite-green adventure motorcycle
> with hard panniers and a worn tank bag.

## 01 清晨出发 · 成都老小区

- 路径：`keyframes/01-dawn-departure-chengdu.png`
- 场景：blue-hour dawn departure in an old Chengdu residential alley, wet concrete
  reflecting a single amber street lamp. Zhou Ye is strapping a dry bag on the rear rack,
  helmet resting on the tank, apartment windows mostly dark except one lit window behind
  him. Quiet, melancholic, pre-departure tension. Wide shot, motorcycle in right third.

## 02 雅安茶馆

- 路径：`keyframes/02-yaan-teahouse.png`
- 场景：interior of an old Ya'an teahouse on a rainy morning, steam rising from porcelain
  gaiwan tea cups on a scarred wooden table. Zhou Ye sits across from a weathered
  70-year-old teahouse keeper in a grey Mao-style jacket; rain streaks the window behind
  them, shelves of tea jars in soft focus. Intimate over-the-shoulder framing, faces
  expressive but sculptural.

## 03 泸定大渡河修车

- 路径：`keyframes/03-luding-repair.png`
- 场景：roadside by the Dadu River near Luding, iron suspension bridge cables in
  background, ochre cliffs and turquoise river below. Zhou Ye kneels helping a female
  rider in her 40s (red scarf, weathered ADV bike) repair a broken chain; tools and an
  oil stain on the asphalt, late afternoon hard light. Documentary travel-film feel,
  medium wide shot.

## 04 康定夜宿

- 路径：`keyframes/04-kangding-night.png`
- 场景：night interior of a small Kangding guesthouse room, single warm lamp. Zhou Ye
  sits on the edge of a narrow bed, one hand pressing his forehead, altitude headache,
  phone glowing on the blanket beside him with blurred unread messages. A Tibetan
  innkeeper woman in her 50s sets a kettle on a small table nearby, concerned expression.
  Cinematic chiaroscuro, shallow depth of field.

## 05 折多山爬升

- 路径：`keyframes/05-zhedduo-climb.png`
- 场景：the climb to Zhedduo Pass, hairpin switchbacks vanishing into low cloud,
  temperature dropping, patches of ice on the asphalt edge, colorful prayer flags strung
  across a bend. Zhou Ye stopped on his motorcycle, braking, as a small herd of yaks
  crosses the road ahead. Cold blue-grey mountain light, sense of altitude and danger,
  wide dramatic shot.

## 06 垭口日落

- 路径：`keyframes/06-pass-summit-sunset.png`
- 场景：summit of Zhedduo Pass at sunset, a sea of clouds below the moraine ridge,
  prayer flags in the foreground whipping in wind, distant snow peak (Gongga) catching
  last rose-gold light. Zhou Ye stands beside his parked motorcycle holding his phone,
  looking out over the clouds, helmet under one arm. Golden-hour silhouette, epic and
  quiet, final keyframe of the vertical slice.
