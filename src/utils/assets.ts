import defaultEmblemUrl from '../assets/images/school_emblem_default_1796615794308.jpg';

export const DEFAULT_SCHOOL_LOGO = defaultEmblemUrl;
export const LEGACY_DEFAULT_LOGO_PATH = '/src/assets/images/school_emblem_default_1796615794308.jpg';

export function resolveLogoUrl(url?: string | null): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed || trimmed === LEGACY_DEFAULT_LOGO_PATH || trimmed === `./${LEGACY_DEFAULT_LOGO_PATH.slice(1)}`) {
    return DEFAULT_SCHOOL_LOGO;
  }
  return trimmed;
}

export function serializeLogoUrl(url?: string | null): string {
  const trimmed = (url ?? '').trim();
  if (!trimmed || trimmed === DEFAULT_SCHOOL_LOGO) {
    return LEGACY_DEFAULT_LOGO_PATH;
  }
  return trimmed;
}

