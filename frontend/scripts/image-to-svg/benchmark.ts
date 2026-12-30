/**
 * Phase 2B image-to-SVG benchmark runner.
 *
 * Runs all 12 fixtures through Exact Appearance, Pixel-Perfect Geometry and
 * Editable Vector (with the analysis-recommended preset), saves every SVG,
 * its resvg rendering, a side-by-side comparison and an amplified diff
 * heatmap, then writes an objective JSON + Markdown report. Failures are
 * recorded honestly with their error codes; nothing is invented.
 *
 * Usage (from frontend/):  npx tsx scripts/image-to-svg/benchmark.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { PNG } from 'pngjs';
import { analyzeImage } from '../../src/lib/image-to-svg/analysis';
import { PipelineError } from '../../src/lib/image-to-svg/errors';
import { runPipeline } from '../../src/lib/image-to-svg/pipeline';
import {
  ENGINE_NAME,
  ENGINE_VERSION,
  PRESET_LIMITS,
  RENDERER_NAME,
  resolvePipelineSettings,
} from '../../src/lib/image-to-svg/presets';
import { createNodeAdapters, decodeRaster, initNodeResvg } from './nodeAdapters';
import type {
  ImageAnalysis,
  OutputMode,
  PipelineResult,
  QualityReport,
} from '../../src/lib/image-to-svg/types';

const ROOT = path.resolve(import.meta.dirname, '../../../');
const FIXTURE_DIR = path.join(ROOT, 'docs/benchmarks/phase2b/fixtures');
const RESULT_DIR = path.join(ROOT, 'docs/benchmarks/phase2b/results');
const MODES: OutputMode[] = ['exact-appearance', 'pixel-perfect', 'editable-vector'];

interface ManifestEntry {
  id: string;
  title: string;
  description: string;
  file: string;
  width: number;
  height: number;
  bytes: number;
  sha256: string;
}

interface ModeRun {
  mode: OutputMode;
  presetId: string;
  ok: boolean;
  svg?: string;
  error?: { code: string; message: string; hint?: string; details?: unknown };
  report?: QualityReport;
}

function writePng(rgba: Uint8Array, width: number, height: number, file: string): void {
  const png = new PNG({ width, height });
  png.data.set(rgba);
  fs.writeFileSync(file, PNG.sync.write(png));
}

/** Composite straight RGBA over a checkerboard so transparency is visible. */
function compositeChecker(rgba: Uint8Array, width: number, height: number, cell = 8): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = rgba[i + 3] / 255;
      const light = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0;
      const bg = light ? 168 : 128;
      for (let c = 0; c < 3; c++) {
        out[i + c] = Math.round(bg * (1 - a) + rgba[i + c] * a);
      }
      out[i + 3] = 255;
    }
  }
  return out;
}

/**
 * Side-by-side comparison PNG: source over checker | rendered over checker,
 * separated by a 4px divider. Both halves are full-size (no scaling).
 */
function buildComparison(
  source: Uint8Array,
  rendered: Uint8Array | null,
  width: number,
  height: number,
): Uint8Array {
  const left = compositeChecker(source, width, height);
  const right = rendered
    ? compositeChecker(rendered, width, height)
    : new Uint8Array(width * height * 4); // stays transparent if the run failed
  const totalWidth = width * 2 + 4; // source | 4px divider | rendered
  const total = new Uint8Array(totalWidth * height * 4);
  for (let y = 0; y < height; y++) {
    const rowSrc = y * width * 4;
    const rowDst = y * width * 2 * 4;
    total.set(left.subarray(rowSrc, rowSrc + width * 4), rowDst);
    total.set(right.subarray(rowSrc, rowSrc + width * 4), rowDst + width * 4 + 16);
    // Divider strip.
    for (let d = 0; d < 4; d++) {
      const di = rowDst + width * 4 + d * 4;
      total[di] = 255;
      total[di + 1] = 90;
      total[di + 2] = 150;
      total[di + 3] = 255;
    }
  }
  return total;
}

/**
 * Amplified difference heatmap. Both sides are composited over neutral gray
 * first so RGB differences inside transparent regions are still comparable.
 * Red channel = amplified RGB diff, blue channel = amplified alpha diff.
 */
function buildDiff(source: Uint8Array, rendered: Uint8Array, width: number, height: number, gain = 8): Uint8Array {
  const out = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const p = i * 4;
    const as = source[p + 3] / 255;
    const ar = rendered[p + 3] / 255;
    let rgbDiff = 0;
    for (let c = 0; c < 3; c++) {
      const s = 128 * (1 - as) + source[p + c] * as;
      const r = 128 * (1 - ar) + rendered[p + c] * ar;
      rgbDiff = Math.max(rgbDiff, Math.abs(s - r));
    }
    const alphaDiff = Math.abs(source[p + 3] - rendered[p + 3]);
    out[p] = Math.min(255, Math.round(rgbDiff * gain));
    out[p + 1] = Math.round(Math.min(255, rgbDiff * gain) * 0.15);
    out[p + 2] = Math.min(255, Math.round(alphaDiff * gain));
    out[p + 3] = 255;
  }
  return out;
}

async function runMode(
  fixture: ManifestEntry,
  bytes: Uint8Array,
  rgba: Uint8Array,
  width: number,
  height: number,
  mode: OutputMode,
  presetId: string,
): Promise<ModeRun> {
  const settings = resolvePipelineSettings({
    outputMode: mode,
    qualityPreset: presetId,
    ...PRESET_LIMITS[presetId],
  });
  try {
    const result: PipelineResult = await runPipeline(
      { bytes, mime: 'image/png', rgba, width, height, settings, fileName: fixture.file },
      createNodeAdapters(),
    );
    return { mode, presetId, ok: true, svg: result.svg, report: result.report };
  } catch (error) {
    if (error instanceof PipelineError) {
      return {
        mode,
        presetId,
        ok: false,
        error: { code: error.code, message: error.message, hint: error.hint, details: error.details },
      };
    }
    return {
      mode,
      presetId,
      ok: false,
      error: { code: 'internal-error', message: error instanceof Error ? error.message : String(error) },
    };
  }
}

function metricsRow(run: ModeRun): string {
  if (!run.report) return '—';
  const r = run.report;
  const m = r.metrics;
  return [
    `${r.svg.bytes.toLocaleString('en-US')} B`,
    `${r.paths}/${r.shapes}${r.maskRects ? `+${r.maskRects}m` : ''}`,
    `${m.mae.toFixed(2)}`,
    `${m.psnr === null ? '∞' : m.psnr.toFixed(1)}`,
    `${m.ssim.toFixed(4)}`,
    `${m.ssimAlpha.toFixed(4)}`,
    `${m.oklabDeltaE.toFixed(4)}`,
    `${m.alphaError.toFixed(3)}`,
    `${m.edgeSimilarity.toFixed(4)}`,
    `${Math.round(r.processingMs)} ms`,
    r.thresholdPassed ? 'PASS' : 'FAIL',
  ].join(' | ');
}

async function main(): Promise<void> {
  await initNodeResvg();
  const manifest: ManifestEntry[] = JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, 'manifest.json'), 'utf8'));
  fs.mkdirSync(RESULT_DIR, { recursive: true });

  const adapters = createNodeAdapters();
  const results: Array<{
    fixture: ManifestEntry;
    analysis: ImageAnalysis;
    runs: ModeRun[];
  }> = [];

  console.log(`benchmark: ${manifest.length} fixtures x ${MODES.length} modes; engine ${ENGINE_NAME} ${ENGINE_VERSION}; renderer ${RENDERER_NAME}`);

  for (const fixture of manifest) {
    const bytes = new Uint8Array(fs.readFileSync(path.join(FIXTURE_DIR, fixture.file)));
    const decoded = decodeRaster(bytes);
    const analysis = analyzeImage(decoded.rgba, decoded.width, decoded.height);
    const fixtureDir = path.join(RESULT_DIR, fixture.id);
    fs.mkdirSync(fixtureDir, { recursive: true });

    console.log(`\n== ${fixture.id} (${fixture.width}x${fixture.height}) -> ${analysis.category}, preset ${analysis.recommendedPreset}`);

    const runs: ModeRun[] = [];
    for (const mode of MODES) {
      const presetId = analysis.recommendedPreset;
      const run = await runMode(fixture, bytes, decoded.rgba, decoded.width, decoded.height, mode, presetId);
      runs.push(run);

      const base = path.join(fixtureDir, mode);
      if (run.ok && run.svg && run.report) {
        fs.writeFileSync(`${base}.svg`, run.svg);
        const rendered = adapters.rasterize(run.svg, decoded.width, decoded.height);
        writePng(rendered, decoded.width, decoded.height, `${base}.rendered.png`);
        writePng(
          buildComparison(decoded.rgba, rendered, decoded.width, decoded.height),
          decoded.width * 2 + 4,
          decoded.height,
          `${base}.compare.png`,
        );
        writePng(
          buildDiff(decoded.rgba, rendered, decoded.width, decoded.height),
          decoded.width,
          decoded.height,
          `${base}.diff.png`,
        );
      }
      const r = run.report;
      if (run.ok && r) {
        console.log(
          `   ${mode.padEnd(18)} OK  bytes=${r.svg.bytes} paths=${r.paths} shapes=${r.shapes} maskRects=${r.maskRects} selected=${r.selectedAttempt ?? '-'} passed=${r.thresholdPassed} ssim=${r.metrics.ssim.toFixed(4)} mae=${r.metrics.mae.toFixed(2)} alphaErr=${r.metrics.alphaError.toFixed(3)} ${Math.round(r.processingMs)}ms`,
        );
      } else {
        console.log(`   ${mode.padEnd(18)} FAIL ${run.error?.code}: ${run.error?.message}`);
      }
    }
    fs.writeFileSync(
      path.join(fixtureDir, 'analysis.json'),
      JSON.stringify(analysis, null, 2) + '\n',
    );
    results.push({ fixture, analysis, runs });
  }

  // ---- Objective report ----------------------------------------------------
  const report = {
    generatedAt: new Date().toISOString(),
    engine: { name: ENGINE_NAME, version: ENGINE_VERSION, renderer: RENDERER_NAME },
    fixtureCount: results.length,
    results: results.map(({ fixture, analysis, runs }) => ({
      fixture: {
        id: fixture.id,
        title: fixture.title,
        description: fixture.description,
        file: fixture.file,
        width: fixture.width,
        height: fixture.height,
        sourceBytes: fixture.bytes,
        sha256: fixture.sha256,
      },
      analysis,
      runs: runs.map((run) => ({
        mode: run.mode,
        presetId: run.presetId,
        ok: run.ok,
        error: run.error ?? undefined,
        report: run.report ?? undefined,
      })),
    })),
  };
  fs.writeFileSync(path.join(RESULT_DIR, 'report.json'), JSON.stringify(report, null, 2) + '\n');

  // ---- Markdown summary ----------------------------------------------------
  const lines: string[] = [];
  lines.push('# Phase 2B image-to-SVG benchmark results');
  lines.push('');
  lines.push(`Generated: ${report.generatedAt}`);
  lines.push('');
  lines.push(`Engine: ${ENGINE_NAME} ${ENGINE_VERSION} (Editable Vector) · NYRVEN pixel-run builder (Pixel-Perfect) · byte-identical embed (Exact Appearance).`);
  lines.push(`Verification renderer: ${RENDERER_NAME}. Every successful SVG was rasterized at the original dimensions and compared pixel-for-pixel; all metrics below are measured, never estimated.`);
  lines.push('');
  for (const { fixture, analysis, runs } of results) {
    lines.push(`## ${fixture.id} — ${fixture.title}`);
    lines.push('');
    lines.push(`${fixture.description}`);
    lines.push('');
    lines.push(
      `Source: \`${fixture.file}\` · ${fixture.width}×${fixture.height} (${(fixture.width * fixture.height).toLocaleString('en-US')} px) · ${(fixture.bytes / 1024).toFixed(1)} KB PNG.`,
    );
    lines.push('');
    lines.push(
      `Analysis: category **${analysis.category}** (${analysis.categoryLabel}) — ${analysis.categoryReason}. Recommended mode **${analysis.recommendedMode}**, preset **${analysis.recommendedPreset}**. Unique colors: ${analysis.uniqueColors.toLocaleString('en-US')}${analysis.uniqueColorsExact ? '' : ' (lower bound)'}. Alpha levels: ${analysis.alpha.uniqueAlphaValues} (transparent ${(analysis.alpha.transparentRatio * 100).toFixed(2)}%, semi-transparent ${(analysis.alpha.semiTransparentRatio * 100).toFixed(2)}%). Edge density ${analysis.edgeDensity.toFixed(3)}, gradient density ${analysis.gradientDensity.toFixed(3)}, flat ratio ${analysis.flatPixelRatio.toFixed(3)}, ${analysis.connectedRegions.toLocaleString('en-US')} connected regions.`,
    );
    lines.push('');
    lines.push('| Mode | Result | SVG bytes | Paths/Shapes | MAE | PSNR | SSIM | SSIM α | ΔE (Oklab) | α MAE | Edge sim. | Time | Verdict |');
    lines.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const run of runs) {
      if (run.ok && run.report) {
        lines.push(`| ${run.mode} | ok | ${metricsRow(run).split(' | ').slice(0, 2).join(' | ')} | ${metricsRow(run).split(' | ').slice(2).join(' | ')} |`);
      } else {
        lines.push(`| ${run.mode} | **failed (${run.error?.code})** | — | — | — | — | — | — | — | — | — | — | — |`);
      }
    }
    lines.push('');
    for (const run of runs) {
      if (run.ok && run.report) {
        const r = run.report;
        lines.push(`- **${run.mode}** — verdict: ${r.thresholdPassed ? 'all verification criteria passed' : 'below target'}. ${r.threshold.summary}`);
        for (const note of r.notes) lines.push(`  - ${note}`);
        if (r.warnings.length > 0) for (const w of r.warnings) lines.push(`  - warning: ${w}`);
        if (r.attempts.length > 0) {
          const attemptLines = r.attempts.map(
            (a) =>
              `${a.index}. ${a.label} — ${a.status}${a.reason ? ` (${a.reason})` : ''}${a.metrics ? `, SSIM ${a.metrics.ssim.toFixed(4)}, score ${a.selectionScore.toFixed(4)}` : ''}${a.selected ? ' **[selected]**' : ''}`,
          );
          lines.push(`  - candidates: ${attemptLines.join(' · ')}`);
        }
      } else {
        lines.push(`- **${run.mode}** — failed with \`${run.error?.code}\`: ${run.error?.message}`);
        if (run.error?.hint) lines.push(`  - hint: ${run.error.hint}`);
      }
    }
    lines.push('');
    lines.push(`Artifacts: \`${fixture.id}/\` contains \`.svg\` outputs, \`.rendered.png\` rasterizations, \`.compare.png\` side-by-side views and \`.diff.png\` amplified (8×) difference heatmaps for every successful run.`);
    lines.push('');
  }
  const passCounts = MODES.map((mode) => {
    const total = results.length;
    const passed = results.filter((entry) => entry.runs.find((run) => run.mode === mode)?.ok).length;
    const verified = results.filter(
      (entry) => entry.runs.find((run) => run.mode === mode)?.report?.thresholdPassed,
    ).length;
    return `- ${mode}: ${passed}/${total} runs succeeded, ${verified} met all verification targets.`;
  });
  lines.push('## Summary');
  lines.push('');
  lines.push(...passCounts);
  lines.push('');
  fs.writeFileSync(path.join(RESULT_DIR, 'REPORT.md'), lines.join('\n') + '\n');
  console.log(`\nreport: ${path.join(RESULT_DIR, 'report.json')}`);
  console.log(`summary: ${path.join(RESULT_DIR, 'REPORT.md')}`);
}

await main();
