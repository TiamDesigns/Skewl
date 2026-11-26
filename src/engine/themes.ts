export type ThemeId =
  | 'bathhouse-ducks'
  | 'bathhouse-dusk'
  | 'midnight-blueprint'
  | 'oscilloscope'
  | 'matcha-onsen'
  | 'solar-studio'
  | 'sakura-paper';

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  mode: 'dark' | 'light';
  tagline: string;
  swatches: [string, string, string];
}

export const APP_THEMES: ThemeMeta[] = [
  {
    id: 'bathhouse-ducks',
    name: 'Bathhouse Ducks',
    mode: 'dark',
    tagline: 'Roasted hinoki timber, sage mineral water & antique brass',
    swatches: ['#2B231D', '#5C8D62', '#D4A359'],
  },
  {
    id: 'bathhouse-dusk',
    name: 'Bathhouse Dusk',
    mode: 'dark',
    tagline: 'Warm cedar workshop, lacquer terracotta & lantern gold',
    swatches: ['#221A1D', '#C85A48', '#D4A359'],
  },
  {
    id: 'midnight-blueprint',
    name: 'Midnight Blueprint',
    mode: 'dark',
    tagline: 'Deep engineering navy & electric cyan',
    swatches: ['#12192b', '#3882b8', '#4c9a68'],
  },
  {
    id: 'oscilloscope',
    name: 'Oscilloscope Lab',
    mode: 'dark',
    tagline: 'Phosphor CRT green & warm amber trace',
    swatches: ['#101a14', '#4c9a68', '#D4A359'],
  },
  {
    id: 'matcha-onsen',
    name: 'Matcha Onsen',
    mode: 'light',
    tagline: 'Warm aged parchment, leaf sage & antique brass',
    swatches: ['#faf6eb', '#5C8D62', '#B88538'],
  },
  {
    id: 'solar-studio',
    name: 'Solar Studio',
    mode: 'light',
    tagline: 'Crisp studio white & cobalt engineering blue',
    swatches: ['#ffffff', '#0284c7', '#6366f1'],
  },
  {
    id: 'sakura-paper',
    name: 'Sakura Paper',
    mode: 'light',
    tagline: 'Soft rose-tinted paper & plum ink',
    swatches: ['#fffdfd', '#a63d64', '#B9863B'],
  },
];

export function getThemeMeta(id: string): ThemeMeta {
  return APP_THEMES.find((t) => t.id === id) ?? APP_THEMES[0];
}
