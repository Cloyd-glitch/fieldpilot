import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { colors, stageTokens, typography, spacing, radius, borders, motion } from '../../../packages/shared/src/tokens.ts';

const output = fileURLToPath(new URL('../src/styles/tokens.css', import.meta.url));
const kebab = (key) => key.replace(/([a-z])([A-Z])/g, '$1-$2').replaceAll('_', '-').toLowerCase();
const declarations = (entries) => entries.map(([key, value]) => `  --fp-${key}: ${value};`).join('\n');

function theme(mode) {
  const palette = colors[mode];
  const entries = Object.entries(palette).map(([key, value]) => [kebab(key), value]);
  for (const [key, stage] of Object.entries(stageTokens)) {
    const name = `stage-${kebab(key)}`;
    entries.push([name, mode === 'dark' ? stage.darkColor : stage.color]);
    entries.push([`${name}-bg`, mode === 'dark' ? stage.darkBg : stage.bg]);
  }
  return entries;
}

const shared = [
  ['font-sans', typography.fontFamily.sans],
  ['font-mono', typography.fontFamily.mono],
  ...Object.entries(typography.size).map(([key, value]) => [`text-${key}`, `${value}px`]),
  ...Object.entries(typography.lineHeight).map(([key, value]) => [`leading-${key}`, `${value}px`]),
  ...Object.entries(typography.weight).map(([key, value]) => [`weight-${key}`, value]),
  ...Object.entries(spacing).map(([key, value]) => [`space-${key}`, `${value}px`]),
  ...Object.entries(radius).map(([key, value]) => [`radius-${key}`, `${value}px`]),
  ['border-width', `${borders.width}px`],
  ['motion-fast', `${motion.fastMs}ms`],
  ['motion-normal', `${motion.normalMs}ms`],
  ['motion-pulse', `${motion.pulseMs}ms`],
];

const css = `/* Generated from packages/shared/src/tokens.ts. Run pnpm --filter web tokens:generate. */\n:root,\n[data-theme="light"] {\n${declarations([...theme('light'), ...shared])}\n}\n\n[data-theme="dark"] {\n${declarations(theme('dark'))}\n}\n\n@media (prefers-reduced-motion: reduce) {\n  :root {\n    --fp-motion-fast: 0ms;\n    --fp-motion-normal: 0ms;\n    --fp-motion-pulse: 0ms;\n  }\n}\n`;

if (process.argv.includes('--check')) {
  if (readFileSync(output, 'utf8').replaceAll('\r\n', '\n') !== css) {
    console.error('Web tokens are out of date. Run pnpm --filter web tokens:generate.');
    process.exitCode = 1;
  }
} else {
  writeFileSync(output, css);
}
