"use client";

import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/lib/supabase";
import {
  Sparkles,
  Video,
  Wand2,
  LogOut,
  Loader2,
  Download,
  Film,
  User,
  Image as ImageIcon,
} from "lucide-react";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

interface VideoJob {
  id: string;
  mode: string;
  model_id: string;
  prompt: string;
  status: string;
  progress: number;
  video_url?: string | null;
  error_message?: string | null;
  credits_cost: number;
  created_at: string;
}

const MODELS = [
  { id: "kling-v3-pro", name: "Kling 3.0 Turbo Pro (5s/10s)" },
  { id: "pixverse-c1", name: "PixVerse C1 Cinema (up to 15s)" },
  { id: "veo-3.1", name: "Google Veo 3.1" },
  { id: "wan-3.0", name: "Wan 3.0 Anime & Stylized" },
];

export default function Home() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [authMsg, setAuthMsg] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  const [credits, setCredits] = useState<number>(0);
  const [userEmail, setUserEmail] = useState<string>("");

  // Generator controls
  const [mode, setMode] = useState<"text-to-video" | "image-to-video" | "character-reference">("text-to-video");
  const [modelId, setModelId] = useState("kling-v3-pro");
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("cinematic");
  const [duration, setDuration] = useState<5 | 10 | 15>(5);
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16" | "1:1">("9:16");
  const [resolution, setResolution] = useState<"720p" | "1080p">("1080p");
  const [cameraAngle, setCameraAngle] = useState("eye-level");
  const [cameraMovement, setCameraMovement] = useState("cinematic pan");
  const [motionIntensity, setMotionIntensity] = useState(6);
  const [imageUrl, setImageUrl] = useState("");

  const [enhancing, setEnhancing] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState("");
  const [jobs, setJobs] = useState<VideoJob[]>([]);

  const fetchProfileAndHistory = useCallback(async (accessToken: string) => {
    try {
      const [meRes, histRes] = await Promise.all([
        fetch(`${API_URL}/api/v1/me`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
        fetch(`${API_URL}/api/v1/videos/history`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        }),
      ]);
      if (meRes.ok) {
        const me = await meRes.json();
        setCredits(me.credits ?? 0);
        setUserEmail(me.email ?? "");
      }
      if (histRes.ok) {
        const hist = await histRes.json();
        setJobs(hist.jobs ?? []);
      }
    } catch {
      // Backend might be waking up on Render free tier
    }
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      const t = data.session?.access_token ?? null;
      setToken(t);
      if (t) fetchProfileAndHistory(t);
    });

    const { data: listener } = supabase.auth.onAuthStateChange((_e, session) => {
      const t = session?.access_token ?? null;
      setToken(t);
      if (t) fetchProfileAndHistory(t);
    });

    return () => listener.subscription.unsubscribe();
  }, [fetchProfileAndHistory]);

  // Poll active jobs every 5 seconds
  useEffect(() => {
    if (!token) return;
    const activeJobs = jobs.filter((j) => j.status === "queued" || j.status === "processing");
    if (activeJobs.length === 0) return;

    const timer = setInterval(async () => {
      const updated = await Promise.all(
        activeJobs.map(async (job) => {
          const res = await fetch(`${API_URL}/api/v1/videos/jobs/${job.id}`, {
            headers: { Authorization: `Bearer ${token}` },
          });
          return res.ok ? await res.json() : job;
        })
      );
      setJobs((prev) =>
        prev.map((item) => updated.find((u) => u.id === item.id) || item)
      );
    }, 5000);

    return () => clearInterval(timer);
  }, [jobs, token]);

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthMsg("");
    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({ email, password });
        if (error) throw error;
        setAuthMsg("Account created! Check your email or log in now.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
    } catch (err: unknown) {
      setAuthMsg(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEnhance = async () => {
    if (!prompt.trim() || !token) return;
    setEnhancing(true);
    setError("");
    try {
      const res = await fetch(`${API_URL}/api/v1/prompt/enhance`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt,
          style,
          camera_angle: cameraAngle,
          camera_movement: cameraMovement,
        }),
      });
      if (!res.ok) throw new Error("Failed to enhance prompt");
      const data = await res.json();
      setPrompt(data.enhanced_prompt);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Enhance failed");
    } finally {
      setEnhancing(false);
    }
  };

  const handleGenerate = async () => {
    if (!prompt.trim() || !token) return;
    setGenerating(true);
    setError("");
    try {
      const payload = {
        mode,
        model_id: modelId,
        prompt,
        style,
        duration,
        aspect_ratio: aspectRatio,
        resolution,
        camera_angle: cameraAngle,
        camera_movement: cameraMovement,
        motion_intensity: motionIntensity,
        image_url: mode === "image-to-video" ? imageUrl || null : null,
        character_ref_url: mode === "character-reference" ? imageUrl || null : null,
      };
      const res = await fetch(`${API_URL}/api/v1/videos/generate`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.detail || "Generation failed");
      setJobs((prev) => [data, ...prev]);
      fetchProfileAndHistory(token);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Generation failed");
    } finally {
      setGenerating(false);
    }
  };

  if (!token) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 bg-zinc-950">
        <div className="w-full max-w-md rounded-2xl border border-zinc-800 bg-zinc-900/80 p-6 shadow-2xl">
          <div className="flex items-center gap-2 mb-6">
            <Film className="w-7 h-7 text-purple-400" />
            <h1 className="text-2xl font-bold tracking-tight">My AI Studio</h1>
          </div>
          <form onSubmit={handleAuth} className="space-y-4">
            <input
              type="email"
              required
              placeholder="Email address"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
            />
            <input
              type="password"
              required
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-4 py-3 text-sm focus:outline-none focus:border-purple-500"
            />
            {authMsg && <p className="text-xs text-purple-400">{authMsg}</p>}
            <button
              type="submit"
              disabled={authLoading}
              className="w-full rounded-xl bg-purple-600 hover:bg-purple-500 py-3 font-semibold text-sm transition flex items-center justify-center gap-2"
            >
              {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
              {isSignUp ? "Create Account" : "Sign In"}
            </button>
          </form>
          <button
            onClick={() => setIsSignUp(!isSignUp)}
            className="mt-4 w-full text-center text-xs text-zinc-400 hover:text-zinc-200"
          >
            {isSignUp ? "Already have an account? Sign In" : "New here? Create an account"}
          </button>
        </div>
      </main>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 pb-16">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-zinc-800/80 bg-zinc-950/90 backdrop-blur px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Film className="w-6 h-6 text-purple-400" />
          <span className="font-bold text-lg tracking-tight">My AI Studio</span>
        </div>
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-purple-500/15 border border-purple-500/30 px-3 py-1 text-xs font-medium text-purple-300">
            {credits} Credits
          </span>
          <button
            onClick={() => supabase.auth.signOut()}
            title={userEmail}
            className="p-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      <main className="max-w-4xl mx-auto p-4 space-y-6">
        {/* Mode Tabs */}
        <div className="grid grid-cols-3 gap-2 p-1 rounded-xl bg-zinc-900 border border-zinc-800">
          {[
            { id: "text-to-video", label: "Text to Video", icon: Video },
            { id: "image-to-video", label: "Image to Video", icon: ImageIcon },
            { id: "character-reference", label: "Character Ref", icon: User },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setMode(tab.id as typeof mode)}
                className={`flex items-center justify-center gap-1.5 py-2.5 rounded-lg text-xs font-medium transition ${
                  active ? "bg-purple-600 text-white" : "text-zinc-400 hover:text-zinc-200"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Prompt & Controls Card */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-4 space-y-4">
          {mode !== "text-to-video" && (
            <div>
              <label className="block text-xs text-zinc-400 mb-1">
                {mode === "character-reference" ? "Character Reference Image URL" : "Start Frame Image URL"}
              </label>
              <input
                type="url"
                placeholder="https://..."
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2.5 text-sm focus:outline-none focus:border-purple-500"
              />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs text-zinc-400">Scene Prompt</label>
              <button
                onClick={handleEnhance}
                disabled={enhancing || !prompt.trim()}
                className="flex items-center gap-1 text-xs text-purple-400 hover:text-purple-300 disabled:opacity-40"
              >
                {enhancing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                Enhance with Gemini
              </button>
            </div>
            <textarea
              rows={4}
              placeholder="Describe your scene, characters, lighting, and action..."
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 p-3 text-sm focus:outline-none focus:border-purple-500"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">AI Model</label>
              <select
                value={modelId}
                onChange={(e) => setModelId(e.target.value)}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs"
              >
                {MODELS.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Style</label>
              <select
                value={style}
                onChange={(e) => setStyle(e.target.value)}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs"
              >
                <option value="cinematic">Cinematic</option>
                <option value="anime">2D Modern Anime</option>
                <option value="realistic">Realistic 4K</option>
                <option value="fantasy">Dark Fantasy</option>
                <option value="action">Action</option>
                <option value="3d-animation">3D Animation</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Duration</label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) as 5 | 10 | 15)}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs"
              >
                <option value={5}>5 Seconds</option>
                <option value={10}>10 Seconds</option>
                <option value={15}>15 Seconds</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Aspect Ratio</label>
              <select
                value={aspectRatio}
                onChange={(e) => setAspectRatio(e.target.value as "16:9" | "9:16" | "1:1")}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs"
              >
                <option value="9:16">9:16 (Reels / Shorts)</option>
                <option value="16:9">16:9 (Widescreen)</option>
                <option value="1:1">1:1 (Square)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Camera Angle</label>
              <select
                value={cameraAngle}
                onChange={(e) => setCameraAngle(e.target.value)}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs"
              >
                <option value="eye-level">Eye-Level</option>
                <option value="low-angle">Low-Angle Hero</option>
                <option value="high-angle">High-Angle</option>
                <option value="close-up">Close-Up</option>
                <option value="wide-shot">Wide Shot</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">Camera Movement</label>
              <select
                value={cameraMovement}
                onChange={(e) => setCameraMovement(e.target.value)}
                className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs"
              >
                <option value="cinematic pan">Cinematic Pan</option>
                <option value="smooth tracking">Smooth Tracking</option>
                <option value="slow zoom in">Slow Zoom In</option>
                <option value="dynamic orbit">Dynamic Orbit</option>
                <option value="static tripod">Static</option>
              </select>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <div className="flex-1">
              <label className="block text-xs text-zinc-400 mb-1">
                Motion Intensity: {motionIntensity}/10
              </label>
              <input
                type="range"
                min={1}
                max={10}
                value={motionIntensity}
                onChange={(e) => setMotionIntensity(Number(e.target.value))}
                className="w-full accent-purple-500"
              />
            </div>
            <div>
              <label className="block text-xs text-zinc-400 mb-1">Quality</label>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as "720p" | "1080p")}
                className="rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs"
              >
                <option value="1080p">1080p HD</option>
                <option value="720p">720p Fast</option>
              </select>
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-400 bg-red-500/10 border border-red-500/20 rounded-lg p-2.5">
              {error}
            </p>
          )}

          <button
            onClick={handleGenerate}
            disabled={generating || !prompt.trim()}
            className="w-full rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 py-3.5 font-semibold text-sm flex items-center justify-center gap-2 disabled:opacity-50 transition"
          >
            {generating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            {generating ? "Starting Generation..." : "Generate Video"}
          </button>
        </section>

        {/* Video History */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-zinc-300">Your Generations</h2>
          {jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 p-8 text-center text-xs text-zinc-500">
              No videos yet. Write a prompt above and hit Generate!
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-900/60 overflow-hidden flex flex-col"
                >
                  {job.video_url ? (
                    <video
                      src={job.video_url}
                      controls
                      loop
                      playsInline
                      className="w-full aspect-video bg-black object-contain"
                    />
                  ) : (
                    <div className="w-full aspect-video bg-zinc-950 flex flex-col items-center justify-center p-4 text-center">
                      {job.status === "failed" ? (
                        <p className="text-xs text-red-400">{job.error_message || "Generation failed"}</p>
                      ) : (
                        <>
                          <Loader2 className="w-6 h-6 text-purple-400 animate-spin mb-2" />
                          <p className="text-xs text-zinc-300 capitalize">
                            {job.status} ({job.progress}%)
                          </p>
                        </>
                      )}
                    </div>
                  )}
                  <div className="p-3 space-y-2">
                    <p className="text-xs text-zinc-300 line-clamp-2">{job.prompt}</p>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span>{job.model_id}</span>
                      {job.video_url && (
                        <a
                          href={job.video_url}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 text-purple-400 hover:underline"
                        >
                          <Download className="w-3.5 h-3.5" /> Download
                        </a>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
