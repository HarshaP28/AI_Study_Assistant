import React, { useState, useEffect } from "react";
import {
  BookOpen,
  Copy,
  Check,
  X,
  FileText,
  ChevronRight,
  ShieldCheck,
  Image as ImageIcon,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { StudyAPI } from "../utils/api";

export default function SourceInspectorModal({ isOpen, onClose, sources, initialSourceIndex = 0 }) {
  const [selectedIndex, setSelectedIndex] = useState(initialSourceIndex);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState("text"); // 'text' | 'visual'
  const [pageNum, setPageNum] = useState(1);
  const [imgLoading, setImgLoading] = useState(true);
  const [imgError, setImgError] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100);

  const current = sources && sources[selectedIndex] ? sources[selectedIndex] : sources?.[0];

  useEffect(() => {
    if (current) {
      setPageNum(current.page_start || 1);
      setImgLoading(true);
      setImgError(false);
    }
  }, [selectedIndex, current]);

  if (!isOpen || !sources || sources.length === 0 || !current) return null;

  function copyText() {
    const citation = `Source [${current.number}]: ${current.filename} (Pages ${current.page_start}-${current.page_end})\n\n"${current.full_text || current.snippet}"`;
    navigator.clipboard.writeText(citation);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  const pdfUrl = StudyAPI.getPdfPageUrl(current.filename, pageNum, current.subject);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 md:p-6 bg-slate-950/85 backdrop-blur-md animate-in fade-in">
      <div
        className="w-full max-w-5xl rounded-3xl border border-white/10 bg-slate-900 shadow-2xl overflow-hidden flex flex-col h-[90vh] text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <BookOpen className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base md:text-lg font-bold text-white">Source Passage & Textbook Inspector</h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  Grounding Verified
                </span>
              </div>
              <p className="text-xs md:text-sm text-slate-400">
                Inspect raw textbook excerpts and high-res rendered original PDF pages
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Tab switch */}
            <div className="flex rounded-xl bg-white/5 p-1 border border-white/10">
              <button
                type="button"
                onClick={() => setActiveTab("text")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  activeTab === "text"
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>Text Excerpt</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("visual")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                  activeTab === "visual"
                    ? "bg-indigo-600 text-white shadow"
                    : "text-slate-400 hover:text-white"
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                <span>Original PDF Page</span>
              </button>
            </div>

            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition"
              title="Close inspector"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body grid: sidebar + content */}
        <div className="flex-1 overflow-hidden grid md:grid-cols-[260px_1fr]">
          {/* Source list sidebar */}
          <div className="border-r border-white/10 bg-white/[0.01] p-3.5 overflow-y-auto space-y-2 max-h-[220px] md:max-h-full">
            <p className="px-2 py-1 text-xs font-bold uppercase tracking-wider text-slate-400">
              Cited Passages ({sources.length})
            </p>
            {sources.map((s, idx) => (
              <button
                key={s.number || idx}
                onClick={() => {
                  setSelectedIndex(idx);
                  setPageNum(s.page_start || 1);
                }}
                className={`w-full flex items-center justify-between p-3 rounded-xl text-left transition border ${
                  selectedIndex === idx
                    ? "bg-indigo-600/25 border-indigo-500/40 text-white shadow-sm"
                    : "bg-white/[0.02] border-transparent text-slate-300 hover:bg-white/5"
                }`}
              >
                <div className="min-w-0 pr-2">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono text-xs md:text-sm font-bold text-indigo-400">[{s.number}]</span>
                    <span className="text-xs md:text-sm font-semibold truncate">{s.filename}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    Page {s.page_start === s.page_end ? s.page_start : `${s.page_start}–${s.page_end}`}
                  </p>
                </div>
                <ChevronRight className={`w-4 h-4 shrink-0 ${selectedIndex === idx ? "text-indigo-400" : "text-slate-600"}`} />
              </button>
            ))}
          </div>

          {/* Main Inspection View */}
          <div className="p-5 md:p-6 overflow-hidden flex flex-col justify-between space-y-4">
            {/* Top metadata badge */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-2xl bg-white/[0.03] border border-white/5 shrink-0">
              <div className="min-w-0">
                <p className="text-xs font-mono text-indigo-300 font-bold uppercase">Passage [{current.number}]</p>
                <p className="text-sm md:text-base font-bold text-white mt-0.5 truncate">{current.filename}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 rounded-xl text-xs md:text-sm font-semibold bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 font-mono">
                  Pages {current.page_start === current.page_end ? current.page_start : `${current.page_start}–${current.page_end}`}
                </span>
                {current.subject && (
                  <span className="px-3 py-1 rounded-xl text-xs md:text-sm font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                    {current.subject}
                  </span>
                )}
              </div>
            </div>

            {/* Content area: Text or Visual */}
            <div className="flex-1 overflow-hidden relative rounded-2xl border border-white/10 bg-slate-950 flex flex-col">
              {activeTab === "text" ? (
                <div className="flex-1 p-5 md:p-6 overflow-y-auto font-mono text-sm md:text-[14.5px] leading-relaxed text-slate-100 whitespace-pre-wrap select-text space-y-4">
                  <div className="p-3 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs text-indigo-200 flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    <span>Exact chunk retrieved by vector search and passed into the LLM context prompt.</span>
                  </div>
                  <div>{current.full_text || current.snippet || "No additional excerpt available for this chunk."}</div>
                </div>
              ) : (
                <div className="flex-1 flex flex-col overflow-hidden">
                  {/* Toolbar for visual page */}
                  <div className="px-4 py-2 border-b border-white/10 bg-white/[0.03] flex items-center justify-between text-xs md:text-sm shrink-0">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPageNum((p) => Math.max(1, p - 1));
                          setImgLoading(true);
                        }}
                        disabled={pageNum <= 1}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-40 text-slate-200 transition"
                        title="Previous page"
                      >
                        <ChevronLeft className="w-4 h-4" />
                      </button>
                      <span className="font-mono text-slate-200 font-bold px-2">Page {pageNum}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setPageNum((p) => p + 1);
                          setImgLoading(true);
                        }}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-200 transition"
                        title="Next page"
                      >
                        <ChevronRight className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setZoomLevel((z) => Math.max(60, z - 20))}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 transition"
                        title="Zoom out"
                      >
                        <ZoomOut className="w-4 h-4" />
                      </button>
                      <span className="font-mono text-xs text-slate-400 w-12 text-center">{zoomLevel}%</span>
                      <button
                        type="button"
                        onClick={() => setZoomLevel((z) => Math.min(200, z + 20))}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 transition"
                        title="Zoom in"
                      >
                        <ZoomIn className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setZoomLevel(100)}
                        className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300 transition"
                        title="Reset zoom"
                      >
                        <Maximize2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* Rendered PDF Image Container */}
                  <div className="flex-1 overflow-auto p-4 flex items-center justify-center relative bg-slate-950/60">
                    {imgLoading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-950/60 z-10">
                        <div className="flex items-center gap-2 text-indigo-400 font-semibold text-sm">
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>Rendering page {pageNum}...</span>
                        </div>
                      </div>
                    )}

                    {imgError ? (
                      <div className="text-center p-8 max-w-md">
                        <ImageIcon className="w-12 h-12 text-slate-600 mx-auto mb-3" />
                        <p className="text-sm font-semibold text-slate-300">Could not render PDF page</p>
                        <p className="text-xs text-slate-500 mt-1">
                          The textbook PDF might be in a different path or was uploaded during this session.
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveTab("text")}
                          className="mt-4 px-4 py-1.5 rounded-xl bg-indigo-600 text-xs font-bold text-white hover:bg-indigo-500"
                        >
                          View Text Excerpt
                        </button>
                      </div>
                    ) : (
                      <img
                        src={pdfUrl}
                        alt={`${current.filename} page ${pageNum}`}
                        style={{ width: `${zoomLevel}%`, maxWidth: "none" }}
                        className="rounded-xl shadow-2xl border border-white/10 transition-all duration-150 object-contain"
                        onLoad={() => setImgLoading(false)}
                        onError={() => {
                          setImgLoading(false);
                          setImgError(true);
                        }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between shrink-0">
              <span className="text-xs md:text-sm text-slate-400">
                Viewing {selectedIndex + 1} of {sources.length} sources
              </span>
              <button
                onClick={copyText}
                className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs md:text-sm font-semibold text-white transition cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                {copied ? "Copied Citation" : "Copy Excerpt"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
