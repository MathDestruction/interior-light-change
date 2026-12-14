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
    defaultBrightness: 0.5,
    accent: '#f7c17c',
    soundUrl: null,
  },
];

export const ALL_PRELOAD_IMAGES = [
  BASE_IMAGE_SRC,
  MOONLIGHT_CONFIG.deltaSrc,
  ...FIXTURES.map((f) => f.deltaSrc),
];
