import { describe, expect, it } from 'vitest';
import { parseFlowText, layoutGraph, deleteSelection, nodeSize, EXAMPLES } from '@/lib/flowchart/model';
import { createFlowSvg, type Palette } from '@/lib/flowchart/export';

const palette: Palette = { bg: '#fff', fill: '#eef', text: '#123', stroke: '#456', terminal: '#456', terminalText: '#fff', decision: '#eff', edge: '#789' };
describe('流程图结构规则', () => {
  it('支持箭头与逐行步骤，保留真实中文节点', () => {
    const g = parseFlowText('开始 → 收到订单\n审核订单\n结束');
    expect(g.nodes.map(n => n.data.label)).toEqual(['开始', '收到订单', '审核订单', '结束']);
    expect(g.edges.map(e => [e.source, e.target])).toEqual([['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4']]);
  });
  it('如果和否则分支共同进入后续节点，不串行执行两分支', () => {
    const g = parseFlowText('开始\n如果 审核通过，则发布内容，否则修改内容\n结束');
    expect(g.nodes[1]?.data.kind).toBe('decision');
    expect(g.edges.filter(e => e.source === 'n2').map(e => e.label)).toEqual(['是', '否']);
    expect(g.edges.filter(e => e.target === 'n5').map(e => e.source)).toEqual(['n3', 'n4']);
    expect(g.edges.some(e => e.source === 'n3' && e.target === 'n4')).toBe(false);
  });
  it('多行判断支持显式是和否则标签', () => {
    const g = parseFlowText(EXAMPLES[0]?.text ?? '');
    const continuation = g.nodes.find(n => n.data.label === '确认收货');
    expect(g.edges.filter(e => e.target === continuation?.id)).toHaveLength(2);
    expect(g.nodes.filter(n => n.data.kind === 'decision')).toHaveLength(1);
  });
  it('并行分支从同一起点出发，在合并点收敛', () => {
    const g = parseFlowText('开始\n并行：设计 → 评审 | 调研 → 计划\n合并：实施\n结束');
    expect(g.edges.filter(e => e.source === 'n1').map(e => e.target)).toEqual(['n2', 'n4']);
    expect(g.edges.filter(e => e.target === 'n6').map(e => e.source)).toEqual(['n3', 'n5']);
  });
  it('并行块支持逐行分支', () => {
    const g = parseFlowText('开始\n并行\n设计\n调研\n合并：实施');
    expect(g.edges.filter(e => e.source === 'n1')).toHaveLength(2);
    expect(g.edges.filter(e => e.target === 'n4')).toHaveLength(2);
  });
  it('方向优化保持节点文字和连接结构', () => {
    const g = parseFlowText('开始 → 审核 → 结束');
    const horizontal = layoutGraph(g, 'LR'), vertical = layoutGraph(horizontal, 'TB');
    expect(horizontal.nodes[1]?.position.x).toBeGreaterThan(horizontal.nodes[0]?.position.x ?? 0);
    expect(vertical.nodes[1]?.position.y).toBeGreaterThan(vertical.nodes[0]?.position.y ?? 0);
    expect(vertical.nodes.map(n => n.data)).toEqual(g.nodes.map(n => n.data));
    expect(vertical.edges.map(e => [e.source, e.target])).toEqual(g.edges.map(e => [e.source, e.target]));
  });
  it('删除节点同时移除关联连接，删除连线不删除节点', () => {
    const g = parseFlowText('开始 → 审核 → 结束');
    expect(deleteSelection(g, ['n2']).edges).toHaveLength(0);
    const edited = deleteSelection(g, [], ['e1']);
    expect(edited.nodes).toHaveLength(3); expect(edited.edges).toHaveLength(1);
  });
  it('空输入和缺失步骤明确报错', () => {
    expect(() => parseFlowText('  ')).toThrow('请先填写');
    expect(() => parseFlowText('开始 → → 结束')).toThrow('缺少步骤');
    expect(() => parseFlowText('否则：退出')).toThrow('前需要');
  });
});
describe('流程图矢量导出', () => {
  it('导出所有节点并对负坐标、远端节点、长文本留边，不依赖当前视口', () => {
    const g = layoutGraph(parseFlowText('开始 → 中文审批内容 → 结束'), 'LR');
    const first = g.nodes[0], last = g.nodes[2];
    if (!first || !last) throw new Error('missing nodes');
    first.position = { x: -800, y: -300 }; last.position = { x: 2500, y: 1700 };
    const out = createFlowSvg(g, palette);
    for (const n of g.nodes) {
      expect(n.position.x).toBeGreaterThan(out.minX);
      expect(n.position.y).toBeGreaterThan(out.minY);
      expect(n.position.x + nodeSize(n).width).toBeLessThan(out.minX + out.width);
      expect(n.position.y + nodeSize(n).height).toBeLessThan(out.minY + out.height);
    }
    expect(out.svg).toContain('中文审批内容');
    expect(out.svg).not.toContain('<image');
  });
  it('导出文字 XML 转义正确，避免内容破坏 SVG', () => {
    const g = parseFlowText('检查 <库存> & "订单"');
    expect(createFlowSvg(g, palette).svg).toContain('&lt;库存&gt; &amp; &quot;订单&quot;');
  });
});