import React, { useState, useEffect } from "react";
import Navbar from "./components/Navbar";
import ChatScreen from "./components/ChatScreen";
import LibraryScreen from "./components/LibraryScreen";
import HistoryScreen from "./components/HistoryScreen";
import ProfileScreen from "./components/ProfileScreen";
import AuthScreen from "./components/AuthScreen";
import SourceInspectorModal from "./components/SourceInspectorModal";
import FactCheckDrawer from "./components/FactCheckDrawer";
import StudyStudioModal from "./components/StudyStudioModal";
import SocraticTutorModal from "./components/SocraticTutorModal";
import LiveVoiceAgentModal from "./components/LiveVoiceAgentModal";
import SmartNotesDrawer from "./components/SmartNotesDrawer";
import PomodoroTimer from "./components/PomodoroTimer";
import CommandPalette from "./components/CommandPalette";
import SystemTelemetryHUD from "./components/SystemTelemetryHUD";
import Toast from "./components/Toast";
import { AuthAPI, StudyAPI } from "./utils/api";
import { Loader2, Sparkles, FileText } from "lucide-react";

const DEFAULT_SUBJECTS = ["All subjects", "DSA", "Networks", "OS"];

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#090d16] px-6 text-white">
        <section className="max-w-md rounded-3xl border border-white/10 bg-slate-900/90 p-8 shadow-2xl backdrop-blur-xl text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center text-red-400 mx-auto">
            ⚠️
          </div>
          <h1 className="text-xl font-bold">StudyMind Workspace Recovery</h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            The workspace encountered a browser render exception. Your database files and indexed textbooks remain intact.
          </p>
          <button
            onClick={() => window.location.reload()}
            className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-semibold text-white transition"
          >
            Reload Workspace
          </button>
        </section>
      </main>
    );
  }
}

function StudyMindApp() {
  const [user, setUser] = useState(undefined);
  const [activeTab, setActiveTab] = useState("chat");
  const [subjects, setSubjects] = useState(DEFAULT_SUBJECTS);
  const [selectedSubject, setSelectedSubject] = useState(DEFAULT_SUBJECTS[0]);
  const [messages, setMessages] = useState([]);
  const [chatId, setChatId] = useState(null);
  const [systemStatus, setSystemStatus] = useState(null);

  // Modals & Tools state
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [pomodoroOpen, setPomodoroOpen] = useState(false);
  const [sourceModal, setSourceModal] = useState({ isOpen: false, sources: [], initialIndex: 0 });
  const [factCheckDrawer, setFactCheckDrawer] = useState({ isOpen: false, verification: null, warning: null });
  const [studyStudio, setStudyStudio] = useState({ isOpen: false, topic: "", answerText: "", sources: [] });
  const [socraticModal, setSocraticModal] = useState({ isOpen: false, topic: "", subject: null });
  const [liveVoiceOpen, setLiveVoiceOpen] = useState(false);
  const [smartNotesOpen, setSmartNotesOpen] = useState(false);

  // Toast notifications
  const [toasts, setToasts] = useState([]);

  function addToast(message, type = "info") {
    const id = Date.now() + Math.random().toString(36).substr(2, 5);
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }

  function dismissToast(id) {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }

  const refreshSubjects = async () => {
    try {
      const res = await StudyAPI.getSubjects();
      if (res && res.subjects && Array.isArray(res.subjects)) {
        const unique = [
          "All subjects",
          ...res.subjects.filter((s) => s && s !== "All subjects" && s !== "All"),
        ];
        setSubjects(unique);
      }
    } catch {
      /* ignore */
    }
  };

  async function handleAddSubject(name) {
    const trimmed = (name || "").trim();
    if (!trimmed) return false;
    try {
      const res = await StudyAPI.addSubject(trimmed);
      if (res && res.subjects) {
        const unique = [
          "All subjects",
          ...res.subjects.filter((s) => s && s !== "All subjects" && s !== "All"),
        ];
        setSubjects(unique);
        const addedName = res.added || trimmed;
        setSelectedSubject(addedName);
        addToast(`Subject "${addedName}" added successfully!`, "success");
        return addedName;
      }
    } catch (err) {
      addToast(err.message || "Could not add subject", "error");
      return false;
    }
  }

  useEffect(() => {
    AuthAPI.me()
      .then((data) => {
        setUser(data);
        if (data) refreshSubjects();
      })
      .catch(() => setUser(null));

    const handleExpired = () => {
      setUser(null);
      addToast("Session expired. Please sign in again.", "error");
    };
    window.addEventListener("auth-expired", handleExpired);

    StudyAPI.getSystemStatus()
      .then(setSystemStatus)
      .catch(() => null);

    return () => window.removeEventListener("auth-expired", handleExpired);
  }, []);

  async function handleSignOut() {
    try {
      await AuthAPI.logout();
    } catch {
      /* ignore */
    }
    setUser(null);
    setMessages([]);
    setChatId(null);
    addToast("Signed out successfully.", "info");
  }

  function handleNewChat() {
    setMessages([]);
    setChatId(null);
    addToast("Started new study session.", "info");
  }

  function handleContinueChat(id, pastMessages) {
    setChatId(id);
    setMessages(pastMessages);
    setActiveTab("chat");
    addToast("Loaded conversation into copilot.", "success");
  }

  function launchSocratic(topic, subject) {
    setSocraticModal({
      isOpen: true,
      topic: topic || "Core Computer Science Concepts",
      subject: subject || (selectedSubject === "All subjects" ? null : selectedSubject)
    });
  }

  function handleSelectGraphTopic(topic, subject) {
    if (subject && SUBJECTS.includes(subject)) {
      setSelectedSubject(subject);
    }
    setActiveTab("chat");
    setMessages((prev) => [
      ...prev,
      { role: "user", text: `Can you explain ${topic} according to our course textbooks?` }
    ]);
  }

  // Loading state
  if (user === undefined) {
    return (
      <div className="min-h-screen bg-[#090d16] flex flex-col items-center justify-center text-slate-400 gap-3">
        <Loader2 className="w-8 h-8 text-indigo-500 animate-spin" />
        <span className="text-xs font-semibold tracking-wider uppercase">Initializing StudyMind Workspace...</span>
      </div>
    );
  }

  // Unauthenticated screen
  if (!user) {
    return (
      <>
        <AuthScreen
          onAuthenticated={() => {
            AuthAPI.me().then(setUser);
            addToast("Welcome to your private study workspace!", "success");
          }}
          onToast={addToast}
        />
        <Toast toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <div className="min-h-screen bg-[#090d16] text-slate-100 flex flex-col font-sans selection:bg-indigo-500/30 selection:text-indigo-200">
      {/* Global Navbar */}
      <Navbar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        user={user}
        onSignOut={handleSignOut}
        selectedSubject={selectedSubject}
        onSelectSubject={setSelectedSubject}
        subjects={subjects}
        onAddSubject={handleAddSubject}
        onOpenCommandPalette={setCommandPaletteOpen}
        onOpenPomodoro={() => setPomodoroOpen((prev) => !prev)}
        onLaunchSocratic={launchSocratic}
        onOpenLiveVoice={() => setLiveVoiceOpen(true)}
        onOpenNotes={() => setSmartNotesOpen(true)}
        systemStatus={systemStatus}
      />

      {/* Enterprise System Telemetry HUD Bar */}
      <SystemTelemetryHUD
        systemStatus={systemStatus}
        onOpenLiveVoice={() => setLiveVoiceOpen(true)}
        onLaunchSocratic={launchSocratic}
      />

      {/* Main Screen Content */}
      {activeTab === "chat" && (
        <ChatScreen
          messages={messages}
          setMessages={setMessages}
          chatId={chatId}
          setChatId={setChatId}
          onNewChat={handleNewChat}
          user={user}
          selectedSubject={selectedSubject}
          onSelectSubject={setSelectedSubject}
          subjects={subjects}
          onAddSubject={handleAddSubject}
          onOpenSources={(sources, srcIdx) => setSourceModal({ isOpen: true, sources, initialIndex: srcIdx })}
          onOpenFactCheck={(verification, warning) => setFactCheckDrawer({ isOpen: true, verification, warning })}
          onOpenStudyStudio={(text, sources) =>
            setStudyStudio({
              isOpen: true,
              topic: selectedSubject === "All subjects" ? "Course Review" : selectedSubject,
              answerText: text,
              sources,
            })
          }
          onLaunchSocratic={launchSocratic}
          onOpenLiveVoice={() => setLiveVoiceOpen(true)}
          onToast={addToast}
        />
      )}

      {activeTab === "library" && (
        <LibraryScreen
          user={user}
          onToast={addToast}
          subjects={subjects}
          onAddSubject={handleAddSubject}
          onRefreshSubjects={refreshSubjects}
        />
      )}

      {activeTab === "history" && (
        <HistoryScreen
          onContinueChat={handleContinueChat}
          user={user}
          onOpenSources={(sources, srcIdx) => setSourceModal({ isOpen: true, sources, initialIndex: srcIdx })}
          onOpenFactCheck={(verification, warning) => setFactCheckDrawer({ isOpen: true, verification, warning })}
          onOpenStudyStudio={(text, sources) =>
            setStudyStudio({
              isOpen: true,
              topic: "Historical Review",
              answerText: text,
              sources,
            })
          }
          onToast={addToast}
        />
      )}

      {activeTab === "profile" && (
        <ProfileScreen
          user={user}
          onUserUpdated={setUser}
          onSelectTopic={handleSelectGraphTopic}
          onLaunchSocratic={launchSocratic}
          onToast={addToast}
        />
      )}

      {/* Global Modals & Drawers */}
      <SourceInspectorModal
        isOpen={sourceModal.isOpen}
        onClose={() => setSourceModal({ isOpen: false, sources: [], initialIndex: 0 })}
        sources={sourceModal.sources}
        initialSourceIndex={sourceModal.initialIndex}
      />

      <FactCheckDrawer
        isOpen={factCheckDrawer.isOpen}
        onClose={() => setFactCheckDrawer({ isOpen: false, verification: null, warning: null })}
        verification={factCheckDrawer.verification}
        warning={factCheckDrawer.warning}
      />

      <StudyStudioModal
        isOpen={studyStudio.isOpen}
        onClose={() => setStudyStudio({ isOpen: false, topic: "", answerText: "", sources: [] })}
        topic={studyStudio.topic}
        answerText={studyStudio.answerText}
        sources={studyStudio.sources}
        onToast={addToast}
      />

      <SocraticTutorModal
        isOpen={socraticModal.isOpen}
        onClose={() => setSocraticModal({ isOpen: false, topic: "", subject: null })}
        topic={socraticModal.topic}
        subject={socraticModal.subject}
        onToast={addToast}
      />

      <LiveVoiceAgentModal
        isOpen={liveVoiceOpen}
        onClose={() => setLiveVoiceOpen(false)}
        selectedSubject={selectedSubject}
        onSelectSubject={setSelectedSubject}
        subjects={subjects}
        chatId={chatId}
        setChatId={setChatId}
        onNewMessage={(msg) => setMessages((prev) => [...prev, msg])}
        onToast={addToast}
      />

      <SmartNotesDrawer
        isOpen={smartNotesOpen}
        onClose={() => setSmartNotesOpen(false)}
        selectedSubject={selectedSubject === "All subjects" ? "General" : selectedSubject}
        subjects={subjects}
        onToast={addToast}
      />

      <PomodoroTimer
        isOpen={pomodoroOpen}
        onClose={() => setPomodoroOpen(false)}
      />

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={setCommandPaletteOpen}
        onSelectTab={setActiveTab}
        onSelectSubject={setSelectedSubject}
        onNewChat={handleNewChat}
        subjects={subjects}
      />

      {/* Floating AI Study Scribe & Notes Trigger */}
      <button
        onClick={() => setSmartNotesOpen(true)}
        className="fixed bottom-6 right-6 z-40 flex items-center gap-2.5 px-4.5 py-3 rounded-full bg-gradient-to-r from-indigo-600 via-indigo-500 to-violet-600 text-white font-bold text-xs md:text-sm shadow-2xl shadow-indigo-600/40 hover:scale-105 active:scale-95 border border-white/20 transition-all duration-200 cursor-pointer group"
        title="Open AI Notes & Voice Scribe"
      >
        <Sparkles className="w-4 h-4 text-amber-300 animate-spin" style={{ animationDuration: "10s" }} />
        <span>AI Notes & Scribe</span>
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
      </button>

      {/* Toast Notifications */}
      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <StudyMindApp />
    </AppErrorBoundary>
  );
}
