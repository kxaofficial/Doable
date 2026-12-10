"use client";

import { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowUp,
  Plus,
  Mic,
  MonitorSmartphone,
  Gauge,
  Lock,
  Earth,
  Braces,
  Lightbulb,
  Wand2,
  Send,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { HomeFooter } from "./home-footer";
import { useAttachments, ACCEPTED_EXTENSIONS } from "@/hooks/use-attachments";
import { useSpeechRecognition } from "@/hooks/use-speech-recognition";

// Same doc-icon helper the dashboard prompt uses for attachment chips.
function getDocIcon(name: string): string {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  if (ext === "pdf") return "📄";
  if (ext === "doc" || ext === "docx") return "📝";
  if (ext === "xls" || ext === "xlsx" || ext === "csv") return "📊";
  if (ext === "ppt" || ext === "pptx") return "📑";
  if (ext === "txt" || ext === "md") return "📃";
  return "📎";
}

export default function HomePage() {
  const [prompt, setPrompt] = useState("");
  const router = useRouter();

  // Landing prompt toolbar — wired with the SAME shared hooks the
  // logged-in dashboard prompt uses (useAttachments + useSpeechRecognition),
  // so attach / voice behave identically before sign-up.
  const landingAttachments = useAttachments();
  // The MonitorSmartphone button is NOT generic attach: it is the
  // screenshot-to-app entry point (the original pre-sign-up markup already
  // labeled it title="Screenshot", and the dashboard prompt has no such
  // button). It gets its OWN attachments instance so the chosen image is
  // tracked separately and rendered as the distinct reference-screenshot
  // chip below, never mixed into the generic attachment row.
  const screenshotAttachments = useAttachments();
  const screenshot = screenshotAttachments.attachments[0];
  const speech = useSpeechRecognition((transcript: string) => {
    setPrompt((prev) => (prev ? prev + " " + transcript : transcript));
  });
  // Shown under the prompt box when voice input is unavailable in the
  // visitor's browser, so the mic button is never silently dead.
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  // Redirect to dashboard if already authenticated
  // Redirect to dashboard if already authenticated
  useEffect(() => {
    const token = localStorage.getItem("doable_access_token");
    if (token) {
      router.replace("/dashboard");
    }
  }, [router]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    // A reference screenshot on its own is a complete request ("recreate
    // this"); with typed text too, annotate the prompt so the screenshot's
    // purpose survives the ?prompt= hand-off into sign-up / the dashboard
    // (attachment files themselves still can't cross sign-up — only the
    // prompt text does).
    const typed = prompt.trim();
    const base =
      typed ||
      (screenshot ? "Recreate the attached screenshot as an app" : "");
    if (!base) return;
    const finalPrompt =
      screenshot && typed
        ? `${base}\n\n[I've attached a screenshot — please recreate it as an app.]`
        : base;
    const encoded = encodeURIComponent(finalPrompt);
    // Already logged in → go directly to dashboard with prompt
    const token = localStorage.getItem("doable_access_token");
    if (token) {
      router.push(`/dashboard?prompt=${encoded}`);
    } else {
      router.push(`/signup?prompt=${encoded}`);
    }
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-[#0a0a0a] text-white">
      {/* ─── Nav Bar ─────────────────────────────────────────── */}
      <nav className="relative z-50">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-8 items-center justify-center">
              <img src="/B68F0761-494A-4089-BB2E-D2D2DFD76A10.png" alt="Kxai bot" className="h-8 w-auto" />
              
            </div>
            <span className="text-lg font-semibold tracking-tight text-white">
              Kxai bot
            </span>
          </Link>

          {/* Center Links */}
          <div className="hidden items-center gap-6 md:flex">
            <Link
              href="#features"
              className="text-sm text-gray-400 transition-colors hover:text-white"
            >
              Solutions
            </Link>
            <Link
              href="#how-it-works"
              className="text-sm text-gray-400 transition-colors hover:text-white"
            >
              Resources
            </Link>
            <Link
              href="#pricing"
              className="text-sm text-gray-400 transition-colors hover:text-white"
            >
              Pricing
            </Link>
          </div>

          {/* Right Actions */}
          <div className="flex items-center gap-3">
            <Link
              href="/login"
              className="hidden rounded-full border border-gray-700 px-4 py-1.5 text-sm text-gray-300 transition-colors hover:border-gray-500 hover:text-white sm:inline-block"
            >
              Log in
            </Link>
            <Button
              asChild
              className="rounded-full bg-white px-5 text-sm font-medium text-black hover:bg-gray-200"
            >
              <Link href="/signup">Get started</Link>
            </Button>
          </div>
        </div>
      </nav>

      {/* ─── Hero Section ────────────────────────────────────── */}
      {/* Mobile: size to content (py-16). The old min-h-[calc(100vh-4rem)]
          forced a full viewport of mostly-empty gradient on phones — and
          100vh is the LARGE viewport height on mobile browsers, taller
          than the visible screen — which read as a full blank screen to
          scroll through. sm+ keeps the exact full-screen desktop hero. */}
      <section className="relative flex flex-col items-center justify-center overflow-hidden px-4 py-16 sm:min-h-[calc(100vh-4rem)] sm:py-0">
        {/* Gradient background */}
        <div className="pointer-events-none absolute inset-0">
          {/* Top: deep brand glow */}
          <div className="absolute inset-0 bg-gradient-to-b from-brand-950 via-[#0a0a0a] to-transparent opacity-80" />
          {/* Center: brand glow */}
          <div className="absolute left-1/2 top-1/3 h-[600px] w-[800px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-600/15 blur-[120px]" />
          {/* Bottom: warm gradient */}
          <div className="absolute bottom-0 left-0 right-0 h-[50vh]">
            <div className="absolute inset-0 bg-gradient-to-t from-brand-400/20 via-brand-300/10 to-transparent" />
            <div className="absolute bottom-0 left-1/4 h-[300px] w-[400px] rounded-full bg-brand-500/15 blur-[100px]" />
            <div className="absolute bottom-0 right-1/4 h-[300px] w-[400px] rounded-full bg-brand-400/15 blur-[100px]" />
          </div>
        </div>

        {/* Content */}
        <div className="relative z-10 mx-auto w-full max-w-3xl text-center">
          <h1 className="mb-4 text-4xl font-bold tracking-tight sm:text-5xl md:text-6xl lg:text-7xl">
            Dream it. Do it. Done.
          </h1>
          <p className="mb-12 text-base text-gray-400 sm:text-lg">
            Say it. Kxai bot does it.
          </p>

          {/* Prompt Input Box */}
          <form onSubmit={handleSubmit} className="mx-auto w-full max-w-2xl">
            <div className="rounded-2xl border border-gray-800 bg-[#1a1a1a] p-3 shadow-2xl shadow-black/50 transition-colors focus-within:border-gray-600">
              <textarea
                value={prompt}
                onChange={(e) => {
                  setPrompt(e.target.value);
                  if (voiceNotice) setVoiceNotice(null);
                }}
                placeholder="What do you want Kxai bot to do?"
                rows={3}
                className="w-full resize-none bg-transparent px-2 pt-1 text-sm text-white placeholder:text-gray-500 focus:outline-none sm:text-base"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSubmit(e);
                  }
                }}
              />
              {/* Reference-screenshot chip — deliberately distinct from the
                  generic attachment row below: brand-tinted, labeled, and
                  carrying the screenshot-to-app meaning into submit. */}
              {screenshot && (
                <div className="px-2 pb-1 pt-2">
                  <div className="relative inline-flex items-center gap-2 rounded-lg border border-brand-500/60 bg-brand-500/10 p-1.5 pr-3">
                    <img
                      src={screenshot.preview || screenshot.data}
                      alt={screenshot.name}
                      className="h-12 w-12 rounded-md object-cover"
                    />
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-brand-300">
                      <MonitorSmartphone className="h-3.5 w-3.5 shrink-0" />
                      Screenshot to recreate
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        screenshotAttachments.removeAttachment(screenshot.id)
                      }
                      className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-gray-700 bg-gray-800 text-gray-400 transition-colors hover:border-red-600 hover:bg-red-600 hover:text-white"
                      title="Remove screenshot"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                </div>
              )}
              {/* Attachment preview thumbnails — same markup pattern as the
                  dashboard prompt's ChatInput, in the landing palette. The
                  remove button is always visible (not hover-only) so it
                  works on touch screens. */}
              {landingAttachments.attachments.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 px-2 pb-1 pt-2">
                  {landingAttachments.attachments.map((att) => (
                    <div key={att.id} className="relative">
                      {att.type === "image" ? (
                        <img
                          src={att.preview || att.data}
                          alt={att.name}
                          className="h-16 w-16 rounded-lg border border-gray-700 object-cover"
                        />
                      ) : (
                        <div className="flex h-16 w-auto min-w-[64px] max-w-[140px] items-center gap-1.5 rounded-lg border border-gray-700 bg-gray-800/50 px-2">
                          <span className="shrink-0 text-lg">{getDocIcon(att.name)}</span>
                          <span className="truncate text-[10px] text-gray-400">{att.name}</span>
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => landingAttachments.removeAttachment(att.id)}
                        className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full border border-gray-700 bg-gray-800 text-gray-400 transition-colors hover:border-red-600 hover:bg-red-600 hover:text-white"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
              {/* Bottom toolbar */}
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={landingAttachments.openFilePicker}
                    className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-300"
                    title="Attach file"
                  >
                    <Plus className="h-5 w-5" />
                  </button>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={screenshotAttachments.openFilePicker}
                    className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-300"
                    title="Add a screenshot to recreate"
                  >
                    <MonitorSmartphone className="h-5 w-5" />
                  </button>
                  {speech.isSupported ? (
                    <button
                      type="button"
                      onClick={speech.toggle}
                      className={`rounded-lg p-2 transition-colors ${
                        speech.isListening
                          ? "bg-red-500/10 text-red-400 animate-pulse"
                          : "text-gray-500 hover:bg-gray-800 hover:text-gray-300"
                      }`}
                      title={speech.isListening ? "Stop recording" : "Voice input"}
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  ) : (
                    // Never a silently-dead disabled button: on browsers
                    // without speech recognition (e.g. iPhone in-app
                    // browsers / WKWebView, where neither SpeechRecognition
                    // nor webkitSpeechRecognition exists) a tap explains
                    // the situation under the prompt box instead.
                    <button
                      type="button"
                      onClick={() =>
                        setVoiceNotice(
                          "Voice input isn't supported in this browser. On iPhone, open this page in Safari to type with your voice — or just type your idea in the box above."
                        )
                      }
                      className="rounded-lg p-2 text-gray-500 transition-colors hover:bg-gray-800 hover:text-gray-300"
                      title="Voice input"
                    >
                      <Mic className="h-5 w-5" />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="ml-1 rounded-full bg-gray-700 p-2 text-white transition-colors hover:bg-gray-600 disabled:opacity-40"
                    disabled={!prompt.trim() && !screenshot}
                  >
                    <ArrowUp className="h-5 w-5" />
                  </button>
                </div>
              </div>
              {/* Hidden file inputs: one general picker (all accepted
                  types) behind +, and the screenshot flow's OWN image-only
                  input behind the MonitorSmartphone button. Picking a
                  screenshot replaces any previous one (clearAll first) —
                  there is exactly one reference screenshot. */}
              <input
                ref={landingAttachments.fileInputRef}
                type="file"
                accept={ACCEPTED_EXTENSIONS}
                multiple
                className="hidden"
                onChange={landingAttachments.handleFileChange}
              />
              <input
                ref={screenshotAttachments.fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  screenshotAttachments.clearAll();
                  void screenshotAttachments.handleFileChange(e);
                }}
              />
            </div>
          </form>
          {/* Voice-input failures — and the unsupported-browser notice —
              surface here instead of failing silently (the dashboard
              equivalent is a toast). */}
          {speech.error ? (
            <p className="mt-3 text-center text-xs text-red-400">{speech.error}</p>
          ) : voiceNotice ? (
            <p className="mt-3 text-center text-xs text-amber-300">{voiceNotice}</p>
          ) : null}
        </div>
      </section>

      {/* ─── Social Proof Bar ────────────────────────────────── */}
      <section className="relative z-10 border-t border-gray-800/50 bg-[#0a0a0a] py-16">
        <p className="mb-8 text-center text-sm text-gray-500">
          Teams who do more, do it with Kxai bot
        </p>
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-x-12 gap-y-6 px-4 opacity-40">
          {["Zendesk", "Uber", "Microsoft", "ElevenLabs", "HubSpot"].map(
            (name) => (
              <span
                key={name}
                className="text-lg font-semibold tracking-wide text-gray-300"
              >
                {name}
              </span>
            )
          )}
        </div>
      </section>

      {/* ─── How It Works ────────────────────────────────────── */}
      <section id="how-it-works" className="relative z-10 overflow-hidden py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="mb-4 text-center text-3xl font-bold sm:text-4xl">
            How you Do it with Kxai bot
          </h2>
          <div className="mt-16 grid gap-12 md:grid-cols-3">
            {[
              {
                icon: Lightbulb,
                title: "Say what you want to do",
                description:
                  "Describe your app, drop in screenshots, or share docs. Kxai bot gets it.",
              },
              {
                icon: Wand2,
                title: "Watch Kxai bot doing it",
                description:
                  "AI writes the code, builds the UI, and sets up the backend while you watch.",
              },
              {
                icon: Send,
                title: "Done. Ship it.",
                description:
                  "One click deploy. Custom domains, SSL, and global CDN all done for you.",
              },
            ].map((step) => (
              <div key={step.title} className="text-center">
                <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-800">
                  <step.icon className="h-7 w-7 text-brand-400" />
                </div>
                <h3 className="mb-2 text-xl font-semibold">{step.title}</h3>
                <p className="text-sm leading-relaxed text-gray-400">
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── Features Grid ───────────────────────────────────── */}
      <section id="features" className="relative z-10 border-t border-gray-800/50 py-16 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="mb-4 text-center text-3xl font-bold sm:text-4xl">
            Everything you need to get it done
          </h2>
          <p className="mx-auto mb-16 max-w-xl text-center text-gray-400">
            All the tools built in so you keep doing, not configuring. Kxai bot handles the rest.
          </p>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                icon: Gauge,
                title: "Lightning fast",
                desc: "Optimized builds and edge deployment for sub-second load times.",
              },
              {
                icon: Lock,
                title: "Secure by default",
                desc: "Enterprise-grade security with automatic SSL and DDoS protection.",
              },
              {
                icon: Earth,
                title: "Global CDN",
                desc: "Your app served from 200+ edge locations worldwide.",
              },
              {
                icon: Braces,
                title: "Full code access",
                desc: "Export your code anytime. No lock-in, ever.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-gray-800 bg-[#111] p-6 transition-colors hover:border-gray-700"
              >
                <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-gray-800">
                  <item.icon className="h-5 w-5 text-brand-400" />
                </div>
                <h3 className="mb-1 font-semibold">{item.title}</h3>
                <p className="text-sm leading-relaxed text-gray-400">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ─── CTA Section ─────────────────────────────────────── */}
      <section id="pricing" className="relative z-10 overflow-hidden py-16 sm:py-24">
        <div className="relative mx-auto max-w-3xl px-4 text-center">
          {/* Background glow */}
          <div className="pointer-events-none absolute inset-0">
            <div className="absolute left-1/2 top-1/2 h-[300px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-brand-600/10 blur-[100px]" />
          </div>

          <div className="relative">
            <h2 className="mb-4 text-3xl font-bold sm:text-4xl lg:text-5xl">
              Ready to do this? Kxai bot is.
            </h2>
            <p className="mx-auto mb-8 max-w-xl text-gray-400">
              Thousands of makers are already doing it with Kxai bot.
              Start for free. No credit card required.
            </p>
            <div className="flex flex-col items-center justify-center gap-3 sm:flex-row">
              <Button
                asChild
                className="h-12 rounded-full bg-white px-8 text-sm font-semibold text-black hover:bg-gray-200"
              >
                <Link href="/signup">Start doing for free</Link>
              </Button>
              <Button
                asChild
                variant="ghost"
                className="h-12 rounded-full px-8 text-sm text-gray-400 hover:text-white"
              >
                <Link href="#how-it-works">Learn more</Link>
              </Button>
            </div>
            <p className="mt-4 text-xs text-gray-600">
              Free forever for personal projects. Just do it with Kxai bot.
            </p>
          </div>
        </div>
      </section>

      {/* ─── Footer ──────────────────────────────────────────── */}
      <HomeFooter />
    </div>
  );
}
