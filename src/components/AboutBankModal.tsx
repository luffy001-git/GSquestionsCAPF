import React, { useEffect } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import type { BankSummaryResponse } from '../types/quiz';
import { AuditLogView } from './AuditLogView';

interface AboutBankModalProps {
  isOpen: boolean;
  bankSummary: BankSummaryResponse | null;
  onClose: () => void;
  onOpenDay: (day: number) => void;
}

export const AboutBankModal: React.FC<AboutBankModalProps> = ({
  isOpen,
  bankSummary,
  onClose,
  onOpenDay,
}) => {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/45 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="about-bank-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] rounded-2xl bg-[#FAF9F6] border border-[#E6E2DA] shadow-2xl flex flex-col overflow-hidden">
        {/* Sticky Modal Header */}
        <div className="px-5 sm:px-7 py-4 sm:py-5 bg-white border-b border-[#E6E2DA] flex items-start justify-between gap-4 shrink-0">
          <div className="space-y-1 min-w-0">
            <p className="text-xs text-[#254D34] font-medium inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>About Question Bank · Source &amp; Verification Registry</span>
            </p>
            <h2
              id="about-bank-modal-title"
              className="font-display text-xl sm:text-2xl font-semibold text-[#23211E] leading-tight"
            >
              Source &amp; Verification Audit Log
            </h2>
            <p className="text-xs text-[#5E5952] max-w-2xl leading-relaxed">
              Every published question is audited against UPSC CAPF Paper-I archives and NCERT
              Class VI–XII science texts. Answer keys remain hidden here so unattempted days stay
              spoiler-free.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close About Bank modal"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-[#FAF9F6] border border-[#E6E2DA] text-[#23211E] hover:bg-[#F3F1EC] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Audit Log Content */}
        <div className="flex-1 overflow-y-auto px-5 sm:px-7 py-5 sm:py-6">
          <AuditLogView
            bankSummary={bankSummary}
            embedded
            onOpenDay={(day) => {
              onClose();
              onOpenDay(day);
            }}
          />
        </div>
      </div>
    </div>
  );
};
