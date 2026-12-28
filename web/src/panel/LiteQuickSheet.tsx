import { useContext, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { settingsTokens } from '@/components/modal/settings/kit/kitTheme';
import { kitMotionTokens, useKitReducedMotion } from '@/components/modal/settings/kit/motion';
import type { Theme } from '@/types';
import { useAndroidBack } from '../app/androidBack';
import { useLiteOverlayClose } from './useLiteOverlayClose';
import { InlineToolContext } from './liteToolState';

type Props = {
    id: string;
    theme: Theme;
    title?: string;
    dialogLabel?: string;
    selection?: string;
    closeLabel: string;
    onClose: () => void;
    children: ReactNode;
};

/** Common frame for the three shortcuts on the expanded transport. */
export default function LiteQuickSheet({ id, theme, title, dialogLabel, selection, closeLabel, onClose, children }: Props) {
    const reduced = useKitReducedMotion();
    const inline = useContext(InlineToolContext);
    const { closing, close } = useLiteOverlayClose(onClose);
    useAndroidBack(!inline, close);
    const section = (
        <section
            className={inline ? 'lt-sheet lt-inline-tool st-window' : 'lt-sheet st-window lite-ui-zoom'}
            data-testid={id}
            role={inline ? 'region' : 'dialog'} aria-modal={inline ? undefined : true} aria-label={title || dialogLabel}
            style={{ ...settingsTokens(false, theme), ...kitMotionTokens(reduced) }}
            onClick={event => event.stopPropagation()}
        >
            <header className="lt-sheet-heading">
                {title && <h2>{title}</h2>}
                {selection && <span>{selection}</span>}
                <button type="button" aria-label={closeLabel} className="lt-icon" onClick={inline ? onClose : close}>
                    <X size={19} />
                </button>
            </header>
            {children}
        </section>
    );
    if (inline) return section;
    return (
        <div className={`lite-overlay lt-scrim${closing ? ' lite-overlay-out' : ''}`} onClick={close}>
            {section}
        </div>
    );
}
