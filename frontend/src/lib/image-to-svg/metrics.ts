import { compositeOverBackdropByte, luma709, srgbToOklab } from './color';
import type { FidelityMetrics } from './types';

const SSIM_C1 = (0.01 * 255) ** 2;
const SSIM_C2 = (0.03 * 255) ** 2;
const SSIM_BLOCK = 8;

function blockSsim(
  sx: number,
  sy: number,
  sxx: number,
  syy: number,
  sxy: number,
  n: number,
): number {
  const mx = sx / n;
  const my = sy / n;
  const vx = Math.max(0, sxx / n - mx * mx);
  const vy = Math.max(0, syy / n - my * my);
  const cov = sxy / n - mx * my;
  return ((2 * mx * my + SSIM_C1) * (2 * cov + SSIM_C2)) / ((mx * mx + my * my + SSIM_C1) * (vx + vy + SSIM_C2));
}

/**
 * Compute real fidelity metrics from two straight-alpha RGBA8 buffers at the
 * original dimensions.
 *
 * Conventions (also documented in docs/PHASE2B_IMAGE_TO_SVG.md):
 * - Fully transparent pixels are treated as color-neutral (RGB ignored);
 *   both buffers are zeroed there.
 * - SSIM uses 8x8 uniform windows. `ssim` is luminance SSIM on colors
 *   composited over neutral gray (#808080); `ssimAlpha` is alpha-channel SSIM.
 * - Oklab delta-E is the mean Euclidean distance between colors composited
 *   over the same neutral gray, so transparency differences contribute to
 *   appearance difference while alpha is also scored separately.
 * - Edge similarity is cosine similarity of Sobel gradient magnitudes on the
 *   composited luminance channel.
 */
export function computeMetrics(
  source: Uint8Array,
  result: Uint8Array,
  width: number,
  height: number,
): FidelityMetrics {
  const pixelCount = width * height;
  if (source.length !== pixelCount * 4 || result.length !== pixelCount * 4) {
    throw new Error('Metric buffers do not match image dimensions.');
  }

  const compSrc = new Uint8Array(pixelCount * 3);
  const compOut = new Uint8Array(pixelCount * 3);
  const lumaSrc = new Uint8Array(pixelCount);
  const lumaOut = new Uint8Array(pixelCount);

  let absRgb = 0;
  let absAlpha = 0;
  let sqSum = 0;
  let oklabSum = 0;
  let mismatchPixels = 0;
  let opaqueMismatchPixels = 0;
  let exactAlphaCount = 0;
  let maxChannelDiff = 0;
  let pmBoundViolations = 0;

  for (let p = 0, i = 0; p < pixelCount; p++, i += 4) {
    const sa = source[i + 3];
    const oa = result[i + 3];
    const sr = sa === 0 ? 0 : source[i];
    const sg = sa === 0 ? 0 : source[i + 1];
    const sb = sa === 0 ? 0 : source[i + 2];
    const or = oa === 0 ? 0 : result[i];
    const og = oa === 0 ? 0 : result[i + 1];
    const ob = oa === 0 ? 0 : result[i + 2];

    const dr = Math.abs(sr - or);
    const dg = Math.abs(sg - og);
    const db = Math.abs(sb - ob);
    const da = Math.abs(sa - oa);

    absRgb += dr + dg + db;
    absAlpha += da;
    sqSum += dr * dr + dg * dg + db * db + da * da;
    if (da === 0) exactAlphaCount++;
    const channelMax = Math.max(dr, dg, db, da);
    if (channelMax > maxChannelDiff) maxChannelDiff = channelMax;
    if (sa === oa && sa > 0 && sa < 255) {
      // Premultiplied compositing loses up to ~255 / (2 * alpha) per channel:
      // straight -> premultiplied rounds once, premultiplied -> straight again.
      // Any difference beyond that bound is a real error, not renderer rounding.
      const bound = Math.floor(255 / (2 * sa) + 1.5) + 1;
      if (Math.max(dr, dg, db) > bound) pmBoundViolations++;
    }
    const differs = sa !== oa || (sa > 0 && (dr | dg | db) !== 0);
    if (differs) {
      mismatchPixels++;
      if (sa === 255) opaqueMismatchPixels++;
    }

    const csr = compositeOverBackdropByte(sr, sa);
    const csg = compositeOverBackdropByte(sg, sa);
    const csb = compositeOverBackdropByte(sb, sa);
    const cor = compositeOverBackdropByte(or, oa);
    const cog = compositeOverBackdropByte(og, oa);
    const cob = compositeOverBackdropByte(ob, oa);

    const c3 = p * 3;
    compSrc[c3] = csr;
    compSrc[c3 + 1] = csg;
    compSrc[c3 + 2] = csb;
    compOut[c3] = cor;
    compOut[c3 + 1] = cog;
    compOut[c3 + 2] = cob;

    lumaSrc[p] = Math.round(luma709(csr, csg, csb));
    lumaOut[p] = Math.round(luma709(cor, cog, cob));

    const labS = srgbToOklab(csr, csg, csb);
    const labO = srgbToOklab(cor, cog, cob);
    const dL = labS.L - labO.L;
    const dA = labS.a - labO.a;
    const dB = labS.b - labO.b;
    oklabSum += Math.sqrt(dL * dL + dA * dA + dB * dB);
  }

  // SSIM: luminance (composited over neutral gray) and alpha channel.
  let ssimLumaSum = 0;
  let ssimAlphaSum = 0;
  let ssimBlocks = 0;

  for (let by = 0; by < height; by += SSIM_BLOCK) {
    const yEnd = Math.min(height, by + SSIM_BLOCK);
    for (let bx = 0; bx < width; bx += SSIM_BLOCK) {
      const xEnd = Math.min(width, bx + SSIM_BLOCK);
      let n = 0;
      let sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; // luma
      let ax = 0, ay = 0, axx = 0, ayy = 0, axy = 0; // alpha
      for (let y = by; y < yEnd; y++) {
        let p = y * width + bx;
        for (let x = bx; x < xEnd; x++, p++) {
          n++;
          const ls = lumaSrc[p];
          const lo = lumaOut[p];
          sx += ls; sy += lo; sxx += ls * ls; syy += lo * lo; sxy += ls * lo;
          const as = source[p * 4 + 3];
          const ao = result[p * 4 + 3];
          ax += as; ay += ao; axx += as * as; ayy += ao * ao; axy += as * ao;
        }
      }
      if (n === 0) continue;
      ssimLumaSum += blockSsim(sx, sy, sxx, syy, sxy, n);
      ssimAlphaSum += blockSsim(ax, ay, axx, ayy, axy, n);
      ssimBlocks++;
    }
  }

  // Edge similarity via Sobel gradient magnitudes on composited luma.
  let dot = 0;
  let normSrc = 0;
  let normOut = 0;
  for (let y = 0; y < height; y++) {
    const ym = y > 0 ? y - 1 : 0;
    const yp = y < height - 1 ? y + 1 : height - 1;
    for (let x = 0; x < width; x++) {
      const xm = x > 0 ? x - 1 : 0;
      const xp = x < width - 1 ? x + 1 : width - 1;
      const s =
        lumaSrc[ym * width + xm] +
        2 * lumaSrc[y * width + xm] +
        lumaSrc[yp * width + xm] -
        (lumaSrc[ym * width + xp] + 2 * lumaSrc[y * width + xp] + lumaSrc[yp * width + xp]);
      const t =
        lumaSrc[ym * width + xp] +
        2 * lumaSrc[ym * width + x] +
        lumaSrc[ym * width + xm] -
        (lumaSrc[yp * width + xp] + 2 * lumaSrc[yp * width + x] + lumaSrc[yp * width + xm]);
      const os =
        lumaOut[ym * width + xm] +
        2 * lumaOut[y * width + xm] +
        lumaOut[yp * width + xm] -
        (lumaOut[ym * width + xp] + 2 * lumaOut[y * width + xp] + lumaOut[yp * width + xp]);
      const ot =
        lumaOut[ym * width + xp] +
        2 * lumaOut[ym * width + x] +
        lumaOut[ym * width + xm] -
        (lumaOut[yp * width + xp] + 2 * lumaOut[yp * width + x] + lumaOut[yp * width + xm]);
      const magS = Math.sqrt(s * s + t * t);
      const magO = Math.sqrt(os * os + ot * ot);
      dot += magS * magO;
      normSrc += magS * magS;
      normOut += magO * magO;
    }
  }
  let edgeSimilarity: number;
  if (normSrc === 0 && normOut === 0) edgeSimilarity = 1;
  else if (normSrc === 0 || normOut === 0) edgeSimilarity = 0;
  else edgeSimilarity = Math.max(0, Math.min(1, dot / Math.sqrt(normSrc * normOut)));

  const ssim = ssimBlocks > 0 ? ssimLumaSum / ssimBlocks : 1;
  const ssimAlpha = ssimBlocks > 0 ? ssimAlphaSum / ssimBlocks : 1;

  const maeRgb = absRgb / (pixelCount * 3);
  const alphaError = absAlpha / pixelCount;
  const mae = (absRgb + absAlpha) / (pixelCount * 4);
  const mse = sqSum / (pixelCount * 4);
  const psnr = mse === 0 ? null : 10 * Math.log10((255 * 255) / mse);
  const oklabDeltaE = oklabSum / pixelCount;

  // Ranking score used only to pick the best verified candidate. It blends the
  // measured metrics and is never displayed as a standard metric.
  const selectionScore = Math.max(
    0,
    Math.min(
      1,
      0.4 * Math.max(0, Math.min(1, ssim)) +
        0.2 * Math.max(0, Math.min(1, ssimAlpha)) +
        0.2 * (1 - Math.min(1, oklabDeltaE / 0.2)) +
        0.1 * (1 - Math.min(1, mae / 32)) +
        0.1 * edgeSimilarity,
    ),
  );

  return {
    mae,
    maeRgb,
    alphaError,
    psnr,
    ssim,
    ssimAlpha,
    oklabDeltaE,
    edgeSimilarity,
    exactAlphaRatio: exactAlphaCount / pixelCount,
    mismatchPixels,
    exactPixelMatchRatio: 1 - mismatchPixels / pixelCount,
    exactPixelMatch: mismatchPixels === 0,
    opaqueMismatchPixels,
    maxChannelDiff,
    pmBoundViolations,
    selectionScore,
  };
}
