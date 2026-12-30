// Crop names (6 Dec): the standard English name on top, the name in a second language under it in italics.
// The second language is a setting on this phone (Settings → Crop names); Tamil to start with, or none.
import { useEffect, useState } from 'react';

// Standard English names where the catalogue uses a local one ("Greens (keerai)", "Kanakambaram", "Cumbu" …).
export const EN = {
  cumbu_napier: 'Hybrid napier', crossandra: 'Crossandra', tuberose: 'Tuberose', chrysanthemum: 'Chrysanthemum',
  greens: 'Greens', okra: 'Okra', cumbu: 'Pearl millet', cholam: 'Sorghum', samai: 'Little millet', thinai: 'Foxtail millet',
  varagu: 'Kodo millet',
};

const LOCAL = {
  ta: {
    maize: 'மக்காச்சோளம்', paddy: 'நெல்', sesame: 'எள்', groundnut: 'நிலக்கடலை', black_gram: 'உளுந்து', green_gram: 'பாசிப்பயறு',
    horse_gram: 'கொள்ளு', fodder_sorghum: 'தீவனச் சோளம்', cumbu_napier: 'கம்பு நேப்பியர்', sugarcane_plant: 'கரும்பு',
    sugarcane_ratoon: 'கட்டைக் கரும்பு', tapioca: 'மரவள்ளி', banana: 'வாழை', jasmine: 'மல்லிகை', marigold: 'செண்டுமல்லி',
    crossandra: 'கனகாம்பரம்', tuberose: 'சம்பங்கி', chrysanthemum: 'செவ்வந்தி', greens: 'கீரை', small_onion: 'சின்ன வெங்காயம்',
    tomato: 'தக்காளி', brinjal: 'கத்தரி', okra: 'வெண்டை', green_chilli: 'பச்சை மிளகாய்', gourds: 'கொடிக் காய்கள்',
    turmeric: 'மஞ்சள்', cotton: 'பருத்தி', sunflower: 'சூரியகாந்தி', ragi: 'கேழ்வரகு', cumbu: 'கம்பு', cholam: 'சோளம்',
    samai: 'சாமை', thinai: 'தினை', varagu: 'வரகு',
    green_manure: 'பசுந்தாள் உரம்', 'bio_manure:goat': 'ஆட்டு எரு', 'bio_manure:cow': 'மாட்டு எரு', 'bio_manure:lake_silt': 'ஏரி வண்டல்',
    empty: 'காலி', coconut: 'தென்னை', neem: 'வேம்பு', trees: 'மற்ற மரங்கள்', bushes: 'புதர்கள்', buildings: 'கட்டடம் அல்லது சாலை',
    water: 'நீர்',
  },
};
export const LANGS = [['ta', 'Tamil'], ['off', 'None']];

const KEY = 'nila.cropLang';
const EVENT = 'nila-crop-lang';
const read = () => { try { return localStorage.getItem(KEY) || 'ta'; } catch { return 'ta'; } };

/** The second language on this phone ('ta' or 'off') and its setter; every crop name on screen follows a change. */
export function useCropLang() {
  const [lang, setLang] = useState(read);
  useEffect(() => {
    const on = () => setLang(read());
    window.addEventListener(EVENT, on);
    return () => window.removeEventListener(EVENT, on);
  }, []);
  const set = (v) => { try { localStorage.setItem(KEY, v); } catch { /* private mode */ } window.dispatchEvent(new Event(EVENT)); };
  return [lang, set];
}

/** The catalogue with the standard English names. */
export const withEnglish = (cat) => (cat?.crops ? { ...cat, crops: cat.crops.map((c) => (EN[c.key] ? { ...c, name: EN[c.key] } : c)) } : cat);

/** The second-language line under a crop's name: italic, or nothing when the setting is off or the name is unknown. */
export function LocalName({ k, style }) {
  const [lang] = useCropLang();
  const t = LOCAL[lang]?.[k];
  return t ? <span style={{ fontStyle: 'italic', fontWeight: 400, ...style }}>{t}</span> : null;
}

/** 28 Dec (crop search): a crop's names in every second language, for a search on the first and second language. */
export const localNames = (k) => Object.values(LOCAL).map((l) => l[k]).filter(Boolean);
