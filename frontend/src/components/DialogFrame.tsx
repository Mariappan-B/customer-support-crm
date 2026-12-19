import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';

export function DialogFrame({ title, subtitle, close, children }: { title: string; subtitle: string; close: () => void; children: ReactNode }) {
  useEffect(() => {
    const handler = (event: KeyboardEvent) => { if (event.key === 'Escape') close(); };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [close]);
  return (
    <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) close(); }}>
      <section className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="modal-heading">
          <div><h2>{title}</h2><p>{subtitle}</p></div>
          <button className="icon-button" onClick={close} aria-label="Close dialog"><X size={20}/></button>
        </div>
        {children}
      </section>
    </div>
  );
}
