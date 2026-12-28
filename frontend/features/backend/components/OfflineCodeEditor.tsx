import React, { useMemo, useRef } from 'react';

interface OfflineCodeEditorProps {
  value: string;
  language?: string;
  theme?: 'vs-light' | 'vs-dark';
  readOnly?: boolean;
  wordWrap?: boolean;
  fontSize?: number;
  onChange?: (value: string) => void;
}

export const OfflineCodeEditor: React.FC<OfflineCodeEditorProps> = ({
  value,
  language,
  theme = 'vs-light',
  readOnly = false,
  wordWrap = false,
  fontSize = 13,
  onChange,
}) => {
  const gutterRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const lineCount = useMemo(() => {
    if (!value) return 1;
    let count = 1;
    for (let i = 0; i < value.length; i++) {
      if (value.charCodeAt(i) === 10) count++;
    }
    return count;
  }, [value]);

  const lineNumbers = useMemo(() => {
    const lines = new Array<string>(lineCount);
    for (let i = 0; i < lineCount; i++) {
      lines[i] = String(i + 1);
    }
    return lines.join('\n');
  }, [lineCount]);

  const isDark = theme === 'vs-dark';

  const handleScroll = () => {
    if (gutterRef.current && textareaRef.current) {
      gutterRef.current.scrollTop = textareaRef.current.scrollTop;
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (readOnly || e.key !== 'Tab') return;
    e.preventDefault();
    const target = e.currentTarget;
    const start = target.selectionStart;
    const end = target.selectionEnd;
    const nextValue = `${value.slice(0, start)}  ${value.slice(end)}`;
    onChange?.(nextValue);
    requestAnimationFrame(() => {
      if (textareaRef.current) {
        textareaRef.current.selectionStart = start + 2;
        textareaRef.current.selectionEnd = start + 2;
      }
    });
  };

  return (
    <div
      className={`h-full w-full flex flex-col overflow-hidden ${
        isDark ? 'bg-[#1e1e1e] text-slate-100' : 'bg-white text-slate-800'
      }`}
    >
      <div className="flex-1 flex min-h-0 overflow-hidden relative">
        <div
          ref={gutterRef}
          aria-hidden="true"
          style={{ fontSize: `${fontSize}px`, lineHeight: 1.5 }}
          className={`select-none text-right font-mono py-3 px-2.5 overflow-hidden shrink-0 border-r ${
            isDark
              ? 'bg-[#1a1a1a] text-slate-500 border-slate-800'
              : 'bg-slate-50 text-slate-400 border-slate-200'
          }`}
        >
          <pre className="m-0 font-mono leading-[1.5]">{lineNumbers}</pre>
        </div>

        <textarea
          ref={textareaRef}
          value={value}
          readOnly={readOnly}
          spellCheck={false}
          wrap={wordWrap ? 'soft' : 'off'}
          onScroll={handleScroll}
          onKeyDown={handleKeyDown}
          onChange={(e) => onChange?.(e.target.value)}
          style={{ fontSize: `${fontSize}px`, lineHeight: 1.5 }}
          className={`flex-1 w-full h-full resize-none outline-none font-mono py-3 px-4 overflow-auto leading-[1.5] ${
            isDark
              ? 'bg-[#1e1e1e] text-slate-100 caret-sky-400'
              : 'bg-white text-slate-800 caret-blue-600'
          }`}
        />
      </div>

      <div
        className={`h-6 px-3 text-[11px] font-mono flex items-center justify-between border-t shrink-0 ${
          isDark
            ? 'bg-[#181818] text-slate-400 border-slate-800'
            : 'bg-slate-50 text-slate-500 border-slate-200'
        }`}
      >
        <span>{language ? language.toUpperCase() : 'TEXT'}</span>
        <span>{lineCount} Zeilen · {value.length.toLocaleString('de-DE')} Zeichen</span>
      </div>
    </div>
  );
};
