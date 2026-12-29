import type { ItemId } from '../player/inventory';
import type { LootId } from '../systems/treasure';

/** Eşya simgeleri: 32×32 çizgi–dolgu SVG. Renkler eşyanın kendi renkleridir. */
const svg = (inner: string) => `<svg viewBox="0 0 32 32" aria-hidden="true">${inner}</svg>`;
const SWORD = svg('<g stroke-linejoin="round" stroke-width="1"><path d="M25 3l4 0 0 4L14 22l-4-4z" fill="#dfe6ee" stroke="#6b7480"/><path d="M27 5L12 20" stroke="#fff" fill="none"/><path d="M7 16l9 9-2 2-9-9z" fill="#8a929c" stroke="#4a5058"/><path d="M9 21l2 2-6 6-2-2z" fill="#7a2a24" stroke="#3a1512"/></g>');
const KNIFE = svg('<g stroke-linejoin="round" stroke-width="1"><path d="M27 4c1 7-4 12-11 16l-3-3z" fill="#e6ecf2" stroke="#6b7480"/><path d="M11 15l6 6-2 2-6-6z" fill="#8a929c" stroke="#4a5058"/><path d="M11 19l3 3-7 7-3-3z" fill="#5a3a22" stroke="#2a1a10"/></g>');
const MEDIC = svg('<g stroke-width="1"><rect x="4" y="9" width="24" height="15" rx="7" fill="#f1e9dc" stroke="#9a8c78"/><ellipse cx="9" cy="16.5" rx="4" ry="6.5" fill="#dccfba" stroke="#9a8c78"/><ellipse cx="9" cy="16.5" rx="1.6" ry="2.8" fill="#9a8c78"/><path d="M20 12v9M15.500 16.500h9" stroke="#c8303a" stroke-width="3"/></g>');
const MAP = svg('<g stroke-linejoin="round" stroke-width="1"><path d="M4 8l8-3 8 3 8-3v19l-8 3-8-3-8 3z" fill="#e2c88e" stroke="#7a5a2c"/><path d="M12 5v19M20 8v19" stroke="#b08f52" fill="none"/><path d="M7 20c3-5 6 1 8-4s4-3 6-5" stroke="#6a4a22" stroke-dasharray="2 2" fill="none" stroke-width="1.500"/><path d="M20 8l5 5M25 8l-5 5" stroke="#c8202a" stroke-width="2.400"/></g>');
const FLARE = svg('<g stroke-width="1"><path d="M10 14l8 8-8 7-6-6z" fill="#b8322a" stroke="#5a1512"/><path d="M12 12l8 8" stroke="#e8d9b0" stroke-width="3"/><path d="M22 3l1.500 5 5-1-3 4 4 3-5 .5-.5 5-3-4-4.500 2 1.500-5-4-3 5-.5z" fill="#ffb03a" stroke="#ff5a1a"/></g>');
const HOOD = svg('<g stroke-linejoin="round" stroke-width="1"><path d="M16 3c8 3 11 11 11 18l-4 7H9l-4-7C5 14 8 6 16 3z" fill="#2f6e44" stroke="#163a24"/><path d="M16 9c5 2 6 7 6 11l-3 5h-6l-3-5c0-4 1-9 6-11z" fill="#101a14" stroke="#1f4a30"/></g>');
const GLASSES = svg('<g fill="#9fdcff" fill-opacity=".55" stroke="#2f3a44" stroke-width="2"><circle cx="9" cy="17" r="6"/><circle cx="23" cy="17" r="6"/><path d="M15 16c.7-1 1.300-1 2 0M3 15l-1-4M29 15l1-4" fill="none"/></g>');
const SCARF = svg('<g stroke-linejoin="round" stroke-width="1"><path d="M5 8c6-4 16-4 22 0l-1 7c-6 3-14 3-20 0z" fill="#c8281f" stroke="#5a100c"/><path d="M17 15l6-1 2 14-6 1zM11 15l5 1-2 11-5-1z" fill="#a81e18" stroke="#5a100c"/></g>');
const COINS = svg('<g fill="#f0b93a" stroke="#7a5510" stroke-width="1"><ellipse cx="12" cy="24" rx="9" ry="4"/><ellipse cx="12" cy="20" rx="9" ry="4"/><ellipse cx="12" cy="16" rx="9" ry="4"/><ellipse cx="21" cy="12" rx="8" ry="3.500"/><ellipse cx="21" cy="8.500" rx="8" ry="3.500"/></g>');
const NEEDLE = svg('<g stroke-width="1" stroke-linejoin="round"><path d="M20 5l7 7-11 11-7-7z" fill="#ff8a5a" fill-opacity=".85" stroke="#5a1a10"/><path d="M12.500 19.500L4 28" stroke="#d8dee6" stroke-width="2"/><path d="M22 3l7 7M25.500 6.500L29 3" stroke="#c9d0d8" stroke-width="2.500"/></g>');
const SPEAR = svg('<g stroke-width="1" stroke-linejoin="round"><path d="M5 27l16-16" stroke="#6a727a" stroke-width="4"/><path d="M18 9l9-5-4 10z" fill="#ff9a3a" stroke="#7a3a10"/><path d="M4 23l5 5" stroke="#3a4048" stroke-width="3"/></g>');
const STAR = svg('<path d="M16 3l3.800 8.500 9.200.9-7 6.100 2.100 9.100L16 22.800 7.900 27.600 10 18.500 3 12.400l9.200-.9z" fill="#ffd75a" stroke="#7a5510"/>');
const POWER = svg('<g stroke-linejoin="round" stroke-width="1"><path d="M18 2L6 18h8l-3 12 14-18h-9z" fill="#ff7a3a" stroke="#6a1a08"/></g>');

export const ITEM_ICON: Record<ItemId, string> = { sword: SWORD, knife: KNIFE, medic: MEDIC, map: MAP, flare: FLARE, hood: HOOD, glasses: GLASSES, scarf: SCARF };
export const LOOT_ICON: Record<LootId, string> = { coins: COINS, xp: STAR, needle: NEEDLE, knives: KNIFE, medic: MEDIC, spears: SPEAR, flares: FLARE, gear: GLASSES, map: MAP, power: POWER };
