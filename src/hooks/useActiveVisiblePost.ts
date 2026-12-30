import { useEffect, useId, useState, type RefObject } from 'react';
import {
  clearPostVisibility,
  POST_VISIBILITY_THRESHOLDS,
  reportPostVisibility,
  subscribeActiveVisiblePost,
} from '../utils/activePostAudio';

interface UseActiveVisiblePostOptions {
  postId: string;
  containerRef: RefObject<HTMLElement | null>;
  enabled?: boolean;
}

/**
 * Coordinates single-active-post visibility across all mounted posts:
 * a post is active only when >= 60% visible (or >= 60% viewport height for tall posts)
 * AND it is currently the most visible post in the viewport.
 */
export function useActiveVisiblePost({
  postId,
  containerRef,
  enabled = true,
}: UseActiveVisiblePostOptions): boolean {
  const instanceId = useId();
  const [isActivePost, setIsActivePost] = useState(false);

  useEffect(() => {
    if (!enabled) {
      setIsActivePost(false);
      return;
    }
    return subscribeActiveVisiblePost((activeInstanceId) => {
      setIsActivePost(activeInstanceId === instanceId);
    });
  }, [enabled, instanceId]);

  useEffect(() => {
    const node = containerRef.current;
    if (!enabled || !postId || !node || typeof IntersectionObserver === 'undefined') {
      clearPostVisibility(instanceId);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const viewportH =
          entry.rootBounds?.height ||
          (typeof window !== 'undefined' ? window.innerHeight || 0 : 0);
        const rect = entry.boundingClientRect;
        const postCenterY = rect.top + rect.height / 2;
        const viewportCenterY = viewportH / 2;

        reportPostVisibility({
          instanceId,
          postId,
          isIntersecting: entry.isIntersecting,
          intersectionRatio: entry.intersectionRatio,
          visibleHeightPx: entry.intersectionRect?.height || 0,
          viewportHeightPx: viewportH,
          distanceToCenterPx: Math.abs(postCenterY - viewportCenterY),
        });
      },
      {
        root: null,
        threshold: POST_VISIBILITY_THRESHOLDS,
      }
    );

    observer.observe(node);
    return () => {
      observer.disconnect();
      clearPostVisibility(instanceId);
    };
  }, [enabled, postId, instanceId, containerRef]);

  return isActivePost;
}

/**
 * Tracks OS / browser reduced-motion preference safely across Web and Capacitor Android.
 */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    try {
      return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }
    let mql: MediaQueryList;
    try {
      mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    } catch {
      return;
    }

    setReduced(mql.matches);
    const onChange = (event: MediaQueryListEvent) => {
      setReduced(event.matches);
    };

    if (typeof mql.addEventListener === 'function') {
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    }
    if (typeof mql.addListener === 'function') {
      mql.addListener(onChange);
      return () => mql.removeListener(onChange);
    }
    return undefined;
  }, []);

  return reduced;
}
