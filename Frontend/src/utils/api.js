/**
 * StudyMind API client
 */
export const API_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000";

export async function api(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(!isFormData && { "Content-Type": "application/json" }),
    ...options.headers,
  };

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: "include",
  });

  let data = null;
  try {
    data = await res.json();
  } catch {
    /* empty response */
  }

  if (!res.ok) {
    let detail = "An unexpected error occurred.";
    if (data && data.detail) {
      detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
    } else if (res.status === 401) {
      detail = "Session expired or authentication required.";
    } else {
      detail = `Server returned ${res.status}: ${res.statusText}`;
    }

    if (res.status === 401 && !path.startsWith("/auth/")) {
      window.dispatchEvent(new Event("auth-expired"));
    }
    throw new Error(detail);
  }

  return data;
}

export const AuthAPI = {
  me: () => api("/auth/me"),
  login: (email, password) => api("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  register: (email, password, display_name) =>
    api("/auth/register", { method: "POST", body: JSON.stringify({ email, password, display_name }) }),
  demo: () => api("/auth/demo", { method: "POST" }),
  logout: () => api("/auth/logout", { method: "POST" }),
  updateProfile: (display_name) => api("/auth/me", { method: "PATCH", body: JSON.stringify({ display_name }) }),
};

export const StudyAPI = {
  ask: (question, subject, chatId, verify = true, k = 5) =>
    api("/ask", {
      method: "POST",
      body: JSON.stringify({ question, subject, chat_id: chatId, verify, k }),
    }),
  getFlashcards: (topic, answer_text, sources) =>
    api("/study/flashcards", {
      method: "POST",
      body: JSON.stringify({ topic, answer_text, sources }),
    }),
  getQuiz: (topic, answer_text, sources) =>
    api("/study/quiz", {
      method: "POST",
      body: JSON.stringify({ topic, answer_text, sources }),
    }),
  getSummary: (topic, answer_text, sources) =>
    api("/study/summary", {
      method: "POST",
      body: JSON.stringify({ topic, answer_text, sources }),
    }),
  compareRaw: (question) =>
    api("/study/compare-raw", {
      method: "POST",
      body: JSON.stringify({ question }),
    }),
  startSocratic: (topic, subject) =>
    api("/study/socratic/start", {
      method: "POST",
      body: JSON.stringify({ topic, subject }),
    }),
  evaluateSocratic: (topic, question, student_answer, subject) =>
    api("/study/socratic/evaluate", {
      method: "POST",
      body: JSON.stringify({ topic, question, student_answer, subject }),
    }),
  getKnowledgeGraph: () => api("/study/knowledge-graph"),
  getPdfPageUrl: (filename, page, subject) =>
    `${API_BASE}/study/pdf-page?filename=${encodeURIComponent(filename || "")}&page=${page || 1}&subject=${encodeURIComponent(subject || "")}`,
  getSystemStatus: () => api("/system/status"),
  getProfile: () => api("/profile"),
  getHistory: () => api("/history"),
  getHistoryDetail: (id) => api(`/history/${id}`),
  deleteHistory: (id) => api(`/history/${id}`, { method: "DELETE" }),
  getDocuments: () => api("/documents"),
  uploadDocument: (formData) => api("/upload", { method: "POST", body: formData }),
  deleteDocument: (id) => api(`/documents/${id}`, { method: "DELETE" }),
  voiceRespond: (question, subject, history) =>
    api("/study/voice-respond", {
      method: "POST",
      body: JSON.stringify({ question, subject, history }),
    }),
  formatNote: (raw_speech, subject) =>
    api("/study/format-note", {
      method: "POST",
      body: JSON.stringify({ raw_speech, subject }),
    }),
  getNotes: () => api("/study/notes"),
  saveNote: (data) =>
    api("/study/notes", {
      method: "POST",
      body: JSON.stringify(data),
    }),
  deleteNote: (id) => api(`/study/notes/${id}`, { method: "DELETE" }),
  getSubjects: () => api("/subjects"),
  addSubject: (name) =>
    api("/subjects", {
      method: "POST",
      body: JSON.stringify({ name }),
    }),
};
