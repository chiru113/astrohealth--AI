import { useEffect, useRef, useState } from 'react';
import { Bot, Send, Trash2 } from 'lucide-react';
import type {
  AppMode,
  AssistantMessage,
  BodyAnalysisResult,
  HealthMeasurement,
} from '../types/astrohealth.ts';

interface AssistantPageProps {
  appMode: AppMode;
  latestMeasurement: HealthMeasurement | null;
  latestBodyScan: BodyAnalysisResult | null;
  prefillPrompt: string | null;
  onConsumePrefill: () => void;
}

const STARTER_PROMPTS = [
  'Explain my latest body-region detection results and what camera detection cannot measure.',
  'What do Normal, High, Low, and Unavailable health readings mean?',
  'Compare Earth Mode and Space Mode health monitoring differences.',
  'Explain my latest vital measurements and general astronaut wellness.',
];

export function AssistantPage({
  appMode,
  latestMeasurement,
  latestBodyScan,
  prefillPrompt,
  onConsumePrefill,
}: AssistantPageProps) {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch('/api/assistant/history')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.messages)) setMessages(d.messages);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (prefillPrompt) {
      setInput(prefillPrompt);
      onConsumePrefill();
    }
  }, [prefillPrompt, onConsumePrefill]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (textToSend?: string) => {
    const content = (textToSend ?? input).trim();
    if (!content || sending) return;
    setSending(true);
    setError(null);
    if (!textToSend) setInput('');

    try {
      const res = await fetch('/api/assistant/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: content }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error ?? 'Failed to get educational guidance.');
      }
      setMessages(data.messages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Assistant error occurred.');
    } finally {
      setSending(false);
    }
  };

  const clearHistory = async () => {
    const res = await fetch('/api/assistant/history', { method: 'DELETE' });
    const data = await res.json();
    if (Array.isArray(data.messages)) setMessages(data.messages);
  };

  return (
    <div className="space-y-6">
      <div className="glass-panel rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-lg font-bold text-white">AI Health & Space Wellness Assistant</h1>
          <p className="text-xs text-slate-400">
            Explains camera body-region detection, Normal/High/Low readings, Earth vs. Space
            differences, and astronaut wellness. Never diagnoses conditions from camera images or
            vitals.
          </p>
        </div>
        <button
          type="button"
          onClick={clearHistory}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-900 border border-slate-700 text-slate-300 hover:text-white"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Clear Conversation</span>
        </button>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Chat Thread */}
        <div className="lg:col-span-8 glass-panel rounded-xl flex flex-col min-h-[420px] h-[65vh] max-h-[600px]">
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed space-y-1 ${
                    m.role === 'user'
                      ? 'bg-cyan-500/15 border border-cyan-500/35 text-slate-100'
                      : 'bg-[#0A0F1B] border border-slate-800 text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 text-[11px] font-mono text-slate-400">
                    {m.role === 'assistant' && <Bot className="h-3.5 w-3.5 text-cyan-300" />}
                    <span>{m.role === 'user' ? 'User / Crew' : 'AstroHealth Educational Guide'}</span>
                  </div>
                  <div className="whitespace-pre-wrap">{m.content}</div>
                </div>
              </div>
            ))}
            {sending && (
              <div className="text-xs font-mono text-slate-400">
                Preparing educational wellness response...
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {error && (
            <div className="mx-5 mb-3 p-3 rounded-lg bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200">
              {error}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="p-4 border-t border-slate-800 flex items-center gap-2.5"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about body-region scans, Normal/High/Low vitals, or Earth vs Space..."
              className="flex-1 px-3.5 py-2.5 rounded-lg bg-[#080B13] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-500"
            />
            <button
              type="submit"
              disabled={sending || !input.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-semibold bg-cyan-500 text-slate-950 hover:bg-cyan-400 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </form>
        </div>

        {/* Context & Starter Questions */}
        <div className="lg:col-span-4 space-y-4">
          <div className="glass-panel rounded-xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-white">Suggested Questions</h2>
            <div className="space-y-2">
              {STARTER_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  disabled={sending}
                  onClick={() => sendMessage(q)}
                  className="w-full text-left p-3 rounded-lg bg-[#090E1A] border border-slate-800 hover:border-cyan-500/40 text-xs text-slate-200 transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <div className="glass-panel rounded-xl p-5 space-y-2.5">
            <h2 className="text-sm font-semibold text-white">
              Active Context ({appMode === 'earth' ? 'Earth Mode' : 'Space Mode'})
            </h2>
            {latestMeasurement ? (
              <div className="text-xs font-mono text-slate-300 space-y-1 tabular-nums">
                <div>
                  Source:{' '}
                  <span className="text-cyan-300">
                    {latestMeasurement.source === 'manual' ? 'Validated Sensor' : 'DEMO'}
                  </span>
                </div>
                <div>Heart Rate: {Math.round(latestMeasurement.heart_rate)} BPM</div>
                <div>
                  Blood Pressure: {Math.round(latestMeasurement.systolic_bp)}/
                  {Math.round(latestMeasurement.diastolic_bp)} mmHg
                </div>
                <div>SpO2: {latestMeasurement.spo2.toFixed(1)}%</div>
                <div>Resp Rate: {Math.round(latestMeasurement.respiratory_rate ?? 16)} bpm</div>
                <div>Temp: {latestMeasurement.temperature_c.toFixed(1)} °C</div>
                <div>Activity: {latestMeasurement.activity_minutes} min/day</div>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No readings recorded yet.</p>
            )}
            {latestBodyScan && (
              <div className="pt-2 border-t border-slate-800 text-[11px] text-slate-300">
                Latest Camera Scan:{' '}
                <span className="font-mono text-cyan-300">
                  {latestBodyScan.detections.map((d) => d.region).join(', ') || 'None'}
                </span>
              </div>
            )}
            <p className="pt-2 border-t border-slate-800 text-[11px] text-slate-400 leading-relaxed">
              Safety boundary: Educational explanations only. Never diagnoses conditions or claims
              body parts are medically normal from camera images.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
