import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import { AiImageEnhancerControls } from './ai/AiImageEnhancerControls';
import { AiImageEnhancerWorkspace } from './ai/AiImageEnhancerWorkspace';
import { useAiImageEnhancer } from './ai/useAiImageEnhancer';
import { ToolWorkspaceLayout } from './ToolWorkspaceLayout';

interface ImageEnhancerWorkspaceProps {
  slug: string;
  name: string;
  profile: ToolWorkspaceProfile;
  availability: string;
}

/**
 * Cloud AI Image Enhancer workspace.
 *
 * Replaces the previous local-looking demo with the real typed AI client: server
 * capability gating, approved Real-ESRGAN model matrix, separate cloud-processing
 * consent, idempotent enhance requests, verified output, and the server receipt.
 */
export function ImageEnhancerWorkspace({ profile, availability }: ImageEnhancerWorkspaceProps) {
  const ai = useAiImageEnhancer();
  const disabled = availability === 'MAINTENANCE';

  return (
    <ToolWorkspaceLayout
      stickyControls
      controls={<AiImageEnhancerControls ai={ai} profile={profile} disabled={disabled} />}
      workspace={<AiImageEnhancerWorkspace ai={ai} profile={profile} disabled={disabled} />}
    />
  );
}
