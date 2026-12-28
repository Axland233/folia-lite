import { useContext, useLayoutEffect, type ComponentProps } from 'react';
import { X } from 'lucide-react';
import Sheet from '@/components/shared/Sheet';
import { lt } from '../i18n/liteT';
import { InlineToolContext } from './liteToolState';

export { SheetButton } from '@/components/shared/Sheet';

// Other entry points (including advanced settings) still use the normal sheet.
export default function LiteFilterSheet(props: ComponentProps<typeof Sheet>) {
    const inline = useContext(InlineToolContext);
    const { isOpen, onClose, closeDisabled, title, children, footerNote, footer } = props;
    const closeRef = inline?.filterClose;
    useLayoutEffect(() => {
        if (!closeRef || !isOpen) return;
        closeRef.current = () => { if (!closeDisabled) onClose(); };
        return () => { closeRef.current = null; };
    }, [closeRef, isOpen, closeDisabled, onClose]);

    if (!inline) return <Sheet {...props} />;
    if (!isOpen) return null;
    return (
        <section className="lt-sheet lt-inline-tool lt-filter st-window" aria-label={title}>
            <header className="lt-sheet-heading">
                <h2>{title}</h2>
                <button type="button" className="lt-icon" disabled={closeDisabled}
                    aria-label={lt('auto.6c14bd7f6f', '关闭')} onClick={onClose}>
                    <X size={19} />
                </button>
            </header>
            <div className="lt-filter-content lt-sheet-body st-scroll">{children}</div>
            <footer className="lt-filter-controls">
                <div>{footerNote}</div>
                {footer}
            </footer>
        </section>
    );
}
