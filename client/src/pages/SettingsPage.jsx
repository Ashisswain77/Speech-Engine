import React, { useState, useEffect } from 'react';
import { 
  Settings as SettingsIcon, 
  User, 
  Sun, 
  Moon, 
  Globe2, 
  Check,
  Save,
  Volume2
} from 'lucide-react';
import { useVoicePreferences } from '../hooks/useVoicePreferences';
import { useTheme } from '../context/useTheme';
import { useAuth } from '../context/useAuth';

import { getUserInitials } from '../services/userInitials';

export default function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const { user } = useAuth();
  const [activeSection, setActiveSection] = useState('profile');
  const { languages, voices, language, voice, setLanguage, setVoice, loading, save } = useVoicePreferences();
  const [status, setStatus] = useState('');
  useEffect(() => {
    if (!status) return;
    const timer = setTimeout(() => setStatus(''), 2500);
    return () => clearTimeout(timer);
  }, [status]);

  const handleSave = (e) => {
    e.preventDefault();
    if (activeSection !== 'defaults' || !voice || loading) return;
    try {
      save();
      setStatus('saved');
    } catch {
      setStatus('failed');
    }
  };

  const sections = [
    { id: 'profile', label: 'User Profile', icon: User },
    { id: 'appearance', label: 'Appearance', icon: Sun },
    { id: 'defaults', label: 'Voice & Language Defaults', icon: Globe2 },
    { id: 'audio', label: 'Audio Preferences', icon: Volume2 },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2.5">
          <SettingsIcon className="w-6 h-6 text-brand-600 dark:text-brand-400" />
          <span>Studio Settings</span>
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Choose your default voice, language and appearance.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Settings Navigation Tabs */}
        <div className="lg:col-span-1 bg-white dark:bg-slate-900 p-2 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card space-y-1">
          {sections.map((sec) => {
            const Icon = sec.icon;
            const isActive = activeSection === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveSection(sec.id)}
                className={`
                  w-full flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all text-left
                  ${isActive 
                    ? 'bg-brand-50 dark:bg-brand-950/60 text-brand-700 dark:text-brand-300 font-semibold shadow-xs' 
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-800/60'
                  }
                `}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-brand-600 dark:text-brand-400' : 'text-slate-400 dark:text-slate-500'}`} />
                <span>{sec.label}</span>
              </button>
            );
          })}
        </div>

        {/* Content Pane */}
        <div className="lg:col-span-3 bg-white dark:bg-slate-900 p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-card">
          <form onSubmit={handleSave} className="space-y-6">
            {/* Section: Profile */}
            {activeSection === 'profile' && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Personal Information</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Your account details.</p>

                <div className="flex items-center gap-4 pt-2">
                  <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 to-indigo-400 text-white font-bold text-xl flex items-center justify-center shadow-md">
                    {getUserInitials(user?.name, user?.email)}
                  </div>

                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Full Name</label>
                    <input
                      type="text"
                      readOnly
                      value={user?.name || ''}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Email Address</label>
                    <input
                      type="email"
                      readOnly
                      value={user?.email || ''}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Section: Appearance */}
            {activeSection === 'appearance' && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Appearance & Theme</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Customize the studio interface lighting mode.</p>

                <div className="grid grid-cols-2 gap-4 max-w-sm pt-2">
                  <button
                    type="button"
                    onClick={() => setTheme('light')}
                    aria-label="Activate Light Mode"
                    className={`p-4 rounded-xl border text-center transition-all ${
                      theme === 'light'
                        ? 'border-brand-600 bg-brand-50/70 dark:bg-brand-950/40 ring-2 ring-brand-500/20 shadow-xs'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Sun className="w-6 h-6 mx-auto text-amber-500 mb-1.5" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Light Mode</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTheme('dark')}
                    aria-label="Activate Dark Mode"
                    className={`p-4 rounded-xl border text-center transition-all ${
                      theme === 'dark'
                        ? 'border-brand-600 bg-slate-900 dark:bg-slate-800 text-white ring-2 ring-brand-500/20 shadow-md'
                        : 'border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    <Moon className="w-6 h-6 mx-auto text-indigo-400 mb-1.5" />
                    <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">Dark Mode</span>
                  </button>
                </div>
              </div>
            )}

            {/* Section: Defaults */}
            {activeSection === 'defaults' && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Default Synthesis Preferences</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">Select the voice and language pre-selected when launching the studio.</p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Default Language</label>
                    <select
                      value={language.id}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    >
                      {languages.map((l) => (
                        <option key={l.id} value={l.id}>{l.flag} {l.name}</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">Default Voice</label>
                    <select
                      value={voice?.id ?? ''}
                      onChange={(e) => setVoice(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2 text-sm text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-brand-500 focus:outline-none"
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>{v.name} ({v.gender})</option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* Section: Audio Preferences */}
            {activeSection === 'audio' && (
              <div className="space-y-4">
                <h2 className="text-base font-bold text-slate-900 dark:text-white">Audio Export Configuration</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">Recordings are exported as MP3 at 44.1 kHz and 128 kbps.</p>
              </div>
            )}

            {/* Save Buttons Bar — only for sections requiring saving changes */}
            {activeSection === 'defaults' && (
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                {status === 'saved' ? (
                  <span className="inline-flex items-center gap-1.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                    <Check className="w-4 h-4" />
                    Preferences updated successfully
                  </span>
                ) : (
                  <span className="text-xs text-slate-400 dark:text-slate-500">{status === 'failed' ? 'Could not save. Check browser storage permissions.' : 'Defaults apply on this browser.'}</span>
                )}

                <button
                  type="submit"
                  disabled={loading || !voice}
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-brand-600 hover:bg-brand-700 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </div>
  );
}
