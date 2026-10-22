import { edgeGeometry, nodePort, nodeSize, wrapLabel, type Graph, type FlowStyle } from './model';

const escapeXml = (value: string) => value.replace(/[<>&"']/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' }[c] ?? c));
export type Palette = { bg: string; fill: string; text: string; stroke: string; terminal: string; terminalText: string; decision: string; edge: string };
// Read the same CSS tokens as the canvas; never maintain a second color theme.
export function readPalette(style: FlowStyle): Palette {
  const el = document.querySelector(`[data-flow-style="${style}"]`);
  if (!el) throw new Error('画布尚未准备好，请稍后重试。');
  const css = getComputedStyle(el);
  const read = (name: string) => css.getPropertyValue(`--flow-${name}`).trim();
  return { bg: read('bg'), fill: read('fill'), text: read('text'), stroke: read('stroke'), terminal: read('terminal'), terminalText: read('terminal-text'), decision: read('decision'), edge: read('edge') };
}
export function createFlowSvg(graph: Graph, palette: Palette) {
  if (!graph.nodes.length) throw new Error('请先生成流程图再下载。');
  const xs: number[] = [], ys: number[] = [];
  const paths = graph.edges.flatMap(e => {
    const source = graph.nodes.find(n => n.id === e.source), target = graph.nodes.find(n => n.id === e.target);
    if (!source || !target) return [];
    const geometry = edgeGeometry(nodePort(source, e.sourceHandle ?? 'bottom'), nodePort(target, e.targetHandle ?? 'top'), e.sourceHandle ?? 'bottom', e.targetHandle ?? 'top');
    geometry.points.forEach(p => { xs.push(p.x); ys.push(p.y); });
    const label = String(e.label ?? '');
    xs.push(geometry.label.x - label.length * 8, geometry.label.x + label.length * 8);
    ys.push(geometry.label.y - 20, geometry.label.y + 20);
    return [{ ...geometry, labelText: label }];
  });
  graph.nodes.forEach(n => { const s = nodeSize(n); xs.push(n.position.x, n.position.x + s.width); ys.push(n.position.y, n.position.y + s.height); });
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const margin = Math.max(48, Math.min(100, Math.max(maxX - minX, maxY - minY) * .04));
  const width = Math.ceil(maxX - minX + margin * 2), height = Math.ceil(maxY - minY + margin * 2);
  const edges = paths.map(p => `<path d="${p.path}" fill="none" stroke="${palette.edge}" stroke-width="2" stroke-linejoin="round" marker-end="url(#arrow)"/>${p.labelText ? `<text x="${p.label.x}" y="${p.label.y}" text-anchor="middle" fill="${palette.text}" font-size="13" stroke="${palette.bg}" stroke-width="5" paint-order="stroke">${escapeXml(p.labelText)}</text>` : ''}`).join('');
  const nodes = graph.nodes.map(n => {
    const { width: w, height: h } = nodeSize(n); const { x, y } = n.position;
    const terminal = n.data.kind === 'start' || n.data.kind === 'end', decision = n.data.kind === 'decision';
    const fill = terminal ? palette.terminal : decision ? palette.decision : palette.fill;
    const shape = decision ? `<polygon points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}"/>` : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${terminal ? h / 2 : 6}"/>`;
    const lines = wrapLabel(n.data.label, n.data.kind);
    return `<g fill="${fill}" stroke="${palette.stroke}" stroke-width="2">${shape}</g><text fill="${terminal ? palette.terminalText : palette.text}" text-anchor="middle" font-size="14" font-weight="500">${lines.map((line, i) => `<tspan x="${x + w / 2}" y="${y + h / 2 - (lines.length - 1) * 11 + 5 + i * 22}">${escapeXml(line)}</tspan>`).join('')}</text>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="${minX - margin} ${minY - margin} ${width} ${height}"><defs><marker id="arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 z" fill="${palette.edge}"/></marker></defs><rect x="${minX - margin}" y="${minY - margin}" width="${width}" height="${height}" fill="${palette.bg}"/><g font-family="Noto Sans SC, PingFang SC, Microsoft YaHei, sans-serif">${edges}${nodes}</g></svg>`;
  return { svg, width, height, minX: minX - margin, minY: minY - margin };
}
export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function preparePng(graph: Graph, palette: Palette): Promise<Blob> {
  await document.fonts.ready;
  const { svg, width, height } = createFlowSvg(graph, palette);
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }));
  try {
    const img = new Image(); img.src = url; await img.decode();
    const canvas = document.createElement('canvas');
    const scale = Math.min(3, 12000 / Math.max(width, height), Math.sqrt(32000000 / (width * height)));
    canvas.width = Math.ceil(width * scale); canvas.height = Math.ceil(height * scale);
    const context = canvas.getContext('2d');
    if (!context) throw new Error('浏览器无法导出 PNG，请尝试 SVG 下载。');
    context.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('PNG 导出失败，请重试。')), 'image/png'));
  } finally { URL.revokeObjectURL(url); }
}
export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (e) { if ((e as DOMException).name === 'AbortError') return; }
  }
  downloadBlob(blob, filename);
}