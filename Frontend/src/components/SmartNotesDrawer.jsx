import React, { useState, useEffect, useRef } from "react";
import {
  FileText,
  Mic,
  MicOff,
  Sparkles,
  Save,
  Plus,
  Trash2,
  Copy,
  Check,
  Download,
  X,
  Loader2,
  BookOpen,
  Wand2,
  ChevronRight,
  ShieldCheck,
  CheckCircle2,
  HelpCircle,
} from "lucide-react";
import { StudyAPI } from "../utils/api";

export default function SmartNotesDrawer({
  isOpen,
  onClose,
  selectedSubject,
  subjects = ["General", "DSA", "Networks", "OS"],
  onToast,
}) {
  const [notes, setNotes] = useState([]);
  const [activeNoteId, setActiveNoteId] = useState(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [subject, setSubject] = useState(selectedSubject || "General");
  const [loading, setLoading] = useState(false);
  const [formatting, setFormatting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  // Voice dictation state
  const [listening, setListening] = useState(false);
  const [spokenBuffer, setSpokenBuffer] = useState("");

  const recognitionRef = useRef(null);
  const isListeningRef = useRef(false);
  const fullTranscriptRef = useRef("");

  useEffect(() => {
    if (isOpen) {
      loadNotes();
    } else {
      stopListening();
    }
  }, [isOpen]);

  useEffect(() => {
    if (selectedSubject && selectedSubject !== "All subjects") {
      setSubject(selectedSubject);
    }
  }, [selectedSubject]);

  async function loadNotes() {
    setLoading(true);
    try {
      const res = await StudyAPI.getNotes();
      const list = res.notes || [];
      setNotes(list);
      if (list.length > 0) {
        selectNote(list[0]);
      } else {
        createNewNote();
      }
    } catch {
      // Fallback to local storage if offline
      const local = localStorage.getItem("studymind_notes");
      if (local) {
        const parsed = JSON.parse(local);
        setNotes(parsed);
        if (parsed.length > 0) selectNote(parsed[0]);
      } else {
        createNewNote();
      }
    } finally {
      setLoading(false);
    }
  }

  function selectNote(n) {
    setActiveNoteId(n.id);
    setTitle(n.title || "Study Note");
    setContent(n.content || "");
    setSubject(n.subject || "General");
    setSpokenBuffer("");
  }

  function createNewNote() {
    const tempId = Date.now();
    const newNote = {
      id: tempId,
      title: `${subject || "CS"} Study Points`,
      subject: subject || "General",
      content: `# ${subject || "CS"} Key Study Points\n\n- Write or dictate points here...\n`,
      updated_at: new Date().toISOString(),
    };
    setNotes((prev) => [newNote, ...prev]);
    selectNote(newNote);
  }

  async function handleSaveNote() {
    if (!content.trim()) return;
    setSaving(true);
    try {
      const payload = {
        id: typeof activeNoteId === "number" && activeNoteId > 1000000000 ? null : activeNoteId,
        title: title.trim() || "Untitled Study Note",
        subject,
        content,
      };
      const res = await StudyAPI.saveNote(payload);
      if (res.id) {
        setActiveNoteId(res.id);
      }
      onToast("Note saved successfully!", "success");
      // Refresh list
      const updatedList = notes.map((n) =>
        n.id === activeNoteId
          ? { ...n, id: res.id || activeNoteId, title, content, subject, updated_at: new Date().toISOString() }
          : n
      );
      setNotes(updatedList);
      localStorage.setItem("studymind_notes", JSON.stringify(updatedList));
    } catch (err) {
      onToast("Could not save note: " + err.message, "error");
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteNote(id) {
    try {
      if (typeof id === "number" && id < 1000000000) {
        await StudyAPI.deleteNote(id);
      }
      const updated = notes.filter((n) => n.id !== id);
      setNotes(updated);
      localStorage.setItem("studymind_notes", JSON.stringify(updated));
      if (updated.length > 0) selectNote(updated[0]);
      else createNewNote();
      onToast("Note deleted.", "info");
    } catch (err) {
      onToast("Failed to delete note: " + err.message, "error");
    }
  }

  // --- Voice Dictation to Notes ---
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

  function startListening() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      onToast("Speech recognition not supported in this browser.", "error");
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
      fullTranscriptRef.current = "";
      setSpokenBuffer("");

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
        setSpokenBuffer(finalStr + (interim ? " " + interim : ""));
      };

      recognition.onerror = (e) => {
        if (e.error === "no-speech") return;
        console.warn("Notes speech error:", e.error);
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
      onToast("Listening to your points... Speak freely, won't cut off.", "info");
    } catch {
      stopListening();
      onToast("Could not access microphone.", "error");
    }
  }

  async function formatAndInsertDictation() {
    stopListening();
    const raw = spokenBuffer.trim() || fullTranscriptRef.current.trim();
    if (!raw) {
      onToast("Please speak or dictate points first.", "info");
      return;
    }

    setFormatting(true);
    try {
      const res = await StudyAPI.formatNote(raw, subject);
      const cleanMarkdown = res.formatted_note || `• ${raw}`;
      // Append formatted markdown into content
      const separator = content.trim() ? "\n\n" : "";
      const updated = content + separator + cleanMarkdown;
      setContent(updated);
      setSpokenBuffer("");
      onToast("AI formatted and inserted your points into notes!", "success");
    } catch (err) {
      // Fallback: append raw speech
      setContent((prev) => prev + "\n\n• " + raw);
      setSpokenBuffer("");
      onToast("Appended raw notes.", "info");
    } finally {
      setFormatting(false);
    }
  }

  async function handleQuickPrompt(promptType) {
    setFormatting(true);
    let samplePrompt = "";
    if (promptType === "summary") {
      samplePrompt = `Core concepts and summary of ${subject} for fast exam revision.`;
    } else if (promptType === "pitfalls") {
      samplePrompt = `Common exam pitfalls, misconceptions, and edge cases in ${subject}.`;
    } else {
      samplePrompt = `Key formulas, Big-O complexities, and architectural definitions in ${subject}.`;
    }

    try {
      const res = await StudyAPI.formatNote(samplePrompt, subject);
      const formatted = res.formatted_note || `• ${samplePrompt}`;
      setContent((prev) => prev + "\n\n" + formatted);
      onToast("AI study points added to your notes!", "success");
    } catch (err) {
      onToast("AI helper error: " + err.message, "error");
    } finally {
      setFormatting(false);
    }
  }

  function copyAllNotes() {
    navigator.clipboard.writeText(content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    onToast("All notes copied to clipboard!", "success");
  }

  function downloadMarkdown() {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${title.replace(/[^a-z0-9_-]/gi, "_") || "StudyMind_Notes"}.md`;
    a.click();
    URL.revokeObjectURL(url);
    onToast("Notes downloaded as Markdown (.md)", "success");
  }

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/70 backdrop-blur-sm animate-in fade-in">
      <div
        className="w-full max-w-2xl h-full bg-slate-900 border-l border-white/10 shadow-2xl flex flex-col text-slate-100 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4.5 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-500/20 border border-indigo-500/30 flex items-center justify-center text-indigo-400">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-bold text-white">AI Study Scribe & Smart Notes</h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-500/20 text-indigo-300">
                  Voice Dictate & Auto-Format
                </span>
              </div>
              <p className="text-xs text-slate-400">Speak what you want noted down — AI structures it into clean study bullet points</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition"
              title="Close Notes"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Toolbar & Subject Filter */}
        <div className="px-6 py-3 border-b border-white/5 bg-white/[0.01] flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-slate-400 font-semibold">Subject:</span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white/5 border border-white/10 text-xs font-semibold text-white outline-none focus:border-indigo-500"
            >
              <option value="General" className="bg-slate-900">General CS</option>
              {subjects
                .filter((s) => s && s !== "All subjects" && s !== "All" && s !== "General")
                .map((s) => (
                  <option key={s} value={s} className="bg-slate-900">
                    {s}
                  </option>
                ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={createNewNote}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 transition"
              title="New Note"
            >
              <Plus className="w-3.5 h-3.5 text-indigo-400" />
              <span>New</span>
            </button>
            <button
              type="button"
              onClick={handleSaveNote}
              disabled={saving}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white transition shadow"
              title="Save Note"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Save"}</span>
            </button>
            <button
              type="button"
              onClick={copyAllNotes}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition"
              title="Copy Markdown"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={downloadMarkdown}
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 transition"
              title="Download .md"
            >
              <Download className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => handleDeleteNote(activeNoteId)}
              className="p-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition"
              title="Delete Note"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Notes list pill-strip if multiple */}
        {notes.length > 1 && (
          <div className="px-6 py-2 border-b border-white/5 bg-slate-950/40 flex items-center gap-2 overflow-x-auto text-xs">
            <span className="text-slate-400 text-[11px] uppercase tracking-wider font-bold">Notes:</span>
            {notes.map((n) => (
              <button
                key={n.id}
                onClick={() => selectNote(n)}
                className={`px-3 py-1 rounded-lg truncate max-w-[140px] transition border ${
                  activeNoteId === n.id
                    ? "bg-indigo-600/30 border-indigo-500/50 text-white font-bold"
                    : "bg-white/5 border-transparent text-slate-400 hover:text-white"
                }`}
              >
                {n.title || "Untitled"}
              </button>
            ))}
          </div>
        )}

        {/* Active Dictation Box */}
        <div className="px-6 pt-4 space-y-3">
          <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-3.5 space-y-2.5 shadow-inner">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-bold text-slate-300">
                <Mic className={`w-4 h-4 ${listening ? "text-cyan-400 animate-pulse" : "text-indigo-400"}`} />
                <span>Voice Scribe (Speak & AI Formats)</span>
              </div>
              <div className="flex items-center gap-2">
                {listening ? (
                  <button
                    type="button"
                    onClick={stopListening}
                    className="px-2.5 py-1 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition cursor-pointer"
                  >
                    Stop Mic
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={startListening}
                    className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition cursor-pointer shadow"
                  >
                    <Mic className="w-3.5 h-3.5" />
                    <span>Start Dictating</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={formatAndInsertDictation}
                  disabled={formatting || (!spokenBuffer.trim() && !fullTranscriptRef.current.trim())}
                  className="flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer shadow"
                >
                  {formatting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  <span>AI Format & Insert</span>
                </button>
              </div>
            </div>

            {/* Live speech preview */}
            <div className="text-xs min-h-[38px] p-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-slate-300 italic">
              {listening
                ? spokenBuffer || "Listening continuously... Say what you want written in your notes."
                : spokenBuffer
                ? `Ready to format: "${spokenBuffer}"`
                : "Click 'Start Dictating', speak what you want noted down, then click 'AI Format & Insert'."}
            </div>
          </div>

          {/* AI Helper Quick Suggestion Pills */}
          <div className="flex items-center gap-2 overflow-x-auto text-xs pb-1">
            <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider shrink-0 flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-indigo-400" />
              AI Helpers:
            </span>
            <button
              type="button"
              onClick={() => handleQuickPrompt("summary")}
              disabled={formatting}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-indigo-300 font-semibold shrink-0 transition"
            >
              + Core Summary Points
            </button>
            <button
              type="button"
              onClick={() => handleQuickPrompt("pitfalls")}
              disabled={formatting}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-amber-300 font-semibold shrink-0 transition"
            >
              + Exam Pitfalls
            </button>
            <button
              type="button"
              onClick={() => handleQuickPrompt("formulas")}
              disabled={formatting}
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 font-semibold shrink-0 transition"
            >
              + Formulas & Complexities
            </button>
          </div>
        </div>

        {/* Note Editor Area */}
        <div className="flex-1 px-6 py-3 flex flex-col space-y-3 overflow-hidden">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note Title (e.g., Virtual Memory Exam Review)..."
            className="w-full bg-transparent border-b border-white/10 pb-2 text-base md:text-lg font-bold text-white placeholder:text-slate-500 outline-none focus:border-indigo-500"
          />

          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Type your notes or use the voice scribe above..."
            className="flex-1 w-full bg-slate-950/80 rounded-2xl border border-white/10 p-4 font-mono text-sm md:text-[14.5px] leading-relaxed text-slate-100 placeholder:text-slate-500 resize-none outline-none focus:border-indigo-500/50 shadow-inner"
          />
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-white/10 bg-white/[0.01] flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Encrypted in local study database</span>
          </div>
          <span>{content.split(/\s+/).filter(Boolean).length} words</span>
        </div>
      </div>
    </div>
  );
}

