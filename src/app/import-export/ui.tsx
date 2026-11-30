/* The two shared UI pieces the Export modal uses, ModalShell and TriCheckbox,
 * from the Import Export plugin (omne-import-export 1.1.3,
 * assets/reference/partners/import-export/ui.tsx) as they are. The rest of
 * that file (density, pagination, filter chips, confirm dialogs, the importer
 * hover card) serves the import review, which this module does not have.
 * Currency & Exchange Rates, 30 Nov 2026. */

import * as React from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { CheckIcon } from "lucide-react";
import { cn } from "../coa/lib/utils";

/* ───────────────────────── ModalShell ───────────────────────── */

interface ModalShellProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  /** z-index for backdrop; content sits at z + 1. */
  z?: number;
  backdropClose?: boolean;
}

/** Portal + dimmed blurred backdrop + spring-in content (UAC ModalShell). */
export function ModalShell({ open, onClose, children, z = 60, backdropClose = true }: ModalShellProps) {
  return createPortal(
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            key="modal-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="fixed inset-0"
            style={{ zIndex: z, backgroundColor: "rgba(0,0,0,0.35)", backdropFilter: "blur(6px)" }}
            onClick={backdropClose ? onClose : undefined}
          />
          <motion.div
            key="modal-content"
            initial={{ opacity: 0, scale: 0.97, y: 6 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ type: "spring", duration: 0.28, bounce: 0 }}
            className="fixed inset-0 flex items-center justify-center"
            style={{ zIndex: z + 1, pointerEvents: "none", willChange: "transform, opacity" }}
          >
            <div style={{ pointerEvents: "auto" }} onClick={(e) => e.stopPropagation()}>
              {children}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/* ───────────────────────── tri-state checkbox ───────────────────────── */

type TriCheckboxProps = Omit<React.ComponentProps<typeof CheckboxPrimitive.Root>, "checked"> & {
  checked: boolean | "indeterminate";
};

/** The repo checkbox recipe with a dash for the indeterminate state (UAC). */
export function TriCheckbox({ className, checked, ...props }: TriCheckboxProps) {
  return (
    <CheckboxPrimitive.Root
      data-slot="checkbox"
      checked={checked}
      className={cn(
        "peer border bg-input-background data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground data-[state=checked]:border-primary data-[state=indeterminate]:bg-primary data-[state=indeterminate]:text-primary-foreground data-[state=indeterminate]:border-primary focus-visible:border-ring focus-visible:ring-ring/50 size-4 shrink-0 rounded-[4px] border transition-shadow outline-none focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator className="flex items-center justify-center text-current transition-none">
        {checked === "indeterminate" ? (
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="1.5" y="4.25" width="7" height="1.5" rx="0.75" fill="currentColor" />
          </svg>
        ) : (
          <CheckIcon className="size-3.5" />
        )}
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}
