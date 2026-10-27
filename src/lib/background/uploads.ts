import { imageSize } from "image-size";

// Shared transport limits, not proprietary visual rules.
export const UPLOAD_LIMITS = { kvs: 5, logos: 4, assets: 4 } as const;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_TOTAL_IMAGE_BYTES = 20 * 1024 * 1024;
export const MAX_REQUEST_BYTES = 28 * 1024 * 1024;
export const MAX_IMAGE_SIDE = 8192;
export const MAX_IMAGE_PIXELS = 32 * 1024 * 1024;
export const ACCEPT_IMAGES = ["image/png", "image/jpeg", "image/webp"];
export type UploadKey = keyof typeof UPLOAD_LIMITS;
export const UPLOAD_LABELS = { kvs: "官方主KV图", logos: "官方Logo", assets: "产品 / 现场 / 人物图" } as const;

export function validateCount(key: UploadKey, count: number, required = false) {
  if (required && count < 1) throw new Error("请上传至少1张官方主KV图（必填）");
  if (count > UPLOAD_LIMITS[key]) throw new Error(`${UPLOAD_LABELS[key]}最多${UPLOAD_LIMITS[key]}张，请删除多余图片后重试`);
}

export function validateImage(bytes: Uint8Array, mime: string) {
  if (!ACCEPT_IMAGES.includes(mime)) throw new Error("仅支持 PNG/JPEG/WebP 图片");
  if (!bytes.length || bytes.length > MAX_IMAGE_BYTES) throw new Error("单张图片不能为空且不得超过8MB，请压缩后重试");
  let size;
  try { size = imageSize(bytes); } catch { throw new Error("图片损坏或格式无效，请重新导出 PNG/JPEG/WebP"); }
  const expected = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" }[mime];
  if (size.type !== expected) throw new Error("图片实际格式与声明不一致，仅支持 PNG/JPEG/WebP");
  if (!size.width || !size.height || size.width > MAX_IMAGE_SIDE || size.height > MAX_IMAGE_SIDE || size.width * size.height > MAX_IMAGE_PIXELS)
    throw new Error("图片尺寸过大：每边最多8192像素，且总像素不得超过3200万，请缩小后重试");
  return size;
}

export function validateTotalBytes(total: number) {
  if (total > MAX_TOTAL_IMAGE_BYTES) throw new Error("所有参考图片合计不得超过20MB，请压缩图片或减少数量后重试");
}