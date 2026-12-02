import { useEffect, useRef, type ReactNode } from 'react';
import { X, Grid2X2 } from 'lucide-react';

export function BrandMark() {
  return <span className="brand-mark"><Grid2X2 size={22} strokeWidth={2.1} aria-hidden /></span>;
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = modal.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={modal} className="modal" aria-labelledby="dialog-heading" onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="modal-inner">
        <header className="modal-heading">
          <h2 id="dialog-heading">{title}</h2>
          <button type="button" className="icon-button" aria-label="Close dialog" onClick={onClose}><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function formatTime(seconds: number) {
  const pad = (value: number) => String(value).padStart(2, '0');
  const minutes = Math.floor(seconds / 60);
  const clock = `${pad(minutes % 60)}:${pad(seconds % 60)}`;
  return minutes >= 60 ? `${Math.floor(minutes / 60)}:${clock}` : clock;
}

export function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}
