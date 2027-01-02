/* ── Phase 2I catalog/header regression ──────────────────────────────────
 *
 * Covers: tools.ts truthful descriptions + processingNote override,
 * stage3.ts default catalog (creditCost 0 for the three in-scope tools),
 * toolPresets.ts formatHints / fields for background-eraser,
 * background-remover and image-enhancer, and the pure badge-label helpers
 * in toolBadges.ts.
 *
 * NOTE: importing @/services/stage3 pulls @/lib/firebase, which throws
 * without public Firebase env vars and calls testConnection() at import
 * time. Mocking @/lib/firebase avoids both hazards without stubbing env.
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/firebase', () => ({
  db: {},
  auth: {},
  OperationType: { CREATE: 'create', UPDATE: 'update', DELETE: 'delete', LIST: 'list', GET: 'get', WRITE: 'write' },
  FirestoreErrorInfo: {},
  handleFirestoreError: vi.fn(() => {
    throw new Error('mocked Firestore error');
  }),
  testConnection: vi.fn(),
}));

import { getToolWorkspaceProfile } from '@/data/toolPresets';
import { TOOLS } from '@/data/tools';
import { DEFAULT_TOOL_CATALOG } from '@/services/stage3';
import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import {
  resolveToolCreditBadgeLabel,
  resolveToolEngineBadgeLabel,
  resolveToolGridCreditLabel,
} from '@/utils/toolBadges';

const bySlug = (slug: string) => TOOLS.find((t) => t.slug === slug);
const catalog = (slug: string) =>
  DEFAULT_TOOL_CATALOG.find((entry) => entry.slug === slug);

describe('Phase 2I — tools.ts descriptions & processing notes', () => {
  it('describes Image Enhancer as cloud AI super-resolution', () => {
    const t = bySlug('image-enhancer');
    expect(t).toBeDefined();
    expect(t!.description).toMatch(/cloud AI/i);
    expect(t!.description).toMatch(/Real-ESRGAN/i);
  });

  it('describes Background Remover as local Color Key with optional cloud AI', () => {
    const t = bySlug('background-remover');
    expect(t!.description).toMatch(/Color Key/i);
    expect(t!.description).toMatch(/browser-local/i);
  });

  it('describes Background Eraser as fully browser-local', () => {
    const t = bySlug('background-eraser');
    expect(t!.description).toMatch(/browser/i);
    expect(t!.description).not.toMatch(/AI/);
  });

  it('overrides Image Enhancer processing note to signal managed/cloud processing', () => {
    const note = bySlug('image-enhancer')!.processingNote;
    expect(note.toLowerCase()).toContain('worker');
    expect(note.toLowerCase()).toContain('managed');
  });

  it('keeps Background Eraser / Remover notes browser-focused', () => {
    for (const slug of ['background-eraser', 'background-remover']) {
      expect(bySlug(slug)!.processingNote.toLowerCase()).toContain('browser-local');
    }
  });
});

describe('Phase 2I — default catalog credit pricing', () => {
  it('sets creditCost 0 for all three in-scope tools (no catalog placeholder price)', () => {
    for (const slug of ['background-eraser', 'background-remover', 'image-enhancer']) {
      const entry = catalog(slug);
      expect(entry).toBeDefined();
      expect(entry!.creditCost).toBe(0);
    }
  });

  it('assigns processing mode Server to Image Enhancer and Browser to the two local tools', () => {
    expect(catalog('image-enhancer')!.processingMode).toBe('Server');
    expect(catalog('background-eraser')!.processingMode).toBe('Browser');
    expect(catalog('background-remover')!.processingMode).toBe('Browser');
  });

  it('leaves non-server tools at COMING_SOON availability (server tools only)', () => {
    expect(catalog('image-enhancer')!.availability).toBe('COMING_SOON');
    expect(catalog('background-eraser')!.availability).toBe('COMING_SOON');
    expect(catalog('background-remover')!.availability).toBe('COMING_SOON');
  });
});

describe('Phase 2I — presets / workspace profiles', () => {
  it('exposes WebP-inclusive format hints for eraser and remover', () => {
    expect(
      getToolWorkspaceProfile('background-eraser', 'Background Eraser', 'image')
        .formatHint,
    ).toBe('MASK · PNG · WEBP');
    expect(
      getToolWorkspaceProfile(
        'background-remover',
        'Background Remover',
        'image',
      ).formatHint,
    ).toBe('COLOR KEY · PNG · WEBP');
  });

  it('keeps Image Enhancer format hint truthful (cloud models, 2×/4× only)', () => {
    expect(
      getToolWorkspaceProfile('image-enhancer', 'Image Enhancer', 'image')
        .formatHint,
    ).toBe('PNG · JPEG · WEBP · 2×/4×');
  });

  it('Image Enhancer profile exposes no local processing fields', () => {
    const profile: ToolWorkspaceProfile = getToolWorkspaceProfile(
      'image-enhancer',
      'Image Enhancer',
      'image',
    );
    expect(profile.fields).toEqual([]);
    expect(profile.mode).toBe('engine');
    expect(profile.specialKind).toBe('enhancer');
    expect(profile.engineLabel).toBe('Cloud AI Super-Resolution');
  });

  it('has no sharpen default enabled for any tool (including Image Enhancer)', () => {
    const enhancer = getToolWorkspaceProfile(
      'image-enhancer',
      'Image Enhancer',
      'image',
    );
    expect(enhancer.fields.find((f) => f.key === 'sharpen')).toBeUndefined();

    const remover = getToolWorkspaceProfile(
      'background-remover',
      'Background Remover',
      'image',
    );
    const sharpen = remover.fields.find((f) => f.key === 'sharpen');
    expect(sharpen).toBeDefined();
    expect(sharpen!.defaultValue).toBe(false);
  });
});

describe('Phase 2I — toolBadges pure helpers', () => {
  const browserProfile = { mode: 'browser' as const, specialKind: 'bg-eraser' as const };
  const enhancerProfile = { mode: 'engine' as const, specialKind: 'enhancer' as const };
  const engineProfile = { mode: 'engine' as const, specialKind: 'bg-eraser' as const };

  describe('resolveToolEngineBadgeLabel', () => {
    it('returns Live In-Browser for browser tools', () => {
      expect(resolveToolEngineBadgeLabel(browserProfile, false)).toBe('Live In-Browser');
    });
    it('returns Cloud AI Engine for Image Enhancer regardless of mode', () => {
      expect(resolveToolEngineBadgeLabel(enhancerProfile, false)).toBe('Cloud AI Engine');
    });
    it('returns Server Engine for non-browser server tools', () => {
      expect(resolveToolEngineBadgeLabel(engineProfile, true)).toBe('Server Engine');
    });
    it('returns Engine Profile for external engines', () => {
      expect(resolveToolEngineBadgeLabel(engineProfile, false)).toBe('Engine Profile');
    });
  });

  describe('resolveToolCreditBadgeLabel', () => {
    it('returns No credits for browser tools', () => {
      expect(resolveToolCreditBadgeLabel(browserProfile, 0)).toBe('No credits');
    });
    it('renders positive credit cost for cloud tools', () => {
      expect(resolveToolCreditBadgeLabel(enhancerProfile, 10)).toBe('10 credits');
      expect(resolveToolCreditBadgeLabel(enhancerProfile, 1)).toBe('1 credits');
    });
    it('returns Pricing Not Configured for cloud tools with no/zero cost', () => {
      expect(resolveToolCreditBadgeLabel(enhancerProfile, 0)).toBe('Pricing Not Configured');
    });
  });

  describe('resolveToolGridCreditLabel', () => {
    it('shows FREE only for Browser-mode tools', () => {
      expect(resolveToolGridCreditLabel('Browser', 0)).toBe('FREE');
      expect(resolveToolGridCreditLabel('Server', 0)).toBe('PRICING NOT CONFIGURED');
      expect(resolveToolGridCreditLabel('External', 0)).toBe('PRICING NOT CONFIGURED');
    });
    it('shows cost when creditCost > 0 regardless of mode', () => {
      expect(resolveToolGridCreditLabel('Browser', 15)).toBe('15 cr');
      expect(resolveToolGridCreditLabel('Server', 15)).toBe('15 cr');
    });
  });
});
