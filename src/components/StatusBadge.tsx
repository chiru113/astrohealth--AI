import type {
  MeasurementSource,
  StatusLevel,
  VitalConditionLabel,
} from '../types/astrohealth.ts';

export function StatusIndicator({
  level,
  compact = false,
}: {
  level: StatusLevel;
  compact?: boolean;
}) {
  if (level === 'green') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <span aria-hidden="true">●</span>
        <span>{compact ? 'Normal' : 'Within Configured Range'}</span>
      </span>
    );
  }
  if (level === 'yellow') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 whitespace-nowrap">
        <span aria-hidden="true">▲</span>
        <span>{compact ? 'Warning' : 'Needs Attention'}</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 whitespace-nowrap">
      <span aria-hidden="true">✖</span>
      <span>{compact ? 'Out of Range' : 'Outside Reference Range'}</span>
    </span>
  );
}

export function VitalConditionIndicator({
  condition,
  status,
}: {
  condition: VitalConditionLabel;
  status: StatusLevel;
}) {
  if (condition === 'Unavailable') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 whitespace-nowrap">
        <span aria-hidden="true">○</span>
        <span>Unavailable</span>
      </span>
    );
  }
  if (condition === 'Normal') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 whitespace-nowrap">
        <span aria-hidden="true">●</span>
        <span>Normal</span>
      </span>
    );
  }
  const colorClass = status === 'red' ? 'text-rose-400' : 'text-amber-400';
  const symbol = condition === 'High' ? '▲' : '▼';
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${colorClass} whitespace-nowrap`}>
      <span aria-hidden="true">{symbol}</span>
      <span>{condition}</span>
    </span>
  );
}

export function SourceLabel({ source }: { source: MeasurementSource }) {
  return (
    <span
      className={`text-xs font-mono whitespace-nowrap ${
        source === 'manual' ? 'text-cyan-300' : 'text-amber-300'
      }`}
    >
      {source === 'manual' ? 'Validated Sensor / Manual' : 'DEMO (Simulated)'}
    </span>
  );
}
