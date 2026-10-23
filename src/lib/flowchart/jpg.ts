export async function prepareJpg(source: string): Promise<Blob> {
  const img = new Image();
  img.src = source;
  try { await img.decode(); } catch { throw new Error('生成图片无法读取，请重新生成。'); }
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth; canvas.height = img.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('浏览器无法导出 JPG，请更换浏览器重试。');
  ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--card').trim();
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('JPG 导出失败，请重试。')), 'image/jpeg', .95));
}