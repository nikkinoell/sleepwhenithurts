import { useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import type { VideoCard } from "@shared/schema";
import { Moon, Send, ExternalLink, Heart } from "lucide-react";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
  videos?: VideoCard[];
};

type ChatResponse = {
  conversationId: string;
  reply: string;
  videos: VideoCard[];
  inviteEmail: boolean;
  isCrisis: boolean;
};

const YT_CHANNEL_URL = "https://www.youtube.com/@sleepwhenithurts";

function Logo() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 32 32"
      fill="none"
      aria-label="Sleep When It Hurts"
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="20" cy="13" r="9" fill="hsl(var(--primary))" />
      <circle cx="23" cy="11" r="7" fill="hsl(var(--background))" />
    </svg>
  );
}

function VideoCardView({ video }: { video: VideoCard }) {
  const isLive = video.status === "live" && video.youtubeId;
  const url = isLive
    ? `https://www.youtube.com/watch?v=${video.youtubeId}`
    : YT_CHANNEL_URL;
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="block rounded-lg border border-card-border bg-card p-4 hover-elevate active-elevate-2 transition"
      data-testid={`card-video-${video.id}`}
    >
      <div className="flex items-start gap-3">
        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
          <Moon className="h-4 w-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>{video.duration}</span>
            <span>·</span>
            <span>{isLive ? "on youtube" : "coming soon"}</span>
          </div>
          <div className="mt-1 font-serif text-lg leading-snug text-foreground" data-testid={`text-video-title-${video.id}`}>
            {video.title}
          </div>
          <p className="mt-1 text-sm text-muted-foreground line-clamp-2">{video.description}</p>
          <div className="mt-2 inline-flex items-center gap-1 text-xs text-primary">
            {isLive ? "open on youtube" : "see on youtube when it's up"}
            <ExternalLink className="h-3 w-3" />
          </div>
        </div>
      </div>
    </a>
  );
}

function EmailInvite({ conversationId, onDone }: { conversationId: string; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const { toast } = useToast();
  const submit = useMutation({
    mutationFn: async () => {
      const r = await apiRequest("POST", "/api/subscribe", { email, conversationId });
      return r.json();
    },
    onSuccess: () => {
      toast({ title: "okay. you're on the list.", description: "no daily emails. just the new meditations as they're up." });
      onDone();
    },
    onError: () => {
      toast({ title: "something didn't go through", description: "try again in a moment." });
    },
  });

  return (
    <div className="rounded-lg border border-card-border bg-card/60 p-4">
      <div className="text-sm text-muted-foreground">
        if you want, leave your email. i'll let you know when a new meditation goes up — nothing else, no daily noise.
      </div>
      <form
        className="mt-3 flex flex-col gap-2 sm:flex-row"
        onSubmit={e => {
          e.preventDefault();
          if (!email) return;
          submit.mutate();
        }}
      >
        <Input
          type="email"
          placeholder="your email"
          value={email}
          onChange={e => setEmail(e.target.value)}
          required
          data-testid="input-email"
          className="flex-1"
        />
        <Button type="submit" disabled={submit.isPending} data-testid="button-subscribe">
          {submit.isPending ? "saving…" : "leave it"}
        </Button>
        <Button type="button" variant="ghost" onClick={onDone} data-testid="button-skip-email">
          not tonight
        </Button>
      </form>
    </div>
  );
}

const PROMPT_SUGGESTIONS = [
  "i can't sleep",
  "my body is in pain and i'm exhausted",
  "i'm awake at 3am and my brain won't stop",
  "i don't want to be here tomorrow",
  "i'm tired in a way sleep doesn't fix",
];

export default function Chat() {
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [showEmailInvite, setShowEmailInvite] = useState(false);
  const [emailDismissed, setEmailDismissed] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  const send = useMutation({
    mutationFn: async (text: string) => {
      const res = await apiRequest("POST", "/api/chat", {
        conversationId,
        message: text,
      });
      return (await res.json()) as ChatResponse;
    },
    onSuccess: data => {
      setConversationId(data.conversationId);
      setMessages(prev => [
        ...prev,
        { role: "assistant", content: data.reply, videos: data.videos },
      ]);
      if (data.inviteEmail && !emailDismissed) setShowEmailInvite(true);
    },
    onError: () => {
      setMessages(prev => [
        ...prev,
        {
          role: "assistant",
          content: "something didn't go through on my end. it's not you. try again whenever you want.",
        },
      ]);
    },
  });

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, send.isPending, showEmailInvite]);

  const handleSubmit = (text?: string) => {
    const value = (text ?? input).trim();
    if (!value || send.isPending) return;
    setMessages(prev => [...prev, { role: "user", content: value }]);
    setInput("");
    send.mutate(value);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const isEmpty = messages.length === 0;

  return (
    <div className="relative flex min-h-screen flex-col bg-background text-foreground">
      {/* ambient background — soft amber glow at top, dark navy elsewhere */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 -z-10"
        style={{
          background:
            "radial-gradient(ellipse 80% 50% at 50% -10%, hsl(28 65% 62% / 0.10), transparent 60%), radial-gradient(ellipse 60% 40% at 0% 100%, hsl(230 35% 30% / 0.18), transparent 60%)",
        }}
      />

      {/* header */}
      <header className="sticky top-0 z-10 border-b border-border/60 bg-background/70 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-2xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <Logo />
            <div className="font-serif text-lg leading-none" data-testid="text-brand">
              Sleep When It Hurts
            </div>
          </div>
          <a
            href={YT_CHANNEL_URL}
            target="_blank"
            rel="noreferrer"
            className="text-xs text-muted-foreground hover:text-foreground"
            data-testid="link-youtube"
          >
            youtube
          </a>
        </div>
      </header>

      {/* messages */}
      <main
        ref={scrollRef}
        className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 overflow-y-auto px-4 pb-40 pt-6"
      >
        {isEmpty ? (
          <div className="mt-8 flex flex-col items-start gap-6 sm:mt-16">
            <div>
              <div className="font-serif text-3xl leading-tight text-foreground sm:text-4xl">
                what's keeping you up?
              </div>
              <p className="mt-3 max-w-md text-base leading-relaxed text-muted-foreground">
                this is a quiet place. no advice you didn't ask for. no <span className="italic">just breathe</span>. type whatever's true and i'll keep you company.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {PROMPT_SUGGESTIONS.map(s => (
                <button
                  key={s}
                  type="button"
                  onClick={() => handleSubmit(s)}
                  className="rounded-full border border-border bg-card/60 px-3 py-1.5 text-sm text-muted-foreground hover-elevate active-elevate-2"
                  data-testid={`button-suggestion-${s.slice(0, 12).replace(/\s+/g, "-")}`}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) => (
            <div
              key={i}
              className={
                m.role === "user"
                  ? "flex justify-end"
                  : "flex flex-col gap-3"
              }
              data-testid={`message-${m.role}-${i}`}
            >
              {m.role === "user" ? (
                <div className="max-w-[85%] rounded-2xl rounded-tr-md border border-border/60 bg-secondary/60 px-4 py-2.5 text-foreground">
                  <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                </div>
              ) : (
                <>
                  <div className="max-w-[92%] text-foreground">
                    <p className="whitespace-pre-wrap font-serif text-lg leading-relaxed text-foreground/95">
                      {m.content}
                    </p>
                  </div>
                  {m.videos && m.videos.length > 0 && (
                    <div className="ml-0 flex flex-col gap-2 pt-1">
                      {m.videos.map(v => (
                        <VideoCardView key={v.id} video={v} />
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          ))
        )}

        {send.isPending && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground" data-testid="status-typing">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/70" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/70 [animation-delay:150ms]" />
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-muted-foreground/70 [animation-delay:300ms]" />
          </div>
        )}

        {showEmailInvite && conversationId && (
          <EmailInvite
            conversationId={conversationId}
            onDone={() => {
              setShowEmailInvite(false);
              setEmailDismissed(true);
            }}
          />
        )}
      </main>

      {/* composer */}
      <div className="fixed bottom-0 left-0 right-0 z-10 border-t border-border/60 bg-background/85 backdrop-blur-md">
        <div className="mx-auto w-full max-w-2xl px-4 py-3">
          <div className="flex items-end gap-2 rounded-2xl border border-border bg-card/70 p-2">
            <Textarea
              ref={inputRef}
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              placeholder={isEmpty ? "what's keeping you up?" : "say more if you want"}
              className="min-h-[44px] resize-none border-0 bg-transparent px-2 text-base shadow-none focus-visible:ring-0"
              data-testid="input-message"
            />
            <Button
              type="button"
              size="icon"
              onClick={() => handleSubmit()}
              disabled={!input.trim() || send.isPending}
              data-testid="button-send"
              aria-label="send"
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 px-1 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Heart className="h-3 w-3" /> not therapy. not medical advice. if you're in danger, call 988 or text HOME to 741741.
            </span>
            <span className="hidden sm:inline">enter to send · shift+enter for a new line</span>
          </div>
        </div>
      </div>
    </div>
  );
}
