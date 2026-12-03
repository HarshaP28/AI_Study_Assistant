import React, { useState, useEffect } from "react";
import {
  Clock,
  MessageSquare,
  Search,
  Trash2,
  ArrowRight,
  ChevronLeft,
  Calendar,
  BookOpen,
  Loader2
} from "lucide-react";
import MessageBubble from "./MessageBubble";
import { StudyAPI } from "../utils/api";

export default function HistoryScreen({
  onContinueChat,
  user,
  onOpenSources,
  onOpenFactCheck,
  onOpenStudyStudio,
  onToast,
}) {
  const [chats, setChats] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [activeChat, setActiveChat] = useState(null);
  const [loadingDetail, setLoadingDetail] = useState(false);

  useEffect(() => {
    loadHistory();
  }, []);

  async function loadHistory() {
    setLoading(true);
    try {
      const data = await StudyAPI.getHistory();
      setChats(data || []);
    } catch (err) {
      onToast("Could not load history: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function openDetail(id) {
    setLoadingDetail(true);
    try {
      const res = await StudyAPI.getHistoryDetail(id);
      setActiveChat(res);
    } catch (err) {
      onToast("Could not load conversation: " + err.message, "error");
    } finally {
      setLoadingDetail(false);
    }
  }

  async function deleteChat(id, e) {
    if (e) e.stopPropagation();
    if (!window.confirm("Delete this conversation?")) return;

    try {
      await StudyAPI.deleteHistory(id);
      onToast("Conversation deleted.", "success");
      if (activeChat && activeChat.chat.id === id) setActiveChat(null);
      await loadHistory();
    } catch (err) {
      onToast(err.message, "error");
    }
  }

  const filtered = chats.filter((c) =>
    (c.title || "").toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (activeChat) {
    const chatInfo = activeChat.chat;
    const uiMessages = (activeChat.messages || []).map((m) =>
      m.role === "user"
        ? { role: "user", text: m.content }
        : {
            role: "assistant",
            text: m.content,
            sources: m.sources || [],
            verification: m.verification,
            tracks: m.tracks,
            verificationWarning: m.verification_warning,
            revisions: m.revisions || 0,
            history: [],
            expanded: Boolean(m.expanded),
          }
    );

    return (
      <div className="flex-1 overflow-y-auto px-4 py-8 md:px-8">
        <div className="max-w-4xl mx-auto space-y-7 animate-in fade-in">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-white/10">
            <button
              onClick={() => setActiveChat(null)}
              className="flex items-center gap-2 text-sm font-bold text-indigo-400 hover:text-indigo-300 transition"
            >
              <ChevronLeft className="w-5 h-5" />
              <span>Back to History List</span>
            </button>

            <div className="flex items-center gap-2.5">
              <button
                onClick={() => onContinueChat(chatInfo.id, uiMessages)}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs md:text-sm font-bold text-white shadow-md shadow-indigo-600/30 transition"
              >
                Continue in Copilot
              </button>
              <button
                onClick={(e) => deleteChat(chatInfo.id, e)}
                className="p-2 rounded-xl bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition"
                title="Delete this chat"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="p-5 rounded-2xl bg-white/[0.03] border border-white/10">
            <h3 className="text-xl md:text-2xl font-bold text-white">{chatInfo.title}</h3>
            <p className="text-xs md:text-sm text-slate-400 mt-1.5">
              {chatInfo.subject && <span className="text-indigo-400 font-bold mr-2">{chatInfo.subject}</span>}
              Created {new Date(chatInfo.created_at).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
            </p>
          </div>

          {/* Render Messages */}
          <div className="space-y-7">
            {uiMessages.map((m, idx) => (
              <MessageBubble
                key={idx}
                message={m}
                onOpenSources={(srcIdx) => onOpenSources(m.sources || [], srcIdx)}
                onOpenFactCheck={() => onOpenFactCheck(m.verification, m.verificationWarning)}
                onOpenStudyStudio={() => onOpenStudyStudio(m.text, m.sources || [])}
                onToast={onToast}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Conversation list view
  return (
    <div className="flex-1 overflow-y-auto px-4 py-8 md:px-8">
      <div className="max-w-4xl mx-auto space-y-7 animate-in fade-in">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs md:text-sm font-bold uppercase tracking-wider text-indigo-400">Archived Sessions</span>
            <h2 className="text-2xl md:text-3xl font-black text-white mt-1.5">Saved Conversations</h2>
            <p className="text-sm md:text-base text-slate-300 mt-1 leading-relaxed">
              Review and resume past study sessions and verified answers.
            </p>
          </div>

          {/* Search */}
          <div className="relative min-w-[260px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search conversations..."
              className="w-full bg-slate-900 border border-white/10 rounded-xl pl-10 pr-3.5 py-2 text-xs md:text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500/50"
            />
          </div>
        </div>

        {/* Chats list */}
        <div className="space-y-3">
          {loading ? (
            <div className="py-20 text-center text-slate-400 flex flex-col items-center gap-2.5">
              <Loader2 className="w-7 h-7 animate-spin text-indigo-400" />
              <span className="text-sm font-medium">Loading conversations...</span>
            </div>
          ) : filtered.length > 0 ? (
            filtered.map((chat) => (
              <div
                key={chat.id}
                onClick={() => openDetail(chat.id)}
                className="group p-5 rounded-2xl border border-white/10 bg-slate-900/60 hover:bg-slate-900 hover:border-indigo-500/40 transition cursor-pointer flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 group-hover:scale-105 transition shrink-0">
                    <MessageSquare className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm md:text-base font-bold text-white truncate group-hover:text-indigo-300 transition">
                      {chat.title}
                    </p>
                    <p className="text-xs md:text-sm text-slate-400 mt-1">
                      {chat.subject && <span className="text-indigo-400 mr-2 font-semibold">{chat.subject}</span>}
                      {new Date(chat.updated_at).toLocaleDateString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })} · {Math.max(1, Math.floor((chat.message_count || 1) / 2))} questions
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    onClick={(e) => deleteChat(chat.id, e)}
                    className="p-2 rounded-xl opacity-0 group-hover:opacity-100 hover:bg-red-500/20 text-slate-400 hover:text-red-400 transition"
                    title="Delete conversation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-1 transition" />
                </div>
              </div>
            ))
          ) : (
            <div className="py-20 text-center text-slate-400 text-sm rounded-3xl border border-white/5 bg-slate-900/40">
              No conversations found. Ask a study question in the copilot!
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
