import { AnimatePresence, motion } from 'framer-motion';
import React from 'react';
import { useKitReducedMotion } from '@/components/modal/settings/kit/motion';

/** Keep the parent switch in place while its dependent rows unfold. */
export const LiteCollapse: React.FC<{ open: boolean; children: React.ReactNode; className?: string }> = ({ open, children, className = '' }) => {
    const reduced = useKitReducedMotion();
    return (
        <AnimatePresence initial={false}>
            {open && (
                <motion.div
                    data-lite-collapse=""
                    initial={{ height: 0 }}
                    animate={{ height: 'auto' }}
                    exit={{ height: 0 }}
                    transition={{ duration: reduced ? 0 : 0.24, ease: [0.19, 0.82, 0.22, 1] }}
                    className={`overflow-hidden ${className}`}
                >
                    {/* 子选项统一套一层 .lite-subsettings：缩进 + 左侧强调线 + 淡底 + 下间距，
                        这样「父开关 → 它的子选项」是一整块，和下一个无关选项分得开。 */}
                    <div className="lite-subsettings">{children}</div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
