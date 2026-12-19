export const BASE_IMAGE_SRC = '/assets/lights/base_off.webp';
export const BASE_LQIP_SRC = '/assets/lights/base_off_lqip.webp';

export const MOONLIGHT_CONFIG = {
  id: 'moonlight',
  name: 'Moonlight',
  deltaSrc: '/assets/lights/delta_moonlight.webp',
  defaultBrightness: 0.15,
};

/**
 * Centralized inventory for all 5 controllable interior light fixtures.
 * Coordinates (x, y) and hit-zone sizes are percentages of the locked 16:9 stage.
 * `soundUrl` is stored per fixture so custom .mp3/.wav switch effects can be
 * dropped in later with zero component refactoring.
 */
export const FIXTURES = [
  {
    id: 'sconces',
    name: 'Linear Wall Sconces',
    shortName: 'Sconces',
    shortcut: '1',
    x: 9.8,
    y: 43.2,
    hitWidth: 11.5,
    hitHeight: 37,
    deltaSrc: '/assets/lights/delta_sconces.webp',
    brightDeltaSrc: '/assets/lights/delta_sconces_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f6c88a',
    soundUrl: null,
  },
  {
    id: 'floor',
    name: 'Angled Floor Lamp',
    shortName: 'Floor Lamp',
    shortcut: '2',
    x: 27.6,
    y: 44.5,
    hitWidth: 12.5,
    hitHeight: 19,
    deltaSrc: '/assets/lights/delta_floor.webp',
    brightDeltaSrc: '/assets/lights/delta_floor_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f5efe6',
    soundUrl: null,
  },
  {
    id: 'pendant',
    name: 'Woven Wire Pendant',
    shortName: 'Pendant',
    shortcut: '3',
    x: 49.9,
    y: 32.5,
    hitWidth: 21,
    hitHeight: 17,
    deltaSrc: '/assets/lights/delta_pendant.webp',
    brightDeltaSrc: '/assets/lights/delta_pendant_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f5b971',
    soundUrl: null,
  },
  {
    id: 'table',
    name: 'Smoked-Glass Table Lamp',
    shortName: 'Table Lamp',
    shortcut: '4',
    x: 83.8,
    y: 63.2,
    hitWidth: 11.5,
    hitHeight: 20,
    deltaSrc: '/assets/lights/delta_table.webp',
    brightDeltaSrc: '/assets/lights/delta_table_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f4a95a',
    soundUrl: null,
  },
  {
    id: 'candle',
    name: 'Glass Candle Lantern',
    shortName: 'Candle',
    shortcut: '5',
    x: 57.7,
    y: 66.2,
    hitWidth: 8.5,
    hitHeight: 14.5,
    deltaSrc: '/assets/lights/delta_candle.webp',
    brightDeltaSrc: '/assets/lights/delta_candle_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f7c17c',
    soundUrl: null,
  },
];

export const DESKTOP_ESSENTIAL_PRELOAD = [
  BASE_IMAGE_SRC,
  MOONLIGHT_CONFIG.deltaSrc,
  ...FIXTURES.map((f) => f.deltaSrc),
];

export const DESKTOP_DEFERRED_PRELOAD = [
  '/assets/lights/morning.webp',
  ...FIXTURES.map((f) => f.brightDeltaSrc),
];

export const ALL_PRELOAD_IMAGES = [
  ...DESKTOP_ESSENTIAL_PRELOAD,
  ...DESKTOP_DEFERRED_PRELOAD,
];

export const DESKTOP_SCENE = {
  id: 'desktop',
  isMobile: false,
  title: 'The Lakeside Room',
  subtitle: 'Click any light to illuminate · Hold or scroll to dim',
  baseSrc: BASE_IMAGE_SRC,
  baseAlt: 'Dark lakeside living room',
  morningSrc: '/assets/lights/morning.webp',
  moonlight: MOONLIGHT_CONFIG,
  fixtures: FIXTURES,
  preloadImages: DESKTOP_ESSENTIAL_PRELOAD,
  deferredImages: DESKTOP_DEFERRED_PRELOAD,
};

/**
 * 9:16 Mobile Conservatory Scene inventory.
 * Coordinates (x, y) and hit-zone sizes are percentages of the locked 9:16 stage.
 */
export const MOBILE_FIXTURES = [
  {
    id: 'sconces',
    name: 'Pleated Wall Sconces',
    shortName: 'Sconces',
    shortcut: '1',
    x: 11.5,
    y: 36.8,
    hitWidth: 20,
    hitHeight: 14,
    deltaSrc: '/assets/mobile/lights/delta_sconces.webp',
    brightDeltaSrc: '/assets/mobile/lights/delta_sconces_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f6c88a',
    soundUrl: null,
  },
  {
    id: 'floor',
    name: 'Sage Dome Floor Lamp',
    shortName: 'Floor Lamp',
    shortcut: '2',
    x: 28.0,
    y: 50.0,
    hitWidth: 18,
    hitHeight: 11,
    deltaSrc: '/assets/mobile/lights/delta_floor.webp',
    brightDeltaSrc: '/assets/mobile/lights/delta_floor_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f5efe6',
    soundUrl: null,
  },
  {
    id: 'pendant',
    name: 'Opal-Glass Pendant',
    shortName: 'Pendant',
    shortcut: '3',
    x: 33.0,
    y: 23.8,
    hitWidth: 27,
    hitHeight: 12,
    deltaSrc: '/assets/mobile/lights/delta_pendant.webp',
    brightDeltaSrc: '/assets/mobile/lights/delta_pendant_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f5b971',
    soundUrl: null,
  },
  {
    id: 'table',
    name: 'Terracotta Table Lamp',
    shortName: 'Table Lamp',
    shortcut: '4',
    x: 73.2,
    y: 53.2,
    hitWidth: 18,
    hitHeight: 13,
    deltaSrc: '/assets/mobile/lights/delta_table.webp',
    brightDeltaSrc: '/assets/mobile/lights/delta_table_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f4a95a',
    soundUrl: null,
  },
  {
    id: 'candle',
    name: 'Brass Candle Lantern',
    shortName: 'Candle',
    shortcut: '5',
    x: 83.5,
    y: 66.5,
    hitWidth: 17,
    hitHeight: 12,
    deltaSrc: '/assets/mobile/lights/delta_candle.webp',
    brightDeltaSrc: '/assets/mobile/lights/delta_candle_bright.webp',
    defaultBrightness: 0.5,
    accent: '#f7c17c',
    soundUrl: null,
  },
];

export const MOBILE_MOONLIGHT_CONFIG = {
  id: 'moonlight',
  name: 'Ambient Night',
  deltaSrc: '/assets/mobile/lights/delta_moonlight.webp',
  defaultBrightness: 0.2,
};

export const MOBILE_SCENE = {
  id: 'mobile',
  isMobile: true,
  title: 'The Conservatory',
  subtitle: 'Tap any light to illuminate · Hold to dim',
  baseSrc: '/assets/mobile/lights/base_off.webp',
  baseAlt: 'Mid-century conservatory reading lounge at night',
  morningSrc: '/assets/mobile/lights/morning.webp',
  moonlight: MOBILE_MOONLIGHT_CONFIG,
  fixtures: MOBILE_FIXTURES,
  preloadImages: [
    '/assets/mobile/lights/base_off.webp',
    MOBILE_MOONLIGHT_CONFIG.deltaSrc,
    ...MOBILE_FIXTURES.map((f) => f.deltaSrc),
  ],
  deferredImages: [
    '/assets/mobile/lights/morning.webp',
    ...MOBILE_FIXTURES.map((f) => f.brightDeltaSrc),
  ],
};

