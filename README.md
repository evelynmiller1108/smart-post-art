# Smart Post Art

Build a polished, functional Chinese-language single-page website called "AI自媒体封面生成器". This is an actual web app, NOT a mockup. Desktop-focused responsive design: pale off-white background, electric blue accent, spacious clean SaaS design. Left card configurable form, right preview canvas 3:4. Account drop-down values EXACT: "AI圈PC探姐" with category dropdown options "AI探展","AI资讯","AI产品","AI工具","AI探店","AI探厂"; "AI前沿实验室" with category options "AI资讯","AI产品","AI工具". Account changes must reset category. Fields: cover title required, comma-separated keywords required, style preference (auto-match, strict-template, creative), uploads for person image, official logos (multiple), product photos / exhibition scene images (multiple), KV/background reference photos (multiple); drag/drop, preview, remove, accepted PNG/JPG/JPEG/WEBP; additional requirements textarea; generate button. Output area: empty state, loading/progress, generated image, download PNG, regenerate. No login, no database, no cover library. Use responsive layout and real form state and validation, no fake success images. Implement a secure server-side API integration for third-party OpenAI-compatible service with env variables IMAGE_API_BASE_URL default https://mee3.ai/v1, IMAGE_API_MODEL default gpt-image-2.5-flare and secret IMAGE_API_KEY. Images/generations endpoint POST with prompt, model, size, n=1; support output image URL or b64_json. API errors displayed clearly, never fake output. Request 1024x1536 if provider supports it, otherwise fallback supported vertical size; downloaded 1086x1448 PNG via canvas high-quality resize. IMPORTANT provider's documented generation endpoint does not prove reference-image capability. Do NOT silently pretend uploaded reference images were sent: implement optional image-edits API path behind configurable feature flag/provider settings only if supported, otherwise show clear warning that uploads are collected/previewed but current API text-to-image cannot consume them. Use concise account-specific visual constraints in a modular prompt builder with distinct files for each brand; because original full SKILL.md files are not supplied, explicitly label these starter rules and make replacement with actual Skill files easy, never falsely say originals installed. PC account starter: real-event photo-led style, fixed clean top header and minimal bottom, subject identity preserved, no fabricated hardware/logos. Frontier account starter: white background, technology blue supporting, black bold Chinese title max 2 lines, sticker style emotional portraits with white outline, avoid fake logos. Make functional image-generation backend, securely use secrets via Lovable facilities, and provide build/preview link. If secret not configured, show explicit configuration instructions and do not call live generation. All labels, feedback, button messages in Chinese.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://smart-post-art.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e18fb140-10ca-4696-8892-f57ddaac025f).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
