import { useCallback, useEffect, useRef } from 'react';

/**
 * 모달/팝업이 열릴 때 브라우저 히스토리 엔트리를 추가하고,
 * 모바일/브라우저 뒤로가기 버튼으로 팝업만 먼저 닫히게 합니다.
 */
export function useHistoryBackClose(
  isOpen: boolean,
  historyKey: string,
  onClose: () => void
): () => void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    if (!window.history.state?.[historyKey]) {
      window.history.pushState(
        { ...(window.history.state ?? {}), [historyKey]: true },
        ''
      );
    }

    const handlePopState = (event: PopStateEvent) => {
      if (!event.state?.[historyKey]) {
        onCloseRef.current();
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [isOpen, historyKey]);

  return useCallback(() => {
    if (window.history.state?.[historyKey]) {
      window.history.back();
    } else {
      onCloseRef.current();
    }
  }, [historyKey]);
}
