import React, { useState } from "react";
import { Sparkles, ShieldCheck, CheckCircle2, ArrowRight, Lock, Mail, User, Eye, EyeOff, Loader2 } from "lucide-react";
import { AuthAPI } from "../utils/api";

export default function AuthScreen({ onAuthenticated, onToast }) {
  const [isRegistering, setIsRegistering] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [demoBusy, setDemoBusy] = useState(false);
  const [error, setError] = useState("");

  const passwordScore = [
    password.length >= 12,
    /[A-Z]/.test(password),
    /[0-9]/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ].filter(Boolean).length;

  async function handleSubmit(e) {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      if (isRegistering) {
        await AuthAPI.register(email, password, displayName);
      }
      await AuthAPI.login(email, password);
      onAuthenticated();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleDemoLogin() {
    setDemoBusy(true);
    setError("");
    try {
      await AuthAPI.demo();
      onAuthenticated();
    } catch (err) {
      setError(err.message);
    } finally {
      setDemoBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#090d16] flex items-center justify-center p-4 sm:p-6 lg:p-8">
      <div className="w-full max-w-5xl rounded-3xl border border-white/10 bg-slate-900 shadow-2xl backdrop-blur-2xl overflow-hidden grid lg:grid-cols-[1.1fr_0.9fr]">
        {/* Left Side: Product Showcase */}
        <div className="relative hidden lg:flex flex-col justify-between p-12 bg-gradient-to-br from-indigo-950 via-slate-900 to-[#090d16] border-r border-white/5 overflow-hidden">
          {/* Ambient Glows */}
          <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-indigo-500/25 blur-3xl pointer-events-none" />
          <div className="absolute -bottom-24 -right-24 w-80 h-80 rounded-full bg-purple-500/20 blur-3xl pointer-events-none" />

          {/* Top Logo */}
          <div className="relative z-10">
            <div className="flex items-center gap-3.5">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-500 to-violet-500 flex items-center justify-center text-white shadow-xl shadow-indigo-500/30">
                <Sparkles className="w-6 h-6" />
              </div>
              <div>
                <span className="text-2xl font-black tracking-tight text-white">StudyMind</span>
                <span className="ml-2 px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  v2.0
                </span>
              </div>
            </div>

            <div className="mt-16 space-y-4">
              <span className="px-3.5 py-1.5 rounded-full text-xs md:text-sm font-semibold bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 inline-flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                Zero Hallucination Architecture
              </span>
              <h1 className="text-4xl md:text-5xl font-black text-white leading-tight">
                Study with evidence, not AI guesses.
              </h1>
              <p className="text-base md:text-lg text-slate-200 leading-relaxed max-w-md font-normal">
                Answers exclusively sourced from your college textbooks, verified sentence-by-sentence with book and page citations, and self-corrected when evidence is missing.
              </p>
            </div>
          </div>

          {/* 3 Pillars */}
          <div className="relative z-10 grid grid-cols-3 gap-3.5 pt-12">
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/5 backdrop-blur-sm">
              <p className="text-xs md:text-sm font-bold text-indigo-400 uppercase tracking-wider">01. Grounded</p>
              <p className="text-xs md:text-sm text-slate-200 mt-1.5 leading-relaxed">Context-locked textbook search</p>
            </div>
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/5 backdrop-blur-sm">
              <p className="text-xs md:text-sm font-bold text-emerald-400 uppercase tracking-wider">02. Verified</p>
              <p className="text-xs md:text-sm text-slate-200 mt-1.5 leading-relaxed">Sentence claim-level audit</p>
            </div>
            <div className="p-4 rounded-2xl bg-white/[0.04] border border-white/5 backdrop-blur-sm">
              <p className="text-xs md:text-sm font-bold text-purple-400 uppercase tracking-wider">03. Corrected</p>
              <p className="text-xs md:text-sm text-slate-200 mt-1.5 leading-relaxed">Multi-turn rewrite loops</p>
            </div>
          </div>
        </div>

        {/* Right Side: Auth Form & 1-Click Demo */}
        <div className="p-8 sm:p-12 flex flex-col justify-center">
          <div className="w-full max-w-sm mx-auto space-y-6">
            {/* Header */}
            <div>
              <p className="text-xs md:text-sm font-bold uppercase tracking-wider text-indigo-400">
                {isRegistering ? "Create Student Workspace" : "Welcome Back"}
              </p>
              <h2 className="text-2xl md:text-3xl font-black text-white mt-1">
                {isRegistering ? "Get Started with StudyMind" : "Sign In to Your Workspace"}
              </h2>
              <p className="text-xs md:text-sm text-slate-300 mt-1.5 leading-relaxed">
                {isRegistering
                  ? "Create a private workspace for your course notes and chats."
                  : "Access your private study history, documents, and flashcards."}
              </p>
            </div>

            {/* 1-Click Instant Demo Button */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-indigo-500/15 via-purple-500/15 to-transparent border border-indigo-500/35 space-y-2.5 shadow-lg">
              <div className="flex items-center justify-between">
                <span className="text-xs md:text-sm font-bold text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-400" />
                  Instant Evaluator Access
                </span>
                <span className="text-xs font-mono font-bold text-indigo-300 bg-indigo-500/25 px-2.5 py-0.5 rounded-full">
                  1-Click
                </span>
              </div>
              <p className="text-xs md:text-sm text-slate-200 leading-relaxed">
                Test the full application immediately with pre-loaded textbooks and analytics without typing credentials.
              </p>
              <button
                type="button"
                disabled={demoBusy || busy}
                onClick={handleDemoLogin}
                className="w-full mt-1.5 flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-500 hover:to-violet-500 text-xs md:text-sm font-bold text-white shadow-lg shadow-indigo-600/30 transition disabled:opacity-50"
              >
                {demoBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
                <span>{demoBusy ? "Launching Demo Workspace..." : "Explore as Demo Student"}</span>
              </button>
            </div>

            <div className="flex items-center gap-3">
              <div className="flex-1 h-px bg-white/10" />
              <span className="text-xs text-slate-400 uppercase font-mono font-semibold">Or Use Email</span>
              <div className="flex-1 h-px bg-white/10" />
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {isRegistering && (
                <div>
                  <label className="text-xs md:text-sm font-semibold text-slate-200">Your Full Name</label>
                  <div className="relative mt-1.5">
                    <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      required
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="e.g. Harsha Puranik"
                      className="w-full bg-slate-950/80 border border-white/15 rounded-xl pl-10 pr-3.5 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500 transition"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="text-xs md:text-sm font-semibold text-slate-200">Email Address</label>
                <div className="relative mt-1.5">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student@university.edu"
                    className="w-full bg-slate-950/80 border border-white/15 rounded-xl pl-10 pr-3.5 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs md:text-sm font-semibold text-slate-200">Password</label>
                <div className="relative mt-1.5">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    required
                    type={showPassword ? "text" : "password"}
                    minLength={isRegistering ? 12 : 1}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={isRegistering ? "Min. 12 characters" : "Enter password"}
                    className="w-full bg-slate-950/80 border border-white/15 rounded-xl pl-10 pr-11 py-3 text-sm text-white placeholder:text-slate-500 outline-none focus:border-indigo-500 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white transition"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password strength meter */}
                {isRegistering && password && (
                  <div className="mt-2.5 space-y-1.5">
                    <div className="flex gap-1.5">
                      {[1, 2, 3, 4].map((level) => (
                        <div
                          key={level}
                          className={`h-1.5 flex-1 rounded-full transition-all ${
                            level <= passwordScore
                              ? passwordScore >= 3
                                ? "bg-emerald-400"
                                : "bg-amber-400"
                              : "bg-white/10"
                          }`}
                        />
                      ))}
                    </div>
                    <p className="text-xs text-slate-400">
                      {passwordScore >= 4 ? "Strong password" : "Include uppercase, numbers, and symbols"}
                    </p>
                  </div>
                )}
              </div>

              {error && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/20 text-xs md:text-sm text-red-300">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || demoBusy}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-xs md:text-sm font-bold text-white shadow-lg shadow-indigo-600/30 transition disabled:opacity-50 flex items-center justify-center gap-2.5"
              >
                {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>{isRegistering ? "Create Private Account" : "Sign In Securely"}</span>
              </button>
            </form>

            {/* Toggle Sign in / Sign up */}
            <div className="text-center pt-2">
              <button
                type="button"
                onClick={() => {
                  setIsRegistering(!isRegistering);
                  setError("");
                }}
                className="text-xs md:text-sm text-slate-300 hover:text-indigo-400 font-medium transition"
              >
                {isRegistering ? "Already have an account? Sign In" : "New student? Create an account"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}
