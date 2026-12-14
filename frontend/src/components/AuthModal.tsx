import React, { useEffect, useRef, useState } from 'react';
import { X, ShieldCheck, Lock, User, LogOut, CheckCircle2, AlertCircle, KeyRound, Sparkles } from 'lucide-react';
import { api } from '../services/api';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: { id: string; email: string; name: string; picture: string } | null;
  onAuthChange: (user: { id: string; email: string; name: string; picture: string } | null) => void;
}

declare global {
  interface Window {
    google?: any;
  }
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  onAuthChange,
}) => {
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [manualToken, setManualToken] = useState('');
  const [showManual, setShowManual] = useState(false);
  const googleBtnRef = useRef<HTMLDivElement>(null);

  const googleClientId =
    import.meta.env.VITE_GOOGLE_CLIENT_ID ||
    '1084824838482-example.apps.googleusercontent.com';

  useEffect(() => {
    if (!isOpen) return;
    setError(null);

    // Initialize Google Identity Services if available
    const initGsi = () => {
      if (window.google?.accounts?.id && googleBtnRef.current && !currentUser) {
        try {
          window.google.accounts.id.initialize({
            client_id: googleClientId,
            callback: async (response: any) => {
              if (response.credential) {
                setLoading(true);
                setError(null);
                try {
                  const user = await api.authenticateGoogle(response.credential);
                  onAuthChange(user);
                  onClose();
                } catch (err: any) {
                  setError(err.message || 'Google authentication failed.');
                } finally {
                  setLoading(false);
                }
              }
            },
          });

          googleBtnRef.current.innerHTML = '';
          window.google.accounts.id.renderButton(googleBtnRef.current, {
            theme: 'filled_black',
            size: 'large',
            shape: 'pill',
            width: 280,
            text: 'continue_with',
          });
        } catch (e) {
          console.debug('GSI render note:', e);
        }
      }
    };

    const timer = setTimeout(initGsi, 300);
    return () => clearTimeout(timer);
  }, [isOpen, currentUser, googleClientId]);

  const handleManualAuth = async () => {
    if (!manualToken.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const user = await api.authenticateGoogle(manualToken.trim());
      onAuthChange(user);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Token verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    api.logoutUser();
    onAuthChange(null);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col text-slate-200">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10 bg-slate-950/40">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 shadow-sm">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-wide">
                Account Security & Authentication
              </h3>
              <p className="text-[11px] text-slate-400">
                Google OAuth 2.0 & HMAC-SHA256 Protection
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
              <span>{error}</span>
            </div>
          )}

          {currentUser ? (
            /* Logged-In User Profile */
            <div className="space-y-4">
              <div className="flex items-center gap-3.5 p-3.5 rounded-xl bg-slate-950/60 border border-slate-800">
                {currentUser.picture ? (
                  <img
                    src={currentUser.picture}
                    alt={currentUser.name}
                    className="w-12 h-12 rounded-full border border-sky-400/40 shadow-sm object-cover"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-sky-500/20 border border-sky-500/40 flex items-center justify-center text-sky-400 font-bold text-lg">
                    {currentUser.name ? currentUser.name[0].toUpperCase() : 'U'}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5">
                    <p className="text-sm font-bold text-white truncate">{currentUser.name}</p>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  </div>
                  <p className="text-xs text-slate-400 truncate">{currentUser.email}</p>
                  <span className="inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    Google Authenticated
                  </span>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-950/40 border border-slate-800 text-[11px] text-slate-400 space-y-1.5">
                <div className="flex items-center gap-2 text-slate-300 font-medium">
                  <Lock className="w-3.5 h-3.5 text-sky-400" />
                  <span>Session Security Status</span>
                </div>
                <p>All your recorded lecture sessions, slide collections, and AI chats are bound to your secure session.</p>
              </div>

              <button
                onClick={handleLogout}
                className="w-full py-2 px-4 rounded-xl bg-slate-800 hover:bg-rose-500/20 hover:text-rose-300 border border-slate-700 hover:border-rose-500/40 text-slate-300 text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            /* Logged-Out / Guest Mode */
            <div className="space-y-4">
              <div className="text-center space-y-1">
                <p className="text-xs text-slate-300 font-medium">
                  Sign in with Google to protect and sync your learning workspaces
                </p>
                <p className="text-[11px] text-slate-500">
                  Zero secrets exposed. Signed securely via Google OpenID Connect.
                </p>
              </div>

              {/* Google Official Button Mount */}
              <div className="flex justify-center py-2">
                <div ref={googleBtnRef} className="min-h-[44px] flex items-center justify-center" />
              </div>

              {/* Security Badges */}
              <div className="grid grid-cols-2 gap-2 pt-2 text-[10px] text-slate-400">
                <div className="p-2.5 rounded-lg bg-slate-950/50 border border-slate-800 flex items-center gap-2">
                  <Lock className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                  <span>HMAC-SHA256 Token</span>
                </div>
                <div className="p-2.5 rounded-lg bg-slate-950/50 border border-slate-800 flex items-center gap-2">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span>OIDC Zero-Secret</span>
                </div>
              </div>

              {/* Developer / Manual Token Toggle */}
              <div className="pt-2 border-t border-white/5">
                <button
                  type="button"
                  onClick={() => setShowManual(!showManual)}
                  className="text-[11px] text-slate-500 hover:text-slate-300 transition-colors flex items-center gap-1 mx-auto cursor-pointer"
                >
                  <KeyRound className="w-3 h-3" />
                  <span>{showManual ? 'Hide manual token input' : 'Developer: Enter Google ID token'}</span>
                </button>

                {showManual && (
                  <div className="mt-3 space-y-2">
                    <textarea
                      value={manualToken}
                      onChange={(e) => setManualToken(e.target.value)}
                      placeholder="Paste raw Google ID token (JWT) here..."
                      rows={2}
                      className="w-full bg-slate-950/80 border border-slate-800 rounded-lg p-2 text-[11px] text-slate-200 focus:outline-none focus:border-sky-500 font-mono"
                    />
                    <button
                      onClick={handleManualAuth}
                      disabled={loading || !manualToken.trim()}
                      className="w-full py-1.5 px-3 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold disabled:opacity-50 transition-colors cursor-pointer"
                    >
                      {loading ? 'Verifying with Google...' : 'Verify Token'}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}

        </div>
      </div>
    </div>
  );
};
