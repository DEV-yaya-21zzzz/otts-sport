import { useEffect, useRef } from 'react';

/**
 * Listens globally for USB HID barcode scanners operating in keyboard wedge mode.
 * Scanners emit characters very quickly (< 60ms between keys) ending with Enter.
 */
export function useScanner(onScan: (code: string) => void, enabled = true): void {
  const bufferRef = useRef('');
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      // Let focused inputs handle normal typing (unless Enter submits from a dedicated scan input)
      if (isInputFocused && !target.dataset.scannerInput) return;

      const now = Date.now();
      if (now - lastKeyTimeRef.current > 80) {
        bufferRef.current = '';
      }
      lastKeyTimeRef.current = now;

      if (e.key === 'Enter') {
        const code = bufferRef.current.trim();
        bufferRef.current = '';
        if (code.length >= 4) {
          e.preventDefault();
          onScanRef.current(code);
        }
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        bufferRef.current += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
