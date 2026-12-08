import type { ReactNode } from 'react';
import { signOutAccount } from '../../services/firebase';
import { clearCachedSession } from '../../services/sessionManager';
import { useInitialization } from '../initialization';
import { InitializationError } from './InitializationError';
import { InitializationScreen } from './InitializationScreen';

interface StartupScreenProps {
  children: ReactNode;
}

export function StartupScreen({ children }: StartupScreenProps) {
  const { snapshot, retry, continueOffline } = useInitialization();

  const handleSignInAgain = () => {
    void (async () => {
      await clearCachedSession();
      await signOutAccount().catch(() => {});
      if (typeof window !== 'undefined') {
        window.history.replaceState({}, '', '/auth');
      }
      continueOffline();
    })();
  };

  if (snapshot.isFailed || snapshot.isTimeout) {
    return (
      <InitializationError
        error={snapshot.error}
        isTimeout={snapshot.isTimeout}
        retryCount={snapshot.retryCount}
        onRetry={() => {
          void retry();
        }}
        onSignInAgain={handleSignInAgain}
      />
    );
  }

  if (!snapshot.isReady) {
    return <InitializationScreen snapshot={snapshot} />;
  }

  return <div className="looma-stage-enter">{children}</div>;
}
