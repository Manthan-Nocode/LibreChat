import { useState, useEffect } from 'react';
import { cn } from '~/utils';

interface TokenAllocationSliderProps {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  className?: string;
}

export default function TokenAllocationSlider({
  label,
  value,
  onChange,
  min = 0,
  max = 10000,
  step = 100,
  className
}: TokenAllocationSliderProps) {
  const [isManualInput, setIsManualInput] = useState(false);
  const [manualValue, setManualValue] = useState(value.toString());

  useEffect(() => {
    setManualValue(value.toString());
  }, [value]);

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseInt(e.target.value);
    onChange(val);
    setManualValue(val.toString());
  };

  const handleManualSubmit = () => {
    const val = parseInt(manualValue) || 0;
    const clampedValue = Math.max(min, Math.min(max, val));
    onChange(clampedValue);
    setManualValue(clampedValue.toString());
    setIsManualInput(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      handleManualSubmit();
    } else if (e.key === 'Escape') {
      setManualValue(value.toString());
      setIsManualInput(false);
    }
  };

  return (
    <div className={cn("space-y-3", className)}>
        <div className="flex items-center justify-between">
        <label className="text-sm font-medium text-text-secondary">
          {label}
        </label>
        <div className="flex items-center gap-2">
          {isManualInput ? (
            <div className="flex items-center gap-1">
              <input
                type="number"
                value={manualValue}
                onChange={(e) => setManualValue(e.target.value)}
                onBlur={handleManualSubmit}
                onKeyDown={handleKeyDown}
                min={min}
                max={max}
                className="w-20 px-2 py-1 text-xs border border-border-light rounded bg-surface-primary text-text-primary focus:border-primary focus:outline-none"
                autoFocus
              />
              <button
                type="button"
                onClick={handleManualSubmit}
                className="text-xs text-primary hover:text-primary/80"
              >
                ✓
              </button>
              <button
                type="button"
                onClick={() => {
                  setManualValue(value.toString());
                  setIsManualInput(false);
                }}
                className="text-xs text-red-600 hover:text-red-800"
              >
                ✕
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setIsManualInput(true)}
              className="px-2 py-1 text-xs bg-surface-secondary hover:bg-surface-hover rounded border border-border-light text-text-primary"
            >
              {value.toLocaleString()}
            </button>
          )}
        </div>
      </div>
      
      <div className="px-1">
        <div className="relative">
          <input
            type="range"
            min={min}
            max={max}
            step={step}
            value={value}
            onChange={handleSliderChange}
            disabled={isManualInput}
            className="w-full h-2 bg-surface-secondary rounded-lg appearance-none cursor-pointer disabled:opacity-50"
            style={{
              background: `linear-gradient(to right, #3b82f6 0%, #3b82f6 ${((value - min) / (max - min)) * 100}%, #e5e7eb ${((value - min) / (max - min)) * 100}%, #e5e7eb 100%)`
            }}
          />
        </div>
      </div>
      
      <div className="flex justify-between text-xs text-text-secondary">
        <span>{min.toLocaleString()}</span>
        <span>{max.toLocaleString()}</span>
      </div>
      
        <div className="text-xs text-text-secondary">
          Click the number above to enter a specific value
        </div>
    </div>
  );
}