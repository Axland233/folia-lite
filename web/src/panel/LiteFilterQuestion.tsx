import { useContext, useLayoutEffect, type ComponentProps } from 'react';
import ThemedDialog from '@/components/shared/ThemedDialog';
import { useAndroidBack } from '../app/androidBack';
import { InlineToolContext } from './liteToolState';

export default function LiteFilterQuestion(props: ComponentProps<typeof ThemedDialog>) {
    const inline = useContext(InlineToolContext);
    const { isOpen, onClose, closeDisabled, title, footerNote, footer } = props;
    const cancelExit = inline?.cancelFilterExit;
    useAndroidBack(!!inline && isOpen, () => { if (!closeDisabled) onClose(); });
    // The editor's Cancel button also closes the question directly.
    useLayoutEffect(() => {
        if (isOpen && cancelExit) return cancelExit;
    }, [isOpen, cancelExit]);

    if (!inline) return <ThemedDialog {...props} />;
    if (!isOpen) return null;
    return (
        <div className="lt-filter-question" role="group" aria-label={title}>
            <h3>{title}</h3>
            <div className="lt-filter-controls">{footerNote}{footer}</div>
        </div>
    );
}
