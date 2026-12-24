import { useEffect, useState } from 'react';
import { ttsService } from '../services/api';
import { useAuth } from '../context/useAuth';

const LANGUAGES = [
  { id: 'en-US', name: 'English (US)', flag: '🇺🇸', native: 'English' },
  { id: 'hi-IN', name: 'Hindi', flag: '🇮🇳', native: 'हिन्दी' },
  { id: 'gu-IN', name: 'Gujarati', flag: '🇮🇳', native: 'ગુજરાતી' },
  { id: 'mr-IN', name: 'Marathi', flag: '🇮🇳', native: 'मराठी' },
  { id: 'es-ES', name: 'Spanish', flag: '🇪🇸', native: 'Español' },
  { id: 'fr-FR', name: 'French', flag: '🇫🇷', native: 'Français' },
  { id: 'de-DE', name: 'German', flag: '🇩🇪', native: 'Deutsch' },
];

const VOICES = {
  'en-US': [
    { id: 'sarah', name: 'Sarah', gender: 'Female', accent: 'American', style: 'Conversational', tag: 'Neural' },
    { id: 'david', name: 'David', gender: 'Male', accent: 'American', style: 'Authoritative', tag: 'Studio' },
    { id: 'sonia', name: 'Sonia', gender: 'Female', accent: 'British', style: 'Expressive', tag: 'Neural' },
    { id: 'marcus', name: 'Marcus', gender: 'Male', accent: 'Australian', style: 'Warm & Deep', tag: 'Studio' },
  ],
  'hi-IN': [
    { id: 'priya', name: 'Priya', gender: 'Female', accent: 'Indian', style: 'Natural', tag: 'Neural' },
    { id: 'aarav', name: 'Aarav', gender: 'Male', accent: 'Indian', style: 'Warm', tag: 'Studio' },
  ],
  'gu-IN': [
    { id: 'diya', name: 'Diya', gender: 'Female', accent: 'Gujarati', style: 'Natural', tag: 'Neural' },
    { id: 'karan', name: 'Karan', gender: 'Male', accent: 'Gujarati', style: 'Clear', tag: 'Studio' },
  ],
  'mr-IN': [
    { id: 'ananya', name: 'Ananya', gender: 'Female', accent: 'Marathi', style: 'Natural', tag: 'Neural' },
    { id: 'rohan', name: 'Rohan', gender: 'Male', accent: 'Marathi', style: 'Expressive', tag: 'Studio' },
  ],
  'es-ES': [
    { id: 'elena', name: 'Elena', gender: 'Female', accent: 'Castilian', style: 'Conversational', tag: 'Neural' },
    { id: 'carlos', name: 'Carlos', gender: 'Male', accent: 'Castilian', style: 'Clear', tag: 'Studio' },
  ],
  'fr-FR': [
    { id: 'chloe', name: 'Chloé', gender: 'Female', accent: 'Parisian', style: 'Warm & Soft', tag: 'Neural' },
    { id: 'lucas', name: 'Lucas', gender: 'Male', accent: 'Parisian', style: 'Narrative', tag: 'Studio' },
  ],
  'de-DE': [
    { id: 'hannah', name: 'Hannah', gender: 'Female', accent: 'Standard', style: 'Crisp', tag: 'Neural' },
    { id: 'felix', name: 'Felix', gender: 'Male', accent: 'Standard', style: 'Professional', tag: 'Studio' },
  ],
};

function loadPreferences(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (typeof saved?.language === 'string' && typeof saved.voice === 'string') return saved;
  } catch { /* The browser may block local storage. */ }
  return { language: 'en-US', voice: 'sarah' };
}

export function useVoicePreferences() {
  const { user } = useAuth();
  const key = 'speechengine.voice.' + user.id;
  const [choice, setChoice] = useState(() => loadPreferences(key));
  const [catalog, setCatalog] = useState(null);
  const [voiceError, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    ttsService.getVoices(signal).then((data) => {
      if (!data?.languages?.length || !data.voices?.length) throw new Error('Empty voice catalog');
      if (!signal.aborted) setCatalog(data);
    }).catch((err) => {
      if (!signal.aborted) setError(err.message);
    }).finally(() => {
      if (!signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [attempt]);

  const languages = catalog?.languages ?? LANGUAGES;
  const language = languages.find((l) => l.id === choice.language) ?? languages[0];
  const voices = catalog ? catalog.voices.filter((v) =>
    v.language === language.id || v.supportedLanguages?.includes(language.id)
  ) : VOICES[language.id];
  const voice = voices.find((v) => v.id === choice.voice) ?? voices[0];

  return {
    languages, voices, language, voice, voiceError, loading,
    setLanguage: (id) => setChoice({ language: id, voice: voice?.id }),
    setVoice: (id) => setChoice({ language: language.id, voice: id }),
    retry() {
      setLoading(true);
      setError(null);
      setAttempt((n) => n + 1);
    },
    save() {
      localStorage.setItem(key, JSON.stringify({ language: language.id, voice: voice.id }));
    },
  };
}
