import React, { useState, useEffect } from 'react';
import {
  X,
  Settings as SettingsIcon,
  Zap,
  Check,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  KeyRound,
  Cpu,
  CheckCircle2,
  Loader2,
  Info,
} from 'lucide-react';
import { api } from '../services/api';
import { LLMProviderId, ProviderConfigInfo } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onProviderChanged?: (provider: string, model: string) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, onProviderChanged }) => {
  const [fastMode, setFastMode] = useState(true);
  const [providers, setProviders] = useState<ProviderConfigInfo[]>([]);
  const [activeProvider, setActiveProvider] = useState<LLMProviderId>('ollama');
  const [selectedTab, setSelectedTab] = useState<LLMProviderId>('ollama');
  const [modelInput, setModelInput] = useState('');
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [allowFallback, setAllowFallback] = useState(false);

  const [whisperModel, setWhisperModel] = useState('tiny.en');
  const [whisperLang, setWhisperLang] = useState('en');

  const [isLoading, setIsLoading] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [statusFeedback, setStatusFeedback] = useState<{ ok: boolean; msg: string } | null>(null);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (isOpen) {
      loadAll();
    }
  }, [isOpen]);

  const loadAll = async () => {
    setIsLoading(true);
    setStatusFeedback(null);
    try {
      const [sysData, provData] = await Promise.all([api.getSystemSettings(), api.getProviders()]);
      setFastMode(sysData.fast_mode);
      const list: ProviderConfigInfo[] = provData.providers || [];
      setProviders(list);
      const act = (provData.active_provider || 'ollama') as LLMProviderId;
      setActiveProvider(act);
      setSelectedTab(act);
      const currentMeta = list.find(p => p.provider === act);
      if (currentMeta) {
        setModelInput(currentMeta.model_name);
        setAllowFallback(Boolean(currentMeta.allow_ollama_fallback));
      }
    } catch (e) {
      console.warn('Could not load settings:', e);
    } finally {
      setIsLoading(false);
    }
  };

  const handleSelectProviderTab = (pid: LLMProviderId) => {
    setSelectedTab(pid);
    setApiKeyInput('');
    setStatusFeedback(null);
    const meta = providers.find(p => p.provider === pid);
    if (meta) {
      setModelInput(meta.model_name);
      setAllowFallback(Boolean(meta.allow_ollama_fallback));
    }
  };

  const selectedMeta = providers.find(p => p.provider === selectedTab);

  const handleTestConnectivity = async () => {
    setIsTesting(true);
    setStatusFeedback(null);
    try {
      const res = await api.checkProviderHealth({
        provider: selectedTab,
        model_name: modelInput || undefined,
        api_key: apiKeyInput.trim() || undefined,
      });
      if (res.ok) {
        setStatusFeedback({ ok: true, msg: `${res.note || 'Connected'} (${res.latency_ms} ms)` });
      } else {
        setStatusFeedback({ ok: false, msg: res.error || 'Connectivity check failed.' });
      }
    } catch (err: any) {
      setStatusFeedback({ ok: false, msg: err?.message || 'Network check failed.' });
    } finally {
      setIsTesting(false);
    }
  };

  const handleEnableProvider = async () => {
    setIsSwitching(true);
    setStatusFeedback(null);
    try {
      const res = await api.switchProvider({
        provider: selectedTab,
        model_name: modelInput || undefined,
        api_key: apiKeyInput.trim() || undefined,
        allow_ollama_fallback: allowFallback,
      });
      if (res.switched) {
        setActiveProvider(selectedTab);
        setApiKeyInput('');
        if (res.status?.providers) setProviders(res.status.providers);
        setStatusFeedback({
          ok: true,
          msg: `Active Intelligence Engine switched to ${selectedMeta?.display_name || selectedTab} (${res.model}).`,
        });
        onProviderChanged?.(selectedTab, res.model);
      } else {
        setStatusFeedback({ ok: false, msg: res.error || 'Could not switch provider.' });
      }
    } catch (err: any) {
      setStatusFeedback({ ok: false, msg: err?.message || 'Switch request failed.' });
    } finally {
      setIsSwitching(false);
    }
  };

  const handleSave = async () => {
    setIsLoading(true);
    try {
      await Promise.all([
        api.updateSystemSettings({ fast_mode: fastMode }),
        api.configureWhisper(whisperModel, whisperLang),
      ]);
      setSavedSuccess(true);
      setTimeout(() => {
        setSavedSuccess(false);
        onClose();
      }, 900);
    } catch (e) {
      console.error('Failed to save settings:', e);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150 text-slate-800 max-h-[92vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-xs">
              <SettingsIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">AI Intelligence Engine & Audio Preferences</h3>
              <p className="text-[11px] text-slate-500">
                Single-Active-Provider Toggle: strictly one LLM handles tutoring, RAG, agents & artifact slides at a time
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5 text-xs overflow-y-auto flex-1">
          {/* 1. AI Intelligence Engine Single-Toggle Switcher */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-sky-600" />
                <span className="font-bold text-slate-900 text-xs uppercase tracking-wider">AI Intelligence Engine</span>
              </div>
              <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300 text-[11px] font-bold">
                Active: {providers.find(p => p.provider === activeProvider)?.display_name || activeProvider.toUpperCase()}
              </span>
            </div>

            {/* 4 Provider Segmented Pills */}
            <div className="grid grid-cols-4 gap-2">
              {([
                { id: 'ollama', label: 'Ollama (Local)' },
                { id: 'openai', label: 'GPT (OpenAI)' },
                { id: 'gemini', label: 'Gemini (Google)' },
                { id: 'claude', label: 'Claude (Anthropic)' },
              ] as { id: LLMProviderId; label: string }[]).map((btn) => {
                const isSelected = selectedTab === btn.id;
                const isAct = activeProvider === btn.id;
                return (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => handleSelectProviderTab(btn.id)}
                    className={`py-2 px-2.5 rounded-xl border text-[11px] font-bold transition-all cursor-pointer flex flex-col items-center gap-0.5 ${
                      isSelected
                        ? 'bg-sky-600 border-sky-600 text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-sky-300'
                    }`}
                  >
                    <span>{btn.label}</span>
                    {isAct && (
                      <span className={`text-[9px] uppercase ${isSelected ? 'text-sky-100' : 'text-emerald-600'}`}>
                        ● Active
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected Provider Details */}
            {selectedMeta && (
              <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
                <div className="flex items-start gap-2 text-[11px] text-slate-600 bg-sky-50 border border-sky-200 rounded-lg p-2.5">
                  <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <span>{selectedMeta.auth_note}</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">Model Identifier</label>
                    <input
                      type="text"
                      value={modelInput}
                      onChange={(e) => setModelInput(e.target.value)}
                      list={`models-${selectedTab}`}
                      className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:border-sky-500"
                    />
                    <datalist id={`models-${selectedTab}`}>
                      {selectedMeta.recommended_models.map(m => (
                        <option key={m} value={m} />
                      ))}
                    </datalist>
                  </div>

                  {selectedMeta.requires_api_key && (
                    <div>
                      <label className="text-[11px] font-bold text-slate-700 flex items-center justify-between mb-1">
                        <span className="flex items-center gap-1"><KeyRound className="w-3 h-3 text-slate-500" /> Official API Key</span>
                        {selectedMeta.has_api_key && (
                          <span className="text-[10px] text-emerald-700 font-mono">Saved ({selectedMeta.api_key_hint})</span>
                        )}
                      </label>
                      <input
                        type="password"
                        value={apiKeyInput}
                        onChange={(e) => setApiKeyInput(e.target.value)}
                        placeholder={selectedMeta.has_api_key ? 'Encrypted key saved (enter new to rotate)' : 'Paste official API key...'}
                        className="w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono text-slate-900 focus:outline-none focus:border-sky-500"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowFallback}
                      onChange={(e) => setAllowFallback(e.target.checked)}
                      className="accent-sky-600"
                    />
                    Allow automatic fallback to Ollama only if this provider fails
                  </label>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleTestConnectivity}
                      disabled={isTesting}
                      className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
                    >
                      {isTesting ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3 text-teal-600" />}
                      Test Connection
                    </button>

                    <button
                      type="button"
                      onClick={handleEnableProvider}
                      disabled={isSwitching}
                      className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-700 text-white font-bold text-[11px] flex items-center gap-1 shadow-xs cursor-pointer"
                    >
                      {isSwitching ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
                      Enable {selectedMeta.display_name}
                    </button>
                  </div>
                </div>

                {statusFeedback && (
                  <div className={`p-2.5 rounded-lg border text-[11px] flex items-center gap-2 ${
                    statusFeedback.ok
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}>
                    {statusFeedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                    <span>{statusFeedback.msg}</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* 2. Transcription Engine & Resource Configuration */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-bold text-slate-900">
                <Zap className="w-4 h-4 text-teal-600" />
                <span>Whisper Speech Recognition & Zero-Lag Controls</span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Local Whisper Model Size</label>
                <select
                  value={whisperModel}
                  onChange={(e) => setWhisperModel(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                >
                  <option value="tiny.en">tiny.en (~75MB, fastest CPU)</option>
                  <option value="tiny">tiny (~75MB, multilingual)</option>
                  <option value="base.en">base.en (~145MB, cleaner grammar)</option>
                  <option value="base">base (~145MB, multilingual)</option>
                  <option value="small.en">small.en (~480MB, higher accuracy)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">Spoken Lecture Language</label>
                <select
                  value={whisperLang}
                  onChange={(e) => setWhisperLang(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                >
                  <option value="en">English (en)</option>
                  <option value="auto">Auto-detect (Multilingual)</option>
                  <option value="hi">Hindi (hi)</option>
                  <option value="es">Spanish (es)</option>
                  <option value="fr">French (fr)</option>
                  <option value="de">German (de)</option>
                </select>
              </div>
            </div>

            <label className="flex items-center justify-between p-3 rounded-xl bg-white border border-slate-200 cursor-pointer">
              <div>
                <p className="font-bold text-slate-800 text-xs">Zero-Lag OpenCV Slide Filter (Recommended)</p>
                <p className="text-[10px] text-slate-500">Keeps slide deduplication (&lt;5ms) independent from VLM inference so live lectures never lag.</p>
              </div>
              <input
                type="checkbox"
                checked={fastMode}
                onChange={(e) => setFastMode(e.target.checked)}
                className="w-4 h-4 accent-sky-600"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <button
            onClick={loadAll}
            disabled={isLoading}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 text-xs font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>

          <div className="flex items-center gap-2">
            <button
              onClick={onClose}
              className="px-3.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
            <button
              onClick={handleSave}
              disabled={isLoading}
              className={`flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-white text-xs font-semibold shadow-sm cursor-pointer ${
                savedSuccess ? 'bg-emerald-600' : 'bg-sky-600 hover:bg-sky-700'
              }`}
            >
              {savedSuccess ? <><Check className="w-3.5 h-3.5" /> Saved!</> : 'Save Audio & Speed Settings'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
