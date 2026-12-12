import type { ReactNode } from 'react';
import { SettingsHeader } from './SettingsHeader';
import { SettingsLayout } from './SettingsLayout';

interface SettingsSubScreenProps {
  title: string;
  onBack: () => void;
  backLabel?: string;
  rightSlot?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
  testId?: string;
  padded?: boolean;
}

export function SettingsSubScreen({
  title,
  onBack,
  backLabel = 'Back to Settings',
  rightSlot,
  footer,
  children,
  testId,
  padded = true,
}: SettingsSubScreenProps) {
  return (
    <SettingsLayout
      testId={testId}
      header={
        <SettingsHeader
          title={title}
          onBack={onBack}
          backLabel={backLabel}
          rightSlot={rightSlot}
        />
      }
      footer={footer}
    >
      <div className={padded ? 'px-4 sm:px-5 py-5' : ''}>{children}</div>
    </SettingsLayout>
  );
}
