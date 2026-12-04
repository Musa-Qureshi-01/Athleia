"use client";

import { useRef, useState, useSyncExternalStore } from "react";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import { X, ArrowRight } from "lucide-react";
import { AxiosMark } from "@/components/ui/AxiosMark";
import Link from "next/link";

interface ChatMessage {
  sender: "bot" | "user";
  text: string;
}

const subscribeToMount = () => () => {};

export function FloatingAssistantWidget() {
  const mounted = useSyncExternalStore(
    subscribeToMount,
    () => true,
    () => false,
  );
  const reduceMotion = useReducedMotion();
  const launcher = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const restoreLauncherFocus = useRef(false);
  const [isOpen, setIsOpen] = useState(false);
  const [inputVal, setInputVal] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      sender: "bot",
      text: "Axios secures and connects knowledge across 100+ apps to power AI-native workflows and reduce token costs. How are you approaching AI adoption in your teams?",
    },
  ]);
  const [isTyping, setIsTyping] = useState(false);

  function closeAssistant() {
    restoreLauncherFocus.current = true;
    setIsOpen(false);
  }

  const handleSend = (textToSend?: string) => {
    const q = textToSend || inputVal.trim();
    if (!q) return;

    // Add user message
    setMessages((prev) => [...prev, { sender: "user", text: q }]);
    setInputVal("");
    setIsTyping(true);

    // Simulate smart enterprise AI response
    setTimeout(() => {
      let reply =
        "Axios indexes your company's dispersed knowledge across Slack, Jira, Drive, Confluence, and internal databases with real-time ACL security. Would you like to schedule a customized enterprise walkthrough?";
      const lower = q.toLowerCase();
      if (
        lower.includes("meeting") ||
        lower.includes("demo") ||
        lower.includes("book")
      ) {
        reply =
          "You can book an executive architecture review directly with our enterprise engineering team. Click 'Book a meeting' to select a time that fits your schedule!";
      } else if (
        lower.includes("security") ||
        lower.includes("permission") ||
        lower.includes("privacy")
      ) {
        reply =
          "Axios operates with strict zero-retention and zero model training guarantees. Our enterprise permission engine mirrors ACLs in sub-second intervals to guarantee no unauthorized data leakage.";
      } else if (lower.includes("pricing") || lower.includes("cost")) {
        reply =
          "Axios offers tailored enterprise tiers based on active knowledge seats and VPC deployment requirements. Our team can prepare an ROI model for your organization.";
      }

      setMessages((prev) => [...prev, { sender: "bot", text: reply }]);
      setIsTyping(false);
    }, 700);
  };

  if (!mounted) return null;

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-50 flex justify-end font-sans sm:left-auto sm:bottom-6 sm:right-6">
      <AnimatePresence mode="wait">
        {isOpen ? (
          <motion.div
            key="assistant-panel"
            role="dialog"
            aria-label="Ask Axios"
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.28 }}
            animate={{ opacity: 1, scale: reduceMotion ? 1 : [0.28, 0.74, 1] }}
            exit={{
              opacity: 0,
              scale: reduceMotion ? 1 : 0.28,
              transition: { duration: reduceMotion ? 0 : 0.18 },
            }}
            transition={{
              duration: reduceMotion ? 0 : 0.38,
              scale: {
                duration: reduceMotion ? 0 : 0.38,
                ease: "easeOut",
                times: [0, 0.56, 1],
              },
            }}
            onAnimationComplete={() =>
              closeButton.current?.focus({ preventScroll: true })
            }
            onKeyDown={(event) => {
              if (event.key === "Escape") {
                event.stopPropagation();
                closeAssistant();
              }
            }}
            className="pointer-events-auto flex h-[min(420px,68dvh)] w-full max-w-[380px] origin-bottom-right flex-col overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-2xl sm:h-[min(480px,72dvh)] sm:w-[380px]"
          >
            {/* Header */}
            <div className="p-3.5 sm:p-4 border-b border-neutral-100 flex items-center justify-between bg-white shrink-0">
              <div className="flex items-center gap-2.5 sm:gap-3">
                {/* Brand Logo Icon */}
                <AxiosMark size={30} badge />
                <div>
                  <h4 className="text-xs sm:text-sm font-bold text-neutral-900 leading-tight">
                    Axios
                  </h4>
                  <p className="text-[10px] sm:text-[11px] text-neutral-500 font-medium">
                    AI Enterprise Assistant
                  </p>
                </div>
              </div>
              <button
                ref={closeButton}
                onClick={closeAssistant}
                className="flex size-9 cursor-pointer items-center justify-center rounded-md text-neutral-600 transition-colors hover:bg-neutral-100 hover:text-neutral-900 focus-visible:outline-2 focus-visible:outline-offset-2"
                aria-label="Close assistant"
              >
                <X size={16} />
              </button>
            </div>

            {/* Conversation Area (Scrollable flex-1) */}
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-white p-3 sm:p-4">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex ${msg.sender === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] text-xs sm:text-[13px] leading-relaxed p-3 rounded-sm ${
                      msg.sender === "user"
                        ? "bg-[#2c5252] text-white"
                        : "bg-[#F7F8FA] text-neutral-800 border border-neutral-200/60"
                    }`}
                  >
                    {msg.text}
                  </div>
                </div>
              ))}

              {isTyping && (
                <div className="flex justify-start">
                  <div className="bg-[#F7F8FA] text-neutral-500 p-2.5 rounded-sm border border-neutral-200/60 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2c5252] animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2c5252] animate-bounce [animation-delay:0.2s]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#2c5252] animate-bounce [animation-delay:0.4s]" />
                  </div>
                </div>
              )}

              {/* Quick Action Pills inside chat */}
              {messages.length === 1 && (
                <div className="pt-2 flex flex-col gap-1.5">
                  <Link
                    href="/get-a-demo"
                    className="block w-full py-2 px-3 rounded-sm text-xs font-semibold bg-[#ebf2f2] text-[#2c5252] hover:bg-[#E1E7FF] transition-colors text-center cursor-pointer shadow-2xs"
                  >
                    Book an architecture review
                  </Link>
                  <button
                    type="button"
                    onClick={() =>
                      handleSend(
                        "How does Axios handle real-time ACL permissions and security?",
                      )
                    }
                    className="w-full py-2 px-3 rounded-sm text-xs font-semibold bg-[#ebf2f2] text-[#2c5252] hover:bg-[#E1E7FF] transition-colors text-center cursor-pointer shadow-2xs"
                  >
                    Ask about permission security
                  </button>
                </div>
              )}
            </div>

            {/* Input Area */}
            <div className="p-3 border-t border-neutral-100 bg-[#FAF8F5] shrink-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="relative flex items-center"
              >
                <input
                  type="text"
                  value={inputVal}
                  onChange={(e) => setInputVal(e.target.value)}
                  placeholder="Ask Axios a question..."
                  aria-label="Ask Axios a question"
                  className="w-full h-10 pl-3.5 pr-10 text-[16px] sm:text-xs rounded-sm border border-neutral-200 bg-white focus:outline-none focus:border-[#2c5252] focus:ring-1 focus:ring-[#2c5252] transition-all text-neutral-900 placeholder:text-neutral-400"
                />
                <button
                  type="submit"
                  disabled={!inputVal.trim()}
                  className="absolute right-1.5 w-7 h-7 rounded-sm bg-neutral-100 disabled:opacity-40 hover:bg-[#2c5252] hover:text-white text-neutral-600 transition-colors flex items-center justify-center cursor-pointer disabled:cursor-not-allowed"
                  aria-label="Send query"
                >
                  <ArrowRight size={14} />
                </button>
              </form>

              {/* Disclaimer */}
              <p className="mt-2 text-[10px] text-neutral-400 leading-tight text-center">
                Grounded in primary industrial knowledge · Zero model retention
              </p>
            </div>
          </motion.div>
        ) : (
          <motion.button
            key="assistant-launcher"
            ref={launcher}
            initial={{ opacity: 0, scale: reduceMotion ? 1 : 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{
              opacity: 0,
              scale: reduceMotion ? 1 : 0.9,
              transition: { duration: 0.08 },
            }}
            transition={{ duration: reduceMotion ? 0 : 0.15 }}
            onAnimationComplete={() => {
              if (restoreLauncherFocus.current) {
                launcher.current?.focus({ preventScroll: true });
                restoreLauncherFocus.current = false;
              }
            }}
            onClick={() => setIsOpen(true)}
            className="pointer-events-auto flex h-10 cursor-pointer select-none items-center gap-2 rounded-lg border border-[#3a6666] bg-[#2c5252] pl-2.5 pr-4 text-xs font-semibold tracking-tight text-white shadow-lg transition-all hover:bg-[#224141] hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 active:scale-95"
            aria-label="Open Axios assistant"
          >
            <AxiosMark size={24} badge />
            <span>Ask Axios</span>
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}
