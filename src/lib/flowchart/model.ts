import dagre from '@dagrejs/dagre';
import type { Edge, Node } from '@xyflow/react';

export type NodeKind = 'start' | 'process' | 'decision' | 'end';
export type FlowNode = Node<{ label: string; kind: NodeKind }, 'flow'>;
export type Direction = 'TB' | 'LR' | 'auto';
export type FlowStyle = 'business' | 'tech' | 'mono' | 'fresh' | 'techinfo';
export type Graph = { nodes: FlowNode[]; edges: Edge[] };
export const STYLE_OPTIONS: { id: FlowStyle; name: string }[] = [
  { id: 'business', name: '商务蓝白' }, { id: 'tech', name: '科技深蓝' },
  { id: 'mono', name: '极简黑白' }, { id: 'fresh', name: '清新浅色' },
];
// GPT 直出模式的信息图风格；结构化模式沿用上方四种。
export const IMAGE_STYLE_OPTIONS: { id: FlowStyle; name: string }[] = [
  { id: 'business', name: '高颜值信息图' }, { id: 'mono', name: '商务流程信息图' },
  { id: 'tech', name: '教育培训信息图' }, { id: 'fresh', name: '清新卡片风' },
  { id: 'techinfo', name: '科技信息图' },
];
export const EXAMPLES = [
  { name: '订单审批', text: '开始 → 收到订单\n如果 库存充足\n是：审核订单 → 安排发货\n否则：通知补货 → 等待到货\n确认收货 → 结束' },
  { name: '项目协作', text: '开始 → 明确需求\n并行：设计方案 → 设计评审 | 技术调研 → 制定计划\n合并：确认方案\n项目实施 → 验收 → 结束' },
  { name: '内容发布', text: '开始\n选题策划\n撰写初稿\n如果 审核通过，则发布内容，否则修改内容\n收集反馈\n结束' },
];

// A shared wrapping rule keeps the editable canvas and vector export identical.
export function wrapLabel(label: string, kind: NodeKind): string[] {
  const limit = kind === 'decision' ? 12 : 16;
  return label.split('\n').flatMap(line => {
    const chars = Array.from(line || ' ');
    const result: string[] = [];
    for (let i = 0; i < chars.length; i += limit) result.push(chars.slice(i, i + limit).join(''));
    return result;
  });
}
export function nodeSize(node: FlowNode) {
  const lines = wrapLabel(node.data.label, node.data.kind).length;
  return { width: node.data.kind === 'decision' ? 220 : 200, height: Math.max(node.data.kind === 'decision' ? 116 : 72, lines * 22 + (node.data.kind === 'decision' ? 64 : 30)) };
}
export function resolvedDirection(direction: Direction, graph: Graph): 'TB' | 'LR' {
  return direction === 'auto' ? (graph.nodes.length <= 5 && !graph.nodes.some(n => n.data.kind === 'decision') ? 'LR' : 'TB') : direction;
}
export function layoutGraph(graph: Graph, direction: Direction): Graph {
  if (!graph.nodes.length) return graph;
  const dir = resolvedDirection(direction, graph);
  const g = new dagre.graphlib.Graph().setDefaultEdgeLabel(() => ({}));
  g.setGraph({ rankdir: dir, nodesep: 65, ranksep: 85, marginx: 45, marginy: 45 });
  graph.nodes.forEach(n => g.setNode(n.id, nodeSize(n)));
  graph.edges.filter(e => graph.nodes.some(n => n.id === e.source) && graph.nodes.some(n => n.id === e.target)).forEach(e => g.setEdge(e.source, e.target));
  dagre.layout(g);
  return {
    nodes: graph.nodes.map(n => {
      const p = g.node(n.id); const size = nodeSize(n);
      return { ...n, ...size, position: { x: p.x - size.width / 2, y: p.y - size.height / 2 } };
    }),
    edges: graph.edges.map(e => ({ ...e, type: 'flowEdge', sourceHandle: dir === 'LR' ? 'right' : 'bottom', targetHandle: dir === 'LR' ? 'left' : 'top' })),
  };
}
export function deleteSelection(graph: Graph, nodeIds: string[], edgeIds: string[] = []): Graph {
  return { nodes: graph.nodes.filter(n => !nodeIds.includes(n.id)), edges: graph.edges.filter(e => !edgeIds.includes(e.id) && !nodeIds.includes(e.source) && !nodeIds.includes(e.target)) };
}

/** Deterministic local grammar: sequences, yes/else branches, and parallel groups. */
export function parseFlowText(text: string): Graph {
  if (!text.trim()) throw new Error('请先填写流程内容。');
  if (text.length > 12000) throw new Error('流程内容过长，请控制在 12,000 字以内。');
  const graph: Graph = { nodes: [], edges: [] };
  let count = 0;
  type Tail = { id: string; label?: string };
  let tails: Tail[] = [];
  let condition: { id: string; yes: Tail[]; no: Tail[]; active: 'yes' | 'no' } | null = null;
  let parallel: { entry: Tail[]; branches: Tail[][] } | null = null;
  const clean = (s: string) => s.trim().replace(/^(?:[-•*]\s+|\d+[.、）)]\s*)/, '').trim();
  const addNode = (label: string, kind?: NodeKind) => {
    const value = clean(label);
    if (!value) throw new Error('存在没有文字的步骤，请补充后再生成。');
    if (Array.from(value).length > 240) throw new Error('单个步骤不能超过 240 字，请拆分成多个步骤。');
    const id = `n${++count}`;
    graph.nodes.push({ id, type: 'flow', position: { x: 0, y: 0 }, data: { label: value, kind: kind ?? (/^(开始|起点|启动)$/.test(value) ? 'start' : /^(结束|终点|完成)$/.test(value) ? 'end' : 'process') } });
    return id;
  };
  const link = (from: Tail[], to: string) => from.forEach(t => graph.edges.push({ id: `e${graph.edges.length + 1}`, source: t.id, target: to, ...(t.label ? { label: t.label } : {}), type: 'flowEdge' }));
  const chain = (value: string, from: Tail[]): Tail[] => {
    let result = from;
    const parts = value.split(/\s*(?:→|➜|➡|->|=>|⇒)\s*/).map(clean);
    if (parts.some(p => !p)) throw new Error('箭头之间缺少步骤文字。');
    for (const part of parts) { const id = addNode(part); link(result, id); result = [{ id }]; }
    return result;
  };
  const closeCondition = () => {
    if (!condition) return;
    tails = [...(condition.yes.length ? condition.yes : [{ id: condition.id, label: '是' }]), ...(condition.no.length ? condition.no : [{ id: condition.id, label: '否' }])];
    condition = null;
  };
  const closeParallel = () => { if (parallel) { tails = parallel.branches.length ? parallel.branches.flat() : parallel.entry; parallel = null; } };
  const lines = text.split(/\r?\n/).map(clean).filter(Boolean);
  for (const line of lines) {
    if (/^如果\s*/.test(line)) {
      closeCondition(); closeParallel();
      const body = line.replace(/^如果\s*[:：]?\s*/, '');
      const match = body.match(/^(.+?)[，,；;]?\s*(?:则|那么|就)\s*[:：]?\s*(.+)$/);
      const question = (match?.[1] ?? body).replace(/[，,：:]$/, '').trim();
      const id = addNode(question, 'decision'); link(tails, id);
      condition = { id, yes: [], no: [], active: 'yes' };
      if (match?.[2]) {
        const branches = match[2].split(/[，,；;]?\s*否则\s*[:：]?\s*/);
        condition.yes = chain(branches[0] ?? '', [{ id, label: '是' }]);
        if (branches[1]) condition.no = chain(branches[1], [{ id, label: '否' }]);
        closeCondition();
      }
      continue;
    }
    if (/^(?:是|满足|通过|否则|否|不满足|不通过)\s*[:：]/.test(line) || /^否则\s*/.test(line)) {
      if (!condition) throw new Error('“是 / 否则”前需要先写“如果 条件”。');
      const isNo = /^(否则|否|不满足|不通过)/.test(line);
      const key = isNo ? 'no' : 'yes';
      const content = line.replace(/^(?:否则|不满足|不通过|满足|通过|是|否)\s*[:：]?\s*/, '');
      condition[key] = chain(content, condition[key].length ? condition[key] : [{ id: condition.id, label: isNo ? '否' : '是' }]);
      condition.active = key;
      continue;
    }
    if (/^并行\s*[:：]?/.test(line)) {
      closeCondition(); closeParallel();
      const content = line.replace(/^并行\s*[:：]?\s*/, '');
      parallel = { entry: tails, branches: [] };
      if (!tails.length) { const id = addNode('开始', 'start'); parallel.entry = [{ id }]; }
      if (content) {
        parallel.branches = content.split(/[|｜；;]/).map(v => chain(v, parallel?.entry ?? []));
        closeParallel();
      }
      continue;
    }
    if (/^(?:合并|汇合|结束并行|并行结束|结束判断|条件结束)\s*[:：]?/.test(line)) {
      closeCondition(); closeParallel();
      const content = line.replace(/^(?:合并|汇合|结束并行|并行结束|结束判断|条件结束)\s*[:：]?\s*/, '');
      if (content) tails = chain(content, tails);
      continue;
    }
    if (parallel) { parallel.branches.push(chain(line, parallel.entry)); continue; }
    // Unlabelled steps after explicit yes/else lines are shared continuation.
    closeCondition();
    tails = chain(line, tails);
  }
  closeCondition(); closeParallel();
  if (!graph.nodes.length) throw new Error('没有找到可生成的步骤。');
  if (graph.nodes.length > 100) throw new Error('第一版支持最多 100 个节点，请分成较小的流程。');
  return graph;
}

export type Point = { x: number; y: number };
export function edgeGeometry(source: Point, target: Point, sourceSide = 'bottom', targetSide = 'top') {
  const offset = (p: Point, side: string): Point => ({ x: p.x + (side === 'right' ? 30 : side === 'left' ? -30 : 0), y: p.y + (side === 'bottom' ? 30 : side === 'top' ? -30 : 0) });
  const a = offset(source, sourceSide), b = offset(target, targetSide);
  const horizontal = sourceSide === 'left' || sourceSide === 'right';
  const mid = horizontal ? (a.x + b.x) / 2 : (a.y + b.y) / 2;
  const points = horizontal ? [source, a, { x: mid, y: a.y }, { x: mid, y: b.y }, b, target] : [source, a, { x: a.x, y: mid }, { x: b.x, y: mid }, b, target];
  return { points, path: points.map((p, i) => `${i ? 'L' : 'M'} ${p.x} ${p.y}`).join(' '), label: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 9 } };
}
export function nodePort(node: FlowNode, side: string): Point {
  const { width, height } = nodeSize(node);
  return { x: node.position.x + (side === 'left' ? 0 : side === 'right' ? width : width / 2), y: node.position.y + (side === 'top' ? 0 : side === 'bottom' ? height : height / 2) };
}