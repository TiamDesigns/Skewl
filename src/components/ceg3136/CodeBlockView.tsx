import React, { useState } from 'react';
import { Check, Copy, Terminal } from 'lucide-react';
import type { MemoryByteEntry } from '../../engine/ceg3136/types';
import { formatHex32, formatHex8 } from '../../engine/ceg3136/curriculum';

/**
 * Renders inline text for CEG 3136 without applying ELG 2138's circuit-subscript regex
 * (which would mangle register names like R0..R15 or C identifiers like uint32_t).
 * Wraps `backtick` spans in clean monospace badges.
 */
export const ArchInlineText: React.FC<{ text: string; className?: string }> = ({
  text,
  className,
}) => {
  if (!text) return null;
  const parts = text.split(/(`[^`]+`)/g);
  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
          return (
            <code
              key={idx}
              className="px-1 py-0.5 mx-0.5 rounded border text-[0.9em] font-mono-eng font-semibold"
              style={{
                backgroundColor: 'var(--bg-surface-soft)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--accent-gold)',
              }}
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </span>
  );
};

interface CodeBlockViewProps {
  code: string;
  language: 'c' | 'arm';
  title?: string;
  highlightLine?: number;
  onLineClick?: (lineNumber: number) => void;
  onLoadToTracer?: () => void;
}

const C_KEYWORDS = new Set([
  'void',
  'int',
  'char',
  'uint8_t',
  'int8_t',
  'uint16_t',
  'int16_t',
  'uint32_t',
  'int32_t',
  'volatile',
  'const',
  'static',
  'for',
  'while',
  'if',
  'else',
  'return',
  'typedef',
  'struct',
  'enum',
  'Bias_t',
  'Flux_t',
]);

function renderHighlightedLine(line: string, language: 'c' | 'arm'): React.ReactNode {
  // Split comment portion first
  const commentIdx =
    language === 'c'
      ? line.indexOf('//')
      : (() => {
          const s = line.indexOf(';');
          const c = line.indexOf('//');
          if (s >= 0 && c >= 0) return Math.min(s, c);
          return Math.max(s, c);
        })();

  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const tokens = codePart.split(/(\b(?:0x[0-9a-fA-F]+|0b[01]+|[A-Za-z_][A-Za-z0-9_]*)\b)/g);

  return (
    <>
      {tokens.map((tok, i) => {
        if (!tok) return null;
        if (/^(0x[0-9a-fA-F]+|0b[01]+)$/.test(tok)) {
          return (
            <span key={i} style={{ color: 'var(--accent-gold)' }}>
              {tok}
            </span>
          );
        }
        if (language === 'arm') {
          if (/^(R\d{1,2}|SP|LR|PC|xPSR)$/i.test(tok)) {
            return (
              <span key={i} className="font-bold" style={{ color: 'var(--accent)' }}>
                {tok}
              </span>
            );
          }
          if (
            /^(MOV|MOVS|ADD|ADDS|ADC|SUB|SUBS|SBC|RSB|RSBLT|MUL|AND|ANDS|ORR|ORRS|EOR|EORS|BIC|BICS|CMP|TST|LDR|LDRB|LDRSB|LDRH|LDRSH|STR|STRB|STRH|PUSH|POP|STMDA|STMDB|STMIA|LDMIA|B|BL|BX|BEQ|BNE|BLT|BGE|BGT|BLE|BHI|BLO|BVS|IT|ITE|ITT|LSL|LSLS|LSR|ASR|ROR)[A-Z]*$/i.test(
              tok,
            )
          ) {
            return (
              <span key={i} className="font-bold" style={{ color: 'var(--accent-terracotta)' }}>
                {tok}
              </span>
            );
          }
        } else if (C_KEYWORDS.has(tok)) {
          return (
            <span key={i} className="font-bold" style={{ color: 'var(--accent)' }}>
              {tok}
            </span>
          );
        }
        return <React.Fragment key={i}>{tok}</React.Fragment>;
      })}
      {commentPart && <span className="opacity-55 italic">{commentPart}</span>}
    </>
  );
}

export const CodeBlockView: React.FC<CodeBlockViewProps> = ({
  code,
  language,
  title,
  highlightLine,
  onLineClick,
  onLoadToTracer,
}) => {
  const [copied, setCopied] = useState(false);
  const lines = code.split(/\r?\n/);

  const handleCopy = () => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div
      className="rounded-lg border-[1.5px] overflow-hidden"
      style={{
        borderColor: 'var(--border-color)',
        backgroundColor: 'var(--schematic-bg)',
      }}
    >
      <div
        className="px-3 py-1.5 border-b flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono-eng skewl-surface-soft"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-1.5 font-bold">
          <Terminal className="w-3.5 h-3.5" style={{ color: 'var(--accent-gold)' }} />
          <span>{title ?? (language === 'arm' ? 'ARM Cortex-M T32 Assembly' : 'Embedded C')}</span>
        </div>

        <div className="flex items-center gap-1.5">
          {onLoadToTracer && (
            <button
              type="button"
              onClick={onLoadToTracer}
              className="px-2 py-0.5 rounded border text-[10px] font-bold skewl-surface hover:opacity-100"
              style={{ borderColor: 'var(--accent)', color: 'var(--accent)' }}
            >
              Load in Trace Pad
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold skewl-surface opacity-85 hover:opacity-100"
            style={{ borderColor: 'var(--border-subtle)' }}
            title="Copy code"
          >
            {copied ? <Check className="w-3 h-3" style={{ color: 'var(--accent)' }} /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto py-2 text-xs font-mono-eng leading-relaxed">
        {lines.map((line, idx) => {
          const lineNo = idx + 1;
          const isHl = highlightLine === lineNo;
          return (
            <div
              key={lineNo}
              onClick={onLineClick ? () => onLineClick(lineNo) : undefined}
              className={`px-3 flex items-start gap-3 ${onLineClick ? 'cursor-pointer hover:bg-white/5' : ''}`}
              style={
                isHl
                  ? {
                      backgroundColor: 'rgba(212, 163, 89, 0.18)',
                      borderLeft: '3px solid var(--accent-gold)',
                    }
                  : { borderLeft: '3px solid transparent' }
              }
            >
              <span className="select-none w-5 text-right opacity-45 shrink-0 tabular-nums">
                {lineNo}
              </span>
              <pre className="whitespace-pre font-mono-eng m-0">
                {renderHighlightedLine(line, language)}
              </pre>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const MemoryByteTable: React.FC<{
  endianness: 'little' | 'big';
  entries: MemoryByteEntry[];
}> = ({ endianness, entries }) => {
  const sorted = [...entries].sort((a, b) => b.address - a.address);
  return (
    <div className="skewl-plaque p-3 space-y-1.5">
      <div className="flex items-center justify-between text-[11px] font-mono-eng">
        <span className="font-bold uppercase">Memory Dump (High Address on Top)</span>
        <span
          className="px-2 py-0.5 rounded border font-bold"
          style={{ borderColor: 'var(--accent-gold)', color: 'var(--accent-gold)' }}
        >
          {endianness === 'little' ? 'Little-Endian' : 'Big-Endian'}
        </span>
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-xs font-mono-eng tabular-nums">
        {sorted.map((entry) => (
          <div
            key={entry.address}
            className="px-2 py-1 rounded border skewl-surface flex items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span className="opacity-75 text-[11px]">{formatHex32(entry.address)}:</span>
            <span className="font-bold" style={{ color: 'var(--accent-gold)' }}>
              {formatHex8(entry.value)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
};
