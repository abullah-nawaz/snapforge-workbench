"use client";

import React, { useEffect, useState } from "react";
import type { OutputFormat, PresetMode, ToolMode } from "@/lib/storageEngine";
import type { SiteStats } from "@/lib/statsStore";

interface JobResult {
  id: string;
  fileName: string;
  sizeBytes: number;
  expiresAt: number;
  downloadUrl: string;
  stats?: SiteStats;
}

const MAX_BYTES = 15 * 1024 * 1024;

function formatRemaining(expiresAt: number, nowMs: number): string {
  if (!nowMs) return "60:00";
  const diffSec = Math.max(0, Math.floor((expiresAt - nowMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function HomePage() {
  const [mode, setMode] = useState<ToolMode>("convert");
  const [outputFormat, setOutputFormat] = useState<OutputFormat>("npg");
  const [preset, setPreset] = useState<PresetMode>("balanced");
  const [files, setFiles] = useState<File[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<JobResult | null>(null);
  const [nowMs, setNowMs] = useState<number>(0);
  const [stats, setStats] = useState<SiteStats>({ visits: 0, completed: 0 });

  useEffect(() => {
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    let active = true;
    const sessionKey = "snapforge_visit_recorded";
    const alreadyCounted =
      typeof window !== "undefined" && sessionStorage.getItem(sessionKey) === "1";

    fetch("/api/stats", { method: alreadyCounted ? "GET" : "POST" })
      .then((res) => res.json())
      .then((data: SiteStats) => {
        if (!active) return;
        setStats({
          visits: Number(data.visits) || 0,
          completed: Number(data.completed) || 0,
        });
        if (!alreadyCounted && typeof window !== "undefined") {
          sessionStorage.setItem(sessionKey, "1");
        }
      })
      .catch(() => {
        // Keep defaults if unreachable
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!result) return;
    setNowMs(Date.now());
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [result]);

  function handleModeChange(nextMode: ToolMode) {
    setMode(nextMode);
    setError(null);
    setResult(null);
    if (nextMode === "image-to-pdf") {
      setOutputFormat("pdf");
    } else if (nextMode === "convert" && outputFormat === "pdf") {
      setOutputFormat("npg");
    }
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    setError(null);
    setResult(null);
    const picked = Array.from(e.target.files || []);
    const oversized = picked.find((f) => f.size > MAX_BYTES);
    if (oversized) {
      setFiles([]);
      setError(`"${oversized.name}" exceeds the 15 MB limit.`);
      return;
    }
    setFiles(picked);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (!files.length) {
      setError("Please select at least one image file first.");
      return;
    }

    setLoading(true);
    try {
      const formData = new FormData();
      for (const file of files) {
        formData.append("files", file);
      }
      formData.append("mode", mode);
      formData.append(
        "outputFormat",
        mode === "image-to-pdf" ? "pdf" : outputFormat
      );
      formData.append("preset", preset);

      const res = await fetch("/api/process", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Processing failed.");
      }

      setNowMs(Date.now());
      setResult(data);
      if (data.stats) {
        setStats({
          visits: Number(data.stats.visits) || stats.visits,
          completed: Number(data.stats.completed) || stats.completed + 1,
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setLoading(false);
    }
  }

  function handleReset() {
    setFiles([]);
    setResult(null);
    setError(null);
  }

  const isExpired = result && nowMs > 0 ? nowMs >= result.expiresAt : false;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] flex flex-col justify-between">
      <main className="max-w-3xl w-full mx-auto px-4 pt-10 pb-8 space-y-6">
        <header className="text-center space-y-2">
          <span className="inline-block font-mono text-xs px-3 py-1 rounded-full bg-blue-50 text-[#2563EB] border border-blue-200">
            Zero Signup • Instant Download • Auto-Delete in 1 Hour
          </span>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#0F172A]">
            Convert, Compress &amp; Build PDFs Fast
          </h1>
          <p className="text-sm sm:text-base text-[#475569] max-w-xl mx-auto">
            PNG / NPG conversion, preset compression, and Image-to-PDF. Download immediately—all temporary files delete automatically after 1 hour.
          </p>
        </header>

        <form
          onSubmit={handleSubmit}
          className="bg-white border border-[#E2E8F0] rounded-2xl p-5 sm:p-6 space-y-6"
        >
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: "convert", label: "Convert (PNG / NPG)" },
                { id: "compress", label: "Compress" },
                { id: "image-to-pdf", label: "Image to PDF" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleModeChange(tab.id)}
                className={`px-4 py-2 rounded-lg text-sm font-medium transition cursor-pointer ${
                  mode === tab.id
                    ? "bg-[#2563EB] text-white"
                    : "bg-slate-100 text-[#475569] hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label className="block border-2 border-dashed border-slate-300 hover:border-[#2563EB] rounded-xl p-7 text-center cursor-pointer transition bg-[#F8FAFC]">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,.npg"
              multiple={mode === "image-to-pdf"}
              onChange={handleFileInput}
              className="hidden"
            />
            <p className="text-sm font-semibold text-[#0F172A]">
              {files.length
                ? `${files.length} file selected: ${files.map((f) => f.name).join(", ")}`
                : "Select image file(s) up to 15 MB"}
            </p>
            <p className="mt-1 text-xs text-[#475569] font-mono">
              PNG • NPG • JPG • WEBP • 1-Hour Auto-Delete
            </p>
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {mode !== "image-to-pdf" && (
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569] mb-2">
                  Output Format
                </label>
                <select
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value as OutputFormat)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-[#0F172A]"
                >
                  <option value="npg">NPG</option>
                  <option value="png">PNG</option>
                  <option value="webp">WEBP</option>
                  <option value="jpg">JPG</option>
                </select>
              </div>
            )}

            <div className={mode === "image-to-pdf" ? "sm:col-span-2" : ""}>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#475569] mb-2">
                Compression Preset
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(["small", "balanced", "high"] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPreset(item)}
                    className={`py-2.5 px-3 rounded-lg text-xs font-semibold capitalize border transition cursor-pointer ${
                      preset === item
                        ? "border-[#2563EB] bg-blue-50 text-[#2563EB]"
                        : "border-[#E2E8F0] bg-white text-[#475569] hover:bg-slate-50"
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 px-4 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold transition cursor-pointer"
          >
            {loading ? "Processing..." : "Process & Download"}
          </button>
        </form>

        {result && (
          <section className="bg-emerald-50/80 border border-emerald-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-emerald-950">
                <span className="font-mono">{result.fileName}</span> (
                {Math.max(1, Math.round(result.sizeBytes / 1024))} KB)
              </p>
              <p className="text-xs text-emerald-900 font-mono">
                {isExpired
                  ? "Expired (1 hour passed). Run again to generate a fresh file."
                  : `Auto-deletes in ${formatRemaining(result.expiresAt, nowMs)} (1-hour limit)`}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {!isExpired && (
                <a
                  href={result.downloadUrl}
                  download={result.fileName}
                  className="px-4 py-2.5 rounded-xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-semibold transition"
                >
                  Download
                </a>
              )}
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 hover:bg-emerald-100/60 text-sm font-semibold transition cursor-pointer"
              >
                Run Again
              </button>
            </div>
          </section>
        )}
      </main>

      <footer className="max-w-3xl w-full mx-auto px-4 pb-8 pt-2 space-y-4">
        <div
          aria-label="Advertisement"
          className="min-h-[96px] w-full rounded-xl border border-[#CBD5E1] bg-[#F1F5F9] px-4 py-4 flex flex-col items-center justify-center text-center"
        >
          <span className="font-mono text-[10px] uppercase tracking-widest text-slate-500">
            Advertisement
          </span>
          <p className="text-xs text-[#475569] mt-1">
            Non-intrusive bottom ad slot — separated from active upload and download controls.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-mono text-[#475569] tabular-nums px-1">
          <span>Total Visits: {stats.visits.toLocaleString()}</span>
          <span>Completed Works: {stats.completed.toLocaleString()}</span>
          <span>1-Hour Auto-Delete Active</span>
        </div>
      </footer>
    </div>
  );
}
