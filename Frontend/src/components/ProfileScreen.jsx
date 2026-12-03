import React, { useState, useEffect } from "react";
import {
  User,
  Award,
  BookOpen,
  MessageSquare,
  ShieldCheck,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Edit2,
  Save,
  Loader2,
  Calendar,
  Share2,
  ArrowRight,
  BookMarked,
} from "lucide-react";
import ConceptKnowledgeGraph from "./ConceptKnowledgeGraph";
import { StudyAPI, AuthAPI } from "../utils/api";

export default function ProfileScreen({ user, onUserUpdated, onSelectTopic, onLaunchSocratic, onToast }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editingName, setEditingName] = useState(false);
  const [displayName, setDisplayName] = useState(user?.display_name || "");
  const [savingName, setSavingName] = useState(false);
  const [selectedGraphSubject, setSelectedGraphSubject] = useState("All");
  const [selectedGraphBook, setSelectedGraphBook] = useState(null);

  function handleSelectBookForGraph(bookFilename, subject) {
    if (subject) setSelectedGraphSubject(subject);
    if (bookFilename) setSelectedGraphBook(bookFilename);
    const elem = document.getElementById("knowledge-graph-section");
    if (elem) {
      elem.scrollIntoView({ behavior: "smooth" });
    }
    if (onToast) {
      onToast(`Loaded Knowledge Graph & Workflow for ${subject || bookFilename}`, "info");
    }
  }

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    setLoading(true);
    try {
      const data = await StudyAPI.getProfile();
      setProfile(data);
    } catch (err) {
      onToast("Could not load analytics profile: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleSaveName(e) {
    e.preventDefault();
    if (!displayName.trim() || displayName.trim().length < 2) {
      onToast("Display name must be at least 2 characters.", "error");
      return;
    }

    setSavingName(true);
    try {
      const updated = await AuthAPI.updateProfile(displayName.trim());
      onUserUpdated(updated);
      setEditingName(false);
      onToast("Profile name updated successfully!", "success");
    } catch (err) {
      onToast(err.message, "error");
    } finally {
      setSavingName(false);
    }
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-slate-400 gap-3">
        <Loader2 className="w-7 h-7 animate-spin text-indigo-400" />
        <span className="text-sm font-medium">Computing study statistics & mastery logs...</span>
      </div>
    );
  }

  const totals = profile?.totals || {};
  const perSubject = profile?.per_subject || [];
  const topTopics = profile?.top_topics || [];
  const needsReview = profile?.needs_review || [];
  const perDay = profile?.questions_per_day || [];
  const maxDay = Math.max(1, ...perDay.map((d) => d.questions));

  return (
    <div className="flex-1 overflow-y-auto px-4 py-8 md:px-8">
      <div className="max-w-5xl mx-auto space-y-8 animate-in fade-in">
        {/* Profile Card Banner */}
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-r from-slate-900 via-indigo-950/40 to-slate-900 p-7 md:p-9 shadow-2xl">
          <div className="flex flex-wrap items-center justify-between gap-5">
            <div className="flex items-center gap-5">
              <div className="w-18 h-18 rounded-2xl bg-gradient-to-tr from-indigo-500 to-violet-600 flex items-center justify-center text-3xl font-black text-white shadow-xl shadow-indigo-500/25">
                {(user?.display_name || user?.email || "S").charAt(0).toUpperCase()}
              </div>

              <div>
                {editingName ? (
                  <form onSubmit={handleSaveName} className="flex items-center gap-2 mt-1">
                    <input
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      className="bg-slate-900 border border-indigo-500/50 rounded-xl px-3.5 py-1.5 text-sm md:text-base text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={savingName}
                      className="px-4 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs md:text-sm font-bold text-white transition"
                    >
                      {savingName ? "Saving..." : "Save"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingName(false)}
                      className="px-3 py-1.5 text-xs md:text-sm text-slate-400 hover:text-white"
                    >
                      Cancel
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-3">
                    <h2 className="text-2xl md:text-3xl font-black text-white">
                      {user?.display_name || user?.email?.split("@")[0] || "Scholar"}
                    </h2>
                    <button
                      onClick={() => {
                        setDisplayName(user?.display_name || "");
                        setEditingName(true);
                      }}
                      className="p-1.5 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
                      title="Edit name"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </div>
                )}
                <p className="text-xs md:text-sm text-slate-400 mt-1 font-medium">{user?.email}</p>
                <div className="flex items-center gap-2 mt-2.5">
                  <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Student Workspace Active
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Totals Metric Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="p-5 rounded-2xl border border-white/5 bg-slate-900/60 shadow-lg space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Questions Asked</span>
            <p className="text-3xl font-black text-white">{totals.questions ?? 0}</p>
          </div>
          <div className="p-5 rounded-2xl border border-white/5 bg-slate-900/60 shadow-lg space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Saved Chats</span>
            <p className="text-3xl font-black text-indigo-400">{totals.chats ?? 0}</p>
          </div>
          <div className="p-5 rounded-2xl border border-white/5 bg-slate-900/60 shadow-lg space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Grounded Textbooks</span>
            <p className="text-3xl font-black text-cyan-400">{totals.documents ?? 0}</p>
          </div>
          <div className="p-5 rounded-2xl border border-white/5 bg-slate-900/60 shadow-lg space-y-1">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">Average Confidence</span>
            <p className="text-3xl font-black text-emerald-400">
              {totals.avg_confidence !== null && totals.avg_confidence !== undefined ? `${totals.avg_confidence}%` : "—"}
            </p>
          </div>
        </div>

        {/* Grounded Course Textbooks Quick Selector Bar */}
        <div className="p-5 md:p-6 rounded-3xl border border-white/10 bg-gradient-to-r from-slate-900 via-indigo-950/30 to-slate-900 shadow-xl space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <BookMarked className="w-5 h-5 text-indigo-400" />
              <div>
                <h3 className="text-sm md:text-base font-bold text-white">
                  Grounded Course Textbooks & Syllabi
                </h3>
                <p className="text-xs text-slate-400">
                  Click any textbook to inspect its sequential knowledge graph & study workflow
                </p>
              </div>
            </div>
            <span className="text-xs text-indigo-300 font-semibold bg-indigo-500/10 px-3 py-1 rounded-full border border-indigo-500/20">
              Interactive Library Links
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
            <div
              onClick={() => handleSelectBookForGraph("Algorithms1.pdf", "DSA")}
              className={`p-4 rounded-2xl border transition cursor-pointer group flex flex-col justify-between space-y-2 ${
                selectedGraphSubject === "DSA"
                  ? "bg-indigo-600/20 border-indigo-500 shadow-lg shadow-indigo-600/20"
                  : "bg-white/[0.02] border-white/5 hover:border-indigo-500/40 hover:bg-white/[0.04]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-indigo-400 uppercase tracking-wider">DSA Textbook</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 font-mono">1,206 Chunks</span>
                </div>
                <p className="text-sm font-bold text-white mt-1 group-hover:text-indigo-300 transition">Algorithms 1 (CLRS)</p>
                <p className="text-xs text-slate-400 mt-0.5">Algorithms1.pdf · 9 Verified Concepts</p>
              </div>
              <div className="flex items-center gap-1 text-xs font-semibold text-indigo-400 pt-1 group-hover:translate-x-1 transition">
                <span>View Knowledge Graph</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>

            <div
              onClick={() => handleSelectBookForGraph("cnp3bis.pdf", "Networks")}
              className={`p-4 rounded-2xl border transition cursor-pointer group flex flex-col justify-between space-y-2 ${
                selectedGraphSubject === "Networks"
                  ? "bg-cyan-600/20 border-cyan-500 shadow-lg shadow-cyan-600/20"
                  : "bg-white/[0.02] border-white/5 hover:border-cyan-500/40 hover:bg-white/[0.04]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider">Networks Textbook</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-300 font-mono">1,134 Chunks</span>
                </div>
                <p className="text-sm font-bold text-white mt-1 group-hover:text-cyan-300 transition">Computer Networking Principles</p>
                <p className="text-xs text-slate-400 mt-0.5">cnp3bis.pdf · 8 Verified Concepts</p>
              </div>
              <div className="flex items-center gap-1 text-xs font-semibold text-cyan-400 pt-1 group-hover:translate-x-1 transition">
                <span>View Knowledge Graph</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>

            <div
              onClick={() => handleSelectBookForGraph("Operating-System-.pdf", "OS")}
              className={`p-4 rounded-2xl border transition cursor-pointer group flex flex-col justify-between space-y-2 ${
                selectedGraphSubject === "OS"
                  ? "bg-purple-600/20 border-purple-500 shadow-lg shadow-purple-600/20"
                  : "bg-white/[0.02] border-white/5 hover:border-purple-500/40 hover:bg-white/[0.04]"
              }`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-purple-400 uppercase tracking-wider">OS Textbook</span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 font-mono">1,540 Chunks</span>
                </div>
                <p className="text-sm font-bold text-white mt-1 group-hover:text-purple-300 transition">Operating System Concepts</p>
                <p className="text-xs text-slate-400 mt-0.5">Silberschatz / Galvin · 8 Verified Concepts</p>
              </div>
              <div className="flex items-center gap-1 text-xs font-semibold text-purple-400 pt-1 group-hover:translate-x-1 transition">
                <span>View Knowledge Graph</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Concept Knowledge Graph (Showstopper Feature!) */}
        <ConceptKnowledgeGraph
          initialSubject={selectedGraphSubject}
          activeBook={selectedGraphBook}
          onSelectTopic={onSelectTopic}
          onLaunchSocratic={onLaunchSocratic}
          onToast={onToast}
        />

        {/* Subject Mastery Breakdown */}
        <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/80 shadow-2xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg md:text-xl font-bold text-white">Subject Mastery & Confidence</h3>
              <p className="text-xs md:text-sm text-slate-400 mt-0.5">
                Click any subject row to view its exact knowledge graph roadmap
              </p>
            </div>
            <span className="text-xs text-indigo-400 font-medium">Click subject to filter graph</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs font-bold text-slate-400 uppercase tracking-wider border-b border-white/10 pb-3">
                <tr>
                  <th className="py-2.5">Subject & Roadmap</th>
                  <th>Answers</th>
                  <th>Avg Confidence</th>
                  <th>Self-Corrected</th>
                  <th>Out of Scope</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {perSubject.map((s) => (
                  <tr
                    key={s.subject}
                    onClick={() => handleSelectBookForGraph(null, s.subject)}
                    className="hover:bg-indigo-600/10 cursor-pointer transition group"
                  >
                    <td className="py-3.5 font-bold text-white text-sm md:text-base flex items-center gap-2 group-hover:text-indigo-300">
                      <span>{s.subject}</span>
                      <ArrowRight className="w-3.5 h-3.5 opacity-0 group-hover:opacity-100 transition text-indigo-400" />
                    </td>
                    <td className="text-slate-200 font-medium">{s.answers}</td>
                    <td>
                      <span className="px-2.5 py-1 rounded-md font-bold text-xs md:text-sm bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
                        {s.avg_confidence !== null ? `${s.avg_confidence}%` : "—"}
                      </span>
                    </td>
                    <td className="text-purple-300 font-semibold">{s.rewritten}</td>
                    <td className="text-slate-400">{s.refused}</td>
                  </tr>
                ))}
                {perSubject.length === 0 && (
                  <tr>
                    <td colSpan="5" className="py-8 text-center text-slate-400 text-sm">
                      No study questions answered yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Most Asked Topics & Daily Activity */}
        <div className="grid md:grid-cols-2 gap-4">
          {/* Top Topics */}
          <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/80 shadow-2xl space-y-4">
            <h3 className="text-base md:text-lg font-bold text-white">Frequently Explored Topics</h3>
            <div className="space-y-2.5">
              {topTopics.map((t, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-white/[0.02] border border-white/5">
                  <span className="text-xs md:text-sm font-semibold text-slate-200 capitalize">
                    {t.topic} <span className="text-xs text-indigo-400">({t.subject})</span>
                  </span>
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-indigo-500/20 text-indigo-300">
                    {t.question_count}× asked
                  </span>
                </div>
              ))}
              {topTopics.length === 0 && (
                <p className="text-sm text-slate-400 py-6 text-center">No topic data logged yet.</p>
              )}
            </div>
          </div>

          {/* Daily Activity Chart */}
          <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/80 shadow-2xl space-y-4">
            <h3 className="text-base md:text-lg font-bold text-white">Recent Study Cadence (Past 7 Days)</h3>
            <div className="space-y-3">
              {perDay.map((d) => (
                <div key={d.day} className="flex items-center gap-3.5 text-xs md:text-sm">
                  <span className="w-24 text-slate-400 shrink-0 font-medium">{d.day}</span>
                  <div className="flex-1 h-3.5 rounded-full bg-white/5 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-violet-500 transition-all duration-500"
                      style={{ width: `${Math.max(8, (d.questions / maxDay) * 100)}%` }}
                    />
                  </div>
                  <span className="w-8 text-right font-bold text-slate-200">{d.questions}</span>
                </div>
              ))}
              {perDay.length === 0 && (
                <p className="text-sm text-slate-400 py-6 text-center">No study activity logged this week.</p>
              )}
            </div>
          </div>
        </div>

        {/* Needs Review Section */}
        <div className="p-6 rounded-3xl border border-white/10 bg-slate-900/80 shadow-2xl space-y-4">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="w-5 h-5 text-amber-400" />
            <h3 className="text-base md:text-lg font-bold text-white">Recommended for Revision</h3>
          </div>
          <p className="text-xs md:text-sm text-slate-300 leading-relaxed">
            Past questions that were either ungrounded or received confidence under 85% — great candidates for textbook review before exams.
          </p>

          <div className="space-y-2.5 pt-2">
            {needsReview.map((item) => (
              <div
                key={item.id}
                className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm md:text-base font-bold text-slate-200 truncate">{item.question || "Study Question"}</p>
                  <p className="text-xs text-slate-400 mt-1">
                    {item.subject} · {item.reason} · {new Date(item.created_at).toLocaleDateString()}
                  </p>
                </div>
                <span className="shrink-0 px-3 py-1 rounded-md text-xs font-bold bg-amber-500/10 text-amber-300 border border-amber-500/20">
                  Needs Review
                </span>
              </div>
            ))}
            {needsReview.length === 0 && (
              <p className="text-sm text-emerald-400 py-4 text-center font-semibold">
                ✨ Excellent! All answered questions currently meet high textbook confidence thresholds.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
