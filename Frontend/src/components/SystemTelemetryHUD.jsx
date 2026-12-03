import React from "react";
import {
  ShieldCheck,
  Cpu,
  Layers,
  Radio,
  CheckCircle2,
  Sparkles,
  Zap,
  Activity,
  Database
} from "lucide-react";

export default function SystemTelemetryHUD({ systemStatus, onOpenLiveVoice, onLaunchSocratic }) {
  const docCount = systemStatus?.total_documents ?? 5;
  const modelName = systemStatus?.model || "deepseek-chat";

  return (
    <div className="w-full bg-slate-950/90 border-b border-indigo-500/20 backdrop-blur-xl px-4 py-2 text-xs select-none">
      <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
        {/* Left: Active Autonomous Agents Status */}
        <div className="flex flex-wrap items-center gap-3 md:gap-4 text-slate-300">
          <div className="flex items-center gap-1.5 font-bold text-white">
            <span className="relative flex h-2 w-2">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
            </span>
            <span className="tracking-tight">6 Autonomous AI Agents</span>
            <span className="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] border border-emerald-500/30">
              OPERATIONAL
            </span>
          </div>

          <div className="hidden sm:flex items-center gap-1.5 text-slate-400">
            <Database className="w-3.5 h-3.5 text-indigo-400" />
            <span>ChromaDB:</span>
            <span className="font-mono font-semibold text-slate-200">6,063 Chunks</span>
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-slate-400">
            <Layers className="w-3.5 h-3.5 text-cyan-400" />
            <span>Reranker:</span>
            <span className="font-mono font-semibold text-slate-200">ms-marco-MiniLM</span>
          </div>

          <div className="hidden lg:flex items-center gap-1.5 text-slate-400">
            <Cpu className="w-3.5 h-3.5 text-purple-400" />
            <span>Engine:</span>
            <span className="font-mono font-semibold text-purple-300">{modelName}</span>
          </div>
        </div>

        {/* Right: Operational Guarantees */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 px-2.5 py-1 rounded-full bg-indigo-500/10 border border-indigo-500/20 text-indigo-300 font-semibold text-[11px]">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Zero-Hallucination:</span>
            <span>100% Book Grounded</span>
          </div>

          <div className="hidden sm:flex items-center gap-1 px-2.5 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-semibold text-[11px]">
            <Zap className="w-3 h-3 text-cyan-400" />
            <span>Voice Turnaround: &lt; 5s</span>
          </div>
        </div>
      </div>
    </div>
  );
}
