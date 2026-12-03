import React, { useState, useEffect } from "react";
import {
  Sparkles,
  ArrowRight,
  BookOpen,
  GraduationCap,
  CheckCircle2,
  Clock,
  Filter,
  Loader2,
  Cpu,
  Network,
  Binary,
  Compass,
  AlertTriangle,
  TrendingUp,
  Layers,
  ListOrdered,
  BookMarked,
  Check,
  ChevronRight,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { StudyAPI } from "../utils/api";

function formatLabel(text) {
  if (!text) return ["", null];
  if (text.length <= 19) return [text, null];
  const words = text.split(" ");
  const half = Math.ceil(words.length / 2);
  return [words.slice(0, half).join(" "), words.slice(half).join(" ")];
}

const DEFAULT_BOOK_MAP = {
  DSA: [
    { title: "Introduction to Algorithms (CLRS)", filename: "Algorithms1.pdf", chunks: 1206, author: "Cormen, Leiserson, Rivest, Stein" },
    { title: "An Open Guide to Data Structures", filename: "An-Open-Guide-to-Data-Structures-and-Algorithms-1743008128.pdf", chunks: 467, author: "Open Textbook Edition" },
  ],
  Networks: [
    { title: "Computer Networking Principles", filename: "cnp3bis.pdf", chunks: 1134, author: "Bonaventure, Kurose-Ross Reference" },
    { title: "Computer Networks & Topologies", filename: "Computer Networks.pdf", chunks: 412, author: "Tanenbaum Reference" },
  ],
  OS: [
    { title: "Operating System Concepts (10th Ed)", filename: "Abraham-Silberschatz-Operating-System-Concepts-10th-2018.pdf", chunks: 1540, author: "Silberschatz, Galvin, Gagne" },
    { title: "Operating Systems Principles", filename: "Operating-System-.pdf", chunks: 320, author: "Kernel Architecture Reference" },
  ],
};

export default function ConceptKnowledgeGraph({
  initialSubject = "All",
  activeBook = null,
  onSelectTopic,
  onLaunchSocratic,
  onToast,
}) {
  const [data, setData] = useState({ nodes: [], edges: [], books: [], recommendations: [] });
  const [loading, setLoading] = useState(true);
  const [activeSubject, setActiveSubject] = useState(initialSubject || "All");
  const [selectedBook, setSelectedBook] = useState(activeBook || null);
  const [selectedNode, setSelectedNode] = useState(null);
  const [hoveredNodeId, setHoveredNodeId] = useState(null);
  const [viewMode, setViewMode] = useState("graph"); // "graph" or "workflow"

  useEffect(() => {
    if (initialSubject && initialSubject !== activeSubject) {
      setActiveSubject(initialSubject);
    }
  }, [initialSubject]);

  useEffect(() => {
    if (activeBook) {
      setSelectedBook(activeBook);
    }
  }, [activeBook]);

  useEffect(() => {
    StudyAPI.getKnowledgeGraph()
      .then((res) => {
        setData(res);
      })
      .catch((err) => {
        if (onToast) onToast("Could not load knowledge graph: " + err.message, "error");
      })
      .finally(() => setLoading(false));
  }, []);

  const subjectsToRender =
    activeSubject === "All" ? ["DSA", "Networks", "OS"] : [activeSubject];

  const filteredNodes = (data.nodes || []).filter((n) =>
    subjectsToRender.includes(n.subject)
  );
  const filteredNodeIds = new Set(filteredNodes.map((n) => n.id));
  const filteredEdges = (data.edges || []).filter(
    (e) => filteredNodeIds.has(e.source) && filteredNodeIds.has(e.target)
  );

  // Layout Constants - generous, unclipped sizing
  const cardWidth = 222;
  const cardHeight = 46;
  const colXMap = { 1: 40, 2: 330, 3: 620, 4: 910 };
  const totalSvgWidth = 1180;

  // Compute Swimlane Layout
  let currentY = 54;
  const laneLayouts = [];
  const nodePositions = {};

  const subjectMeta = {
    DSA: {
      title: "Data Structures & Algorithms",
      book: "Algorithms 1 (CLRS) & Open Guide",
      color: "#6366f1",
      bgFill: "rgba(99, 102, 241, 0.04)",
      borderStroke: "rgba(99, 102, 241, 0.25)",
      badgeBg: "rgba(99, 102, 241, 0.18)",
      badgeText: "#a5b4fc",
      icon: Binary,
    },
    Networks: {
      title: "Computer Networks & Protocols",
      book: "cnp3bis & Computer Networks",
      color: "#06b6d4",
      bgFill: "rgba(6, 182, 212, 0.04)",
      borderStroke: "rgba(6, 182, 212, 0.25)",
      badgeBg: "rgba(6, 182, 212, 0.18)",
      badgeText: "#67e8f9",
      icon: Network,
    },
    OS: {
      title: "Operating Systems & Concurrency",
      book: "Silberschatz Operating System Concepts",
      color: "#a855f7",
      bgFill: "rgba(168, 85, 247, 0.04)",
      borderStroke: "rgba(168, 85, 247, 0.25)",
      badgeBg: "rgba(168, 85, 247, 0.18)",
      badgeText: "#d8b4fe",
      icon: Cpu,
    },
  };

  subjectsToRender.forEach((subj) => {
    const subjNodes = filteredNodes.filter((n) => n.subject === subj);
    if (subjNodes.length === 0) return;

    const cols = { 1: [], 2: [], 3: [], 4: [] };
    subjNodes.forEach((n) => {
      const lvl = n.level || 1;
      if (cols[lvl]) cols[lvl].push(n);
      else cols[1].push(n);
    });

    const maxInCol = Math.max(1, ...Object.values(cols).map((arr) => arr.length));
    const laneHeight = Math.max(170, maxInCol * 74 + 48);

    laneLayouts.push({
      subject: subj,
      y: currentY,
      height: laneHeight,
      meta: subjectMeta[subj] || subjectMeta.DSA,
    });

    Object.entries(cols).forEach(([colKey, list]) => {
      const colIdx = parseInt(colKey, 10);
      const x = colXMap[colIdx] || colXMap[1];

      list.forEach((node, idx) => {
        let y;
        if (list.length === 1) {
          y = currentY + 44 + (laneHeight - 44) / 2;
        } else {
          const topPad = 52;
          const bottomPad = 26;
          const step = (laneHeight - topPad - bottomPad) / (list.length - 1);
          y = currentY + topPad + idx * step;
        }

        nodePositions[node.id] = {
          x,
          y,
          node,
          subject: subj,
        };
      });
    });

    currentY += laneHeight + 24;
  });

  const totalSvgHeight = Math.max(280, currentY + 12);

  function handleBookClick(bookObj, subj) {
    setSelectedBook(bookObj.filename);
    setActiveSubject(subj);
    setSelectedNode(null);
    if (onToast) {
      onToast(`Loaded curriculum workflow for "${bookObj.title || bookObj.filename}"`, "info");
    }
  }

  // Sequential sorted workflow nodes
  const sortedWorkflowNodes = [...filteredNodes].sort((a, b) => {
    if (a.subject !== b.subject) {
      return a.subject.localeCompare(b.subject);
    }
    return (a.step || a.level || 0) - (b.step || b.level || 0);
  });

  return (
    <div
      id="knowledge-graph-section"
      className="rounded-3xl border border-white/10 bg-slate-900 shadow-2xl p-6 md:p-8 space-y-6"
    >
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-xs md:text-sm font-bold uppercase tracking-wider text-indigo-400">
              Curriculum Roadmap & Knowledge Graph
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300">
              {filteredNodes.length} Verified Concepts
            </span>
          </div>
          <h3 className="text-xl md:text-2xl font-black text-white mt-1">
            Step-by-Step Curriculum Learning Workflow
          </h3>
          <p className="text-xs md:text-sm text-slate-400 mt-0.5">
            Click any textbook to inspect its sequential concept roadmap from Start to End
          </p>
        </div>

        {/* View Mode Toggle & Subject Filter */}
        <div className="flex flex-wrap items-center gap-2.5">
          {/* Visual Graph vs Sequential Workflow Switcher */}
          <div className="flex items-center gap-1 bg-white/[0.04] p-1 rounded-2xl border border-white/5">
            <button
              onClick={() => setViewMode("graph")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs md:text-sm font-semibold transition cursor-pointer ${
                viewMode === "graph"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Concept Graph</span>
            </button>
            <button
              onClick={() => setViewMode("workflow")}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs md:text-sm font-semibold transition cursor-pointer ${
                viewMode === "workflow"
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                  : "text-slate-400 hover:text-white"
              }`}
            >
              <ListOrdered className="w-4 h-4" />
              <span>Start-to-End Workflow</span>
            </button>
          </div>

          {/* Subject Pills */}
          <div className="flex items-center gap-1 bg-white/[0.04] p-1 rounded-2xl border border-white/5">
            {["All", "DSA", "Networks", "OS"].map((s) => (
              <button
                key={s}
                onClick={() => {
                  setActiveSubject(s);
                  setSelectedBook(null);
                  setSelectedNode(null);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs md:text-sm font-semibold transition cursor-pointer ${
                  activeSubject === s
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Interactive Grounded Textbooks Selector Strip */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BookMarked className="w-4 h-4 text-cyan-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
              Grounded Course Textbooks (Click any book to view its roadmap)
            </span>
          </div>
          <span className="text-[11px] text-slate-400 hidden sm:inline">
            Filters the Knowledge Graph & Workflow for that textbook
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {/* DSA Book */}
          {DEFAULT_BOOK_MAP.DSA.slice(0, 1).map((b) => {
            const isSelected = selectedBook === b.filename || (activeSubject === "DSA" && !selectedBook);
            return (
              <button
                key={b.filename}
                onClick={() => handleBookClick(b, "DSA")}
                className={`p-3 rounded-xl border text-left transition flex items-center justify-between group cursor-pointer ${
                  isSelected
                    ? "bg-indigo-600/20 border-indigo-500 shadow-md shadow-indigo-500/20"
                    : "bg-white/[0.02] border-white/5 hover:border-indigo-500/30 hover:bg-white/[0.04]"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-400" />
                    <p className="text-xs font-bold text-white truncate">{b.title}</p>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">{b.filename} · 9 Concepts</p>
                </div>
                <ChevronRight className={`w-4 h-4 shrink-0 transition ${isSelected ? "text-indigo-400" : "text-slate-500 group-hover:text-white"}`} />
              </button>
            );
          })}

          {/* Networks Book */}
          {DEFAULT_BOOK_MAP.Networks.slice(0, 1).map((b) => {
            const isSelected = selectedBook === b.filename || (activeSubject === "Networks" && !selectedBook);
            return (
              <button
                key={b.filename}
                onClick={() => handleBookClick(b, "Networks")}
                className={`p-3 rounded-xl border text-left transition flex items-center justify-between group cursor-pointer ${
                  isSelected
                    ? "bg-cyan-600/20 border-cyan-500 shadow-md shadow-cyan-500/20"
                    : "bg-white/[0.02] border-white/5 hover:border-cyan-500/30 hover:bg-white/[0.04]"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-cyan-400" />
                    <p className="text-xs font-bold text-white truncate">{b.title}</p>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">{b.filename} · 8 Concepts</p>
                </div>
                <ChevronRight className={`w-4 h-4 shrink-0 transition ${isSelected ? "text-cyan-400" : "text-slate-500 group-hover:text-white"}`} />
              </button>
            );
          })}

          {/* OS Book */}
          {DEFAULT_BOOK_MAP.OS.slice(0, 1).map((b) => {
            const isSelected = selectedBook === b.filename || (activeSubject === "OS" && !selectedBook);
            return (
              <button
                key={b.filename}
                onClick={() => handleBookClick(b, "OS")}
                className={`p-3 rounded-xl border text-left transition flex items-center justify-between group cursor-pointer ${
                  isSelected
                    ? "bg-purple-600/20 border-purple-500 shadow-md shadow-purple-500/20"
                    : "bg-white/[0.02] border-white/5 hover:border-purple-500/30 hover:bg-white/[0.04]"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-purple-400" />
                    <p className="text-xs font-bold text-white truncate">{b.title}</p>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 truncate">{b.filename} · 8 Concepts</p>
                </div>
                <ChevronRight className={`w-4 h-4 shrink-0 transition ${isSelected ? "text-purple-400" : "text-slate-500 group-hover:text-white"}`} />
              </button>
            );
          })}
        </div>
      </div>

      {/* Legend & Column Stage Indicator */}
      <div className="flex flex-wrap items-center justify-between gap-4 text-xs md:text-sm text-slate-300 pt-1 border-t border-white/5">
        <div className="flex items-center gap-4">
          <span className="font-semibold text-slate-400">Mastery Status:</span>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399]" />
            <span>Mastered (90%+)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_8px_#fbbf24]" />
            <span>In Progress (70%)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
            <span>Needs Review</span>
          </div>
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-slate-600" />
            <span>Unexplored</span>
          </div>
        </div>

        <span className="text-xs text-indigo-300/80 hidden lg:inline">
          Click any concept card to ask in Copilot or simulate an oral viva exam
        </span>
      </div>

      {/* VIEW MODE 1: Interactive SVG Concept Graph Canvas */}
      {viewMode === "graph" && (
        <div className="relative rounded-2xl bg-slate-950/90 border border-white/5 overflow-x-auto p-4 min-h-[300px]">
          {loading ? (
            <div className="py-32 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
              <span className="text-sm font-medium">Generating curriculum map...</span>
            </div>
          ) : (
            <svg
              className="w-full min-w-[1140px]"
              height={totalSvgHeight}
              viewBox={`0 0 ${totalSvgWidth} ${totalSvgHeight}`}
            >
              <defs>
                {/* Arrowhead marker for clean directed workflow flow */}
                <marker
                  id="arrow"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="#818cf8" opacity="0.7" />
                </marker>
                <marker
                  id="arrowActive"
                  viewBox="0 0 10 10"
                  refX="8"
                  refY="5"
                  markerWidth="7"
                  markerHeight="7"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 9 5 L 0 9 z" fill="#38bdf8" />
                </marker>
                <linearGradient id="edgeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#6366f1" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="#818cf8" stopOpacity="0.6" />
                </linearGradient>
                <linearGradient id="edgeActiveGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
                  <stop offset="100%" stopColor="#a855f7" stopOpacity="1" />
                </linearGradient>
              </defs>

              {/* Column Header Titles across top with generous spacing */}
              <g className="select-none font-mono text-[11px] uppercase tracking-wider font-bold fill-slate-300">
                <text x="40" y="26" fill="#818cf8">
                  Stage 1 · Foundations (Start)
                </text>
                <text x="330" y="26" fill="#38bdf8">
                  Stage 2 · Core Concepts
                </text>
                <text x="620" y="26" fill="#c084fc">
                  Stage 3 · Advanced Topics
                </text>
                <text x="910" y="26" fill="#34d399">
                  Stage 4 · Mastery & Analysis
                </text>
              </g>

              {/* Render Subject Swimlanes */}
              {laneLayouts.map((lane) => (
                <g key={lane.subject}>
                  {/* Lane Background Card */}
                  <rect
                    x="16"
                    y={lane.y}
                    width={totalSvgWidth - 32}
                    height={lane.height}
                    rx="20"
                    fill={lane.meta.bgFill}
                    stroke={lane.meta.borderStroke}
                    strokeWidth="1.2"
                  />

                  {/* Subject Header Badge with Book reference */}
                  <g transform={`translate(32, ${lane.y + 12})`}>
                    <rect
                      x="0"
                      y="0"
                      width="330"
                      height="26"
                      rx="9"
                      fill={lane.meta.badgeBg}
                      stroke={lane.meta.borderStroke}
                      strokeWidth="0.8"
                    />
                    <circle cx="14" cy="13" r="4.5" fill={lane.meta.color} />
                    <text
                      x="26"
                      y="17"
                      fill={lane.meta.badgeText}
                      fontSize="11.5"
                      fontWeight="800"
                      letterSpacing="0.04em"
                      className="uppercase font-mono select-none"
                    >
                      {lane.meta.title}
                    </text>
                  </g>
                </g>
              ))}

              {/* Render Connecting Edges with Arrowhead Markers */}
              {filteredEdges.map((e, idx) => {
                const src = nodePositions[e.source];
                const tgt = nodePositions[e.target];
                if (!src || !tgt) return null;

                const startX = src.x + cardWidth;
                const startY = src.y;
                const endX = tgt.x;
                const endY = tgt.y;
                const midX = (startX + endX) / 2;

                const isConnectedToHover =
                  hoveredNodeId && (e.source === hoveredNodeId || e.target === hoveredNodeId);

                // Smooth bezier curve with zero tangling
                const d = `M ${startX} ${startY} C ${midX} ${startY}, ${midX} ${endY}, ${endX - 4} ${endY}`;

                return (
                  <path
                    key={idx}
                    d={d}
                    fill="none"
                    stroke={isConnectedToHover ? "url(#edgeActiveGrad)" : "url(#edgeGrad)"}
                    strokeWidth={isConnectedToHover ? "2.6" : "1.8"}
                    strokeDasharray={isConnectedToHover ? "none" : "6 3"}
                    markerEnd={isConnectedToHover ? "url(#arrowActive)" : "url(#arrow)"}
                    className="transition-all duration-200"
                  />
                );
              })}

              {/* Render Nodes as Elegant Rounded Cards */}
              {Object.entries(nodePositions).map(([id, pos]) => {
                const node = pos.node;
                const isSelected = selectedNode?.id === node.id;
                const isHovered = hoveredNodeId === node.id;
                const isWeak = node.status === "weak";
                const isMastered = node.status === "mastered";
                const isInProgress = node.status === "in_progress";

                const dotColor = isWeak
                  ? "#f43f5e"
                  : isMastered
                  ? "#10b981"
                  : isInProgress
                  ? "#f59e0b"
                  : "#64748b";

                const badgeBg = isWeak
                  ? "rgba(244, 63, 94, 0.2)"
                  : isMastered
                  ? "rgba(16, 185, 129, 0.2)"
                  : isInProgress
                  ? "rgba(245, 158, 11, 0.2)"
                  : "rgba(100, 116, 139, 0.2)";

                const badgeText = isWeak
                  ? "#fb7185"
                  : isMastered
                  ? "#34d399"
                  : isInProgress
                  ? "#fbbf24"
                  : "#94a3b8";

                const [line1, line2] = formatLabel(node.label);

                return (
                  <g
                    key={id}
                    transform={`translate(${pos.x}, ${pos.y})`}
                    onClick={() => setSelectedNode(node)}
                    onMouseEnter={() => setHoveredNodeId(node.id)}
                    onMouseLeave={() => setHoveredNodeId(null)}
                    className="cursor-pointer group"
                  >
                    {/* Card Container */}
                    <rect
                      x="0"
                      y={-cardHeight / 2}
                      width={cardWidth}
                      height={cardHeight}
                      rx="14"
                      fill={isSelected ? "#1e1b4b" : isHovered ? "#0f172a" : "#0a0f1d"}
                      stroke={
                        isSelected
                          ? "#818cf8"
                          : isHovered
                          ? "#6366f1"
                          : "rgba(255, 255, 255, 0.15)"
                      }
                      strokeWidth={isSelected ? "2.2" : "1.2"}
                      className="transition-all duration-150"
                      style={{
                        filter: isSelected
                          ? "drop-shadow(0 0 12px rgba(99, 102, 241, 0.45))"
                          : isHovered
                          ? "drop-shadow(0 0 8px rgba(99, 102, 241, 0.3))"
                          : "none",
                      }}
                    />

                    {/* Step Number Circle Indicator */}
                    <g transform="translate(10, -11)">
                      <rect
                        x="0"
                        y="0"
                        width="20"
                        height="22"
                        rx="6"
                        fill={isWeak ? "rgba(244, 63, 94, 0.2)" : "rgba(99, 102, 241, 0.2)"}
                        stroke={isWeak ? "#f43f5e" : "#6366f1"}
                        strokeWidth="0.8"
                      />
                      <text
                        x="10"
                        y="15"
                        textAnchor="middle"
                        fill={isWeak ? "#fb7185" : "#a5b4fc"}
                        fontSize="10"
                        fontWeight="bold"
                        className="font-mono select-none"
                      >
                        {node.step || "•"}
                      </text>
                    </g>

                    {/* Clean Non-Overlapping Label */}
                    {line2 ? (
                      <g className="select-none">
                        <text
                          x="36"
                          y="-3"
                          fill={isSelected ? "#ffffff" : isHovered ? "#f8fafc" : "#e2e8f0"}
                          fontSize="11"
                          fontWeight={isSelected ? "700" : "600"}
                        >
                          {line1}
                        </text>
                        <text
                          x="36"
                          y="11"
                          fill={isSelected ? "#c7d2fe" : isHovered ? "#cbd5e1" : "#94a3b8"}
                          fontSize="10"
                          fontWeight="500"
                        >
                          {line2}
                        </text>
                      </g>
                    ) : (
                      <text
                        x="36"
                        y="4"
                        fill={isSelected ? "#ffffff" : isHovered ? "#f8fafc" : "#e2e8f0"}
                        fontSize="11.5"
                        fontWeight={isSelected ? "700" : "600"}
                        className="select-none"
                      >
                        {line1}
                      </text>
                    )}

                    {/* Mastery Percentage Pill on right */}
                    <g transform={`translate(${cardWidth - 44}, -10)`}>
                      <rect
                        x="0"
                        y="0"
                        width="36"
                        height="20"
                        rx="6"
                        fill={badgeBg}
                        stroke={dotColor}
                        strokeWidth="0.8"
                        strokeOpacity="0.6"
                      />
                      <text
                        x="18"
                        y="14"
                        textAnchor="middle"
                        fontSize="9.5"
                        fontWeight="bold"
                        fill={badgeText}
                        className="font-mono select-none"
                      >
                        {node.mastery}%
                      </text>
                    </g>
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      )}

      {/* VIEW MODE 2: Start-to-End Sequential Curriculum Workflow List */}
      {viewMode === "workflow" && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-indigo-950/40 border border-indigo-500/25 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Compass className="w-5 h-5 text-indigo-400" />
              <div>
                <h4 className="text-sm md:text-base font-bold text-white">
                  Chronological Step-by-Step Study Workflow
                </h4>
                <p className="text-xs text-slate-300">
                  Follow this structured sequence from foundational definitions to advanced system mastery.
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
              {sortedWorkflowNodes.length} Sequential Steps
            </span>
          </div>

          <div className="space-y-3">
            {sortedWorkflowNodes.map((node, index) => {
              const isWeak = node.status === "weak";
              const isMastered = node.status === "mastered";
              const isInProgress = node.status === "in_progress";

              return (
                <div
                  key={node.id}
                  onClick={() => setSelectedNode(node)}
                  className={`p-4 md:p-5 rounded-2xl border transition-all flex flex-col md:flex-row md:items-center justify-between gap-4 cursor-pointer group ${
                    selectedNode?.id === node.id
                      ? "bg-indigo-950/60 border-indigo-500 shadow-xl"
                      : "bg-slate-900/90 border-white/10 hover:border-indigo-500/40 hover:bg-slate-900"
                  }`}
                >
                  <div className="flex items-start gap-4">
                    {/* Step Number Badge */}
                    <div className="w-10 h-10 rounded-xl bg-indigo-600/20 border border-indigo-500/30 flex items-center justify-center font-mono font-bold text-sm text-indigo-300 shrink-0">
                      {String(node.step || index + 1).padStart(2, "0")}
                    </div>

                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h4 className="text-base font-bold text-white group-hover:text-indigo-300 transition">
                          {node.label}
                        </h4>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-white/5 text-slate-300">
                          {node.stage || `Stage ${node.level}`}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider bg-indigo-500/10 text-indigo-400">
                          {node.subject}
                        </span>
                      </div>

                      <p className="text-xs text-slate-300 leading-relaxed max-w-2xl">
                        {node.description || "Core syllabus concept with verified textbook definitions and problem sets."}
                      </p>

                      <div className="flex items-center gap-3 pt-1 text-[11px] text-slate-400">
                        {node.book_ref && (
                          <span className="flex items-center gap-1 text-cyan-400">
                            <BookOpen className="w-3 h-3" />
                            <span>{node.book_ref}</span>
                          </span>
                        )}
                        <span>Explored {node.question_count || 0} times</span>
                      </div>
                    </div>
                  </div>

                  {/* Actions & Mastery Badge */}
                  <div className="flex items-center justify-between md:justify-end gap-3 shrink-0 pt-2 md:pt-0 border-t md:border-t-0 border-white/5">
                    <span className={`px-3 py-1 rounded-full text-xs font-bold font-mono border ${
                      isWeak
                        ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                        : isMastered
                        ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                        : isInProgress
                        ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                        : "bg-slate-800 border-slate-700 text-slate-400"
                    }`}>
                      {node.mastery}% {isMastered ? "Mastered" : isWeak ? "Weak" : isInProgress ? "In Progress" : "Unexplored"}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectTopic(node.label, node.subject);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-white flex items-center gap-1 transition"
                    >
                      <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                      <span>Study</span>
                    </button>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onLaunchSocratic(node.label, node.subject);
                      }}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white flex items-center gap-1 transition shadow-md shadow-indigo-600/30"
                    >
                      <GraduationCap className="w-3.5 h-3.5" />
                      <span>Viva Exam</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Selected Node Drawer / Action Card */}
      {selectedNode && (
        <div className="p-5 md:p-6 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 border border-indigo-500/40 shadow-2xl space-y-4 animate-in fade-in">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400 font-bold text-base">
                {selectedNode.step || "•"}
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h4 className="text-lg md:text-xl font-bold text-white">{selectedNode.label}</h4>
                  <span className="px-2 py-0.5 rounded-md text-xs font-mono font-bold bg-indigo-500/20 text-indigo-300">
                    {selectedNode.stage || `Stage ${selectedNode.level}`}
                  </span>
                </div>
                <p className="text-xs md:text-sm text-slate-400 mt-0.5">
                  Subject: <span className="font-bold text-white">{selectedNode.subject}</span> · Status:{" "}
                  <span
                    className={`font-semibold ${
                      selectedNode.status === "weak"
                        ? "text-rose-400"
                        : selectedNode.status === "mastered"
                        ? "text-emerald-400"
                        : selectedNode.status === "in_progress"
                        ? "text-amber-400"
                        : "text-slate-400"
                    }`}
                  >
                    {selectedNode.status === "weak"
                      ? "⚠️ Needs Review (Weak Topic)"
                      : selectedNode.status === "mastered"
                      ? "Mastered (90%+)"
                      : selectedNode.status === "in_progress"
                      ? "In Progress (70%)"
                      : "Unexplored"}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => onSelectTopic(selectedNode.label, selectedNode.subject)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs md:text-sm font-semibold text-white transition cursor-pointer"
              >
                <BookOpen className="w-4 h-4 text-indigo-400" />
                <span>Ask in Copilot</span>
              </button>

              <button
                onClick={() => onLaunchSocratic(selectedNode.label, selectedNode.subject)}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs md:text-sm font-bold text-white shadow-md shadow-indigo-600/30 transition cursor-pointer"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Oral Exam on This</span>
              </button>
            </div>
          </div>

          <p className="text-xs md:text-sm text-slate-200 leading-relaxed">
            {selectedNode.description ||
              "Core curriculum topic indexed from course textbooks. Use the Socratic oral exam to simulate university viva questions or discuss it directly in the study copilot."}
          </p>

          {selectedNode.book_ref && (
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 flex items-center justify-between text-xs text-slate-300">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-cyan-400" />
                <span>Primary Textbook Source: <strong className="text-white">{selectedNode.book_ref}</strong></span>
              </div>
              <span className="text-slate-400 font-mono">100% Grounded</span>
            </div>
          )}
        </div>
      )}

      {/* Adaptive Prerequisite Path & What to Study Next Recommendation Section */}
      {data.recommendations && data.recommendations.length > 0 && (
        <div className="mt-8 pt-6 border-t border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
                <Compass className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-sm md:text-base font-bold text-white">
                  Adaptive Prerequisite Path & What to Study Next
                </h4>
                <p className="text-xs text-slate-400">
                  Connects weak & in-progress concepts to foundational curriculum prerequisites
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full text-xs font-semibold bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
              {data.recommendations.length} Recommendations
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {data.recommendations.map((rec) => (
              <div
                key={rec.id}
                className="p-4 rounded-2xl bg-slate-900/90 border border-white/10 hover:border-indigo-500/40 transition-all flex flex-col justify-between space-y-3 group"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                        rec.priority === "High"
                          ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                          : rec.priority === "Next Step"
                          ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                          : "bg-amber-500/15 border-amber-500/30 text-amber-300"
                      }`}
                    >
                      {rec.action}
                    </span>
                    <span className="text-[10px] font-mono font-bold text-slate-400">
                      {rec.subject}
                    </span>
                  </div>

                  <div className="space-y-1">
                    {rec.weak_topic && (
                      <div className="flex items-center gap-1.5 text-xs text-rose-300 font-semibold">
                        <span className="text-rose-400/80">Struggling:</span>
                        <span className="text-white truncate">{rec.weak_topic}</span>
                      </div>
                    )}
                    <div className="flex items-center gap-1.5 text-xs text-indigo-300 font-bold">
                      <span className="text-indigo-400/80">Prereq:</span>
                      <span className="text-white truncate">{rec.prerequisite_topic}</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed pt-1 line-clamp-3">
                      {rec.reason}
                    </p>
                  </div>
                </div>

                <div className="pt-2 border-t border-white/5 flex items-center justify-end gap-2">
                  <button
                    onClick={() => onSelectTopic(rec.suggested_query, rec.subject)}
                    className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold text-slate-100 flex items-center gap-1 transition cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5 text-indigo-400" />
                    <span>Study Prereq</span>
                  </button>
                  <button
                    onClick={() => onLaunchSocratic(rec.prerequisite_topic, rec.subject)}
                    className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white flex items-center gap-1 transition shadow-md shadow-indigo-600/30 cursor-pointer"
                  >
                    <GraduationCap className="w-3.5 h-3.5" />
                    <span>Test Me</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
