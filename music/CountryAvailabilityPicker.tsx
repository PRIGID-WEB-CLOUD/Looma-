import { useMemo, useState } from 'react';
import { Globe, Search, ShieldCheck, ShieldOff } from 'lucide-react';
import type { CountryAvailability, CountryAvailabilityMode } from '@/src/types/music';
import { COUNTRY_OPTIONS } from '@/src/utils/countries';
import { normalizeCountryCodes } from '@/src/utils/musicLogic';

interface CountryAvailabilityPickerProps {
  value: CountryAvailability;
  onChange: (next: CountryAvailability) => void;
  flat?: boolean;
}

export function CountryAvailabilityPicker({
  value,
  onChange,
  flat = false,
}: CountryAvailabilityPickerProps) {
  const [filterText, setFilterText] = useState('');

  const selectedCodes = useMemo(
    () => normalizeCountryCodes(value.countryCodes),
    [value.countryCodes]
  );

  const filteredCountries = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    if (!q) return COUNTRY_OPTIONS;
    return COUNTRY_OPTIONS.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.region.toLowerCase().includes(q)
    );
  }, [filterText]);

  const setMode = (mode: CountryAvailabilityMode) => {
    if (mode === 'worldwide') {
      onChange({ mode: 'worldwide', countryCodes: [] });
    } else {
      onChange({ mode, countryCodes: selectedCodes });
    }
  };

  const toggleCode = (code: string) => {
    const exists = selectedCodes.includes(code);
    const nextCodes = exists
      ? selectedCodes.filter((c) => c !== code)
      : [...selectedCodes, code];
    onChange({
      mode: value.mode,
      countryCodes: normalizeCountryCodes(nextCodes),
    });
  };

  const selectAllFiltered = () => {
    const merged = new Set([...selectedCodes, ...filteredCountries.map((c) => c.code)]);
    onChange({
      mode: value.mode,
      countryCodes: normalizeCountryCodes(Array.from(merged)),
    });
  };

  const clearSelection = () => {
    onChange({ mode: value.mode, countryCodes: [] });
  };

  return (
    <div
      className={
        flat
          ? 'space-y-3'
          : 'space-y-3 rounded-xl border border-white/10 bg-slate-950/60 p-3.5'
      }
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          {!flat && <p className="text-xs font-semibold text-white">Country availability</p>}
          <p className="text-xs text-slate-400">
            Default is worldwide. Restricted listeners will hear silence.
          </p>
        </div>
        <div className="grid grid-cols-3 rounded-lg border border-white/10 bg-[#0D111A] p-0.5 text-[11px] font-semibold shrink-0">
          <button
            type="button"
            onClick={() => setMode('worldwide')}
            className={`min-h-[32px] inline-flex items-center justify-center gap-1 rounded-md px-2 sm:px-2.5 cursor-pointer transition-colors whitespace-nowrap ${
              value.mode === 'worldwide'
                ? 'bg-cyan-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Globe className="h-3.5 w-3.5 shrink-0" />
            Worldwide
          </button>
          <button
            type="button"
            onClick={() => setMode('allow')}
            className={`min-h-[32px] inline-flex items-center justify-center gap-1 rounded-md px-2 sm:px-2.5 cursor-pointer transition-colors whitespace-nowrap ${
              value.mode === 'allow'
                ? 'bg-emerald-500 text-slate-950'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            Allow
          </button>
          <button
            type="button"
            onClick={() => setMode('block')}
            className={`min-h-[32px] inline-flex items-center justify-center gap-1 rounded-md px-2 sm:px-2.5 cursor-pointer transition-colors whitespace-nowrap ${
              value.mode === 'block'
                ? 'bg-rose-500 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <ShieldOff className="h-3.5 w-3.5 shrink-0" />
            Block
          </button>
        </div>
      </div>

      {value.mode !== 'worldwide' && (
        <div className="space-y-2.5 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[140px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={filterText}
                onChange={(e) => setFilterText(e.target.value)}
                placeholder="Search country or code..."
                className="w-full rounded-lg border border-white/10 bg-slate-900 py-1.5 pl-8 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-cyan-400 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={selectAllFiltered}
              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:border-white/25 hover:text-white cursor-pointer transition-colors"
            >
              Select shown
            </button>
            <button
              type="button"
              onClick={clearSelection}
              className="rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium text-slate-400 hover:border-white/25 hover:text-white cursor-pointer transition-colors"
            >
              Clear ({selectedCodes.length})
            </button>
          </div>

          <div className="grid max-h-40 grid-cols-1 min-[380px]:grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3">
            {filteredCountries.map((country) => {
              const checked = selectedCodes.includes(country.code);
              const activeBorder =
                value.mode === 'allow'
                  ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                  : 'border-rose-400/50 bg-rose-500/15 text-rose-200';
              return (
                <button
                  key={country.code}
                  type="button"
                  onClick={() => toggleCode(country.code)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] cursor-pointer transition-colors ${
                    checked
                      ? activeBorder
                      : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/20 hover:text-white'
                  }`}
                >
                  <span className="truncate font-medium">{country.name}</span>
                  <span className="shrink-0 font-mono text-[10px] opacity-75">
                    {country.code}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400 tabular-nums break-words">
            {selectedCodes.length === 0
              ? value.mode === 'allow'
                ? 'Choose at least one country where listeners can play this song.'
                : 'Choose at least one country where this song will be blocked.'
              : `${value.mode === 'allow' ? 'Available only in' : 'Blocked in'}: ${selectedCodes.join(', ')}`}
          </p>
        </div>
      )}
    </div>
  );
}
