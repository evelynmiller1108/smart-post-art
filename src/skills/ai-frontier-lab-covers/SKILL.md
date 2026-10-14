---
name: ai-frontier-lab-covers
description: Generate or revise 3:4 Xiaohongshu technology cover images for the “AI前沿实验室” account with the bundled fixed person identity, official account logo, and approved visual references. Use when the user asks for an AI前沿实验室封面、同系列科技封面、小红书封面，or supplies a 栏目、主题、产品Logo、关键词 and wants a new cover that stays on-brand while varying pose, clothing, layout, and product-logo treatment.
---

# AI前沿实验室封面

Create one polished, standalone cover per requested concept. Never combine multiple requested covers into a collage.

## Critical delivery invariant

The current primary failure mode is exposure of the logo-free intermediate image. The user-visible response must contain only the final composited PNG. Keep the image-generation result in memory or in a temporary local file until the account logo has been added and verified.

- When orchestrating tools in code mode, store the image-generation result without forwarding it. Never call `generatedImage(...)`, `image(...)`, or any equivalent output function with the intermediate result.
- After compositing, open `final-cover.png` with the local image-viewing tool and emit only that returned image, for example with `image(finalView.image_url)`.
- Do not emit the intermediate image for progress reporting, inspection, comparison, or error handling. Internal inspection must not create a user-visible image item.
- If the runtime automatically exposes the generation result and provides no way to suppress it, stop before generation and report that the required single-image delivery cannot be guaranteed. Do not knowingly produce a logo-free preview.

## Required resources

- Use `assets/person-reference.png` as the fixed identity reference. Preserve the same person’s recognizable face, age, skin tone, face shape, and main hairstyle; pose, expression, clothing, crop, and placement may change.
- Use `assets/ai-frontier-lab-logo.png` as the fixed “AI前沿实验室官方 Logo” asset, following the mandatory account-logo rules below.
- Study both approved compositions before generating:
  - `assets/reference-cover-gpt-image25.png`
  - `assets/reference-cover-qwen-office.png`
- Read `references/visual-system.md` completely before composing or editing a cover.

## Fixed account logo: mandatory asset compositing

- 左上角账号 Logo 为固定资产。必须使用 Skill 内置的“AI前沿实验室官方 Logo”原图 `assets/ai-frontier-lab-logo.png` 进行贴图/合成，保持原始图形、中文字形、英文、颜色、比例、透明度完全不变。
- 禁止 AI 重新绘制、临摹、改字、重新排版或生成相似 Logo。仅把 Logo 作为生成参考不满足要求；必须将原图作为独立图层合成到封面中，之后不得再经生成式处理。
- Logo 必须出现在最终封面的左上角。若固定 Logo 资产未成功载入或贴图脚本失败，停止交付并明确报错；不得交付缺少账号 Logo 的封面，也不得生成替代 Logo。
- **产品 Logo 与账号 Logo 严格分离。** 用户本期上传的 Logo 只用于正文产品区域，不得替换、影响或重新解释左上角账号 Logo。产品 Logo 的展示变化规则不适用于账号 Logo。

## Collect inputs

Require these per issue:

1. 栏目
2. 主题
3. 官方产品 Logo 图片

Accept these as optional inputs:

- 关键词
- 其他要求
- additional official product images or interface screenshots

If a required input is genuinely missing, ask only for the missing item. If the user already supplied it in the current turn, do not ask again. Never substitute a fabricated logo or search for an unofficial one.

## Generate

1. Inspect every user-supplied product asset and both bundled reference covers.
2. Internally choose a fresh composition by comparing the two references and any recent cover visible in the conversation. Change at least three of these five dimensions: person position, gesture, clothing, product-logo treatment, title structure.
3. Use the image generation/editing tool with the fixed person, both approved references, and all current official product assets as image references. Reserve a blank area with safe margins at the top left; explicitly prohibit generating or copying any account logo from the references. Keep uploaded product logos in the main product area only. Capture the tool result without forwarding any image content to the conversation. Treat it as an internal intermediate asset under the Critical delivery invariant above.
4. Ask for a single 3:4 vertical cover at 1086×1448 px. Use exact user text; do not add new copy. Materialize the completed intermediate result as a local PNG before delivery.
5. Complete all generative revisions first. Then run `python scripts/composite_account_logo.py <generated-cover> <final-cover.png>` from the skill directory. This fast deterministic render merges the bundled original account logo into the image at the fixed top-left position. Do not send the composited result through an image-generation or image-editing model afterward.
6. Open the composited final PNG with the local image-viewing tool and visually verify that the bundled account logo and the cover appear together in the same image. Treat a nonzero script exit, missing output, absent top-left account logo, or inability to open the final PNG as a failed cover. Fix the input or asset problem and rerun the script; do not deliver until the bundled logo is visibly present.
7. Return only the composited final PNG as the image response. Never return the raw image-generation result, never show an intermediate preview, and never show the intermediate and final images as two separate loading items. For multiple requested covers, return each composited final PNG separately; do not create a contact sheet, grid, or collage.

The account-logo merge is part of final rendering, not a second user-visible generation. It should add only local processing time; do not start another model generation merely to add the logo.

## Non-negotiable checks

- Left top: exact bundled account-logo original, added by `scripts/composite_account_logo.py`, visibly present with fixed safe margins; never blank, generated, or replaced by an uploaded product logo.
- Right top: current column label in the approved blue brush-sticker style.
- Main title: the first visual focus; large Chinese dry-brush lettering, primarily black, with one or two key terms in saturated technology blue.
- Person: realistic photography with an obvious white or pale-blue sticker outline.
- Product branding: use only uploaded official assets, unchanged.
- Background: cool white, restrained pale-blue technology motifs, generous whitespace.
- No cyberpunk, purple neon, dark technology background, e-commerce promotion style, corporate-slide style, dense small text, long paragraphs, fake logos, watermarks, or unrelated decoration.

Do not explain the full design process unless the user asks. Generate directly once inputs are complete.
