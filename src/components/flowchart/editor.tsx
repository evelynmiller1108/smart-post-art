import { useCallback, useEffect, useRef, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, Handle, Position, BaseEdge, EdgeLabelRenderer, addEdge, applyNodeChanges, applyEdgeChanges, useReactFlow, type NodeProps, type EdgeProps, type Connection } from '@xyflow/react';
import { ArrowRight, Workflow, WandSparkles, Pencil, Plus, Trash2, ZoomIn, ZoomOut, Scan, Maximize, Minimize, Download, FileCode2, X, Check, RotateCcw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ModuleNav } from '@/components/module-nav';
import { EXAMPLES, STYLE_OPTIONS, parseFlowText, layoutGraph, deleteSelection, nodeSize, wrapLabel, edgeGeometry, type FlowNode, type Graph, type Direction, type FlowStyle, type NodeKind } from '@/lib/flowchart/model';
import { createFlowSvg, readPalette, preparePng, deliverFile } from '@/lib/flowchart/export';
import { ImageFlowGenerator } from './image-generator';

function FlowNodeView({ data, selected }: NodeProps<FlowNode>) {
  const terminal = data.kind === 'start' || data.kind === 'end';
  return <div className={`flow-node ${terminal ? 'flow-terminal' : ''} ${data.kind === 'decision' ? 'flow-decision' : ''} ${selected ? 'flow-selected' : ''}`}>
    <Handle type="target" position={Position.Top} id="top" />
    <Handle type="target" position={Position.Left} id="left" />
    <div className="flow-node-label">{wrapLabel(data.label, data.kind).map((line, i) => <span key={i}>{line}</span>)}</div>
    <Handle type="source" position={Position.Bottom} id="bottom" />
    <Handle type="source" position={Position.Right} id="right" />
  </div>;
}
function FlowEdgeView(props: EdgeProps) {
  const geometry = edgeGeometry({ x: props.sourceX, y: props.sourceY }, { x: props.targetX, y: props.targetY }, props.sourceHandleId ?? 'bottom', props.targetHandleId ?? 'top');
  return <><BaseEdge id={props.id} path={geometry.path} markerEnd="url(#flow-arrow)" style={{ stroke: props.selected ? 'var(--flow-stroke)' : 'var(--flow-edge)', strokeWidth: props.selected ? 3 : 2 }} />
    {props.label && <EdgeLabelRenderer><div className="flow-edge-label" style={{ transform: `translate(-50%, -100%) translate(${geometry.label.x}px,${geometry.label.y}px)` }}>{props.label}</div></EdgeLabelRenderer>}</>;
}
const nodeTypes = { flow: FlowNodeView };
const edgeTypes = { flowEdge: FlowEdgeView };
const KIND_OPTIONS: { id: NodeKind; name: string }[] = [{ id: 'process', name: '步骤' }, { id: 'decision', name: '判断' }, { id: 'start', name: '开始' }, { id: 'end', name: '结束' }];
const field = 'w-full rounded-md border border-input bg-card px-3 py-2.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15';

export default function FlowchartEditor() { return <ReactFlowProvider><Editor /></ReactFlowProvider>; }
function Editor() {
  const [engine, setEngine] = useState<'image' | 'structured'>('image');
  const [input, setInput] = useState(EXAMPLES[0]?.text ?? '');
  const [graph, setGraph] = useState<Graph>({ nodes: [], edges: [] });
  const [mode, setMode] = useState<'quick' | 'pro'>('quick');
  const [direction, setDirection] = useState<Direction>('TB');
  const [style, setStyle] = useState<FlowStyle>('business');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('等待生成');
  const [confirmGenerate, setConfirmGenerate] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [png, setPng] = useState<Blob | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const flow = useReactFlow<FlowNode>();
  const selectedNode = graph.nodes.find(n => n.selected);
  const selectedEdge = graph.edges.find(e => e.selected);
  const hasSelection = graph.nodes.some(n => n.selected) || graph.edges.some(e => e.selected);

  useEffect(() => { setPng(null); }, [graph, style]);
  useEffect(() => {
    const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, []);
  const fit = useCallback(() => { requestAnimationFrame(() => { void flow.fitView({ padding: .22, duration: 250 }); }); }, [flow]);
  useEffect(() => { const timer = setTimeout(fit, 120); return () => clearTimeout(timer); }, [graph.nodes.length, mode, fullscreen, fit]);
  function generate() {
    setConfirmGenerate(false); setError('');
    try { const next = layoutGraph(parseFlowText(input), direction); setGraph(next); setStatus('本地解析完成'); setTimeout(fit, 120); }
    catch (e) { setError((e as Error).message); }
  }
  function requestGenerate() {
    if (!input.trim()) { setError('请先填写流程内容。'); return; }
    if (graph.nodes.length) setConfirmGenerate(true); else generate();
  }
  function optimize(nextDirection = direction) {
    setGraph(g => layoutGraph(g, nextDirection)); setStatus('布局已优化'); setTimeout(fit, 120);
  }
  function connect(connection: Connection) {
    if (!connection.source || !connection.target || connection.source === connection.target) return;
    setGraph(g => ({ ...g, edges: addEdge({ ...connection, id: `e-${crypto.randomUUID()}`, type: 'flowEdge' }, g.edges) })); setStatus('连接已添加');
  }
  function addNode() {
    const center = canvasRef.current?.getBoundingClientRect();
    const position = center ? flow.screenToFlowPosition({ x: center.left + center.width / 2, y: center.top + center.height / 2 }) : { x: 100, y: 100 };
    const node: FlowNode = { id: `n-${crypto.randomUUID()}`, type: 'flow', position, selected: true, data: { label: '新步骤', kind: 'process' } };
    setGraph(g => ({ ...g, nodes: [...g.nodes.map(n => ({ ...n, selected: false })), { ...node, ...nodeSize(node) }], edges: g.edges.map(e => ({ ...e, selected: false })) }));
    setStatus('节点已添加');
  }
  function removeSelected() { setGraph(g => deleteSelection(g, g.nodes.filter(n => n.selected).map(n => n.id), g.edges.filter(e => e.selected).map(e => e.id))); setStatus('已删除选中内容'); }
  function updateNode(label: string, kind: NodeKind) {
    if (!selectedNode) return;
    setGraph(g => ({ ...g, nodes: g.nodes.map(n => { if (n.id !== selectedNode.id) return n; const next = { ...n, data: { label, kind } }; return { ...next, ...nodeSize(next) }; }) }));
    setStatus('编辑已保留');
  }
  async function exportPng() {
    setError(''); setExporting(true);
    try { setPng(await preparePng(graph, readPalette(style))); setStatus('PNG 已准备好'); }
    catch (e) { setError((e as Error).message); }
    finally { setExporting(false); }
  }
  function exportSvg() {
    setError('');
    try { const { svg } = createFlowSvg(graph, readPalette(style)); void deliverFile(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), '智能流程图.svg'); }
    catch (e) { setError((e as Error).message); }
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (canvasRef.current?.requestFullscreen) await canvasRef.current.requestFullscreen();
      else setFullscreen(v => !v);
    } catch { setFullscreen(v => !v); }
  }

  return <div className="flow-page min-h-screen bg-card text-foreground">
    <header className="border-b border-border bg-card">
      <div className="mx-auto flex max-w-[1560px] flex-wrap items-center justify-between gap-4 px-5 py-4 lg:px-8">
        <div className="flex items-center gap-3"><div className="flex size-10 items-center justify-center rounded-md bg-primary text-primary-foreground"><Workflow size={22} /></div><div><p className="text-base font-black">Smart Post Art</p><p className="text-xs text-muted-foreground">智能创作工作台</p></div></div>
        <ModuleNav active="flow" />
      </div>
    </header>
    <main className="mx-auto max-w-[1560px] px-5 py-7 lg:px-8">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div><div className="mb-2 flex items-center gap-2 text-xs font-semibold text-primary"><Workflow size={14} /><span>流程设计</span><span className="text-muted-foreground">/</span><span>标准流程图</span></div><h1 className="text-3xl font-black">AI 智能流程图</h1></div>
        <div className="flex flex-wrap gap-1 rounded-md border border-border bg-muted/50 p-1" aria-label="流程图模式">
          <Button variant={engine === 'image' ? 'default' : 'ghost'} aria-pressed={engine === 'image'} onClick={() => setEngine('image')}><WandSparkles />GPT直出流程图</Button>
          <Button variant={engine === 'structured' ? 'default' : 'ghost'} aria-pressed={engine === 'structured'} onClick={() => { setEngine('structured'); setTimeout(fit, 120); }}><Workflow />结构化流程图</Button>
        </div>
      </div>
      <div hidden={engine !== 'image'}><ImageFlowGenerator /></div>
      <div hidden={engine !== 'structured'}>
        <div className="mb-5 flex justify-end gap-1" aria-label="编辑模式">
          <Button variant={mode === 'quick' ? 'default' : 'ghost'} onClick={() => setMode('quick')}><WandSparkles />极速生成</Button>
          <Button variant={mode === 'pro' ? 'default' : 'ghost'} onClick={() => setMode('pro')}><Pencil />专业编辑</Button>
        </div>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)] xl:grid-cols-[350px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-6 border-t border-border pt-5">
          {mode === 'quick' ? <>
            <div><div className="mb-3 flex items-center justify-between"><label htmlFor="flow-input" className="text-sm font-bold">流程内容</label><span className="text-[11px] font-medium text-muted-foreground">本地文本解析 · 无需密钥</span></div>
              <textarea id="flow-input" aria-label="流程内容" className={`${field} min-h-[260px] resize-y leading-7`} value={input} maxLength={12000} onChange={e => { setInput(e.target.value); setError(''); }} placeholder="开始 → 提交申请 → 审核 → 结束" />
              <div className="mt-3 flex flex-wrap gap-2">{EXAMPLES.map(example => <Button key={example.name} size="sm" variant="outline" onClick={() => { setInput(example.text); setError(''); }}>{example.name}</Button>)}</div>
            </div>
          </> : <div className="space-y-4">
            <div className="flex items-center justify-between"><h2 className="text-sm font-bold">节点与连线</h2><Button size="sm" variant="outline" onClick={addNode}><Plus />添加节点</Button></div>
            {selectedNode ? <>
              <label className="block text-xs font-semibold">节点文字<textarea aria-label="节点文字" className={`${field} mt-2 min-h-28 resize-y`} value={selectedNode.data.label} maxLength={240} onChange={e => updateNode(e.target.value, selectedNode.data.kind)} /></label>
              <label className="block text-xs font-semibold">节点类型<select aria-label="节点类型" className={`${field} mt-2`} value={selectedNode.data.kind} onChange={e => updateNode(selectedNode.data.label, e.target.value as NodeKind)}>{KIND_OPTIONS.map(o => <option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
            </> : selectedEdge ? <label className="block text-xs font-semibold">连线文字<input aria-label="连线文字" className={`${field} mt-2`} value={String(selectedEdge.label ?? '')} maxLength={30} onChange={e => setGraph(g => ({ ...g, edges: g.edges.map(edge => edge.id === selectedEdge.id ? { ...edge, label: e.target.value } : edge) }))} /></label> : <div className="flex min-h-28 items-center justify-center border border-dashed border-border text-sm text-muted-foreground">{graph.nodes.length ? '未选中节点或连线' : '暂无节点'}</div>}
            <Button className="w-full" variant="outline" disabled={!hasSelection} onClick={removeSelected}><Trash2 />删除选中内容</Button>
          </div>}
          <div className="space-y-4 border-t border-border pt-5">
            <label className="block text-sm font-bold">图表类型<select aria-label="图表类型" className={`${field} mt-2`} value="flow" onChange={() => {}}><option value="flow">标准流程图</option></select></label>
            <div><p className="mb-2 text-sm font-bold">布局方向</p><div className="grid grid-cols-3 gap-1">{([['TB', '纵向'], ['LR', '横向'], ['auto', '自动']] as const).map(([id, name]) => <Button key={id} variant={direction === id ? 'secondary' : 'outline'} size="sm" onClick={() => { setDirection(id); if (graph.nodes.length) optimize(id); }}>{name}</Button>)}</div></div>
            <div><p className="mb-2 text-sm font-bold">视觉风格</p><div className="grid grid-cols-2 gap-2">{STYLE_OPTIONS.map(o => <Button key={o.id} variant={style === o.id ? 'secondary' : 'outline'} className="justify-start" size="sm" aria-pressed={style === o.id} onClick={() => setStyle(o.id)}><span className={`flow-swatch flow-swatch-${o.id}`} />{o.name}</Button>)}</div></div>
          </div>
          {mode === 'quick' ? <Button className="h-11 w-full" onClick={requestGenerate}><WandSparkles />生成流程图<ArrowRight /></Button> : <Button className="h-11 w-full" disabled={!graph.nodes.length} onClick={() => optimize()}><WandSparkles />自动优化布局</Button>}
          {error && <p role="alert" className="rounded-md border border-destructive/25 bg-destructive/5 p-3 text-sm text-destructive">{error}</p>}
        </aside>
        <section className="min-w-0 overflow-hidden rounded-lg border border-border bg-card">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
            <div><h2 className="text-sm font-bold">流程画布</h2><p className="mt-1 text-[11px] text-muted-foreground">{graph.nodes.length} 个节点 · {graph.edges.length} 条连线</p></div>
            <div className="flex flex-wrap gap-2">
              {mode === 'quick' && <Button size="sm" variant="outline" disabled={!graph.nodes.length} onClick={() => setMode('pro')}><Pencil />进入专业编辑</Button>}
              <Button size="sm" variant="outline" disabled={!graph.nodes.length || exporting} onClick={png ? () => { void deliverFile(png, '智能流程图-高清.png'); } : exportPng}><Download />{exporting ? '准备中…' : png ? '下载 PNG' : '准备高清 PNG'}</Button>
              <Button size="sm" variant="outline" disabled={!graph.nodes.length} onClick={exportSvg}><FileCode2 />下载 SVG</Button>
            </div>
          </div>
          <div ref={canvasRef} data-flow-style={style} className={`flow-canvas flow-theme-${style} relative h-[660px] min-h-[440px] ${fullscreen ? 'flow-fullscreen' : ''}`}>
            <svg className="absolute size-0" aria-hidden><defs><marker id="flow-arrow" markerWidth="10" markerHeight="10" refX="8" refY="5" orient="auto" markerUnits="userSpaceOnUse"><path d="M0,0 L10,5 L0,10 z" fill="var(--flow-edge)" /></marker></defs></svg>
            <ReactFlow<FlowNode>
              nodes={graph.nodes} edges={graph.edges} nodeTypes={nodeTypes} edgeTypes={edgeTypes}
              onNodesChange={changes => setGraph(g => ({ ...g, nodes: applyNodeChanges(changes, g.nodes) }))}
              onEdgesChange={changes => setGraph(g => ({ ...g, edges: applyEdgeChanges(changes, g.edges) }))}
              onConnect={connect} nodesDraggable={mode === 'pro'} nodesConnectable={mode === 'pro'} elementsSelectable={mode === 'pro'}
              onNodeDoubleClick={(_, node) => { setMode('pro'); setGraph(g => ({ ...g, nodes: g.nodes.map(n => ({ ...n, selected: n.id === node.id })) })); }}
              deleteKeyCode={mode === 'pro' ? ['Backspace', 'Delete'] : null} minZoom={.05} maxZoom={3} fitView
              ariaLabelConfig={{ 'node.a11yDescription.default': '可编辑流程节点', 'edge.a11yDescription.default': '流程连线', 'node.a11yDescription.keyboardDisabled': '流程节点' }}
              proOptions={{ hideAttribution: true }}>
              <Background gap={22} size={1} color="var(--flow-grid)" />
            </ReactFlow>
            {!graph.nodes.length && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center"><div className="flow-empty-icon mb-5 flex size-16 items-center justify-center rounded-lg"><Workflow size={32} /></div><h3 className="text-lg font-bold">你的下一张流程图</h3><p className="mt-2 text-sm text-muted-foreground">等待流程内容</p></div>}
            <div className="flow-tools absolute bottom-4 right-4 flex gap-1 rounded-md border p-1 shadow-card">
              <Button title="放大" aria-label="放大" variant="ghost" size="icon" onClick={() => { void flow.zoomIn(); }}><ZoomIn /></Button>
              <Button title="缩小" aria-label="缩小" variant="ghost" size="icon" onClick={() => { void flow.zoomOut(); }}><ZoomOut /></Button>
              <Button title="适应画布" aria-label="适应画布" variant="ghost" size="icon" onClick={fit}><Scan /></Button>
              <Button title={fullscreen ? '退出全屏' : '全屏'} aria-label={fullscreen ? '退出全屏' : '全屏'} variant="ghost" size="icon" onClick={toggleFullscreen}>{fullscreen ? <Minimize /> : <Maximize />}</Button>
            </div>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-xs text-muted-foreground"><span className="flex items-center gap-2"><span className="size-1.5 rounded-full bg-primary" />{status}</span><span>{mode === 'pro' ? '专业编辑' : '极速生成'} · {STYLE_OPTIONS.find(o => o.id === style)?.name}</span></div>
        </section>
      </div>
      </div>
    </main>
    {confirmGenerate && <div className="fixed inset-0 z-50 flex items-center justify-center bg-foreground/30 p-5"><div role="dialog" aria-modal="true" aria-labelledby="regenerate-title" className="w-full max-w-sm rounded-lg border border-border bg-card p-6 shadow-card"><div className="flex items-center justify-between"><h2 id="regenerate-title" className="text-lg font-bold">重新生成流程图？</h2><Button size="icon" variant="ghost" aria-label="关闭" onClick={() => setConfirmGenerate(false)}><X /></Button></div><p className="my-5 text-sm leading-6 text-muted-foreground">重新生成将替换当前节点、连线和编辑成果；切换模式不会替换它们。</p><div className="flex justify-end gap-2"><Button variant="outline" onClick={() => setConfirmGenerate(false)}>保留当前图</Button><Button onClick={generate}><RotateCcw />替换并生成</Button></div></div></div>}
  </div>;
}