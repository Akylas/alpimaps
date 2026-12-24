import { settingsStore } from '~/stores/settingsStore';

/** 1 = untouched. Deepens the faint fills of the app (charts), which a washed out screen such as e-ink color loses. Not the map's color boost. */
export const uiContrastBoost = settingsStore('uiContrastBoost', 1);
