"use client";

import { useCallback, useEffect, useMemo, useRef } from "react";
import {
  Background,
  BackgroundVariant,
  Controls,
  MarkerType,
  MiniMap,
  Panel,
  ReactFlow,
  ReactFlowProvider,
  useNodesInitialized,
  useReactFlow,
  type Connection,
  type EdgeTypes,
  type NodeMouseHandler,
  type NodeTypes,
} from "@xyflow/react";
import { Maximize2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  useEditorStore,
  type DecisionFlowEdge,
  type DecisionFlowNode,
} from "@/store/editor-store";
import { DecisionEdge } from "./DecisionEdge";
import { DecisionNode } from "./DecisionNode";

// NodeProps and EdgeProps are generic over the node and edge types, while the
// React Flow registries expect the untyped component signature.
const nodeTypes = { decision: DecisionNode } as unknown as NodeTypes;
const edgeTypes = {
  decision: DecisionEdge,
  default: DecisionEdge,
} as unknown as EdgeTypes;

// Padding accepts pixel numbers or "%" strings (relative to the viewport).
// Percentages keep the same visual breathing room at every canvas width.
const FIT_VIEW_OPTIONS = {
  padding: { x: "8%", y: "9%" },
  maxZoom: 1.1,
  minZoom: 0.4,
} as const;
const NODE_HALF_WIDTH = 134;
const NODE_HALF_HEIGHT = 64;

export type WorkflowCanvasProps = {
  /** Increment to request a fitView after the graph is replaced. */
  fitSignal?: number;
  /** Called after a node is clicked or added so the sidebar can show the inspector. */
  onInspectNode?: () => void;
};

function FlowCanvas({ fitSignal = 0, onInspectNode }: WorkflowCanvasProps) {
  const nodes = useEditorStore((state) => state.nodes);
  const edges = useEditorStore((state) => state.edges);
  const startNodeId = useEditorStore((state) => state.startNodeId);
  const onNodesChange = useEditorStore((state) => state.onNodesChange);
  const onEdgesChange = useEditorStore((state) => state.onEdgesChange);
  const onConnect = useEditorStore((state) => state.onConnect);
  const setSelectedNode = useEditorStore((state) => state.setSelectedNode);
  const addNode = useEditorStore((state) => state.addNode);

  const wrapperRef = useRef<HTMLDivElement>(null);
  const { fitView, screenToFlowPosition } = useReactFlow();
  const nodesInitialized = useNodesInitialized();
  const lastFitSignalRef = useRef(fitSignal);
  const pendingFitRef = useRef(true);
  // Once the user pans or zooms, a container resize must not yank the view.
  const userMovedRef = useRef(false);
  const fitFrameRef = useRef<number | null>(null);

  // Register the custom edge component and branch-colored arrowheads.
  const displayEdges = useMemo<DecisionFlowEdge[]>(
    () =>
      edges.map((edge) => {
        const branch =
          edge.data?.branch ?? (edge.sourceHandle === "no" ? "no" : "yes");
        return {
          ...edge,
          type: "decision",
          markerEnd: {
            type: MarkerType.ArrowClosed,
            color: branch === "no" ? "#c0301c" : "#15803d",
            width: 15,
            height: 15,
          },
        };
      }),
    [edges],
  );

  const scheduleFit = useCallback(
    (duration: number) => {
      if (fitFrameRef.current !== null) {
        cancelAnimationFrame(fitFrameRef.current);
      }
      fitFrameRef.current = requestAnimationFrame(() => {
        fitFrameRef.current = null;
        void fitView({ ...FIT_VIEW_OPTIONS, duration });
      });
    },
    [fitView],
  );

  // Refit when the canvas size settles (first layout, sidebar changes, mobile
  // rotation). React Flow's built-in fitView can run before the flex layout
  // gives the canvas its final width, which clips wide graphs on narrow screens.
  useEffect(() => {
    const element = wrapperRef.current;
    if (!element || !nodesInitialized) return;
    const observer = new ResizeObserver(() => {
      if (userMovedRef.current) return;
      scheduleFit(0);
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (fitFrameRef.current !== null) {
        cancelAnimationFrame(fitFrameRef.current);
        fitFrameRef.current = null;
      }
    };
  }, [nodesInitialized, scheduleFit]);

  useEffect(() => {
    if (fitSignal !== lastFitSignalRef.current) {
      lastFitSignalRef.current = fitSignal;
      userMovedRef.current = false;
      pendingFitRef.current = true;
    }
    if (!pendingFitRef.current || !nodesInitialized) return;
    pendingFitRef.current = false;
    scheduleFit(280);
  }, [fitSignal, nodesInitialized, scheduleFit]);

  const handleConnect = useCallback(
    (connection: Connection) => {
      onConnect(connection);
    },
    [onConnect],
  );

  const handleNodeClick: NodeMouseHandler<DecisionFlowNode> = useCallback(
    (_event, node) => {
      setSelectedNode(node.id);
      onInspectNode?.();
    },
    [setSelectedNode, onInspectNode],
  );

  const handlePaneClick = useCallback(() => {
    setSelectedNode(null);
  }, [setSelectedNode]);

  const handleFitView = useCallback(() => {
    userMovedRef.current = false;
    scheduleFit(280);
  }, [scheduleFit]);

  const handleMoveStart = useCallback(
    (event: MouseEvent | TouchEvent | null) => {
      // Programmatic fits pass a null event and should not lock the view.
      if (event) userMovedRef.current = true;
    },
    [],
  );

  const handleAddNode = useCallback(() => {
    const rect = wrapperRef.current?.getBoundingClientRect();
    const count = useEditorStore.getState().nodes.length;
    // Fan new nodes out slightly so repeated clicks do not stack perfectly.
    const jitter = ((count % 5) - 2) * 18;
    if (!rect) {
      addNode();
    } else {
      const center = screenToFlowPosition({
        x: rect.left + rect.width / 2,
        y: rect.top + rect.height / 2,
      });
      addNode({
        x: Math.round(center.x - NODE_HALF_WIDTH + jitter),
        y: Math.round(center.y - NODE_HALF_HEIGHT + jitter),
      });
    }
    onInspectNode?.();
  }, [addNode, onInspectNode, screenToFlowPosition]);

  const miniMapNodeColor = useCallback(
    (node: { id: string }) => (node.id === startNodeId ? "#ffb020" : "#0b1524"),
    [startNodeId],
  );

  return (
    <div ref={wrapperRef} className="workspace-canvas relative h-full w-full">
      <ReactFlow
        nodes={nodes}
        edges={displayEdges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={handleConnect}
        onNodeClick={handleNodeClick}
        onPaneClick={handlePaneClick}
        onMoveStart={handleMoveStart}
        fitView
        fitViewOptions={FIT_VIEW_OPTIONS}
        minZoom={0.35}
        maxZoom={1.6}
        deleteKeyCode={["Backspace", "Delete"]}
        className="decision-flow"
      >
        <Background
          variant={BackgroundVariant.Dots}
          gap={24}
          size={1.4}
          color="#c2ccd8"
        />
        <Controls position="bottom-left" showInteractive={false} />
        <MiniMap
          position="bottom-right"
          pannable
          zoomable
          nodeColor={miniMapNodeColor}
          nodeStrokeWidth={0}
          nodeBorderRadius={6}
          bgColor="#ffffff"
          maskColor="rgba(243, 245, 247, 0.78)"
          maskStrokeColor="#94a3b8"
          maskStrokeWidth={1.5}
          style={{ width: 132, height: 88 }}
          ariaLabel="Workflow minimap"
        />
        <Panel position="top-left">
          <div className="flex items-center gap-1 rounded-xl border border-border bg-white/95 p-1.5 shadow-[0_10px_24px_-16px_rgba(11,21,36,0.4)] backdrop-blur">
            <Button
              data-testid="add-node"
              size="sm"
              onClick={handleAddNode}
              className="h-8 gap-1.5 bg-ink px-2.5 text-white hover:bg-ink/90"
            >
              <Plus className="size-3.5" />
              Add node
            </Button>
            <Button
              data-testid="fit-view"
              size="sm"
              variant="ghost"
              onClick={handleFitView}
              className="h-8 gap-1.5 px-2.5 text-slate-600 hover:bg-slate-100 hover:text-ink"
            >
              <Maximize2 className="size-3.5" />
              Fit view
            </Button>
          </div>
        </Panel>
        <Panel position="top-right" className="hidden sm:block">
          <div className="flex items-center gap-3 rounded-xl border border-border bg-white/90 px-3 py-2 font-mono text-[10px] uppercase tracking-[0.08em] text-slate-500 shadow-sm backdrop-blur">
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-yes" />
              YES
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-no" />
              NO
            </span>
            <span className="h-3 w-px bg-border" />
            <span>Drag handles to connect</span>
          </div>
        </Panel>
      </ReactFlow>
    </div>
  );
}

export function WorkflowCanvas(props: WorkflowCanvasProps) {
  return (
    <ReactFlowProvider>
      <FlowCanvas {...props} />
    </ReactFlowProvider>
  );
}
