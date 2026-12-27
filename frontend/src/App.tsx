import { MotionProvider } from '@/app/MotionProvider';
import { ThemeProvider } from '@/app/ThemeProvider';
import { ToastProvider } from '@/app/ToastProvider';
import { ReticleCursor } from '@/components/ui';
import { DesignSystemShowcase } from '@/pages/DesignSystemShowcase';

export default function App() {
  return (
    <ThemeProvider>
      <MotionProvider>
        <ToastProvider>
          <ReticleCursor />
          <DesignSystemShowcase />
        </ToastProvider>
      </MotionProvider>
    </ThemeProvider>
  );
}
