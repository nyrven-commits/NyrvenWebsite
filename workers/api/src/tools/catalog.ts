import {
  TOOL_DEFINITIONS,
  TOOL_ERROR_CODES,
  getToolDefinition,
  type ToolDefinition,
} from '@nyrven/tools-contract';
import { ToolsError } from './errors';
import type { DocStore } from './store/types';

export type CatalogAvailability = 'AVAILABLE' | 'COMING_SOON' | 'MAINTENANCE';

export interface CatalogToolEntry {
  slug?: unknown;
  name?: unknown;
  availability?: unknown;
  creditCost?: unknown;
  xpReward?: unknown;
}

export interface ResolvedTool {
  definition: ToolDefinition;
  name: string;
  availability: CatalogAvailability;
  cost: number;
  xpReward: number;
  available: boolean;
}

interface ToolsCatalogDoc {
  payloadJson?: unknown;
  tools?: unknown;
}

function parseCatalogEntries(doc: ToolsCatalogDoc | null): CatalogToolEntry[] {
  if (!doc) return [];
  let parsed: unknown = doc;
  if (typeof doc.payloadJson === 'string' && doc.payloadJson.trim()) {
    try {
      parsed = JSON.parse(doc.payloadJson);
    } catch {
      return [];
    }
  }
  if (parsed && typeof parsed === 'object' && Array.isArray((parsed as { tools?: unknown }).tools)) {
    return ((parsed as { tools: unknown[] }).tools).filter(
      (entry): entry is CatalogToolEntry => Boolean(entry) && typeof entry === 'object'
    );
  }
  return [];
}

function normalizeAvailability(raw: unknown): CatalogAvailability | null {
  const value = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  if (value === 'AVAILABLE' || value === 'COMING_SOON' || value === 'MAINTENANCE') {
    return value;
  }
  return null;
}

function parseOptionalAmount(raw: unknown, fallback: number): number {
  if (typeof raw !== 'number' && typeof raw !== 'string') return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value)) return fallback;
  const rounded = Math.floor(value);
  if (rounded < 0 || rounded > 1_000_000) return fallback;
  return rounded;
}

function mergeTool(definition: ToolDefinition, entry: CatalogToolEntry | undefined): ResolvedTool {
  const fallback: ResolvedTool = {
    definition,
    name: definition.name,
    availability: 'AVAILABLE',
    cost: definition.defaultCreditCost,
    xpReward: definition.xpReward,
    available: definition.enabled,
  };
  if (!entry) return fallback;

  const name = typeof entry.name === 'string' && entry.name.trim() ? entry.name.trim().slice(0, 120) : definition.name;
  const availability = normalizeAvailability(entry.availability) ?? 'COMING_SOON';
  const cost = parseOptionalAmount(entry.creditCost, definition.defaultCreditCost);
  const xpReward = parseOptionalAmount(entry.xpReward, definition.xpReward);
  return {
    definition,
    name,
    availability,
    cost,
    xpReward: Math.min(xpReward, 100_000),
    available: definition.enabled && availability === 'AVAILABLE',
  };
}

async function loadCatalog(store: DocStore): Promise<CatalogToolEntry[]> {
  const stored = await store.getDoc<ToolsCatalogDoc>('app_config/tools_catalog');
  return parseCatalogEntries(stored ? stored.data : null);
}

export async function resolveToolCatalogEntry(store: DocStore, toolId: string): Promise<ResolvedTool> {
  const definition = getToolDefinition(toolId);
  if (!definition) {
    throw new ToolsError(
      TOOL_ERROR_CODES.TOOL_NOT_AVAILABLE,
      404,
      'This tool is not available on the server yet.'
    );
  }
  const entries = await loadCatalog(store);
  const entry = entries.find((item) => item.slug === toolId);
  return mergeTool(definition, entry);
}

export async function requireAvailableTool(store: DocStore, toolId: string): Promise<ResolvedTool> {
  const resolved = await resolveToolCatalogEntry(store, toolId);
  if (!resolved.available) {
    if (resolved.availability === 'MAINTENANCE') {
      throw new ToolsError(
        TOOL_ERROR_CODES.TOOL_NOT_AVAILABLE,
        503,
        'This tool is temporarily paused for maintenance.'
      );
    }
    throw new ToolsError(
      TOOL_ERROR_CODES.TOOL_NOT_AVAILABLE,
      404,
      'This tool is not available on the server yet.'
    );
  }
  return resolved;
}

export async function listResolvedTools(store: DocStore): Promise<ResolvedTool[]> {
  const entries = await loadCatalog(store);
  return TOOL_DEFINITIONS.map((definition) => {
    const entry = entries.find((item) => item.slug === definition.toolId);
    return mergeTool(definition, entry);
  });
}
