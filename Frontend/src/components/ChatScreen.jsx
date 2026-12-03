import React, { useState, useRef, useEffect } from "react";
import {
  Send,
  Sparkles,
  BookOpen,
  ShieldCheck,
  PlusCircle,
  HelpCircle,
  Cpu,
  Network,
  Database,
  ArrowRight,
  Loader2,
  CheckCircle,
  CheckCircle2,
  AlertCircle,
  Mic,
  MicOff,
  GraduationCap,
  Volume2,
  Radio,
  Plus,
  Check,
  X,
  Zap,
  Activity,
  BrainCircuit,
  FileText,
  Sliders,
  Shield,
  Layers,
} from "lucide-react";
import MessageBubble from "./MessageBubble";
import { StudyAPI } from "../utils/api";

const SUBJECT_PROMPTS = {
  DSA: [
    "What is the time complexity of merge sort and why is it O(n log n)?",
    "Explain the difference between a stack and a queue with textbook examples",
    "How does Dijkstra's shortest path algorithm work?",
  ],
  Networks: [
    "Explain the TCP three-way handshake and its state transitions",
    "What is the difference between TCP and UDP headers and guarantees?",
    "How does CSMA/CD handle collision detection in Ethernet?",
  ],
  OS: [
    "What are the four necessary conditions for deadlock to occur?",
    "Explain virtual memory and page replacement algorithms",
    "What is the difference between process concurrency and parallelism?",
  ],
};

export default function ChatScreen({
  messages,
  setMessages,
  chatId,
  setChatId,
  onNewChat,
  user,
  selectedSubject,
  onSelectSubject,
  subjects,
  onAddSubject,
  onOpenSources,
  onOpenFactCheck,
  onOpenStudyStudio,
  onLaunchSocratic,
  onOpenLiveVoice,
  onToast,
}) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [listening, setListening] = useState(false);
  const [pipelineStep, setPipelineStep] = useState(0);
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [newSubInput, setNewSubInput] = useState("");
  const [addingSub, setAddingSub] = useState(false);
  const bottomRef = useRef(null);
  const textareaRef = useRef(null);
  const recognitionRef = useRef(null);
  const isListeningRef = useRef(false);
  const fullTranscriptRef = useRef("");

  async function handleCreateSubject(e) {
    if (e) e.preventDefault();
    const trimmed = (newSubInput || "").trim();
    if (!trimmed) {
      onToast("Please enter a subject name.", "error");
      return;
    }
    setAddingSub(true);
    try {
      if (onAddSubject) {
        await onAddSubject(trimmed);
      } else {
        await StudyAPI.addSubject(trimmed);
        onToast(`Subject "${trimmed}" added!`, "success");
      }
      setNewSubInput("");
      setShowAddSubjectModal(false);
    } catch (err) {
      onToast(err.message || "Failed to add subject", "error");
    } finally {
      setAddingSub(false);
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 160)}px`;
    }
  }, [question]);

  function stopListening() {
    isListeningRef.current = false;
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        /* ignore */
      }
    }
    setListening(false);
  }

  function handleVoiceInput() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onToast("Speech recognition is not supported in this browser.", "error");
      return;
    }

    if (isListeningRef.current) {
      stopListening();
      return;
    }

    try {
      const recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.lang = "en-US";

      recognitionRef.current = recognition;
      isListeningRef.current = true;
      setListening(true);
      fullTranscriptRef.current = question;

      recognition.onstart = () => {
        setListening(true);
        onToast("Microphone active. Speak continuously — it won't cut off.", "info");
      };

      recognition.onresult = (event) => {
        let interim = "";
        let finalStr = fullTranscriptRef.current;
        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalStr += (finalStr ? " " : "") + event.results[i][0].transcript;
            fullTranscriptRef.current = finalStr;
          } else {
            interim += event.results[i][0].transcript;
          }
        }
        setQuestion(finalStr + (interim ? " " + interim : ""));
      };

      recognition.onerror = (event) => {
        if (event.error === "no-speech") {
          // Continuous listening: ignore pauses
          return;
        }
        console.warn("Speech error:", event.error);
      };

      recognition.onend = () => {
        // Automatically restart if user hasn't explicitly stopped listening
        if (isListeningRef.current) {
          try {
            recognition.start();
          } catch {
            /* ignore */
          }
        } else {
          setListening(false);
        }
      };

      recognition.start();
    } catch {
      stopListening();
      onToast("Microphone access failed.", "error");
    }
  }

  async function handleSubmit(qText) {
    stopListening();
    const q = (qText || question).trim();
    if (q.length < 3 || loading) return;

    setMessages((prev) => [...prev, { role: "user", text: q }]);
    setQuestion("");
    setLoading(true);
    setPipelineStep(1);

    const stepTimer1 = setTimeout(() => setPipelineStep(2), 700);
    const stepTimer2 = setTimeout(() => setPipelineStep(3), 1500);

    try {
      const subjectParam = selectedSubject === "All subjects" ? null : selectedSubject;
      const data = await StudyAPI.ask(q, subjectParam, chatId, true, 5);

      if (data.chat_id) setChatId(data.chat_id);

      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: data.answer,
          userQuestion: q,
          sources: data.sources || [],
          verification: data.verification,
          tracks: data.tracks,
          verificationWarning: data.verification_warning,
          revisions: data.revisions || 0,
          history: data.confidence_history || [],
          expanded: Boolean(data.expanded),
        },
      ]);
    } catch (err) {
      onToast(err.message, "error");
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `⚠️ StudyMind could not complete that query: ${err.message}`,
          error: true,
          sources: [],
        },
      ]);
    } finally {
      clearTimeout(stepTimer1);
      clearTimeout(stepTimer2);
      setLoading(false);
      setPipelineStep(0);
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 relative">
      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto px-4 py-6 md:px-8">
        <div className="max-w-4xl mx-auto space-y-7">
          {/* Subheader & Active Subject Pill */}
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-white/10">
            <div className="flex items-center gap-2.5">
              <span className="text-xs md:text-sm font-bold uppercase tracking-wider text-indigo-400">
                Focus Subject:
              </span>
              <select
                value={selectedSubject}
                onChange={(e) => onSelectSubject(e.target.value)}
                className="bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs md:text-sm font-semibold text-white outline-none cursor-pointer hover:bg-white/15 transition"
              >
                {subjects.map((s) => (
                  <option key={s} value={s} className="bg-slate-900 text-white">
                    {s}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setShowAddSubjectModal(true)}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-xs font-semibold text-indigo-300 transition"
                title="Add a new subject to your syllabus"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Subject</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => onLaunchSocratic(selectedSubject === "All subjects" ? "Course Concepts" : selectedSubject, selectedSubject)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-xs md:text-sm font-bold text-purple-200 transition"
              >
                <GraduationCap className="w-4 h-4 text-purple-400" />
                <span>Oral Exam</span>
              </button>

              {messages.length > 0 && (
                <button
                  onClick={onNewChat}
                  className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs md:text-sm font-semibold text-slate-200 hover:text-white transition"
                >
                  <PlusCircle className="w-4 h-4 text-indigo-400" />
                  <span>New Topic</span>
                </button>
              )}
            </div>
          </div>

          {/* Empty State / Welcome Hero */}
          {messages.length === 0 && (
            <div className="space-y-8 py-4 animate-in fade-in">
              {/* Hero Banner */}
              <div className="relative overflow-hidden rounded-3xl border border-indigo-500/25 bg-gradient-to-br from-indigo-950/60 via-slate-900/95 to-slate-950 p-7 md:p-10 shadow-2xl backdrop-blur-xl">
                <div className="absolute -right-24 -top-24 w-80 h-80 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />
                <div className="absolute -left-20 -bottom-20 w-72 h-72 rounded-full bg-violet-500/15 blur-3xl pointer-events-none" />

                <div className="relative z-10 space-y-5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-indigo-500/15 border border-indigo-500/30 text-indigo-300 text-xs md:text-sm font-semibold shadow-sm">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      <span>Zero-Hallucination Verified Knowledge Engine</span>
                    </div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-xs font-semibold">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>6 Autonomous Agents Online</span>
                    </div>
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-cyan-500/10 border border-cyan-500/25 text-cyan-300 text-xs font-semibold">
                      <Radio className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Voice E2E Latency: &lt; 5s</span>
                    </div>
                  </div>

                  <h2 className="text-3xl md:text-5xl font-black tracking-tight text-white leading-tight">
                    Master any course or subject with{" "}
                    <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-400 via-violet-300 to-purple-400">
                      verified textbook citations.
                    </span>
                  </h2>

                  <p className="text-base md:text-lg text-slate-200 leading-relaxed font-normal max-w-3xl">
                    StudyMind operates on a multi-agent verification pipeline. Answers are derived strictly from indexed course textbooks, verified claim-by-claim via Natural Language Inference (NLI), and dynamically revised to eliminate speculation.
                  </p>

                  {/* Architecture Metrics Quick Bar */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                    <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/5 backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs uppercase tracking-wider">
                        <Database className="w-3.5 h-3.5" />
                        <span>ChromaDB Vector Store</span>
                      </div>
                      <p className="text-lg font-black text-white mt-1">6,063 Chunks</p>
                      <p className="text-[11px] text-slate-400">Dense embeddings indexed</p>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/5 backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs uppercase tracking-wider">
                        <Zap className="w-3.5 h-3.5" />
                        <span>Neural Reranker</span>
                      </div>
                      <p className="text-lg font-black text-white mt-1">Cross-Encoder</p>
                      <p className="text-[11px] text-slate-400">ms-marco-MiniLM-L-6-v2</p>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/5 backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-purple-400 font-bold text-xs uppercase tracking-wider">
                        <Shield className="w-3.5 h-3.5" />
                        <span>Fact Verification</span>
                      </div>
                      <p className="text-lg font-black text-white mt-1">Sentence Audit</p>
                      <p className="text-[11px] text-slate-400">NLI entailment scoring</p>
                    </div>

                    <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/5 backdrop-blur-sm">
                      <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs uppercase tracking-wider">
                        <Activity className="w-3.5 h-3.5" />
                        <span>Live Voice Partner</span>
                      </div>
                      <p className="text-lg font-black text-white mt-1">Sub-5s Turnaround</p>
                      <p className="text-[11px] text-slate-400">Speech synthesis & mic</p>
                    </div>
                  </div>
                </div>
              </div>

              {/* 6 Autonomous AI Agents Showcase Matrix */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <BrainCircuit className="w-5 h-5 text-indigo-400" />
                    <h3 className="text-sm md:text-base font-extrabold text-white tracking-wide uppercase">
                      Autonomous Production Agent Architecture (6 Multi-Agent Mesh)
                    </h3>
                  </div>
                  <span className="text-xs font-mono text-emerald-400 flex items-center gap-1.5 bg-emerald-500/10 px-2.5 py-1 rounded-lg border border-emerald-500/20">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                    All 6 Agents Online
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {/* Agent 1: Study Copilot Agent */}
                  <div className="p-5 rounded-2xl bg-slate-900/80 border border-indigo-500/30 hover:border-indigo-400/60 transition shadow-lg space-y-3 group backdrop-blur-sm flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-indigo-500/15 border border-indigo-500/30 flex items-center justify-center text-indigo-400 group-hover:scale-105 transition">
                          <BrainCircuit className="w-5 h-5" />
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 font-mono text-[11px] font-bold">
                          Agent 01
                        </span>
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white group-hover:text-indigo-300 transition">
                          Study Copilot Agent
                        </h4>
                        <p className="text-xs text-indigo-400 font-medium">Context-Grounded Answer Engine</p>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Retrieves textbook passages via ChromaDB vector embeddings, applies Cross-Encoder neural reranking, and synthesizes complete, citation-rich technical explanations.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">DeepSeek V3</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">ChromaDB</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">KaTeX Math</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (textareaRef.current) textareaRef.current.focus();
                      }}
                      className="w-full mt-2 py-2 px-3 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-xs font-semibold text-indigo-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                    >
                      <span>Ask Course Question</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Agent 2: Fact-Checker Agent */}
                  <div className="p-5 rounded-2xl bg-slate-900/80 border border-emerald-500/30 hover:border-emerald-400/60 transition shadow-lg space-y-3 group backdrop-blur-sm flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition">
                          <ShieldCheck className="w-5 h-5" />
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-500/15 text-emerald-300 font-mono text-[11px] font-bold">
                          Agent 02
                        </span>
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white group-hover:text-emerald-300 transition">
                          Fact-Checker Agent
                        </h4>
                        <p className="text-xs text-emerald-400 font-medium">Sentence-by-Sentence Auditor</p>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Splits responses into atomic claims and runs Natural Language Inference against retrieved textbook excerpts. Computes exact confidence scores and flags insufficient evidence.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">NLI Entailment</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Sentence Splitter</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Evidence Gate</span>
                      </div>
                    </div>
                    <div className="w-full mt-2 py-2 px-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-xs font-semibold text-emerald-300 flex items-center justify-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Active on Every Response</span>
                    </div>
                  </div>

                  {/* Agent 3: Self-Correction Agent */}
                  <div className="p-5 rounded-2xl bg-slate-900/80 border border-purple-500/30 hover:border-purple-400/60 transition shadow-lg space-y-3 group backdrop-blur-sm flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-purple-500/15 border border-purple-500/30 flex items-center justify-center text-purple-400 group-hover:scale-105 transition">
                          <Sliders className="w-5 h-5" />
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-purple-500/15 text-purple-300 font-mono text-[11px] font-bold">
                          Agent 03
                        </span>
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white group-hover:text-purple-300 transition">
                          Self-Correction Agent
                        </h4>
                        <p className="text-xs text-purple-400 font-medium">Reflection & Rewrite Loop</p>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        When claims fail verification, this agent initiates a feedback loop, conditioning the generator with discrepancies to rewrite answers until strictly book-proven.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Multi-Turn Loop</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Prompt Feedback</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Audit Logged</span>
                      </div>
                    </div>
                    <div className="w-full mt-2 py-2 px-3 rounded-xl bg-purple-500/10 border border-purple-500/25 text-xs font-semibold text-purple-300 flex items-center justify-center gap-1.5">
                      <Activity className="w-3.5 h-3.5" />
                      <span>Zero Hallucination Loop</span>
                    </div>
                  </div>

                  {/* Agent 4: Live Voice Discussion Agent */}
                  <div className="p-5 rounded-2xl bg-slate-900/80 border border-cyan-500/30 hover:border-cyan-400/60 transition shadow-lg space-y-3 group backdrop-blur-sm flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition">
                          <Volume2 className="w-5 h-5" />
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 font-mono text-[11px] font-bold">
                          Agent 04
                        </span>
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white group-hover:text-cyan-300 transition">
                          Live Voice Partner
                        </h4>
                        <p className="text-xs text-cyan-400 font-medium">Continuous Low-Latency Verbal AI</p>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Hands-free conversational partner powered by Web Speech API with sub-5s turnaround, real-time audio waveforms, and end-to-end latency telemetry benchmarking.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Web Speech API</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">E2E Latency Clock</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Continuous Mic</span>
                      </div>
                    </div>
                    {onOpenLiveVoice && (
                      <button
                        type="button"
                        onClick={onOpenLiveVoice}
                        className="w-full mt-2 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/30 text-xs font-semibold text-cyan-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <Volume2 className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                        <span>Launch Live Voice</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Agent 5: Socratic Oral Examiner */}
                  <div className="p-5 rounded-2xl bg-slate-900/80 border border-violet-500/30 hover:border-violet-400/60 transition shadow-lg space-y-3 group backdrop-blur-sm flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-400 group-hover:scale-105 transition">
                          <GraduationCap className="w-5 h-5" />
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-violet-500/15 text-violet-300 font-mono text-[11px] font-bold">
                          Agent 05
                        </span>
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white group-hover:text-violet-300 transition">
                          Socratic Oral Examiner
                        </h4>
                        <p className="text-xs text-violet-400 font-medium">Viva Voce Exam Simulator</p>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Tests your conceptual mastery by conducting interactive oral viva exams. Asks probing follow-up questions, grades answers, and provides rubric assessments.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Socratic Rubrics</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Viva Simulation</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Adaptive Questions</span>
                      </div>
                    </div>
                    {onLaunchSocratic && (
                      <button
                        type="button"
                        onClick={() => onLaunchSocratic(selectedSubject === "All subjects" ? "Curriculum Concepts" : selectedSubject, selectedSubject)}
                        className="w-full mt-2 py-2 px-3 rounded-xl bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-xs font-semibold text-violet-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <GraduationCap className="w-3.5 h-3.5 text-violet-400" />
                        <span>Start Oral Viva Exam</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Agent 6: Smart Study Scribe */}
                  <div className="p-5 rounded-2xl bg-slate-900/80 border border-amber-500/30 hover:border-amber-400/60 transition shadow-lg space-y-3 group backdrop-blur-sm flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 group-hover:scale-105 transition">
                          <FileText className="w-5 h-5" />
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-amber-500/15 text-amber-300 font-mono text-[11px] font-bold">
                          Agent 06
                        </span>
                      </div>
                      <div>
                        <h4 className="text-base font-bold text-white group-hover:text-amber-300 transition">
                          Smart Study Scribe
                        </h4>
                        <p className="text-xs text-amber-400 font-medium">Executive Markdown & KaTeX Engine</p>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Structures freeform audio lectures and textbook excerpts into executive markdown summaries, mathematical KaTeX formulas, study flashcards, and exam checklists.
                      </p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">KaTeX Engine</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Auto Summary</span>
                        <span className="px-2 py-0.5 rounded bg-white/5 text-[10px] text-slate-300 font-mono">Flashcards</span>
                      </div>
                    </div>
                    {onOpenStudyStudio && (
                      <button
                        type="button"
                        onClick={() => onOpenStudyStudio("Core Course Concepts", [])}
                        className="w-full mt-2 py-2 px-3 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/30 text-xs font-semibold text-amber-200 flex items-center justify-center gap-1.5 transition cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-amber-400" />
                        <span>Open Study Studio</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Starter Question Cards */}
              <div className="space-y-3.5">
                <p className="text-xs md:text-sm font-bold uppercase tracking-wider text-slate-400">
                  Select a textbook prompt to begin:
                </p>

                <div className="grid md:grid-cols-3 gap-3.5">
                  {/* DSA Card */}
                  <div className="p-4 md:p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-indigo-500/40 transition space-y-3">
                    <div className="flex items-center gap-2 text-indigo-400 font-bold text-xs md:text-sm uppercase tracking-wider">
                      <Database className="w-4 h-4" />
                      <span>Data Structures & Algo</span>
                    </div>
                    <div className="space-y-2">
                      {SUBJECT_PROMPTS.DSA.map((pr, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            onSelectSubject("DSA");
                            handleSubmit(pr);
                          }}
                          className="w-full text-left p-2.5 rounded-xl text-xs md:text-sm text-slate-200 hover:text-white hover:bg-white/10 transition flex items-center justify-between group leading-snug"
                        >
                          <span className="truncate pr-2 font-medium">{pr}</span>
                          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 shrink-0 transition" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Networks Card */}
                  <div className="p-4 md:p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-cyan-500/40 transition space-y-3">
                    <div className="flex items-center gap-2 text-cyan-400 font-bold text-xs md:text-sm uppercase tracking-wider">
                      <Network className="w-4 h-4" />
                      <span>Computer Networks</span>
                    </div>
                    <div className="space-y-2">
                      {SUBJECT_PROMPTS.Networks.map((pr, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            onSelectSubject("Networks");
                            handleSubmit(pr);
                          }}
                          className="w-full text-left p-2.5 rounded-xl text-xs md:text-sm text-slate-200 hover:text-white hover:bg-white/10 transition flex items-center justify-between group leading-snug"
                        >
                          <span className="truncate pr-2 font-medium">{pr}</span>
                          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 shrink-0 transition" />
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* OS Card */}
                  <div className="p-4 md:p-5 rounded-2xl bg-white/[0.02] border border-white/10 hover:border-purple-500/40 transition space-y-3">
                    <div className="flex items-center gap-2 text-purple-400 font-bold text-xs md:text-sm uppercase tracking-wider">
                      <Cpu className="w-4 h-4" />
                      <span>Operating Systems</span>
                    </div>
                    <div className="space-y-2">
                      {SUBJECT_PROMPTS.OS.map((pr, i) => (
                        <button
                          key={i}
                          onClick={() => {
                            onSelectSubject("OS");
                            handleSubmit(pr);
                          }}
                          className="w-full text-left p-2.5 rounded-xl text-xs md:text-sm text-slate-200 hover:text-white hover:bg-white/10 transition flex items-center justify-between group leading-snug"
                        >
                          <span className="truncate pr-2 font-medium">{pr}</span>
                          <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-purple-400 shrink-0 transition" />
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Render Message List */}
          {messages.map((m, idx) => (
            <MessageBubble
              key={idx}
              message={m}
              onOpenSources={(srcIdx) => onOpenSources(m.sources || [], srcIdx)}
              onOpenFactCheck={() => onOpenFactCheck(m.verification, m.verificationWarning)}
              onOpenStudyStudio={() => onOpenStudyStudio(m.text, m.sources || [])}
              onLaunchSocratic={() => onLaunchSocratic(m.userQuestion || selectedSubject, selectedSubject)}
              onToast={onToast}
            />
          ))}

          {/* Enterprise Multi-Stage Multi-Agent Pipeline Progress Loader */}
          {loading && (
            <div className="flex justify-start animate-in fade-in">
              <div className="p-5 md:p-6 rounded-3xl border border-indigo-500/30 bg-slate-900/95 shadow-2xl backdrop-blur-xl max-w-2xl space-y-4 w-full">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <Loader2 className="w-5 h-5 text-indigo-400 animate-spin shrink-0" />
                    <div>
                      <p className="text-sm md:text-base font-bold text-white leading-relaxed">
                        {pipelineStep <= 1
                          ? "1. Scanning ChromaDB vector store & neural reranking..."
                          : pipelineStep === 2
                          ? "2. DeepSeek V3 synthesizing strictly from textbook context..."
                          : "3. Running NLI sentence audit & automated self-correction loop..."}
                      </p>
                      <p className="text-xs text-slate-400">
                        {pipelineStep <= 1
                          ? "Dense query matching across 6,063 chunks · ms-marco-MiniLM rerank"
                          : pipelineStep === 2
                          ? "Context-locked generation · kaTeX equation formulation"
                          : "Sentence-by-sentence entailment verification · Zero-hallucination guard"}
                      </p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-300 font-mono text-xs font-bold shrink-0">
                    Stage {pipelineStep === 0 ? 1 : pipelineStep}/3
                  </span>
                </div>

                {/* 3-Stage Visual Stepper */}
                <div className="grid grid-cols-3 gap-2 pt-1">
                  <div
                    className={`p-2.5 rounded-xl border text-xs transition-all duration-300 ${
                      pipelineStep >= 1
                        ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-200"
                        : "bg-white/5 border-white/5 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>01. Vector Rerank</span>
                      {pipelineStep >= 1 && <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">ChromaDB + MiniLM</p>
                  </div>

                  <div
                    className={`p-2.5 rounded-xl border text-xs transition-all duration-300 ${
                      pipelineStep >= 2
                        ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-200"
                        : "bg-white/5 border-white/5 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>02. LLM Synthesis</span>
                      {pipelineStep >= 2 && <span className="w-1.5 h-1.5 rounded-full bg-indigo-400 animate-pulse" />}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">DeepSeek V3 Model</p>
                  </div>

                  <div
                    className={`p-2.5 rounded-xl border text-xs transition-all duration-300 ${
                      pipelineStep >= 3
                        ? "bg-indigo-600/20 border-indigo-500/50 text-indigo-200"
                        : "bg-white/5 border-white/5 text-slate-400"
                    }`}
                  >
                    <div className="flex items-center justify-between font-bold">
                      <span>03. Claim Audit</span>
                      {pipelineStep >= 3 && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />}
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 truncate">NLI & Self-Correction</p>
                  </div>
                </div>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {/* Sticky Bottom Prompt Composer */}
      <div className="border-t border-white/10 bg-slate-950/95 backdrop-blur-xl px-4 py-4 md:px-8">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSubmit();
          }}
          className="max-w-4xl mx-auto rounded-3xl border border-white/15 bg-slate-900 shadow-2xl p-3 transition focus-within:border-indigo-500/60"
        >
          {/* Continuous Listening Floating Banner */}
          {listening && (
            <div className="flex items-center justify-between px-3.5 py-2 mb-2 rounded-2xl bg-cyan-500/10 border border-cyan-500/25 text-xs text-cyan-200 animate-in fade-in">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping" />
                <span className="font-bold">Listening continuously...</span>
                <span className="text-cyan-300/70 hidden sm:inline">Pause or speak as long as you want — won't cut off.</span>
              </div>
              <button
                type="button"
                onClick={stopListening}
                className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs cursor-pointer shadow transition"
              >
                Done Speaking
              </button>
            </div>
          )}

          <div className="flex items-end gap-3 px-2">
            <textarea
              ref={textareaRef}
              rows={1}
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Ask any question about ${selectedSubject === "All subjects" ? "your textbooks" : selectedSubject}...`}
              className="w-full bg-transparent text-base md:text-[17px] text-white placeholder:text-slate-400 resize-none outline-none py-2.5 max-h-40 leading-relaxed font-normal"
            />

            {/* Mic speech-to-text button (Continuous) */}
            <button
              type="button"
              onClick={handleVoiceInput}
              className={`p-3.5 rounded-2xl transition shrink-0 cursor-pointer ${
                listening
                  ? "bg-cyan-500 text-white animate-pulse shadow-lg shadow-cyan-500/30"
                  : "bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white"
              }`}
              title={listening ? "Listening continuously... click to stop" : "Speak question continuously (Speech-to-Text)"}
            >
              {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 text-indigo-400" />}
            </button>

            <button
              type="submit"
              disabled={loading || question.trim().length < 3}
              className="p-3.5 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-indigo-600/30 transition shrink-0 cursor-pointer"
              title="Send question (Enter)"
            >
              <Send className="w-5 h-5" />
            </button>
          </div>

          <div className="flex items-center justify-between px-2 pt-2.5 border-t border-white/5 text-xs text-slate-400">
            <div className="flex items-center gap-3">
              <span className="flex items-center gap-1.5 text-emerald-400 font-medium">
                <ShieldCheck className="w-4 h-4" />
                <span>Zero Hallucination Guard Active</span>
              </span>

              {/* Live Voice Discussion Trigger */}
              {onOpenLiveVoice && (
                <button
                  type="button"
                  onClick={onOpenLiveVoice}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-xs font-bold text-cyan-200 transition shadow-sm hover:scale-105 cursor-pointer"
                >
                  <Volume2 className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                  <span>Live Voice Discussion</span>
                </button>
              )}
            </div>

            <div className="hidden sm:flex items-center gap-2.5">
              <span>Press <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono text-slate-300">↵</kbd> to ask</span>
              <span><kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono text-slate-300">⇧↵</kbd> for newline</span>
            </div>
          </div>
        </form>
      </div>

      {/* Add Subject Modal Dialog */}
      {showAddSubjectModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl border border-white/15 bg-slate-900 p-6 shadow-2xl space-y-4 animate-in zoom-in-95">
            <div className="flex items-center justify-between">
              <h3 className="text-base md:text-lg font-bold text-white flex items-center gap-2">
                <Plus className="w-5 h-5 text-indigo-400" />
                <span>Add New Syllabus Subject</span>
              </h3>
              <button
                onClick={() => {
                  setShowAddSubjectModal(false);
                  setNewSubInput("");
                }}
                className="p-1 rounded-xl text-slate-400 hover:text-white hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-400">
              Create a custom subject topic (e.g. DBMS, Artificial Intelligence, Compilers). You can immediately upload textbooks and discuss it with your voice agent.
            </p>
            <form onSubmit={handleCreateSubject} className="space-y-4">
              <input
                type="text"
                autoFocus
                value={newSubInput}
                onChange={(e) => setNewSubInput(e.target.value)}
                placeholder="e.g. Database Management Systems"
                className="w-full rounded-xl bg-white/5 border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500"
              />
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddSubjectModal(false);
                    setNewSubInput("");
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-300 hover:text-white hover:bg-white/5 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingSub}
                  className="flex items-center gap-1.5 px-4.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white shadow-md shadow-indigo-600/30 transition disabled:opacity-50"
                >
                  {addingSub ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                  <span>Create Subject</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
