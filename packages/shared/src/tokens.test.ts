import { describe, expect, it } from 'vitest';
import { colors, contrastRatio, ensureContrast, stageTokens } from './tokens.js';

describe('design token WCAG contrast', () => {
  it('light text tokens meet >= 4.5:1 on surface, canvas, and tealTint', () => {
    const surfaces = [colors.light.surface, colors.light.canvas, colors.light.tealTint];
    const texts = [colors.light.ink, colors.light.inkMuted, colors.light.brandTeal, colors.light.aiAccent];

    for (const fg of texts) {
      for (const bg of surfaces) {
        expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(contrastRatio(colors.light.onBrand, colors.light.brandTeal)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.light.aiAccent, colors.light.aiTint)).toBeGreaterThanOrEqual(4.5);
  });

  it('light UI borders meet >= 3:1 on surface, canvas, and tints', () => {
    const surfaces = [colors.light.surface, colors.light.canvas, colors.light.tealTint,
      colors.light.aiTint, colors.light.dangerTint, colors.light.warningTint, colors.light.successTint];
    for (const bg of surfaces) {
      expect(contrastRatio(colors.light.line, bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(colors.light.lineControl, bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it('all job stage colors meet >= 4.5:1 on their chip background and light surface/canvas', () => {
    for (const stage of Object.values(stageTokens)) {
      expect(contrastRatio(stage.color, stage.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(stage.color, colors.light.surface)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(stage.color, colors.light.canvas)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(stage.darkColor, stage.darkBg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(stage.darkColor, colors.dark.surface)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('dark tokens meet >= 4.5:1 text and >= 3:1 UI borders', () => {
    for (const bg of [colors.dark.canvas, colors.dark.surface]) {
      expect(contrastRatio(colors.dark.ink, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.dark.inkMuted, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.dark.brandTeal, bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(colors.dark.line, bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(colors.dark.lineControl, bg)).toBeGreaterThanOrEqual(3);
    }
    expect(contrastRatio(colors.dark.onBrand, colors.dark.brandTeal)).toBeGreaterThanOrEqual(4.5);
  });

  it('ensureContrast darkens light accents until they reach 4.5:1', () => {
    const paleBlue = '#60A5FA';
    expect(contrastRatio(paleBlue, colors.light.surface)).toBeLessThan(4.5);
    const fixed = ensureContrast(paleBlue, colors.light.surface, 4.5);
    expect(contrastRatio(fixed, colors.light.surface)).toBeGreaterThanOrEqual(4.5);
  });
});
