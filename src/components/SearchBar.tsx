import React, { useEffect, useRef } from "react";
import { ChevronDown, ChevronUp, Search, X } from "lucide-react";

interface SearchBarProps {
  open: boolean;
  query: string;
  matchCount: number;
  activeMatchIdx: number;
  searching: boolean;
  onQueryChange: (q: string) => void;
  onNext: () => void;
  onPrev: () => void;
  onClose: () => void;
}

export const SearchBar: React.FC<SearchBarProps> = ({
  open,
  query,
  matchCount,
  activeMatchIdx,
  searching,
  onQueryChange,
  onNext,
  onPrev,
  onClose,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [open]);

  if (!open) return null;

  return (
    <div className="absolute top-3 right-5 z-30 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] shadow-xl">
      <Search className="w-3.5 h-3.5 text-[var(--text-muted)]" />
      <input
        ref={inputRef}
        type="text"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (e.shiftKey) onPrev();
            else onNext();
          } else if (e.key === "Escape") {
            onClose();
          }
        }}
        placeholder="Find in document..."
        className="w-48 text-xs bg-transparent text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
      />

      <span className="text-[11px] text-[var(--text-muted)] min-w-[54px] text-right">
        {searching
          ? "..."
          : query.trim()
          ? matchCount > 0
            ? `${activeMatchIdx + 1} / ${matchCount}`
            : "0 / 0"
          : ""}
      </span>

      <button
        type="button"
        onClick={onPrev}
        disabled={matchCount === 0}
        title="Previous match (Shift+Enter)"
        className="p-1 rounded hover:bg-[var(--bg-surface-hover)] disabled:opacity-35"
      >
        <ChevronUp className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={matchCount === 0}
        title="Next match (Enter)"
        className="p-1 rounded hover:bg-[var(--bg-surface-hover)] disabled:opacity-35"
      >
        <ChevronDown className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        onClick={onClose}
        title="Close (Esc)"
        className="p-1 rounded hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};
