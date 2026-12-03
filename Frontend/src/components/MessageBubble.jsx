import React, { useState } from "react";
import katex from "katex";
import {
  ShieldCheck,
  AlertTriangle,
  XCircle,
  Copy,
  Check,
  BookOpen,
  CheckCircle2,
  Volume2,
  VolumeX,
  Sparkles,
  Layers,
  ArrowRight,
  ChevronDown,
  Scale,
  Loader2,
  GraduationCap,
  Clock,
} from "lucide-react";
import { StudyAPI } from "../utils/api";

// Markdown and Code Formatter
function FormattedContent({ text, onCitationClick }) {
  if (!text) return null;

  const lines = text.split("\n");
  const elements = [];
  let inCodeBlock = false;
  let codeBuffer = [];
  let codeLang = "";

  lines.forEach((line, lineIdx) => {
    if (line.trim().startsWith("```")) {
      if (inCodeBlock) {
        const codeText = codeBuffer.join("\n");
        elements.push(
          <CodeBlock key={`code-${lineIdx}`} code={codeText} language={codeLang} />
        );
        codeBuffer = [];
        inCodeBlock = false;
        codeLang = "";
      } else {
        inCodeBlock = true;
        codeLang = line.trim().slice(3).trim() || "code";
      }
      return;
    }

    if (inCodeBlock) {
      codeBuffer.push(line);
      return;
    }

    if (line.startsWith("### ")) {
      elements.push(
        <h4 key={`h3-${lineIdx}`} className="text-lg md:text-xl font-bold text-white mt-4 mb-2 tracking-tight">
          {renderInline(line.slice(4), onCitationClick)}
        </h4>
      );
      return;
    }
    if (line.startsWith("## ")) {
      elements.push(
        <h3 key={`h2-${lineIdx}`} className="text-xl md:text-2xl font-extrabold text-white mt-5 mb-3 tracking-tight">
          {renderInline(line.slice(3), onCitationClick)}
        </h3>
      );
      return;
    }

    if (line.toLowerCase().startsWith("analogy:")) {
      elements.push(
        <div key={`analogy-${lineIdx}`} className="my-3 p-4 rounded-2xl bg-indigo-500/10 border border-indigo-500/25 text-sm md:text-base text-indigo-200 flex items-start gap-3 shadow-inner">
          <Sparkles className="w-5 h-5 text-indigo-400 shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-bold uppercase tracking-wider text-indigo-300 mr-2 text-xs md:text-sm">Educational Analogy:</span>
            {renderInline(line.slice(8).trim(), onCitationClick)}
          </div>
        </div>
      );
      return;
    }

    if (!line.trim()) {
      elements.push(<div key={`sp-${lineIdx}`} className="h-2.5" />);
      return;
    }

    if (line.trim().startsWith("- ") || line.trim().startsWith("* ")) {
      elements.push(
        <div key={`li-${lineIdx}`} className="flex items-start gap-3 text-[15px] md:text-[16.5px] text-slate-100 my-1.5 pl-2 leading-relaxed">
          <span className="w-2 h-2 rounded-full bg-indigo-400 mt-2.5 shrink-0" />
          <div className="flex-1 leading-relaxed">{renderInline(line.trim().slice(2), onCitationClick)}</div>
        </div>
      );
      return;
    }

    elements.push(
      <p key={`p-${lineIdx}`} className="text-[15px] md:text-[16.5px] leading-7 md:leading-8 text-slate-100 my-2 font-normal">
        {renderInline(line, onCitationClick)}
      </p>
    );
  });

  return <div className="space-y-1">{elements}</div>;
}

function CodeBlock({ code, language }) {
  const [copied, setCopied] = useState(false);

  function copyCode() {
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="my-4 rounded-2xl overflow-hidden border border-white/10 bg-slate-950 shadow-xl">
      <div className="px-4 py-2.5 border-b border-white/5 bg-white/[0.03] flex items-center justify-between text-xs md:text-sm font-mono text-slate-400">
        <span className="font-semibold text-indigo-300">{language}</span>
        <button
          onClick={copyCode}
          className="flex items-center gap-1.5 hover:text-white transition px-2.5 py-1 rounded-lg hover:bg-white/10 font-medium"
        >
          {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          {copied ? "Copied" : "Copy Code"}
        </button>
      </div>
      <pre className="p-4 md:p-5 overflow-x-auto text-xs md:text-sm font-mono text-indigo-200 leading-relaxed">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text, onCitationClick) {
  const regex = /(\$\$[^\$]+\$\$|\$[^\$]+\$|\[\d+\]|`[^`]+`|\*\*[^*]+\*\*)/g;
  const parts = text.split(regex);

  return parts.map((part, i) => {
    if (!part) return null;

    if (part.startsWith("$$") && part.endsWith("$$") && part.length > 4) {
      try {
        const mathHtml = katex.renderToString(part.slice(2, -2).trim(), {
          displayMode: true,
          throwOnError: false,
        });
        return (
          <div
            key={i}
            className="my-3 overflow-x-auto py-1 text-indigo-100 flex justify-center"
            dangerouslySetInnerHTML={{ __html: mathHtml }}
          />
        );
      } catch {
        return <code key={i} className="font-mono text-indigo-300">{part}</code>;
      }
    }

    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) {
      try {
        const mathHtml = katex.renderToString(part.slice(1, -1).trim(), {
          displayMode: false,
          throwOnError: false,
        });
        return (
          <span
            key={i}
            className="inline-block px-1 text-indigo-200 align-baseline"
            dangerouslySetInnerHTML={{ __html: mathHtml }}
          />
        );
      } catch {
        return <code key={i} className="font-mono text-indigo-300">{part}</code>;
      }
    }

    const citeMatch = part.match(/^\[(\d+)\]$/);
    if (citeMatch) {
      const citeNum = parseInt(citeMatch[1], 10);
      return (
        <button
          key={i}
          type="button"
          onClick={() => onCitationClick && onCitationClick(citeNum)}
          className="inline-flex items-center justify-center px-2 py-0.5 mx-1 rounded-lg font-mono text-xs md:text-sm font-bold bg-indigo-500/25 text-indigo-300 hover:bg-indigo-500 hover:text-white border border-indigo-500/40 transition-all duration-150 cursor-pointer shadow-sm hover:scale-105 align-baseline"
          title={`Click to inspect cited passage [${citeNum}]`}
        >
          [{citeNum}]
        </button>
      );
    }

    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={i}
          className="px-2 py-0.5 mx-1 rounded-lg font-mono text-xs md:text-sm bg-white/10 text-indigo-200 border border-white/10 font-semibold"
        >
          {part.slice(1, -1)}
        </code>
      );
    }

    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i} className="font-bold text-white tracking-normal">{part.slice(2, -2)}</strong>;
    }

    return <span key={i}>{part}</span>;
  });
}

export default function MessageBubble({
  message,
  onOpenSources,
  onOpenFactCheck,
  onOpenStudyStudio,
  onLaunchSocratic,
  onToast,
}) {
  const [speaking, setSpeaking] = useState(false);
  const [comparingRaw, setComparingRaw] = useState(false);
  const [rawLoading, setRawLoading] = useState(false);
  const [rawResult, setRawResult] = useState(null);

  const isUser = message.role === "user";

  function copyAnswer() {
    navigator.clipboard.writeText(message.text);
    onToast("Answer copied to clipboard!", "success");
  }

  function toggleSpeech() {
    if (!window.speechSynthesis) {
      onToast("Text-to-speech is not supported on this browser.", "error");
      return;
    }

    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
    } else {
      window.speechSynthesis.cancel();
      const speechText = message.text.replace(/\[\d+\]/g, "").replace(/\*\*/g, "");
      const utterance = new SpeechSynthesisUtterance(speechText);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
      setSpeaking(true);
    }
  }

  async function toggleCompareRaw() {
    if (comparingRaw) {
      setComparingRaw(false);
      return;
    }
    setComparingRaw(true);
    if (rawResult) return;

    setRawLoading(true);
    try {
      // Use question text or fallback snippet
      const queryText = message.userQuestion || message.text.slice(0, 150);
      const res = await StudyAPI.compareRaw(queryText);
      setRawResult(res);
    } catch (err) {
      onToast("Could not fetch raw LLM comparison: " + err.message, "error");
    } finally {
      setRawLoading(false);
    }
  }

  if (isUser) {
    return (
      <div className="flex justify-end animate-in fade-in slide-in-from-bottom-2">
        <div className="max-w-[85%] md:max-w-[78%] rounded-3xl rounded-tr-md bg-gradient-to-r from-indigo-600 via-indigo-600 to-indigo-500 px-6 py-4 text-white shadow-xl shadow-indigo-600/25 text-base md:text-[17px] font-medium leading-relaxed">
          {message.text}
        </div>
      </div>
    );
  }

  // Assistant message
  const verification = message.verification;
  const confidence = verification?.confidence;
  const sources = message.sources || [];
  const revisions = message.revisions || 0;
  const scores = (message.history || []).filter((n) => n !== null && n !== undefined);
  const isImproved = revisions > 0 && scores.length > 1;

  return (
    <div className="flex justify-start animate-in fade-in slide-in-from-bottom-2">
      <div className="w-full max-w-[96%] md:max-w-[92%] rounded-3xl rounded-tl-md border border-white/10 bg-slate-900 shadow-2xl p-6 md:p-8 text-slate-100 backdrop-blur-xl space-y-5">
        {/* Verification Status Banner */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-white/10">
          <div className="flex flex-wrap items-center gap-2.5">
            {confidence !== null && confidence !== undefined ? (
              <span
                onClick={onOpenFactCheck}
                className={`cursor-pointer inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs md:text-sm font-bold border transition hover:scale-105 shadow-sm ${
                  verification?.insufficient_evidence || (verification?.claims || []).some((c) => c.verdict === "unsupported") || confidence < 85
                    ? "bg-amber-500/20 text-amber-300 border-amber-500/40"
                    : "bg-emerald-500/20 text-emerald-300 border-emerald-500/30"
                }`}
                title="Click to view detailed sentence fact-check"
              >
                {verification?.insufficient_evidence || (verification?.claims || []).some((c) => c.verdict === "unsupported") || confidence < 85 ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-amber-400" />
                    <span>Insufficient textbook evidence · {confidence}%</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4 text-emerald-400" />
                    <span>Verified by Textbook · {confidence}%</span>
                  </>
                )}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs md:text-sm font-semibold bg-slate-800 text-slate-300 border border-slate-700">
                Grounding Active
              </span>
            )}

            {message.voiceLatency && (
              <span
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono font-semibold bg-cyan-500/15 text-cyan-300 border border-cyan-500/30"
                title={`Speech Transcription: ${message.voiceLatency.transcription}s · AI Synthesis: ${message.voiceLatency.generation}s`}
              >
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>Voice E2E: {message.voiceLatency.total}s</span>
              </span>
            )}

            {isImproved && (
              <span className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs md:text-sm font-semibold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                <Sparkles className="w-3.5 h-3.5 text-purple-400" />
                Self-Corrected ({scores[0]}% → {scores[scores.length - 1]}%)
              </span>
            )}

            {message.expanded && (
              <span className="px-3 py-1.5 rounded-full text-xs md:text-sm font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/30">
                Expanded Query
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs md:text-sm text-slate-400">
            {sources.length > 0 && (
              <button
                onClick={() => onOpenSources(0)}
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl hover:bg-white/10 text-indigo-400 hover:text-indigo-300 font-semibold transition"
              >
                <BookOpen className="w-4 h-4" />
                <span>{sources.length} Cited Passages</span>
              </button>
            )}
          </div>
        </div>

        {/* Answer Content */}
        <div className="prose prose-invert max-w-none text-slate-100 font-normal">
          <FormattedContent
            text={message.text}
            onCitationClick={(citeNum) => {
              const srcIdx = sources.findIndex((s) => s.number === citeNum);
              onOpenSources(srcIdx !== -1 ? srcIdx : 0);
            }}
          />
        </div>

        {/* Discrepancy warning banner */}
        {message.verificationWarning && (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 flex items-start gap-3 text-xs md:text-sm text-amber-200">
            <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <p className="font-bold text-amber-100">Textbook Discrepancy Warning:</p>
              <p className="mt-1 text-amber-300/90">{message.verificationWarning.message || "Passages offer differing details."}</p>
            </div>
          </div>
        )}

        {/* Side-by-Side Raw LLM Comparison Drawer */}
        {comparingRaw && (
          <div className="p-5 rounded-2xl border border-indigo-500/30 bg-slate-950 space-y-4 animate-in fade-in">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Scale className="w-5 h-5 text-indigo-400" />
                <h4 className="text-sm md:text-base font-bold text-white">StudyMind Grounding vs. Raw LLM</h4>
              </div>
              <span className="text-xs font-mono text-slate-400">Architecture Demonstration</span>
            </div>

            {rawLoading ? (
              <div className="py-8 flex items-center justify-center gap-2.5 text-slate-400 text-xs md:text-sm">
                <Loader2 className="w-5 h-5 text-indigo-400 animate-spin" />
                <span>Generating unconstrained raw LLM answer...</span>
              </div>
            ) : rawResult ? (
              <div className="grid md:grid-cols-2 gap-4 text-xs md:text-sm">
                {/* StudyMind Side */}
                <div className="p-4 rounded-xl bg-emerald-950/30 border border-emerald-500/30 space-y-2">
                  <span className="font-bold text-emerald-400 flex items-center gap-1.5 uppercase tracking-wider text-xs">
                    <ShieldCheck className="w-4 h-4" />
                    StudyMind Verified (RAG)
                  </span>
                  <p className="text-slate-200 leading-relaxed font-normal">
                    {message.text.slice(0, 260)}...
                  </p>
                  <div className="pt-2 text-[11px] text-emerald-300/80 space-y-0.5">
                    <p>✓ Strictly bounded by textbook syllabus</p>
                    <p>✓ Exact book and page citations</p>
                    <p>✓ Sentence fact-check verified</p>
                  </div>
                </div>

                {/* Raw LLM Side */}
                <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/30 space-y-2">
                  <span className="font-bold text-red-400 flex items-center gap-1.5 uppercase tracking-wider text-xs">
                    <AlertTriangle className="w-4 h-4" />
                    Raw LLM ({rawResult.model})
                  </span>
                  <p className="text-slate-300 leading-relaxed font-normal">
                    {rawResult.raw_answer?.slice(0, 260)}...
                  </p>
                  <div className="pt-2 text-[11px] text-red-300/80 space-y-0.5">
                    {rawResult.limitations.map((lim, i) => (
                      <p key={i}>⚠ {lim}</p>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}

        {/* Action Toolbar */}
        <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
          {/* Main Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={onOpenStudyStudio}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 via-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-xs md:text-sm font-bold text-white shadow-lg shadow-indigo-600/30 transition hover:scale-102"
            >
              <Layers className="w-4 h-4" />
              <span>Study Studio</span>
            </button>

            {onLaunchSocratic && (
              <button
                onClick={onLaunchSocratic}
                className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 border border-purple-500/30 text-xs md:text-sm font-bold text-purple-200 transition"
              >
                <GraduationCap className="w-4 h-4 text-purple-400" />
                <span>Oral Exam</span>
              </button>
            )}

            <button
              onClick={toggleCompareRaw}
              className={`flex items-center gap-2 px-3.5 py-2.5 rounded-xl border text-xs md:text-sm font-bold transition ${
                comparingRaw
                  ? "bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30"
                  : "bg-white/5 hover:bg-white/10 text-slate-300 border-white/10 hover:text-white"
              }`}
            >
              <Scale className="w-4 h-4 text-indigo-400" />
              <span>{comparingRaw ? "Hide Raw Compare" : "Compare Raw LLM"}</span>
            </button>
          </div>

          {/* Utility buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={toggleSpeech}
              className={`p-2.5 rounded-xl text-xs md:text-sm font-medium transition ${
                speaking
                  ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                  : "bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white"
              }`}
              title={speaking ? "Stop reading aloud" : "Read answer aloud"}
            >
              {speaking ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <button
              onClick={copyAnswer}
              className="p-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white transition"
              title="Copy answer text"
            >
              <Copy className="w-4 h-4" />
            </button>

            {verification && verification.claims && verification.claims.length > 0 && (
              <button
                onClick={onOpenFactCheck}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs md:text-sm font-semibold text-slate-200 hover:text-white transition"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Fact-Check ({verification.claims.length})</span>
              </button>
            )}

            {sources.length > 0 && (
              <button
                onClick={() => onOpenSources(0)}
                className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs md:text-sm font-semibold text-slate-200 hover:text-white transition"
              >
                <BookOpen className="w-4 h-4 text-indigo-400" />
                <span>Sources</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
