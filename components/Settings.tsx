'use client';

import { useEffect, useState } from 'react';
import { Settings as SettingsIcon, Shield, Bot } from 'lucide-react';
import { WEB_PROVIDERS as PROVIDERS } from '@/lib/providers';

interface SettingsProps {
  showToast: (type: 'success' | 'error' | 'info' | 'warning', message: string) => void;
}

// The app now has one model: the local Buffy agent endpoint. There is nothing
// to configure here — no provider list, no API keys.
export default function Settings({ showToast }: SettingsProps) {
  const [online, setOnline] = useState<boolean | null>(null);
  const agent = PROVIDERS[0];

  useEffect(() => {
    let alive = true;
    fetch('http://127.0.0.1:1234/health')
      .then((r) => r.ok)
      .then((ok) => { if (alive) setOnline(ok); })
      .catch(() => { if (alive) setOnline(false); });
    return () => { alive = false; };
  }, []);

  return (
    <div className="space-y-6 animate-fade-in max-w-4xl mx-auto">
      <div>
        <h2 className="text-2xl font-bold text-white flex items-center gap-2">
          <SettingsIcon className="w-6 h-6 text-accent-400" /> Settings
        </h2>
        <p className="text-dark-400 mt-1">One model. No API keys.</p>
      </div>

      <div className="bg-dark-800/50 border border-accent-500/30 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Bot className="w-5 h-5 text-accent-400" />
          <h3 className="text-lg font-medium text-white">{agent?.name ?? 'Buffy (local agent)'}</h3>
          <span className="px-2 py-0.5 rounded-full bg-green-500/20 text-green-400 text-xs font-medium">Local</span>
        </div>
        <p className="text-sm text-dark-300">
          Every rewrite is sent to the local agent endpoint at <code className="text-accent-300">127.0.0.1:1234</code>.
          No other provider is offered, and the app holds no API keys.
        </p>
        <p className="text-sm text-dark-400">
          Endpoint:{' '}
          {online === null ? 'checking…' : online ? <span className="text-green-400">online</span> : <span className="text-red-400">not answering — start it with <code>“$FREEBUFF_BUN” .tools/agent-model/server.mjs</code></span>}
        </p>
      </div>

      <div className="bg-dark-800/50 border border-dark-700/50 rounded-xl p-4 flex items-start gap-3">
        <Shield className="w-5 h-5 text-accent-400 flex-shrink-0 mt-0.5" />
        <div>
          <p className="text-sm text-dark-200">The app waits up to 15 minutes for an answer, and keeps asking until the text reaches the score.</p>
          <p className="text-xs text-dark-400 mt-1">The agent writes each rewrite into the endpoint&apos;s job folder. If it writes nothing in time, the page shows an error.</p>
        </div>
      </div>

      <button
        onClick={() => showToast('info', 'There is nothing to configure — the agent endpoint is the only model.')}
        className="px-4 py-2 rounded-lg bg-dark-700/60 text-dark-200 text-sm hover:bg-dark-700 transition-colors"
      >
        Why no API keys?
      </button>
    </div>
  );
}
