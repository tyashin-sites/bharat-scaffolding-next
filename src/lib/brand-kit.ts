/**
 * This site's Tyashin brand kit, read at RUNTIME (server only): a logo or colour
 * changed in the Tyashin admin reaches every page within about 5 minutes, with
 * no rebuild. Brand kit first, the site's own design as fallback
 * (tyashin-platform CLAUDE.md §15h). Never throws.
 */
import { cache } from 'react';
import { parseBrandKit, type BrandKit, type SitePalette } from './brand-kit-css';

/** This site's Tyashin project (a public id). */
const TYASHIN_PROJECT_ID = '6a78f8580d4336cd5bf428be';
const EMPTY: BrandKit = { logo: {}, colors: {} };

export const getBrandKit = cache(async (): Promise<BrandKit> => {
  const origin = (process.env.TYASHIN_API_URL || 'https://website-api.tyashin.com').replace(/\/+$/, '');
  try {
    const res = await fetch(`${origin}/api/v1/public/brand-kit.json?projectId=${TYASHIN_PROJECT_ID}`, {
      next: { revalidate: 300 },
      // A cold API answers in about 5 s. This runs at build or in background
      // revalidation, so wait: a short timeout bakes the fallback into the page.
      signal: AbortSignal.timeout(10_000),
    });
    return res.ok ? parseBrandKit(await res.json()) : EMPTY;
  } catch {
    return EMPTY;
  }
});

/** Which of this site's tokens each brand-kit colour drives. */
export const SITE_PALETTE: SitePalette = {
  designed: {
    primary: '#9B2C24',
    accent: '#3D3A38',
    background: '#FAF8F5',
    text: '#211E1C',
    textMuted: '#6B6560',
    border: '#E4DFD9',
  },
  tokens: {
    primary: ['--primary|hsl', '--accent|hsl', '--ring|hsl', '--brick|hsl'],
    primaryContrast: ['--primary-foreground|hsl', '--accent-foreground|hsl'],
    accent: ['--secondary|hsl', '--steel|hsl'],
    background: ['--background|hsl', '--paper|hsl'],
    surface: ['--card|hsl'],
    text: ['--foreground|hsl', '--card-foreground|hsl', '--popover-foreground|hsl'],
    textMuted: ['--muted-foreground|hsl'],
    border: ['--border|hsl', '--input|hsl', '--paper-line|hsl'],
  },
  primaryDeep: ['--brick-deep|hsl'],
  primarySoft: ['--brick-tint|hsl'],
};
