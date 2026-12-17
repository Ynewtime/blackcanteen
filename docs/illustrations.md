# 插画与标识

首页横幅和食物图集分别由内置图像生成工具生成，再用 Sharp 裁切留白、缩放并压缩为 WebP。本页保留下发的原始提示词。插图只表示食品类别和环节，不是企业、门店、产品或事件现场的照片。

| 资源 | 用途 | 格式 |
| --- | --- | --- |
| [trace.webp](../public/trace.webp) | 首页的工厂、蔬菜、货车和门店 | 1440 × 553 WebP |
| [food.webp](../public/food.webp) | 食物图集，裁切坐标见 [ui.tsx](../src/ui.tsx) 中的 `artCrops` | 960 × 960 WebP |
| [mark.svg](../public/mark.svg) | 原创碗筷标识，手写矢量路径 | SVG |

## 首页横幅

```text
Use case: illustration-story
Asset type: An original premium editorial illustration to accompany a Chinese food supply traceability search site. Only the artwork, no website UI.
Create a very wide, low panoramic composition, aspect about 2.6:1. Entirely isolated on perfectly plain solid white, extending to clean white margins on every side. Make the drawing fill the width. An engaging ink illustration for the business pages of a modern independent print magazine, combining precise architectural pen sketching, vintage technical woodcut hatching and screen printed halftone. A miniature FOOD SUPPLY CHAIN in a single connected landscape. Three focal points across the horizontal strip. At the left, a medium-size food processing factory with sawtooth roofs and two striped chimneys and small grain silos. At the center, the largest element: a big circular magnifying glass, with richly detailed black rim and warm bright vermilion orange diagonal handle that points down to the right. The lens is held above a wooden crate filled with fresh produce such as cabbage, carrot and tomatoes. The lens enlarges the hand-engraved produce. At the far right a refrigerated box truck, seen in three-quarter perspective facing left, vent above the cab, parked at a little grocery store with striped awning. A thin, winding vermilion orange dashed route with small round location points snakes through this scene linking the factory and the delivery truck. Natural integration with trees and subtle ground shadows. Some open sky area, at most two tiny hand-drawn clouds. Playful and meticulous but mature; clear and readable silhouettes at small scale. The very limited ink palette must be JUST rich charcoal black, paper white and bright tomato orange-red #f04a22. Use black etching-style linework on white for most shapes and small solid orange-red areas for the handle, awning, a few vegetables, details, path; leave plenty of paper white in forms. Flat crisp print. No words, no characters, no logos, no letters or numbers, no labels, no banners, no frames, no people or hands, no tinted background, no pale beige paper, no gradients. Whole drawing fully in frame with white breathing space at all edges.
```

## 食物图集

```text
Use case: illustration-story
A carefully composed SQUARE 4 by 4 contact sheet of exactly SIXTEEN very small individual illustrated FOOD SPOT ICONS for the supplier directory of a food traceability website. Design as a professional system of Chinese food editorial illustrations. Absolutely pure white #ffffff background with NO dividers, NO boxes, NO lines between the cells. Exactly 4 evenly spaced equal-width columns and 4 evenly spaced equal-height rows. Center each individual object inside its own imaginary square cell and leave generous pure white padding around each icon. 16 separate compact illustrations, equal weight, fit each inside the central 72 percent width and height of its cell, same size throughout. Wide whitespace between cells. Each subject drawn as a single cohesive miniature object, no backgrounds, no shadow ground, no words. STYLE: Playful but sophisticated printed-food illustrations combining confident slightly irregular hand-inked black outlines, very few expressive inner hatching details and flat natural warm color fills, subtle vintage stipple texture. Clear and bold at tiny icon size. Keep silhouettes strong and bright. No eyes on food except animals, no anthropomorphic cartoon faces. No gradients, no 3d, no emoji digital style, no text, no numbers, no logo.
Exact subject order from left to right, top to bottom:
Row 1: a friendly pink domestic pig's head in three-quarter view with prominent pink snout and ears; a vivid red marbled beef steak with white fat rim; a pale lime-green leafy Napa cabbage; a whole silver blue fish seen from the side.
Row 2: an illustrated white chicken head with a red comb in profile; a terracotta Chinese pickling jar with a green leaf; a cooked coral-orange curled prawn; two golden rectangular butter crackers overlapping slightly.
Row 3: a black and white cow's head with small tan horns; a fresh green edible pea pod full of peas; a pair of golden bread rolls; a bright red slice of ham on the bone.
Row 4: a glass milk bottle with blue cap; an amber cooking oil bottle with small yellow cap; two small brown eggs one slightly behind the other; a small white sheep head with fluffy wool.
Keep each center precisely aligned to an invisible 4-by-4 grid. White canvas. Use iconography only.
```
## 第二组食物插图

[produce.webp](../public/produce.webp) 由内置图像生成工具制作，使用 Sharp 缩放至 896 × 896 WebP，供调味品、果蔬、茶和冷食等档案使用。

```text
Use case: illustration-story
A carefully composed SQUARE 4 by 4 contact sheet of exactly SIXTEEN very small individual illustrated FOOD SPOT ICONS for the supplier directory of a food traceability website. Design as a professional system of Chinese food editorial illustrations. Absolutely pure white #ffffff background with NO dividers, NO boxes, NO lines between the cells. Exactly 4 evenly spaced equal-width columns and 4 evenly spaced equal-height rows. Center each individual object inside its own imaginary square cell and leave generous pure white padding around each icon. 16 separate compact illustrations, equal weight, fit each inside the central 72 percent width and height of its cell, same size throughout. Wide whitespace between cells. Each subject drawn as a single cohesive miniature object, no backgrounds, no shadow ground, no words. STYLE: Playful but sophisticated printed-food illustrations combining confident slightly irregular hand-inked black outlines, very few expressive inner hatching details and flat natural warm color fills, subtle vintage stipple texture. Clear and bold at tiny icon size. Keep silhouettes strong and bright. No eyes on food except animals, no anthropomorphic cartoon faces. No gradients, no 3d, no emoji digital style, no text, no numbers, no logo.
IMPORTANT: draw a distinct new set of sixteen individual different subjects. Each one completely isolated against white in its own invisible grid space and no borders. Use three-quarter view facing slightly to the left. Exact subject order from left to right, top to bottom:
Row 1: one fresh golden ginger root with knobby fingers, one small slice next to it; a pair of long curved red chili peppers with green stems; one golden-yellow whole mango with its green leaf; dark green ridged cucumber and two cut slices.
Row 2: a small heap of rolled dark green tea leaves with a bright green tea sprig; one red bean ice popsicle with short wooden stick; an unbranded Chinese red chili sauce glass jar red lid, no label; a tiny shallow black bowl of rice noodles.
Row 3: one golden-brown cooked chicken wing; three brown star anise pods with a rolled stick of cinnamon; one steaming small copper red hotpot with two handles; a curled bundle of deep green edible kelp tied in a knot.
Row 4: two snow peas in the pod; one whole broccoli floret; an orange carrot with fresh green tops; the cross section of a fresh purple fig with pink seeds.
Keep each center precisely aligned to an invisible 4-by-4 grid. White canvas. Chinese vintage hand drawn lithograph editorial illustration. Colored ink iconography only.
```
## 第三组食物插图

[fresh.webp](../public/fresh.webp) 使用内置图像生成工具创作，由 Sharp 缩放为 702 × 702 像素的 WebP，用于水果、蔬菜与炒货档案。

```text
Use case: illustration-story
A perfectly aligned SQUARE 3 by 3 contact sheet of precisely NINE beautiful tiny isolated food icons for a Chinese food traceability website. Solid pure white background #ffffff with no printed grid, no dividers, no lines, no square boxes, no colored backdrop, no letters, NO TEXT at all. Exactly THREE equally spaced columns, THREE equally spaced rows. Center one illustrated subject PER CELL in an imaginary 3×3 grid. Each illustration must occupy the central 70% of its cell, with plenty of clean white separation on all sides. Match an editorial food almanac with an elegant, hand drawn antique woodcut print style. Precise slightly irregular black India ink outlines, fine engraving hatching, crisp flat colored areas in natural restrained hues, warm highlights and strong recognizable silhouettes readable at 52px. Detailed artistry but simple compositions and contrast, isolated on white like a set of textbook spot vignettes. No floating decoration, no cast shadows or flat app icon backgrounds. Authentic Chinese market produce. No faces, anthropomorphic subjects, badges or emojis.
Top row, left to right: (1) one vivid whole round ORANGE with one green leaf plus a cut juicy orange wedge in front. (2) three bright ruby pink Chinese bayberries, yangmei, berry clusters with knobbly round texture and short green leaves. (3) Two elongated dark purple/black mulberries with one lovely green serrated leaf.
Middle row: (4) a small tied bunch of long Chinese chives, slender dark green flat blades fading into white roots tied with brown twine. (5) one fresh green bunch of celery stalks with leafy tops. (6) a small tangle of fresh ivory bean sprouts with yellow mung bean heads.
Bottom row: (7) a miniature pile of striped sunflower seeds in the shell with one hulled white seed. (8) a small bunch of fresh spinach with oval green leaves and pink-tipped roots. (9) a whole golden sweetcorn cob with opened green husk.
Use three quarter perspective for all nine, realistic plant identification. No ingredients mixed together, absolutely no duplicates, no clipping, different subjects aligned precisely.
```
