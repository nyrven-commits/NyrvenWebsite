import type { ToolWorkspaceProfile } from '@/data/toolPresets';

/**
 * Shared, truthful credit/engine labels for the tool header and tool grids.
 *
 * Rules (Phase 2I):
 * - Browser-local operations never charge credits → "No credits".
 * - Cloud operations are priced by the server (catalog cost or AI capability).
 *   An unset/zero cost on a non-browser tool means the price is unknown →
 *   "Pricing Not Configured". It is never displayed as free.
 * - The Image Enhancer is a cloud AI engine, not a generic engine profile.
 */

export function resolveToolEngineBadgeLabel(
  profile: Pick<ToolWorkspaceProfile, 'mode' | 'specialKind'>,
  isServerTool: boolean,
): string {
  if (profile.mode === 'browser') return 'Live In-Browser';
  if (profile.specialKind === 'enhancer') return 'Cloud AI Engine';
  return isServerTool ? 'Server Engine' : 'Engine Profile';
}

export function resolveToolCreditBadgeLabel(
  profile: Pick<ToolWorkspaceProfile, 'mode'>,
  creditCost: number,
): string {
  if (profile.mode === 'browser') return 'No credits';
  if (creditCost > 0) return `${creditCost} credits`;
  return 'Pricing Not Configured';
}

/** Compact grid chip: "FREE" only for browser-local tools, never for cloud tools. */
export function resolveToolGridCreditLabel(
  processingMode: string,
  creditCost: number,
): string {
  if (creditCost > 0) return `${creditCost} cr`;
  return processingMode === 'Browser' ? 'FREE' : 'PRICING NOT CONFIGURED';
}
