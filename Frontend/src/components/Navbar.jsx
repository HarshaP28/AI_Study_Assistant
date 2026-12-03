import React, { useState } from "react";
import {
  Sparkles,
  BookOpen,
  MessageSquare,
  Clock,
  User,
  LogOut,
  Search,
  ShieldCheck,
  ChevronDown,
  Menu,
  X,
  Timer,
  GraduationCap,
  Radio,
  Mic,
  FileText
} from "lucide-react";

export default function Navbar({
  activeTab,
  onSelectTab,
  user,
  onSignOut,
  selectedSubject,
  onSelectSubject,
  subjects,
  onAddSubject,
  onOpenCommandPalette,
  onOpenPomodoro,
  onLaunchSocratic,
  onOpenLiveVoice,
  onOpenNotes,
  systemStatus
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const tabs = [
    { id: "chat", label: "Study Copilot", icon: MessageSquare },
    { id: "library", label: "Textbooks", icon: BookOpen },
    { id: "history", label: "History", icon: Clock },
    { id: "profile", label: "Analytics & Graph", icon: User },
  ];

  const userInitial = (user?.display_name || user?.email || "S").charAt(0).toUpperCase();

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-slate-950/85 backdrop-blur-2xl">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-4">
        {/* Left: Brand & Status */}
        <div className="flex items-center gap-4">
          <div
            onClick={() => onSelectTab("chat")}
            className="flex items-center gap-3.5 cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-violet-500 flex items-center justify-center text-white shadow-lg shadow-indigo-500/25 group-hover:scale-105 transition">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-extrabold text-lg tracking-tight text-white group-hover:text-indigo-300 transition">
                  StudyMind
                </span>
                <span className="px-2 py-0.5 rounded-md bg-indigo-500/20 text-indigo-300 text-xs font-mono font-bold border border-indigo-500/30">
                  v2.0
                </span>
              </div>
              <p className="text-xs text-slate-400 hidden sm:block font-medium">Verified Knowledge Engine</p>
            </div>
          </div>
        </div>

        {/* Center: Desktop Navigation Tabs */}
        <nav className="hidden md:flex items-center gap-1.5 bg-white/[0.04] p-1.5 rounded-2xl border border-white/5 shadow-inner">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onSelectTab(tab.id)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-md shadow-indigo-600/30"
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Quick Tools & User */}
        <div className="flex items-center gap-2.5">
          {/* Pomodoro Timer Toggle */}
          <button
            onClick={onOpenPomodoro}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs md:text-sm font-semibold text-indigo-300 transition"
            title="Open Focus Timer (25m Pomodoro)"
          >
            <Timer className="w-4 h-4 text-indigo-400" />
            <span className="hidden sm:inline">Focus Timer</span>
          </button>

          {/* Socratic Oral Exam Trigger */}
          <button
            onClick={() => onLaunchSocratic(selectedSubject === "All subjects" ? "Curriculum Concepts" : selectedSubject, selectedSubject)}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-purple-500/15 hover:bg-purple-500/25 border border-purple-500/30 text-xs md:text-sm font-bold text-purple-200 transition"
            title="Start Socratic Oral Examination"
          >
            <GraduationCap className="w-4 h-4 text-purple-400" />
            <span>Oral Exam</span>
          </button>

          {/* Live Voice Discussion Trigger */}
          <button
            onClick={onOpenLiveVoice}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-xs md:text-sm font-bold text-cyan-200 transition shadow-sm hover:scale-105 cursor-pointer"
            title="Start Hands-Free Live Voice Discussion"
          >
            <Radio className="w-4 h-4 text-cyan-400 animate-pulse" />
            <span className="hidden sm:inline">Voice Discussion</span>
          </button>

          {/* Smart Notes Trigger */}
          <button
            onClick={onOpenNotes}
            className="hidden lg:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-xs md:text-sm font-bold text-indigo-200 transition shadow-sm hover:scale-105 cursor-pointer"
            title="Open AI Study Notes & Voice Scribe"
          >
            <FileText className="w-4 h-4 text-indigo-400" />
            <span>AI Notes</span>
          </button>

          {/* Quick Launcher Button */}
          <button
            onClick={() => onOpenCommandPalette(true)}
            className="hidden xl:flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs md:text-sm font-medium text-slate-200 transition"
          >
            <Search className="w-4 h-4 text-indigo-400" />
            <span>Search</span>
            <kbd className="px-1.5 py-0.5 rounded bg-black/40 text-xs text-slate-400 font-mono">⌘K</kbd>
          </button>

          {/* User profile dropdown pill */}
          <div className="flex items-center gap-2 pl-2.5 border-l border-white/10">
            <div
              onClick={() => onSelectTab("profile")}
              className="flex items-center gap-2.5 cursor-pointer p-1.5 rounded-xl hover:bg-white/5 transition"
              title="View profile & analytics"
            >
              <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-indigo-500 to-purple-600 flex items-center justify-center text-sm font-bold text-white shadow-md">
                {userInitial}
              </div>
              <div className="hidden 2xl:block text-left">
                <p className="text-sm font-bold text-slate-100 leading-tight max-w-[130px] truncate">
                  {user?.display_name || user?.email?.split("@")[0] || "Scholar"}
                </p>
                <p className="text-xs text-slate-400 font-medium">Student Account</p>
              </div>
            </div>

            <button
              onClick={onSignOut}
              className="p-2.5 rounded-xl text-slate-400 hover:text-white hover:bg-white/10 transition"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>

          {/* Mobile menu trigger */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2.5 rounded-xl bg-white/5 text-slate-200 hover:text-white"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-white/10 bg-slate-950 p-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    onSelectTab(tab.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`flex items-center gap-2 p-3 rounded-xl text-sm font-semibold ${
                    isActive ? "bg-indigo-600 text-white" : "bg-white/5 text-slate-300"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-3 gap-2 pt-1">
            <button
              onClick={() => {
                onOpenPomodoro();
                setMobileMenuOpen(false);
              }}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-white/5 text-xs font-semibold text-indigo-300"
            >
              <Timer className="w-4 h-4" />
              <span>Timer</span>
            </button>
            <button
              onClick={() => {
                onLaunchSocratic("Course Concepts", selectedSubject);
                setMobileMenuOpen(false);
              }}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-purple-500/20 text-xs font-semibold text-purple-200"
            >
              <GraduationCap className="w-4 h-4" />
              <span>Oral Exam</span>
            </button>
            <button
              onClick={() => {
                onOpenLiveVoice();
                setMobileMenuOpen(false);
              }}
              className="flex items-center justify-center gap-1.5 p-2.5 rounded-xl bg-cyan-500/20 text-xs font-semibold text-cyan-200"
            >
              <Radio className="w-4 h-4" />
              <span>Voice</span>
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
