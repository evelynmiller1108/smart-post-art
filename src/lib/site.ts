export const SITE_NAME = 'AI自媒体智能创作生成器';
export function moduleHead(module: string, description: string) {
  const title = `${module} · ${SITE_NAME}`;
  return { meta: [
    { title }, { name: 'description', content: description },
    { property: 'og:title', content: title }, { property: 'og:description', content: description },
    { property: 'og:site_name', content: SITE_NAME }, { property: 'og:type', content: 'website' },
    { name: 'twitter:card', content: 'summary_large_image' },
  ] };
}