import React, { useState, useEffect } from "react";
import { Search, MessageSquare, BookOpen, Clock, User, Sparkles, X, PlusCircle, ArrowRight } from "lucide-react";

export default function CommandPalette({ isOpen, onClose, onSelectTab, onSelectSubject, onNewChat, subjects }) {
  const [query, setQuery] = useState("");

  useEffect(() => {
    function handleKeyDown(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        onClose(!isOpen);
      } else if (e.key === "Escape" && isOpen) {
        onClose(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const actions = [
    { id: "new_chat", label: "Start New Study Chat", category: "Actions", icon: PlusCircle, action: () => { onNewChat(); onSelectTab("chat"); onClose(false); } },
    { id: "tab_chat", label: "Switch to Chat Copilot", category: "Navigation", icon: MessageSquare, action: () => { onSelectTab("chat"); onClose(false); } },
    { id: "tab_library", label: "Open Textbook Library", category: "Navigation", icon: BookOpen, action: () => { onSelectTab("library"); onClose(false); } },
    { id: "tab_history", label: "Browse Study History", category: "Navigation", icon: Clock, action: () => { onSelectTab("history"); onClose(false); } },
    { id: "tab_profile", label: "View Mastery Analytics", category: "Navigation", icon: User, action: () => { onSelectTab("profile"); onClose(false); } },
    ...subjects.map((sub) => ({
      id: `sub_${sub}`,
      label: `Filter by ${sub}`,
      category: "Subjects",
      icon: Sparkles,
      action: () => { onSelectSubject(sub); onSelectTab("chat"); onClose(false); },
    })),
  ];

  const filtered = actions.filter((a) =>
    a.label.toLowerCase().includes(query.toLowerCase()) || a.category.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-20 px-4 bg-slate-950/70 backdrop-blur-md animate-in fade-in">
      <div
        className="w-full max-w-xl rounded-2xl border border-white/10 bg-slate-900/95 shadow-2xl p-4 overflow-hidden text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 pb-3 border-b border-white/10">
          <Search className="w-5 h-5 text-indigo-400 shrink-0" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search commands, subjects, or views (e.g. 'DSA', 'Library')..."
            className="w-full bg-transparent text-sm placeholder:text-slate-400 outline-none"
          />
          <button
            onClick={() => onClose(false)}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-72 overflow-y-auto mt-2 space-y-1">
          {filtered.length > 0 ? (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={item.action}
                  className="w-full flex items-center justify-between px-3 py-2.5 rounded-xl hover:bg-indigo-600/20 hover:border-indigo-500/30 border border-transparent transition text-left group"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-white/5 group-hover:bg-indigo-500/30 flex items-center justify-center text-slate-300 group-hover:text-indigo-300 transition">
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-200 group-hover:text-white">{item.label}</p>
                      <p className="text-[11px] text-slate-500">{item.category}</p>
                    </div>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-500 group-hover:text-indigo-400 group-hover:translate-x-0.5 transition" />
                </button>
              );
            })
          ) : (
            <div className="py-8 text-center text-sm text-slate-400">No matching commands found.</div>
          )}
        </div>

        <div className="pt-3 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-500">
          <span>Navigate with mouse or keyboard</span>
          <span className="flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 rounded bg-white/10 text-slate-300">ESC</kbd> to close
          </span>
        </div>
      </div>
    </div>
  );
}

