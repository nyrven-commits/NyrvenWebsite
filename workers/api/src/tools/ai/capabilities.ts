import {
  AI_BACKGROUND_REMOVAL_MODEL,
  AI_ENHANCEMENT_IMAGE_TYPES,
  AI_ENHANCEMENT_MODELS,
  AI_ENHANCEMENT_OUTPUT_FORMATS,
  AI_ENHANCEMENT_SCALES,
  AI_INPUT_MIME_TYPES,
  AI_LIMITS,
  AI_OUTPUT_MIME_BY_FORMAT,
  type AiCapabilitiesResponse,
  type AiCapabilityReason,
  type AiOperationCapability,
} from '@nyrven/tools-contract';
import type { AiOperationConfig, ToolsConfig } from '../config';

export function aiCapabilityReason(config: AiOperationConfig): AiCapabilityReason {
  if (!config.enabled) return 'disabled';
  if (config.creditCost === null) return 'pricing_not_configured';
  if (!config.providerConfigured) return 'provider_not_configured';
  return 'available';
}

function baseCapability(
  operation: AiOperationCapability['operation'],
  toolId: string,
  model: string,
  outputMimeTypes: readonly string[],
  config: AiOperationConfig
): AiOperationCapability {
  const reason = aiCapabilityReason(config);
  return {
    operation,
    toolId,
    available: reason === 'available',
    reason,
    creditCost: config.creditCost,
    model,
    inputMimeTypes: [...AI_INPUT_MIME_TYPES],
    outputMimeTypes: [...outputMimeTypes],
    limits: AI_LIMITS,
  };
}

export function buildAiCapabilities(config: ToolsConfig): AiCapabilitiesResponse {
  const bg = baseCapability(
    'background-removal',
    'background-remover',
    AI_BACKGROUND_REMOVAL_MODEL,
    [AI_OUTPUT_MIME_BY_FORMAT.png.mime],
    config.ai.backgroundRemoval
  );
  const enhanceBase = baseCapability(
    'enhance',
    'image-enhancer',
    'Real-ESRGAN',
    [AI_OUTPUT_MIME_BY_FORMAT.png.mime, AI_OUTPUT_MIME_BY_FORMAT.webp.mime],
    config.ai.enhance
  );
  return {
    ok: true,
    contractVersion: 1,
    limits: AI_LIMITS,
    operations: {
      backgroundRemoval: {
        ...bg,
        operation: 'background-removal',
        model: AI_BACKGROUND_REMOVAL_MODEL,
      },
      enhance: {
        ...enhanceBase,
        operation: 'enhance',
        models: AI_ENHANCEMENT_MODELS,
        scales: [...AI_ENHANCEMENT_SCALES],
        imageTypes: [...AI_ENHANCEMENT_IMAGE_TYPES],
        outputFormats: [...AI_ENHANCEMENT_OUTPUT_FORMATS],
      },
    },
  };
}
