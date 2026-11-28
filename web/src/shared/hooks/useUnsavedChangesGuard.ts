import { useCallback, useEffect, useRef, type RefObject } from 'react';
import { useBlocker } from 'react-router-dom';

export interface UseUnsavedChangesGuardOptions {
  isDirty: boolean;
  externalBypassRef?: RefObject<boolean>;
  allowHashChanges?: boolean;
}

export interface UnsavedChangesGuard {
  isPromptOpen: boolean;
  confirmLeave: () => void;
  cancelLeave: () => void;
  allowNextNavigation: () => void;
}

export function useUnsavedChangesGuard({
  isDirty,
  externalBypassRef,
  allowHashChanges = false,
}: UseUnsavedChangesGuardOptions): UnsavedChangesGuard {
  const bypassRef = useRef(false);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (bypassRef.current || externalBypassRef?.current) {
      return false;
    }
    if (!isDirty) {
      return false;
    }
    return (
      currentLocation.pathname !== nextLocation.pathname ||
      currentLocation.search !== nextLocation.search ||
      (!allowHashChanges && currentLocation.hash !== nextLocation.hash)
    );
  });

  useEffect(() => {
    if (!isDirty || typeof window === 'undefined') {
      return;
    }

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      if (bypassRef.current || externalBypassRef?.current) {
        return;
      }
      event.preventDefault();
      event.returnValue = '';
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isDirty, externalBypassRef]);

  const confirmLeave = useCallback(() => {
    blocker.proceed?.();
  }, [blocker]);

  const cancelLeave = useCallback(() => {
    blocker.reset?.();
  }, [blocker]);

  const allowNextNavigation = useCallback(() => {
    bypassRef.current = true;
  }, []);

  return {
    isPromptOpen: blocker.state === 'blocked',
    confirmLeave,
    cancelLeave,
    allowNextNavigation,
  };
}
