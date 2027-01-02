import { useState } from 'react';
import type { ToolWorkspaceProfile } from '@/data/toolPresets';
import { AiBackgroundRemovalControls } from './ai/AiBackgroundRemovalControls';
import { AiBackgroundRemovalWorkspace } from './ai/AiBackgroundRemovalWorkspace';
import type { AiBackdropMode, AiBrushMode } from './ai/AiCutoutEditor';
import { useAiBackgroundRemoval } from './ai/useAiBackgroundRemoval';
import { ToolWorkspaceLayout } from './ToolWorkspaceLayout';

interface AiBackgroundRemovalProps {
  profile: ToolWorkspaceProfile;
  availability: string;
  /** False while the Local Color Key engine is selected; the workspace stays mounted. */
  enabled: boolean;
}

export function AiBackgroundRemoval({ profile, availability, enabled }: AiBackgroundRemovalProps) {
  const ai = useAiBackgroundRemoval({ enabled });

  const [brushMode, setBrushMode] = useState<AiBrushMode>('erase');
  const [brushSize, setBrushSize] = useState(28);
  const [brushHardness, setBrushHardness] = useState(70);
  const [backdrop, setBackdrop] = useState<AiBackdropMode>('checker');
  const [showSplit, setShowSplit] = useState(true);
  const [splitPos, setSplitPos] = useState(55);

  const disabled = availability === 'MAINTENANCE';

  return (
    <ToolWorkspaceLayout
      stickyControls
      controls={
        <AiBackgroundRemovalControls
          ai={ai}
          profile={profile}
          disabled={disabled}
          brushMode={brushMode}
          onBrushModeChange={setBrushMode}
          brushSize={brushSize}
          onBrushSizeChange={setBrushSize}
          brushHardness={brushHardness}
          onBrushHardnessChange={setBrushHardness}
          backdrop={backdrop}
          onBackdropChange={setBackdrop}
        />
      }
      workspace={
        <AiBackgroundRemovalWorkspace
          ai={ai}
          profile={profile}
          disabled={disabled}
          backdrop={backdrop}
          brushMode={brushMode}
          brushSize={brushSize}
          brushHardness={brushHardness}
          showSplit={showSplit}
          splitPos={splitPos}
          onToggleSplit={() => setShowSplit((value) => !value)}
          onSplitChange={setSplitPos}
        />
      }
    />
  );
}
