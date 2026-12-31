/**
 * @purpose Quality presets — the performance budget knobs for every subsystem.
 */

export type QualityName = "low" | "medium" | "high" | "ultra";

export interface QualitySettings {
  pixelRatio: number;
  shadows: number;
  bloom: boolean;
  post: boolean;
  godrays: boolean;
  msaa: number;
  grass: number;
  treeDensity: number;
  particles: number;
  viewDistance: number;
}

export const QUALITY: Record<QualityName, QualitySettings> = {
  low: { pixelRatio: 0.75, shadows: 0, bloom: false, post: false, godrays: false, msaa: 0, grass: 5000, treeDensity: 0.45, particles: 0.3, viewDistance: 420 },
  medium: { pixelRatio: 1, shadows: 1024, bloom: true, post: true, godrays: false, msaa: 0, grass: 16000, treeDensity: 0.7, particles: 0.6, viewDistance: 650 },
  high: { pixelRatio: 1.25, shadows: 2048, bloom: true, post: true, godrays: true, msaa: 2, grass: 38000, treeDensity: 1, particles: 1, viewDistance: 1100 },
  ultra: { pixelRatio: 2, shadows: 4096, bloom: true, post: true, godrays: true, msaa: 4, grass: 80000, treeDensity: 1, particles: 1, viewDistance: 1600 },
};
