import React, { useEffect, useState } from 'react';

interface CommaSeparatedInputProps {
  value: string[];
  onChange: (value: string[]) => void;
  placeholder?: string;
  className?: string;
}

export const CommaSeparatedInput: React.FC<CommaSeparatedInputProps> = ({
  value,
  onChange,
  placeholder,
  className,
}) => {
  const [localValue, setLocalValue] = useState(value.join(', '));

  useEffect(() => {
    const normalizedProp = value.join(', ');
    const normalizedLocal = localValue
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)
      .join(', ');
    if (normalizedProp !== normalizedLocal) {
      setLocalValue(normalizedProp);
    }
  }, [value]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setLocalValue(raw);
    const parsed = raw.split(',').map((v) => v.trim());
    onChange(parsed.filter((v) => v !== ''));
  };

  const handleBlur = () => {
    const parsed = localValue
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean);
    setLocalValue(parsed.join(', '));
    onChange(parsed);
  };

  return (
    <input
      type="text"
      placeholder={placeholder}
      value={localValue}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
};

export const parseBorder = (className: string): string => {
  if (className.includes('border-dashed')) return 'dashed';
  if (className.includes('border-0')) return 'none';
  if (className.includes('border-solid') || className.includes('border')) return 'solid';
  return 'none';
};

export const parseBg = (className: string): string => {
  if (className.includes('bg-transparent')) return 'transparent';
  if (className.includes('bg-white')) return 'white';
  if (className.includes('bg-slate-50')) return 'slate-50';
  if (className.includes('bg-indigo-50')) return 'indigo-50';
  return 'none';
};

export const parsePadding = (className: string): string => {
  const match = className.match(/\bp-\d+\b/);
  return match ? match[0] : 'p-4';
};

export const parseGap = (className: string): string => {
  const match = className.match(/\bgap-\d+\b/);
  return match ? match[0] : 'gap-4';
};

export const updateContainerClass = (
  currentClass: string,
  border: string,
  bg: string,
  padding: string,
  gap: string
): string => {
  let cleaned = currentClass || '';

  cleaned = cleaned.replace(/\bp-\d+\b/g, '').trim();
  cleaned = cleaned.replace(/\bgap-\d+\b/g, '').trim();
  cleaned = cleaned
    .replace(/\bborder-dashed\b|\bborder-solid\b|\bborder-0\b|\bborder-slate-\d+\b|\bdark:border-slate-\d+\b|\bborder\b/g, '')
    .trim();
  cleaned = cleaned
    .replace(
      /\bbg-transparent\b|\bbg-white\b|\bbg-slate-50\/50\b|\bbg-slate-50\b|\bbg-indigo-50\/50\b|\bbg-indigo-50\b|\bdark:bg-slate-\d+\/50\b|\bdark:bg-slate-\d+\b|\bdark:bg-indigo-\d+\/20\b|\bdark:bg-indigo-\d+\b|\bdark:bg-slate-900\b/g,
      ''
    )
    .trim();

  const parts = [cleaned];

  if (border === 'dashed') parts.push('border border-dashed border-slate-300 dark:border-slate-600');
  else if (border === 'solid') parts.push('border border-solid border-slate-200 dark:border-slate-700');
  else if (border === 'none') parts.push('border-0');

  if (bg === 'white') parts.push('bg-white dark:bg-slate-900');
  else if (bg === 'slate-50') parts.push('bg-slate-50/50 dark:bg-slate-800/50');
  else if (bg === 'indigo-50') parts.push('bg-indigo-50/50 dark:bg-indigo-950/20');
  else if (bg === 'transparent') parts.push('bg-transparent');

  parts.push(padding);

  if (cleaned.includes('grid') || cleaned.includes('flex')) {
    parts.push(gap);
  }

  return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
};
