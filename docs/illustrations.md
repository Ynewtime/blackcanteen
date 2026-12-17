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
