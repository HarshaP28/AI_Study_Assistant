import React from "react";
import { CheckCircle2, AlertTriangle, XCircle, Sparkles, X, ShieldAlert, ArrowRight } from "lucide-react";

export default function FactCheckDrawer({ isOpen, onClose, verification, warning }) {
  if (!isOpen || !verification) return null;

  const claims = verification.claims || [];
  const confidence = verification.confidence;

  const supportedCount = claims.filter((c) => c.verdict === "supported").length;
  const partialCount = claims.filter((c) => c.verdict === "partial").length;
  const unsupportedCount = claims.filter((c) => c.verdict === "unsupported").length;
  const analogyCount = claims.filter((c) => c.verdict === "illustration" || c.illustration).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
      <div
        className="w-full max-w-2xl rounded-3xl border border-white/10 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[85vh] text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base md:text-lg font-bold text-white">Sentence Fact-Check Audit</h3>
                {confidence !== null && confidence !== undefined && (
                  <span className={`px-3 py-1 rounded-full text-xs md:text-sm font-bold border flex items-center gap-1.5 ${
                    unsupportedCount > 0 || verification.insufficient_evidence || confidence < 85
                      ? "bg-amber-500/20 text-amber-300 border-amber-500/30"
                      : "bg-emerald-500/20 text-emerald-400 border-emerald-500/30"
                  }`}>
                    {unsupportedCount > 0 || verification.insufficient_evidence || confidence < 85 ? (
                      <>
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400" />
                        <span>Insufficient Evidence · {confidence}%</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                        <span>Verified by Textbook · {confidence}%</span>
                      </>
                    )}
                  </span>
                )}
              </div>
              <p className="text-xs md:text-sm text-slate-400">Every sentence is checked against its cited textbook passage</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Overview Stats */}
        <div className="p-6 border-b border-white/10 bg-white/[0.01]">
          <div className="grid grid-cols-4 gap-3 text-center">
            <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/20">
              <p className="text-xl md:text-2xl font-black text-emerald-400">{supportedCount}</p>
              <p className="text-xs font-bold text-emerald-300 uppercase mt-0.5">Verified</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/20">
              <p className="text-xl md:text-2xl font-black text-amber-400">{partialCount}</p>
              <p className="text-xs font-bold text-amber-300 uppercase mt-0.5">Partial</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-red-500/10 border border-red-500/20">
              <p className="text-xl md:text-2xl font-black text-red-400">{unsupportedCount}</p>
              <p className="text-xs font-bold text-red-300 uppercase mt-0.5">Unsupported</p>
            </div>
            <div className="p-3.5 rounded-2xl bg-sky-500/10 border border-sky-500/20">
              <p className="text-xl md:text-2xl font-black text-sky-400">{analogyCount}</p>
              <p className="text-xs font-bold text-sky-300 uppercase mt-0.5">Analogy</p>
            </div>
          </div>

          {(unsupportedCount > 0 || verification.insufficient_evidence || confidence < 85) && (
            <div className="mt-4 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs md:text-sm text-amber-200">
                <p className="font-bold text-amber-100">Insufficient Textbook Evidence Detected:</p>
                <p className="mt-1 text-amber-300/90 leading-relaxed">
                  One or more claims could not be verified directly against the cited passages. Rather than forcing an artificial 100% score, StudyMind flags unverified assertions transparently.
                </p>
              </div>
            </div>
          )}

          {warning && (
            <div className="mt-4 p-4 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="text-xs md:text-sm text-red-200">
                <p className="font-bold">Source Discrepancy Detected:</p>
                <p className="mt-1 text-red-300/90 leading-relaxed">{warning.message || "Passages offer contrasting accounts on this topic."}</p>
              </div>
            </div>
          )}
        </div>

        {/* Claims List */}
        <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-4">
          <p className="text-xs md:text-sm font-bold uppercase tracking-wider text-slate-400">
            Claim-by-Claim Evaluation ({claims.length})
          </p>
          {claims.map((claim, idx) => {
            const isSupported = claim.verdict === "supported";
            const isPartial = claim.verdict === "partial";
            const isUnsupported = claim.verdict === "unsupported";
            const isAnalogy = claim.verdict === "illustration" || claim.illustration;

            return (
              <div
                key={claim.id || idx}
                className="p-4 rounded-2xl bg-white/[0.03] border border-white/5 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm md:text-base text-slate-100 font-medium leading-relaxed">
                    "{claim.text.replace(/\*\*/g, "")}"
                  </p>
                  <span className={`shrink-0 px-2.5 py-1 rounded-full text-xs font-bold border flex items-center gap-1.5 ${
                    isSupported
                      ? "bg-emerald-500/10 border-emerald-500/20 text-emerald-400"
                      : isPartial
                      ? "bg-amber-500/10 border-amber-500/20 text-amber-400"
                      : isUnsupported
                      ? "bg-red-500/10 border-red-500/20 text-red-400"
                      : "bg-sky-500/10 border-sky-500/20 text-sky-400"
                  }`}>
                    {isSupported && <CheckCircle2 className="w-3.5 h-3.5" />}
                    {isPartial && <AlertTriangle className="w-3.5 h-3.5" />}
                    {isUnsupported && <XCircle className="w-3.5 h-3.5" />}
                    {isAnalogy && <Sparkles className="w-3.5 h-3.5" />}
                    {isSupported ? "Supported" : isPartial ? "Partly Supported" : isUnsupported ? "Not Supported" : "Analogy"}
                  </span>
                </div>
                <div className="text-xs md:text-sm text-slate-300 bg-black/30 p-2.5 rounded-xl flex items-start gap-2 leading-relaxed">
                  <ArrowRight className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
                  <span>{claim.reason || "Evaluated directly against cited passages."}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
