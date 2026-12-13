import { useState } from 'react';
import { ChevronDown, FlaskConical } from 'lucide-react';
import type { TestVectorSpec } from '../engine/types';

const VALID_CATEGORIES = new Set([
  'Nominal',
  'Zero / Floor',
  'Rounding Midpoint',
  'Tier Boundary',
  'Late Fee',
  'Size Overflow',
]);

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateVector(value: unknown, index: number): string | null {
  if (!value || typeof value !== 'object') {
    return `Entry ${index + 1} must be an object.`;
  }
  const vector = value as Record<string, unknown>;
  if (typeof vector.id !== 'string' || !vector.id.trim()) {
    return `Entry ${index + 1} is missing a string "id".`;
  }
  if (typeof vector.name !== 'string' || !vector.name.trim()) {
    return `Entry ${index + 1} is missing a string "name".`;
  }
  if (typeof vector.purpose !== 'string') {
    return `Entry ${index + 1} is missing a string "purpose".`;
  }
  if (typeof vector.category !== 'string' || !VALID_CATEGORIES.has(vector.category)) {
    return `Entry ${index + 1} has an invalid "category".`;
  }
  if (!vector.input || typeof vector.input !== 'object') {
    return `Entry ${index + 1} is missing an "input" object.`;
  }
  const input = vector.input as Record<string, unknown>;
  for (const field of ['principal', 'annualRate', 'termMonths', 'daysLate'] as const) {
    if (!isFiniteNumber(input[field])) {
      return `Entry ${index + 1} input.${field} must be a number.`;
    }
  }
  return null;
}

export interface ParseCustomVectorsResult {
  vectors: TestVectorSpec[] | null;
  error: string | null;
}

export function parseCustomVectors(raw: string): ParseCustomVectorsResult {
  const trimmed = raw.trim();
  if (!trimmed) {
    return { vectors: null, error: null };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { vectors: null, error: 'Invalid JSON. Provide an array of test vector objects.' };
  }
  if (!Array.isArray(parsed)) {
    return { vectors: null, error: 'Expected a JSON array of test vectors.' };
  }
  if (parsed.length === 0) {
    return { vectors: null, error: null };
  }
  for (let index = 0; index < parsed.length; index += 1) {
    const error = validateVector(parsed[index], index);
    if (error) {
      return { vectors: null, error };
    }
  }
  return { vectors: parsed as TestVectorSpec[], error: null };
}

interface CustomVectorsEditorProps {
  initialVectors?: TestVectorSpec[] | null;
  onChange: (vectors: TestVectorSpec[] | null) => void;
  disabled?: boolean;
  defaultOpen?: boolean;
}

export function CustomVectorsEditor({
  initialVectors = null,
  onChange,
  disabled = false,
  defaultOpen = false,
}: CustomVectorsEditorProps) {
  const [open, setOpen] = useState(defaultOpen);
  const [raw, setRaw] = useState(
    initialVectors && initialVectors.length > 0 ? JSON.stringify(initialVectors, null, 2) : ''
  );
  const [error, setError] = useState<string | null>(null);

  const parsed = parseCustomVectors(raw);
  const count = parsed.vectors?.length ?? 0;

  const handleChange = (value: string) => {
    setRaw(value);
    const result = parseCustomVectors(value);
    setError(result.error);
    if (!result.error) {
      onChange(result.vectors);
    }
  };

  const handleReset = () => {
    setRaw('');
    setError(null);
    onChange(null);
  };

  return (
    <div
      data-testid="custom-vectors-editor"
      className="border-2 border-[#111111] bg-white scroll-mt-28"
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="w-full px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 bg-slate-50 cursor-pointer"
      >
        <span className="inline-flex items-center gap-2 font-mono text-xs font-bold text-[#111111]">
          <FlaskConical className="w-4 h-4 shrink-0" aria-hidden="true" />
          Custom Test Vectors
        </span>
        <span className="inline-flex items-center gap-2 font-mono text-[11px] font-semibold text-slate-600">
          {count === 0
            ? 'Using 30 boundary vectors'
            : `${count} custom vector${count === 1 ? '' : 's'}`}
          <ChevronDown
            className={`w-4 h-4 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
            aria-hidden="true"
          />
        </span>
      </button>

      {open && (
        <div className="p-4 space-y-2 border-t border-slate-200">
          <p className="text-xs text-slate-600 leading-relaxed">
            Paste a JSON array of test vectors (<code className="font-mono">id</code>,{' '}
            <code className="font-mono">name</code>, <code className="font-mono">category</code>,{' '}
            <code className="font-mono">purpose</code>, and{' '}
            <code className="font-mono">input</code> with{' '}
            <code className="font-mono">principal</code>,{' '}
            <code className="font-mono">annualRate</code>,{' '}
            <code className="font-mono">termMonths</code>,{' '}
            <code className="font-mono">daysLate</code>). Leave empty to use the 30 boundary
            vectors.
          </p>
          <textarea
            data-testid="custom-vectors-input"
            value={raw}
            onChange={(e) => handleChange(e.target.value)}
            disabled={disabled}
            rows={8}
            spellCheck={false}
            placeholder='[{"id":"TV-01","name":"...","category":"Nominal","purpose":"...","input":{"principal":1000,"annualRate":0.05,"termMonths":12,"daysLate":0}}]'
            className="w-full font-mono text-xs border-2 border-[#111111] p-2 bg-white text-[#111111] disabled:opacity-60"
          />
          {error ? (
            <div role="alert" className="font-mono text-xs font-bold text-[#991B1B]">
              {error}
            </div>
          ) : count > 0 ? (
            <div className="font-mono text-xs text-[#15803D] font-semibold">
              {count} custom vector{count === 1 ? '' : 's'} parsed — these will be persisted on verify.
            </div>
          ) : (
            <div className="font-mono text-xs text-slate-500">
              No custom vectors — the immutable boundary set will be used.
            </div>
          )}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleReset}
              disabled={disabled || raw.length === 0}
              className="vf-btn vf-btn-secondary text-[11px] font-mono px-2.5 py-1"
            >
              Reset to boundary vectors
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
