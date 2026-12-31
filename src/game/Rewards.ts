// Rules for the optional rewarded-ad placements (IMPROVEMENTS.md). Pure functions: the ad itself lives in sdk/.

/** wait between two hint ads */
export const HINT_AD_COOLDOWN = 60_000;

/** whole seconds left until `until` (ms timestamps) */
export const secondsLeft = (until: number, now: number): number => Math.max(0, Math.ceil((until - now) / 1000));
