import type { GridConfig } from '@svyaz-est/contracts';

export const DEMO_GRID: GridConfig = {
  gridVersion: 'demo-izh-v1',
  cellSizeMeters: 250,
  crs: 'local-equirectangular',
  projectionDefinition:
    'Локальная равнопромежуточная проекция вокруг центра пилота (демо): ' +
    'x = (lon − lon0)·cos(lat0)·R, y = (lat − lat0)·R',
  originEasting: 0,
  originNorthing: 0,

  pilotBoundary: [53.1453, 56.8161, 53.2777, 56.8877],
  timezone: 'UTC+4 (демо, Ижевск, без сезонного перехода)',
  projectionParams: {
    type: 'local-equirectangular',
    centerLongitude: 53.2115,
    centerLatitude: 56.8519,
  },
};
