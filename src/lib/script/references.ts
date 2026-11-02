/** Browser-safe helpers for merging extracted reference material into the plain-text references field. */
export const MAX_REFERENCES = 40000;
export const MAX_URLS = 3;
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGES = 5;
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** Append text with a source label. Throws when the merged result would exceed the 40,000-char limit. */
export function appendReference(current: string, source: string, text: string): string {
  const body = text.trim();
  if (!body) throw new Error('提取内容为空，未追加');
  const block = `【来源：${source}｜仍需人工核对】\n${body}`;
  const merged = current.trim() ? `${current.trim()}\n\n${block}` : block;
  if (merged.length > MAX_REFERENCES) throw new Error(`参考资料合计最多${MAX_REFERENCES}字（追加后约${merged.length}字），请删减后再追加`);
  return merged;
}

/** Split pasted text into unique https URLs; reports invalid entries instead of silently dropping them. */
export function parseUrlList(raw: string): { urls: string[]; invalid: string[] } {
  const parts = raw.split(/[\s,，、]+/).map(s => s.trim()).filter(Boolean);
  const urls: string[] = []; const invalid: string[] = [];
  for (const p of parts) {
    try { const u = new URL(p); if (u.protocol !== 'https:') throw new Error(); if (!urls.includes(u.href)) urls.push(u.href); }
    catch { invalid.push(p); }
  }
  return { urls, invalid };
}

export function validateReferenceImage(file: File) {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error(`${file.name}：仅支持 JPG / PNG / WEBP`);
  if (file.size > MAX_IMAGE_BYTES) throw new Error(`${file.name}：单张最多5MB`);
}
