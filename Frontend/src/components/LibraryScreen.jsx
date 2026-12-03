import React, { useState, useEffect, useRef } from "react";
import {
  UploadCloud,
  BookOpen,
  FileText,
  Trash2,
  Shield,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Plus,
  Check,
  X,
} from "lucide-react";
import { StudyAPI } from "../utils/api";

const DEFAULT_UPLOAD_SUBJECTS = ["DSA", "Networks", "OS"];

export default function LibraryScreen({
  user,
  onToast,
  subjects = DEFAULT_UPLOAD_SUBJECTS,
  onAddSubject,
  onRefreshSubjects,
}) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedSubject, setSelectedSubject] = useState(DEFAULT_UPLOAD_SUBJECTS[0]);
  const [filterSubject, setFilterSubject] = useState("All");
  const [searchQuery, setSearchQuery] = useState("");
  const [dragActive, setDragActive] = useState(false);
  const [customSubjectMode, setCustomSubjectMode] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState("");
  const [addingSubject, setAddingSubject] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    loadDocs();
  }, []);

  // Compute all available subjects dynamically from props and loaded documents
  const availableUploadSubjects = Array.from(
    new Set([
      ...DEFAULT_UPLOAD_SUBJECTS,
      ...(subjects || []).filter((s) => s && s !== "All subjects" && s !== "All"),
      ...(docs || []).map((d) => d.subject).filter(Boolean),
    ])
  );

  async function loadDocs() {
    setLoading(true);
    try {
      const data = await StudyAPI.getDocuments();
      setDocs(data || []);
    } catch (err) {
      onToast("Could not load library: " + err.message, "error");
    } finally {
      setLoading(false);
    }
  }

  async function handleCreateNewSubject(e) {
    if (e) e.preventDefault();
    const trimmed = (newSubjectInput || "").trim();
    if (!trimmed) {
      onToast("Please enter a subject name.", "error");
      return;
    }

    setAddingSubject(true);
    try {
      if (onAddSubject) {
        await onAddSubject(trimmed);
      } else {
        await StudyAPI.addSubject(trimmed);
        onToast(`Subject "${trimmed}" added!`, "success");
      }
      setSelectedSubject(trimmed);
      setNewSubjectInput("");
      setCustomSubjectMode(false);
      if (onRefreshSubjects) onRefreshSubjects();
    } catch (err) {
      onToast(err.message || "Failed to create subject", "error");
    } finally {
      setAddingSubject(false);
    }
  }

  async function handleFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      onToast("Only PDF documents are supported.", "error");
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      onToast("PDF file exceeds the 20MB maximum limit.", "error");
      return;
    }

    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("subject", selectedSubject);

      const res = await StudyAPI.uploadDocument(formData);
      onToast(`Successfully indexed ${res.filename} (${res.chunks} chunks, ${res.pages} pages) under ${res.subject}.`, "success");
      await loadDocs();
      if (onRefreshSubjects) onRefreshSubjects();
    } catch (err) {
      onToast(err.message, "error");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDelete(doc) {
    if (doc.status === "built-in") {
      onToast("Core syllabus textbooks are protected from deletion.", "error");
      return;
    }
    if (!window.confirm(`Are you sure you want to remove "${doc.filename}" from your library?`)) {
      return;
    }

    try {
      await StudyAPI.deleteDocument(doc.id);
      onToast(`Removed "${doc.filename}" from library.`, "success");
      await loadDocs();
    } catch (err) {
      onToast(err.message, "error");
    }
  }

  const filteredDocs = docs.filter((d) => {
    const matchesSubject = filterSubject === "All" || d.subject === filterSubject;
    const matchesSearch = d.filename.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSubject && matchesSearch;
  });

  return (
    <div className="flex-1 overflow-y-auto px-4 py-8 md:px-8">
      <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-extrabold text-white tracking-tight flex items-center gap-3">
              <span>Textbook Library</span>
              <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 border border-indigo-500/25 text-indigo-300 text-xs font-mono font-semibold">
                {docs.length} Grounded
              </span>
            </h1>
            <p className="text-xs md:text-sm text-slate-300 mt-1">
              Upload custom textbooks, assign any subject, and ground your AI Study Partner with zero hallucinations.
            </p>
          </div>
        </div>

        {/* Upload Dropzone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragActive(false);
            if (e.dataTransfer.files?.[0]) {
              handleFile(e.dataTransfer.files[0]);
            }
          }}
          className={`relative rounded-3xl border-2 border-dashed p-9 text-center transition ${
            dragActive
              ? "border-indigo-500 bg-indigo-500/10"
              : "border-white/15 bg-slate-900/60 hover:border-white/25"
          }`}
        >
          <div className="max-w-lg mx-auto space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-indigo-500/15 border border-indigo-500/25 flex items-center justify-center text-indigo-400 mx-auto">
              {uploading ? <Loader2 className="w-7 h-7 animate-spin" /> : <UploadCloud className="w-7 h-7" />}
            </div>

            <div>
              <h3 className="text-base md:text-lg font-bold text-white">
                {uploading ? "Extracting, chunking & indexing PDF..." : "Upload New Study PDF"}
              </h3>
              <p className="text-xs md:text-sm text-slate-300 mt-1">
                Drag and drop your syllabus PDF here or click browse (Up to 20MB)
              </p>
            </div>

            {/* Subject Assignment Area */}
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              {!customSubjectMode ? (
                <div className="flex items-center gap-2">
                  <span className="text-xs md:text-sm text-slate-300 font-medium">Assign Subject:</span>
                  <select
                    value={selectedSubject}
                    onChange={(e) => {
                      if (e.target.value === "__ADD_NEW__") {
                        setCustomSubjectMode(true);
                      } else {
                        setSelectedSubject(e.target.value);
                      }
                    }}
                    className="bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 text-xs md:text-sm font-semibold text-white outline-none cursor-pointer hover:bg-white/15 transition"
                  >
                    {availableUploadSubjects.map((s) => (
                      <option key={s} value={s} className="bg-slate-900 text-white">
                        {s}
                      </option>
                    ))}
                    <option value="__ADD_NEW__" className="bg-slate-900 text-indigo-300 font-bold">
                      + Add New Subject...
                    </option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setCustomSubjectMode(true)}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/30 text-xs font-semibold text-indigo-300 transition"
                    title="Add a new subject to syllabus"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>New Subject</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleCreateNewSubject} className="flex items-center gap-2 animate-in fade-in">
                  <span className="text-xs md:text-sm text-slate-300 font-medium">New Subject:</span>
                  <input
                    type="text"
                    autoFocus
                    value={newSubjectInput}
                    onChange={(e) => setNewSubjectInput(e.target.value)}
                    placeholder="e.g. DBMS, Machine Learning"
                    className="bg-slate-900 border border-indigo-500/50 rounded-xl px-3 py-1.5 text-xs md:text-sm font-semibold text-white outline-none focus:ring-1 focus:ring-indigo-400 min-w-[180px]"
                  />
                  <button
                    type="submit"
                    disabled={addingSubject}
                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs font-bold text-white shadow-sm transition disabled:opacity-50"
                  >
                    {addingSubject ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCustomSubjectMode(false);
                      setNewSubjectInput("");
                    }}
                    className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition"
                    title="Cancel"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </form>
              )}

              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
              />
              <button
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs md:text-sm font-bold text-white shadow-md shadow-indigo-600/30 transition disabled:opacity-50 cursor-pointer"
              >
                Browse Files
              </button>
            </div>
          </div>
        </div>

        {/* Filter & Document List */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3.5">
            {/* Subject Filters */}
            <div className="flex flex-wrap items-center gap-1.5 bg-white/[0.03] p-1.5 rounded-2xl border border-white/5">
              {["All", ...availableUploadSubjects].map((sub) => (
                <button
                  key={sub}
                  onClick={() => setFilterSubject(sub)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs md:text-sm font-semibold transition ${
                    filterSubject === sub
                      ? "bg-indigo-600 text-white shadow-sm"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  {sub}
                </button>
              ))}
            </div>

            {/* Search query */}
            <div className="relative min-w-[240px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter documents..."
                className="w-full bg-slate-900 border border-white/10 rounded-xl pl-10 pr-3.5 py-2 text-xs md:text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500/50"
              />
            </div>
          </div>

          {/* Documents Table / Cards */}
          <div className="rounded-3xl border border-white/10 bg-slate-900/80 shadow-2xl overflow-hidden divide-y divide-white/5">
            {loading ? (
              <div className="py-20 text-center text-slate-400 flex flex-col items-center gap-2.5">
                <Loader2 className="w-7 h-7 animate-spin text-indigo-400" />
                <span className="text-xs font-semibold">Reading indexed textbook metadata...</span>
              </div>
            ) : filteredDocs.length === 0 ? (
              <div className="py-20 text-center text-slate-400 space-y-2">
                <BookOpen className="w-8 h-8 text-slate-600 mx-auto" />
                <p className="text-sm font-semibold">No textbooks found matching your search</p>
                <p className="text-xs text-slate-500">Upload a PDF or select another subject filter above.</p>
              </div>
            ) : (
              filteredDocs.map((doc) => (
                <div
                  key={doc.id || doc.filename}
                  className="p-4 sm:p-5 flex items-center justify-between gap-4 hover:bg-white/[0.02] transition"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-white truncate">{doc.filename}</span>
                        <span className="px-2 py-0.5 rounded-md bg-white/10 text-xs font-mono font-medium text-slate-300">
                          {doc.subject}
                        </span>
                        {doc.status === "built-in" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 text-xs font-semibold border border-emerald-500/20">
                            <Shield className="w-3 h-3" /> Core Syllabus
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-400 text-xs font-semibold border border-blue-500/20">
                            <CheckCircle2 className="w-3 h-3" /> User Uploaded
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        {doc.chunk_count ? `${doc.chunk_count.toLocaleString()} Chunks indexed` : "Ready for search"} •{" "}
                        {doc.size_bytes ? `${(doc.size_bytes / (1024 * 1024)).toFixed(1)} MB` : "Indexed"}
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-2">
                    {doc.status !== "built-in" && (
                      <button
                        onClick={() => handleDelete(doc)}
                        className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                        title="Delete Document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
