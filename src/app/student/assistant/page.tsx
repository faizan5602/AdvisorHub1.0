"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bot, CircleAlert, RotateCcw, Send, Sparkles, User } from "lucide-react";
import { assistantSuggestedPrompts, generateAssistantReply } from "@/services/assistant";
import { useAuth } from "@/hooks/use-auth";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui";

interface Message {
  id: number;
  role: "user" | "assistant";
  content: string;
  streaming?: boolean;
}

/** Markdown-lite renderer: paragraphs, "- " bullets, and **bold**. */
function renderContent(text: string): ReactNode {
  const blocks = text.split(/\n\s*\n/);
  return blocks.map((block, bi) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const isList = lines.length > 1 && lines.every((l) => l.startsWith("- "));
    const renderInline = (line: string, keyPrefix: string) =>
      line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
        part.startsWith("**") && part.endsWith("**") ? (
          <strong key={`${keyPrefix}-${i}`} className="font-semibold text-ink">{part.slice(2, -2)}</strong>
        ) : (
          <span key={`${keyPrefix}-${i}`}>{part}</span>
        ),
      );
    if (isList) {
      return (
        <ul key={bi} className="space-y-2">
          {lines.map((line, i) => (
            <li key={i} className="flex items-start gap-2.5">
              <span className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-brand-500" />
              <span>{renderInline(line.slice(2), `${bi}-${i}`)}</span>
            </li>
          ))}
        </ul>
      );
    }
    return (
      <p key={bi} className={bi > 0 ? "mt-3" : undefined}>
        {lines.map((line, i) => (
          <span key={i}>{i > 0 ? " " : null}{renderInline(line.replace(/^- /, ""), `${bi}-${i}`)}</span>
        ))}
      </p>
    );
  });
}

const WELCOME: Message = {
  id: 0,
  role: "assistant",
  content:
    "Hello! I can help find information in the official guidelines approved for this portal. For a policy that is not covered there, please contact your advisor or coordinator.",
};

export default function AssistantPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([WELCOME]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const counter = useRef(1);
  const cancelRef = useRef({ cancelled: false });
  const scrollRef = useRef<HTMLDivElement>(null);

  const generating = thinking || messages.some((m) => m.streaming);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [messages, thinking]);

  const send = async (raw: string) => {
    const prompt = raw.trim();
    if (!prompt || generating) return;
    setInput("");
    const userId = counter.current++;
    const assistantId = counter.current++;
    setMessages((list) => [...list, { id: userId, role: "user", content: prompt }]);
    setThinking(true);

    void (async () => {
      setThinking(false);
      setMessages((list) => [...list, { id: assistantId, role: "assistant", content: "", streaming: true }]);
      try {
        await generateAssistantReply(
          prompt,
          (partial) => {
            setMessages((list) => list.map((m) => (m.id === assistantId ? { ...m, content: partial } : m)));
          },
          cancelRef.current,
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "The assistant request failed.";
        setMessages((list) => list.map((item) =>
          item.id === assistantId ? { ...item, content: message } : item));
      } finally {
        setMessages((list) => list.map((m) => (m.id === assistantId ? { ...m, streaming: false } : m)));
      }
    })();
  };

  const reset = () => {
    cancelRef.current.cancelled = true;
    cancelRef.current = { cancelled: false };
    setMessages([WELCOME]);
    setThinking(false);
    setInput("");
  };

  return (
    <div className="mx-auto flex h-[calc(100dvh-148px)] max-w-4xl flex-col">
      {/* Header */}
      <div className="flex items-start justify-between gap-4 pb-4">
        <div className="flex items-center gap-3.5">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-700 text-white shadow-lift">
            <Sparkles className="h-6 w-6" />
          </span>
          <div>
            <h2 className="font-display text-[24px] font-semibold tracking-tight text-ink">AI Project Assistant</h2>
            <p className="text-xs text-ink-soft">Feedback, objectives, milestones, proposal structure, evaluation prep</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={reset} disabled={messages.length <= 1 && !input}>
          <RotateCcw className="h-3.5 w-3.5" /> New chat
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-dashed border-brand-300 bg-brand-50/70 px-4 py-2.5">
        <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-brand-700" />
        <p className="text-[11.5px] leading-relaxed text-brand-900">
          Answers are based on active official guidelines. If a policy is not covered, contact your advisor or coordinator.
        </p>
      </div>

      {/* Chat area */}
      <div ref={scrollRef} className="scroll-slim mt-4 flex-1 space-y-4 overflow-y-auto rounded-2xl border border-line bg-cream/50 p-4 sm:p-5">
        {messages.map((message) => (
          <div key={message.id} className={cn("flex gap-3", message.role === "user" && "flex-row-reverse")}>
            <span
              className={cn(
                "grid h-8 w-8 shrink-0 place-items-center rounded-lg",
                message.role === "assistant" ? "bg-brand-700 text-white" : "bg-ink text-cream",
              )}
            >
              {message.role === "assistant" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
            </span>
            <div
              className={cn(
                "max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-sm",
                message.role === "assistant" ? "rounded-tl-md border border-line bg-white text-ink-soft" : "rounded-tr-md bg-brand-700 text-white",
              )}
            >
              {message.role === "assistant" ? renderContent(message.content) : <p>{message.content}</p>}
              {message.streaming ? <span className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-sm bg-brand-500 align-text-bottom" /> : null}
            </div>
          </div>
        ))}
        {thinking ? (
          <div className="flex gap-3">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand-700 text-white">
              <Bot className="h-4 w-4" />
            </span>
            <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-md border border-line bg-white px-4 py-3.5 shadow-sm">
              {[0, 1, 2].map((i) => (
                <span key={i} className="h-1.5 w-1.5 rounded-full bg-stone-400 animate-dot-bounce" style={{ animationDelay: `${i * 150}ms` }} />
              ))}
            </div>
          </div>
        ) : null}

        {/* Suggested prompts */}
        {messages.length <= 1 && !thinking ? (
          <div className="grid gap-2 pt-1 sm:grid-cols-2">
            {assistantSuggestedPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => send(prompt)}
                className="rounded-xl border border-line bg-white px-4 py-3 text-left text-[13px] font-medium text-ink transition hover:border-brand-400 hover:text-brand-800 hover:shadow-card"
              >
                {prompt}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
        className="mt-4 flex items-end gap-2.5"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          placeholder={`Ask about your project, ${user?.name.split(" ")[0] ?? "student"}…  (Enter to send, Shift+Enter for a new line)`}
          aria-label="Message the AI Project Assistant"
          className="max-h-32 min-h-[52px] flex-1 resize-none rounded-2xl border border-line bg-white px-4 py-3.5 text-sm text-ink placeholder:text-stone-400 shadow-card transition focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-100"
        />
        <button
          type="submit"
          disabled={!input.trim() || generating}
          aria-label="Send message"
          className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-2xl bg-brand-700 text-white shadow-lift transition hover:bg-brand-800 disabled:opacity-45"
        >
          <Send className="h-5 w-5" />
        </button>
      </form>
    </div>
  );
}
