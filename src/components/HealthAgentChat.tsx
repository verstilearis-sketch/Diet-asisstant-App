'use client';
import { useState, useRef, useEffect, memo } from 'react';
import ReactMarkdown from 'react-markdown';
import type { SavedPlan } from '@/lib/storage';
import { computeAll } from '@/lib/calculations';
import { XIcon, SendIcon } from './icons';
import { CoachOrb } from './AliveUI';
import { authedFetch } from '@/lib/api-client';
import { MicButton } from './VoiceInput';

interface Message {
  id: string;
  role: 'user' | 'agent';
  content: string;
  /** True when the reply came from the server's offline fallback, not the live AI. */
  offline?: boolean;
}

// Thrown when /api/chat answers 401: the Supabase session expired or the
// request went out without one. Kept distinct from network/timeout failures
// so the UI can say "sign in again" instead of "couldn't reach the server".
class SessionExpiredError extends Error {}

const SUGGESTIONS = [
  'How much protein should I eat?',
  'What should I eat before a workout?',
  'Am I drinking enough water?',
];

function firstName(name: string): string {
  const n = (name || '').trim().split(/\s+/)[0];
  return n || 'there';
}

function prettyGoal(goal: string): string {
  const labels: Record<string, string> = {
    lose_weight: 'Weight Loss', gain_weight: 'Muscle Gain', maintain: 'Maintenance',
    improve_health: 'Health', athletic: 'Athletic Performance',
  };
  return labels[goal] || (goal || 'health').replace(/_/g, ' ');
}

// Memoized: the parent dashboard re-renders on every keystroke, but the chat
// (and its react-markdown parsing) only needs to update when the plan changes.
export const HealthAgentChat = memo(function HealthAgentChat({ plan, userName, openSignal = 0 }: { plan: SavedPlan; userName?: string; openSignal?: number }) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'init',
      role: 'agent',
      content: `Hi ${firstName(userName || plan.profile.name)} — I'm your health coach. Ask me anything about your **${prettyGoal(plan.profile.goal)}** plan, nutrition, or training.`,
    },
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [failedId, setFailedId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (isOpen) messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isOpen]);

  // Home coach-presence bubble asks us to open.
  useEffect(() => {
    if (openSignal > 0) setIsOpen(true);
  }, [openSignal]);

  // Provider/model names must never reach users. The API streams raw text,
  // so this client-side pass is the backstop (the system prompt is the
  // first line of defense). Applied once the full reply has arrived.
  const sanitizeStreamed = (reply: string): string => {
    let out = reply;
    for (const token of [
      'groq', 'gemini', 'openrouter', 'open-router',
      'llama', 'qwen', 'kimi', 'gpt-oss', 'deepseek', 'mistral', 'gemma',
      'meta ai', 'created by meta', 'anthropic', 'Muse', 'openai', 'chatgpt',
    ]) {
      const pattern = token
        .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
        .replace(/-/g, '[-_]')
        .replace(/ /g, '\\s+');
      out = out.replace(new RegExp(`\\b${pattern}\\b`, 'gi'), 'Zaiq');
    }
    return out;
  };

  const fetchReply = async (
    history: Message[],
    onFirstChunk: () => void,
    onChunk: (partial: string) => void,
  ): Promise<{ text: string; offline: boolean }> => {
    const calcs = computeAll(plan.profile);
    // Today's meals, so even an offline reply can name what they're eating.
    const dayIdx = (new Date().getDay() + 6) % 7; // Monday-first
    const todayPlan = plan.plan.weeklyPlan[dayIdx];
    const today = todayPlan
      ? {
          breakfast: todayPlan.breakfast.name,
          lunch: todayPlan.lunch.name,
          dinner: todayPlan.dinner.name,
          totalCalories: todayPlan.totalCalories,
          totalProtein: [todayPlan.breakfast, todayPlan.morningSnack, todayPlan.lunch, todayPlan.afternoonSnack, todayPlan.dinner].reduce((a, m) => a + (m.protein || 0), 0),
        }
      : null;
    // 55s cap: the server budget is 60s — never spin the typing dots forever
    // on a hung connection. The catch below turns this into a retryable error.
    const controller = new AbortController();
    abortRef.current = controller;
    const timer = setTimeout(() => controller.abort(), 55000);
    try {
      const res = await authedFetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          messages: history.slice(-12),
          userProfile: plan.profile,
          planContext: {
            region: plan.plan.region,
            hydrationPlan: plan.plan.hydrationPlan,
            calorieGoal: calcs.dailyCalorieGoal,
            festival: plan.plan.festivalMode ?? null,
            today,
          },
        }),
      });
      // 401 from requireUser(): the Supabase session expired or never arrived.
      // Throw a distinct error so the UI reports a login problem, not a
      // network failure — the generic message below has misled us once already.
      if (res.status === 401) throw new SessionExpiredError('Sign in required');
      const contentType = res.headers.get('content-type') || '';
      // Offline fallback arrives as JSON; live replies stream as plain text.
      if (contentType.includes('application/json')) {
        const data = await res.json();
        if (data.error) throw new Error(data.error);
        onFirstChunk();
        return { text: data.reply || "I couldn't generate a response — please try again.", offline: !!data.offline };
      }
      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let full = '';
      let first = true;
      // Throttle re-renders: re-parsing markdown on every token janks on
      // phones. Update at most ~4×/second; the final flush below is exact.
      let lastEmit = 0;
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        full += decoder.decode(value, { stream: true });
        if (first) {
          first = false;
          onFirstChunk();
        }
        const now = Date.now();
        if (now - lastEmit >= 250) {
          lastEmit = now;
          onChunk(full);
        }
      }
      onChunk(full);
      return { text: full, offline: false };
    } finally {
      clearTimeout(timer);
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const sendText = async (text: string, retryAgentId?: string) => {
    const trimmed = text.trim();
    if (!trimmed || isTyping) return;
    setFailedId(null);
    let history: Message[];
    let agentId: string;
    if (retryAgentId) {
      // Retry: drop the failed placeholder, reuse the original user message.
      agentId = retryAgentId;
      history = messages.filter((m) => m.id !== retryAgentId);
      setMessages([...history, { id: agentId, role: 'agent', content: '' }]);
    } else {
      const userMsg: Message = { id: `u-${Date.now()}`, role: 'user', content: trimmed };
      history = [...messages, userMsg];
      agentId = `a-${Date.now()}`;
      // Placeholder agent message — fills in live as the stream arrives.
      setMessages([...history, { id: agentId, role: 'agent', content: '' }]);
      setInput('');
    }
    setIsTyping(true);
    try {
      const reply = await fetchReply(
        history,
        () => setIsTyping(false),
        (partial) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === agentId ? { ...m, content: partial } : m)),
          );
        },
      );
      const clean = sanitizeStreamed(reply.text);
      setMessages((prev) =>
        prev.map((m) => (m.id === agentId ? { ...m, content: clean, offline: reply.offline } : m)),
      );
    } catch (err) {
      setFailedId(agentId);
      // A 401 is a login problem, not a network problem — say so plainly.
      const sessionExpired = err instanceof SessionExpiredError;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === agentId
            ? {
                ...m,
                content: sessionExpired
                  ? 'Your sign-in expired. Sign out and sign back in with Google, then try the chat again.'
                  : "I couldn't reach the server. Check your connection and try again.",
              }
            : m,
        ),
      );
    } finally {
      setIsTyping(false);
    }
  };

  // Abort an in-flight request when the chat unmounts or the panel closes.
  useEffect(() => {
    return () => abortRef.current?.abort();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendText(input);
  };

  if (!isOpen) {
    return (
      <button className="hac-fab" onClick={() => setIsOpen(true)} aria-label="Open health coach chat">
        <CoachOrb size={44} />
      </button>
    );
  }

  const showSuggestions = messages.length <= 1 && !isTyping;

  return (
    <div className="hac-panel" role="dialog" aria-label="Health coach chat">
      <div className="hac-header">
        <div className="hac-identity">
          <div className="hac-avatar">
            <CoachOrb size={38} />
          </div>
          <div>
            <div className="hac-title">Health Coach</div>
            <div className="hac-status">
              <span className="hac-status-dot pulse-dot" />
              Online
            </div>
          </div>
        </div>
        <button className="hac-close" onClick={() => setIsOpen(false)} aria-label="Close chat">
          <XIcon size={16} />
        </button>
      </div>

      <div className="hac-messages nice-scroll">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`hac-msg ${msg.role === 'user' ? 'hac-msg-user' : 'hac-msg-agent'}${msg.content.replace(/\s+/g, ' ').trim().length <= 70 ? ' hac-msg-pill' : ''}`}
          >
            <ReactMarkdown>{msg.content}</ReactMarkdown>
            {msg.offline && (
              <div style={{ fontSize: 'var(--fs-caption)', opacity: 0.6, marginTop: 'var(--sp-1)' }}>Offline reply — the live coach didn&apos;t answer</div>
            )}
            {failedId === msg.id && (() => {
              const idx = messages.findIndex((m) => m.id === msg.id);
              const lastUser = [...messages.slice(0, idx)].reverse().find((m) => m.role === 'user');
              return lastUser ? (
                <button
                  type="button" className="btn-secondary"
                  style={{ marginTop: '0.5rem', padding: '0.45rem 1rem', fontSize: 'var(--fs-caption)' }}
                  onClick={() => void sendText(lastUser.content, msg.id)}
                >
                  Try again
                </button>
              ) : null;
            })()}
          </div>
        ))}
        {isTyping && (
          <div className="hac-typing" aria-label="Coach is typing">
            <span className="typing-dot" style={{ animationDelay: '0s' }} />
            <span className="typing-dot" style={{ animationDelay: '0.15s' }} />
            <span className="typing-dot" style={{ animationDelay: '0.3s' }} />
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {showSuggestions && (
        <div className="hac-suggestions">
          {SUGGESTIONS.map((s) => (
            <button key={s} type="button" className="hac-chip" onClick={() => void sendText(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <form className="hac-input-row" onSubmit={handleSubmit}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about nutrition, meals, training…"
          className="hac-input"
          aria-label="Message your health coach"
          autoComplete="off"
        />
        <MicButton value={input} onValue={setInput} label="Dictate your message" polish polishContext="coach" />
        <button
          type="submit"
          className="hac-send"
          disabled={!input.trim() || isTyping}
          aria-label="Send message"
        >
          <SendIcon size={16} />
        </button>
      </form>
    </div>
  );
});
