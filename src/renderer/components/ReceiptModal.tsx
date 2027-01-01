import { useEffect, useState } from 'react';
import { Printer, X } from 'lucide-react';
import { useLocale } from '../context/LocaleContext';
import { Segmented } from './ui/corbel-primitives';

interface ReceiptModalProps {
  invoiceId: number;
  invoiceNumber?: string;
  initialWidthMm?: 58 | 85;
  onClose: () => void;
}

export function ReceiptModal({
  invoiceId,
  invoiceNumber,
  initialWidthMm = 85,
  onClose,
}: ReceiptModalProps) {
  const { isRtl } = useLocale();
  const [widthMm, setWidthMm] = useState<'58' | '85'>(String(initialWidthMm) as '58' | '85');
  const [html, setHtml] = useState('');

  useEffect(() => {
    let active = true;
    const numericWidth = widthMm === '58' ? 58 : 85;
    window.api.print.receiptHtml(invoiceId, numericWidth).then((doc) => {
      if (active) setHtml(doc);
    });
    return () => {
      active = false;
    };
  }, [invoiceId, widthMm]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'Enter' && html) {
        e.preventDefault();
        window.api.print.printHtml(html, widthMm === '58' ? 58 : 85);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [html, widthMm, onClose]);

  const numericWidth = widthMm === '58' ? 58 : 85;
  const previewWidthPx = numericWidth === 58 ? 240 : 340;

  return (
    <div className="fixed inset-0 z-[85] flex items-center justify-center bg-black/50 p-4">
      <div className="cb-float flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[var(--cb-line)] px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-[var(--cb-text)]">
              {isRtl ? 'معاينة وطباعة الوصل الحراري' : 'Thermal Receipt Preview'}
            </h3>
            {invoiceNumber && (
              <div className="cb-faint font-mono text-xs" dir="ltr">
                {invoiceNumber}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="cb-muted grid h-8 w-8 place-items-center rounded-lg hover:bg-[var(--cb-well)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 border-b border-[var(--cb-line)] bg-[var(--cb-surface-2)] px-5 py-2.5">
          <span className="cb-muted text-xs font-semibold">
            {isRtl ? 'مقاس الطابعة الحرارية' : 'Paper Roll Width'}
          </span>
          <Segmented
            small
            label="Thermal Width"
            value={widthMm}
            onChange={setWidthMm}
            items={[
              { id: '85', label: isRtl ? '85 مم' : '85 mm' },
              { id: '58', label: isRtl ? '58 مم' : '58 mm' },
            ]}
          />
        </div>

        <div className="cb-scroll flex flex-1 justify-center overflow-y-auto bg-[var(--cb-well)] p-4">
          {html ? (
            <iframe
              title="thermal-receipt-preview"
              srcDoc={html}
              style={{ width: `${previewWidthPx}px` }}
              className="h-[560px] shrink-0 rounded-md border border-[var(--cb-line-2)] bg-white shadow-sm"
            />
          ) : (
            <div className="cb-muted py-16 text-xs font-medium">
              {isRtl ? 'جارٍ توليد الوصل...' : 'Generating receipt...'}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2 border-t border-[var(--cb-line)] px-5 py-3.5">
          <button type="button" onClick={onClose} className="cb-btn w-full">
            {isRtl ? 'إغلاق (Esc)' : 'Close (Esc)'}
          </button>
          <button
            type="button"
            disabled={!html}
            onClick={() => window.api.print.printHtml(html, numericWidth)}
            className="cb-btn cb-btn-sport w-full"
          >
            <Printer size={15} />
            {isRtl ? `طباعة (${numericWidth} مم)` : `Print (${numericWidth} mm)`}
          </button>
        </div>
      </div>
    </div>
  );
}
