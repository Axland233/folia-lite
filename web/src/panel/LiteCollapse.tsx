import { AnimatePresence, motion } from 'framer-motion';
import React from 'react';

/** A settings block that slides open and closed instead of appearing instantly. */
export const LiteCollapse: React.FC<{ open: boolean; children: React.ReactNode; className?: string }> = ({ open, children, className = '' }) => (
    <AnimatePresence initial={false}>
        {open && (
            <motion.div
                data-lite-collapse=""
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
                className={`overflow-hidden ${className}`}
            >
                {children}
            </motion.div>
        )}
    </AnimatePresence>
);
