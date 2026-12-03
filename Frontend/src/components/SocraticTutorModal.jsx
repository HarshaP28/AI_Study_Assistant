import React, { useState, useEffect, useRef } from "react";
import {
  Sparkles,
  Award,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  Mic,
  MicOff,
  X,
  Loader2,
  BookOpen,
  GraduationCap
} from "lucide-react";
import { StudyAPI } from "../utils/api";

export default function SocraticTutorModal({ isOpen, onClose, topic, subject, onToast }) {
  const [loading, setLoading] = useState(false);
  const [evaluating, setEvaluating] = useState(false);
  const [diagnostic, setDiagnostic] = useState(null);
  const [studentAnswer, setStudentAnswer] = useState("");
  const [evaluation, setEvaluation] = useState(null);
  const [listening, setListening] = useState(false);

  const recognitionRef = useRef(null);
  const isListeningRef = useRef(false);
  const fullTranscriptRef = useRef("");

  useEffect(() => {
    if (!isOpen || !topic) return;
    initSocratic();
  }, [isOpen, topic, subject]);

  async function initSocratic() {
    setLoading(true);
    setDiagnostic(null);
    setEvaluation(null);
    setStudentAnswer("");
    try {
      const data = await StudyAPI.startSocratic(topic, subject === "All subjects" ? null : subject);
      setDiagnostic(data);
    } catch (err) {
      onToast("Could not start Socratic session: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function submitEvaluation() {
    if (!studentAnswer.trim() || studentAnswer.trim().length < 5) {
      onToast("Please provide a more complete explanation.", "error");
      return;
    }

    setEvaluating(true);
    try {
      const res = await StudyAPI.evaluateSocratic(
        topic,
        diagnostic?.diagnostic_question || topic,
        studentAnswer.trim(),
        subject === "All subjects" ? null : subject
      );
      setEvaluation(res);
      onToast("Evaluation complete!", "success");
    } catch (err) {
      onToast(err.message, "error");
    } finally {
      setEvaluating(false);
    }
  }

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
      fullTranscriptRef.current = studentAnswer;

      recognition.onstart = () => {
        setListening(true);
        onToast("Dictating answer continuously. Speak freely without cutting off.", "info");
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
        setStudentAnswer(finalStr + (interim ? " " + interim : ""));
      };

      recognition.onerror = (event) => {
        if (event.error === "no-speech") {
          return;
        }
        console.warn("Socratic speech error:", event.error);
      };

      recognition.onend = () => {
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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in">
      <div
        className="w-full max-w-2xl rounded-3xl border border-white/10 bg-slate-900 shadow-2xl overflow-hidden flex flex-col max-h-[88vh] text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-purple-600 to-indigo-600 flex items-center justify-center text-white shadow-lg shadow-purple-600/25">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base md:text-lg font-bold text-white">Socratic Oral Examination</h3>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  Active Recall
                </span>
              </div>
              <p className="text-xs md:text-sm text-slate-400">
                Test your genuine understanding against textbook passages with an AI Professor
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6 md:p-8 space-y-6">
          {loading ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-400">
              <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
              <p className="text-sm md:text-base font-semibold">
                Formulating diagnostic exam question from your textbooks...
              </p>
            </div>
          ) : !evaluation ? (
            /* Question & Answer Input Phase */
            <div className="space-y-6 animate-in fade-in">
              <div className="p-6 rounded-3xl bg-indigo-500/10 border border-indigo-500/25 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                    Topic: {topic}
                  </span>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/5 text-slate-300">
                    Oral Question
                  </span>
                </div>
                <h4 className="text-lg md:text-xl font-bold text-white leading-relaxed">
                  "{diagnostic?.diagnostic_question}"
                </h4>
                {diagnostic?.hints?.[0] && (
                  <p className="text-xs md:text-sm text-indigo-300/80 italic">
                    Hint: {diagnostic.hints[0]}
                  </p>
                )}
              </div>

              {/* Answer Box */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs md:text-sm font-bold text-slate-200">
                    Explain in your own words:
                  </label>
                  <button
                    type="button"
                    onClick={handleVoiceInput}
                    className={`flex items-center gap-1.5 px-3 py-1 rounded-xl text-xs font-semibold transition ${
                      listening
                        ? "bg-red-500 text-white animate-pulse"
                        : "bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white"
                    }`}
                  >
                    {listening ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-indigo-400" />}
                    <span>{listening ? "Listening..." : "Dictate Answer"}</span>
                  </button>
                </div>

                <textarea
                  rows={5}
                  value={studentAnswer}
                  onChange={(e) => setStudentAnswer(e.target.value)}
                  placeholder="State the core mechanism, why it behaves this way, and any asymptotic or algorithmic consequences..."
                  className="w-full bg-slate-950 border border-white/15 rounded-2xl p-4 text-sm md:text-base text-white placeholder:text-slate-500 outline-none focus:border-indigo-500/60 leading-relaxed resize-none"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={initSocratic}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold text-slate-400 hover:text-white transition"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Try Different Question</span>
                </button>

                <button
                  disabled={evaluating || studentAnswer.trim().length < 5}
                  onClick={submitEvaluation}
                  className="flex items-center gap-2 px-6 py-3 rounded-2xl bg-indigo-600 hover:bg-indigo-500 text-xs md:text-sm font-bold text-white shadow-lg shadow-indigo-600/30 transition disabled:opacity-40"
                >
                  {evaluating ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                  <span>{evaluating ? "Evaluating against textbooks..." : "Submit for Evaluation"}</span>
                </button>
              </div>
            </div>
          ) : (
            /* Evaluation Results Phase */
            <div className="space-y-6 animate-in fade-in">
              {/* Score Banner */}
              <div className="p-6 rounded-3xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Oral Exam Result</span>
                  <h4 className="text-xl md:text-2xl font-black text-white mt-1">
                    {evaluation.verdict || "Evaluated"}
                  </h4>
                  <p className="text-xs md:text-sm text-slate-400 mt-1">{evaluation.textbook_reference}</p>
                </div>
                <div className="flex flex-col items-center justify-center p-4 rounded-2xl bg-indigo-500/15 border border-indigo-500/30">
                  <span className="text-3xl md:text-4xl font-black text-indigo-300">
                    {evaluation.mastery_score}%
                  </span>
                  <span className="text-[10px] font-bold text-indigo-400 uppercase mt-0.5">Mastery Score</span>
                </div>
              </div>

              {/* What You Got Right */}
              {evaluation.what_you_got_right && (
                <div className="p-4 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 space-y-1.5">
                  <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs md:text-sm">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>What You Demonstrated Accurately:</span>
                  </div>
                  <p className="text-xs md:text-sm text-emerald-200 leading-relaxed font-medium">
                    {evaluation.what_you_got_right}
                  </p>
                </div>
              )}

              {/* Missing Nuances */}
              {evaluation.missing_nuances && (
                <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/25 space-y-1.5">
                  <div className="flex items-center gap-2 text-amber-400 font-bold text-xs md:text-sm">
                    <AlertTriangle className="w-4 h-4" />
                    <span>Nuances Omitted or Misconceptions:</span>
                  </div>
                  <p className="text-xs md:text-sm text-amber-200 leading-relaxed font-medium">
                    {evaluation.missing_nuances}
                  </p>
                </div>
              )}

              {/* Follow-up Question */}
              {evaluation.follow_up_challenge && (
                <div className="p-4 rounded-2xl bg-purple-500/10 border border-purple-500/25 space-y-2">
                  <div className="flex items-center gap-2 text-purple-400 font-bold text-xs md:text-sm">
                    <Sparkles className="w-4 h-4" />
                    <span>Next Level Challenge:</span>
                  </div>
                  <p className="text-xs md:text-sm text-purple-200 leading-relaxed italic">
                    "{evaluation.follow_up_challenge}"
                  </p>
                </div>
              )}

              {/* Actions */}
              <div className="flex items-center justify-between pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEvaluation(null);
                    setStudentAnswer("");
                  }}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-xs md:text-sm font-semibold text-slate-300 hover:text-white transition"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Retry Answer</span>
                </button>

                <button
                  type="button"
                  onClick={initSocratic}
                  className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs md:text-sm font-bold text-white shadow-lg shadow-indigo-600/30 transition"
                >
                  <span>Next Concept Question</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

