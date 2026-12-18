// WCAG contrast audit for FieldPilot design tokens.
// Run: pnpm --filter @fieldpilot/shared build && node packages/shared/scripts/audit-contrast.mjs
import { colors, stageTokens, contrastRatio } from '../dist/tokens.js';

const TEXT_MIN = 4.5;
const UI_MIN = 3.0;

const light = colors.light;
const dark = colors.dark;

// name, fg, bg, minimum — fg/bg are {hex, name}
const pairs = [];
const add = (group, fg, bg, min = TEXT_MIN) =>
  pairs.push({ group, fg: fg.name, bg: bg.name, fgHex: fg.hex, bgHex: bg.hex, min });

const L = (name) => ({ hex: light[name], name: `light.${name}` });
const D = (name) => ({ hex: dark[name], name: `dark.${name}` });
const S = (name) => ({ hex: stageTokens[name].color, name: `stage.${name}.color` });
const SD = (name) => ({ hex: stageTokens[name].darkColor, name: `stage.${name}.darkColor` });
const SBG = (name) => ({ hex: stageTokens[name].bg, name: `stage.${name}.bg` });
const SDBG = (name) => ({ hex: stageTokens[name].darkBg, name: `stage.${name}.darkBg` });

const lightSurfaces = ['surface', 'canvas', 'tealTint', 'aiTint', 'dangerTint', 'warningTint', 'successTint'];
const darkSurfaces = ['surface', 'canvas', 'surfaceElevated', 'tealTint', 'aiTint', 'dangerTint', 'warningTint', 'successTint'];
const lightTexts = ['ink', 'inkMuted', 'brandTeal', 'aiAccent', 'danger', 'warning', 'success'];
const darkTexts = ['ink', 'inkMuted', 'brandTeal', 'aiAccent', 'danger', 'warning', 'success'];

for (const t of lightTexts) for (const b of lightSurfaces) add('light text', L(t), L(b));
for (const t of darkTexts) for (const b of darkSurfaces) add('dark text', D(t), D(b));

// on-color text on filled controls
add('light', L('onBrand'), L('brandTeal'));
add('light', L('onBrand'), L('brandTealHover'));
add('dark', D('onBrand'), D('brandTeal'));
add('dark', D('onBrand'), D('brandTealHover'));

// UI borders / meaningful lines need 3:1
for (const b of lightSurfaces) {
  add('light UI', L('line'), L(b), UI_MIN);
  add('light UI', L('lineControl'), L(b), UI_MIN);
}
for (const b of darkSurfaces) {
  add('dark UI', D('line'), D(b), UI_MIN);
  add('dark UI', D('lineControl'), D(b), UI_MIN);
}

// stage chips: text on tint bg, and on plain surfaces
for (const name of Object.keys(stageTokens)) {
  add('stage light', S(name), SBG(name));
  add('stage light', S(name), L('surface'));
  add('stage light', S(name), L('canvas'));
  add('stage dark', SD(name), SDBG(name));
  add('stage dark', SD(name), D('surface'));
  add('stage dark', SD(name), D('canvas'));
}

let failures = 0;
const rows = pairs.map((p) => {
  const ratio = contrastRatio(p.fgHex, p.bgHex);
  const ok = ratio >= p.min;
  if (!ok) failures++;
  return { ...p, ratio: ratio.toFixed(2), ok };
});

const width = Math.max(...rows.map((r) => r.fg.length)) + Math.max(...rows.map((r) => r.bg.length)) + 30;
console.log('fg'.padEnd(28) + 'bg'.padEnd(28) + 'ratio'.padStart(7) + '  need'.padStart(6) + '  result');
for (const r of rows) {
  console.log(
    r.fg.padEnd(28) +
      r.bg.padEnd(28) +
      r.ratio.padStart(7) +
      `  >=${r.min}`.padStart(6) +
      `  ${r.ok ? 'PASS' : 'FAIL'}`,
  );
}
console.log(`\n${rows.length} pairs checked, ${failures} below minimum.`);
process.exit(failures === 0 ? 0 : 1);
