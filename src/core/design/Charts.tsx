import React from "react";

export interface ChartPoint {
  dateKey: string;
  label: string;
  value: number | null; // null = honest gap (no reading logged)
  value2?: number | null;
}

interface LineTrendChartProps {
  title: string;
  unit: string;
  points: ChartPoint[];
  series1Label: string;
  series2Label?: string;
  targetLow?: number | null;
  targetHigh?: number | null;
  targetLabel?: string;
  height?: number;
}

export function LineTrendChart({
  title,
  unit,
  points,
  series1Label,
  series2Label,
  targetLow,
  targetHigh,
  targetLabel,
  height = 200,
}: LineTrendChartProps) {
  const validValues = points
    .flatMap((p) => [p.value, p.value2 ?? null])
    .filter((v): v is number => v !== null && Number.isFinite(v));

  if (validValues.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h4>
          <span className="text-xs text-slate-500 dark:text-slate-400">{unit}</span>
        </div>
        <div className="h-36 flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          No readings in this window (missing days are left blank, never zero).
        </div>
      </div>
    );
  }

  const allNums = [...validValues];
  if (targetLow !== null && targetLow !== undefined) allNums.push(targetLow);
  if (targetHigh !== null && targetHigh !== undefined) allNums.push(targetHigh);

  const minVal = Math.min(...allNums);
  const maxVal = Math.max(...allNums);
  const pad = Math.max(2, (maxVal - minVal) * 0.15);
  const yMin = Math.floor(minVal - pad);
  const yMax = Math.ceil(maxVal + pad);
  const yRange = Math.max(1, yMax - yMin);

  const w = 560;
  const h = height;
  const ml = 42;
  const mr = 16;
  const mt = 14;
  const mb = 28;
  const plotW = w - ml - mr;
  const plotH = h - mt - mb;

  const xFor = (idx: number) =>
    points.length <= 1 ? ml + plotW / 2 : ml + (idx / (points.length - 1)) * plotW;
  const yFor = (val: number) => mt + ((yMax - val) / yRange) * plotH;

  // Build segments so missing days create honest breaks in the line
  const buildSegments = (getter: (p: ChartPoint) => number | null | undefined) => {
    const segs: string[] = [];
    let current: string[] = [];
    points.forEach((p, idx) => {
      const v = getter(p);
      if (v === null || v === undefined) {
        if (current.length > 0) {
          segs.push(current.join(" "));
          current = [];
        }
      } else {
        current.push(`${xFor(idx).toFixed(1)},${yFor(v).toFixed(1)}`);
      }
    });
    if (current.length > 0) segs.push(current.join(" "));
    return segs;
  };

  const segs1 = buildSegments((p) => p.value);
  const segs2 = series2Label ? buildSegments((p) => p.value2) : [];

  const yTicks = [yMin, Math.round((yMin + yMax) / 2), yMax];

  const xLabelIndices =
    points.length <= 4
      ? points.map((_, i) => i)
      : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h4>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {series1Label} (circle)
            {series2Label ? ` · ${series2Label} (diamond)` : ""}
            {targetLabel ? ` · Target: ${targetLabel}` : ""}
          </p>
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {validValues.length} logged · {unit}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`${title} trend chart`}
      >
        {/* Clinician target band if supplied */}
        {targetLow !== null &&
          targetLow !== undefined &&
          targetHigh !== null &&
          targetHigh !== undefined && (
            <rect
              x={ml}
              y={yFor(targetHigh)}
              width={plotW}
              height={Math.max(2, yFor(targetLow) - yFor(targetHigh))}
              className="fill-teal-500/10 dark:fill-teal-400/10"
            />
          )}

        {/* Horizontal gridlines */}
        {yTicks.map((tick) => {
          const y = yFor(tick);
          return (
            <g key={tick}>
              <line
                x1={ml}
                x2={w - mr}
                y1={y}
                y2={y}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text
                x={ml - 8}
                y={y + 3}
                textAnchor="end"
                className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
              >
                {tick}
              </text>
            </g>
          );
        })}

        {/* Series 1 lines (solid) */}
        {segs1.map((pts, i) => (
          <polyline
            key={`s1-${i}`}
            fill="none"
            points={pts}
            className="stroke-teal-600 dark:stroke-teal-400"
            strokeWidth={2}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Series 2 lines (dashed for accessibility without color reliance) */}
        {segs2.map((pts, i) => (
          <polyline
            key={`s2-${i}`}
            fill="none"
            points={pts}
            className="stroke-slate-500 dark:stroke-slate-400"
            strokeWidth={1.75}
            strokeDasharray="4 3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}

        {/* Markers */}
        {points.map((p, idx) => (
          <React.Fragment key={p.dateKey + idx}>
            {p.value !== null && (
              <circle
                cx={xFor(idx)}
                cy={yFor(p.value)}
                r={3.5}
                className="fill-teal-600 dark:fill-teal-400 stroke-white dark:stroke-slate-900"
                strokeWidth={1.5}
              >
                <title>{`${p.label}: ${p.value} ${unit}`}</title>
              </circle>
            )}
            {series2Label && p.value2 !== null && p.value2 !== undefined && (
              <rect
                x={xFor(idx) - 3}
                y={yFor(p.value2) - 3}
                width={6}
                height={6}
                transform={`rotate(45 ${xFor(idx)} ${yFor(p.value2)})`}
                className="fill-slate-600 dark:fill-slate-300 stroke-white dark:stroke-slate-900"
                strokeWidth={1.2}
              >
                <title>{`${p.label} (${series2Label}): ${p.value2} ${unit}`}</title>
              </rect>
            )}
          </React.Fragment>
        ))}

        {/* X Axis Labels */}
        {xLabelIndices.map((idx) => {
          const p = points[idx];
          if (!p) return null;
          return (
            <text
              key={`xl-${idx}`}
              x={xFor(idx)}
              y={h - 6}
              textAnchor={idx === 0 ? "start" : idx === points.length - 1 ? "end" : "middle"}
              className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
            >
              {p.label}
            </text>
          );
        })}
      </svg>
    </div>
  );
}

interface BarTrendChartProps {
  title: string;
  unit: string;
  points: ChartPoint[];
  goalValue?: number | null;
  goalLabel?: string;
}

export function BarTrendChart({
  title,
  unit,
  points,
  goalValue,
  goalLabel,
}: BarTrendChartProps) {
  const validValues = points
    .map((p) => p.value)
    .filter((v): v is number => v !== null && Number.isFinite(v));

  if (validValues.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
        <div className="flex items-baseline justify-between mb-3">
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h4>
          <span className="text-xs text-slate-500 dark:text-slate-400">{unit}</span>
        </div>
        <div className="h-32 flex items-center justify-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          No entries logged in this timeframe.
        </div>
      </div>
    );
  }

  const maxVal = Math.max(...validValues, goalValue ?? 0, 1);
  const w = 560;
  const h = 165;
  const ml = 38;
  const mr = 12;
  const mt = 14;
  const mb = 24;
  const plotW = w - ml - mr;
  const plotH = h - mt - mb;
  const slotW = plotW / Math.max(1, points.length);
  const barW = Math.min(20, Math.max(3, slotW * 0.62));

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {title}
          </h4>
          {goalLabel && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Dashed line: {goalLabel}
            </p>
          )}
        </div>
        <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
          {validValues.length}/{points.length} days · {unit}
        </span>
      </div>

      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full h-auto overflow-visible"
        role="img"
        aria-label={`${title} bar chart`}
      >
        {goalValue !== null && goalValue !== undefined && (
          <line
            x1={ml}
            x2={w - mr}
            y1={mt + (1 - goalValue / maxVal) * plotH}
            y2={mt + (1 - goalValue / maxVal) * plotH}
            className="stroke-slate-400 dark:stroke-slate-500"
            strokeDasharray="4 4"
            strokeWidth={1.25}
          />
        )}

        {[0, Math.round(maxVal / 2), Math.round(maxVal)].map((tick) => {
          const y = mt + (1 - tick / maxVal) * plotH;
          return (
            <text
              key={tick}
              x={ml - 6}
              y={y + 3}
              textAnchor="end"
              className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono tabular-nums"
            >
              {tick}
            </text>
          );
        })}

        {points.map((p, idx) => {
          const cx = ml + idx * slotW + slotW / 2;
          if (p.value === null) {
            // Honest gap marker: subtle baseline tick rather than zero bar
            return (
              <line
                key={p.dateKey + idx}
                x1={cx - barW / 2}
                x2={cx + barW / 2}
                y1={mt + plotH}
                y2={mt + plotH}
                className="stroke-slate-200 dark:stroke-slate-800"
                strokeWidth={1.5}
              />
            );
          }
          const barH = Math.max(3, (p.value / maxVal) * plotH);
          const y = mt + plotH - barH;
          const metGoal =
            goalValue !== null && goalValue !== undefined && p.value >= goalValue;
          return (
            <rect
              key={p.dateKey + idx}
              x={cx - barW / 2}
              y={y}
              width={barW}
              height={barH}
              rx={2}
              className={
                metGoal
                  ? "fill-teal-600 dark:fill-teal-400"
                  : "fill-slate-400 dark:fill-slate-600"
              }
            >
              <title>{`${p.label}: ${p.value} ${unit}`}</title>
            </rect>
          );
        })}

        {points.length > 0 && (
          <>
            <text
              x={ml}
              y={h - 5}
              textAnchor="start"
              className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
            >
              {points[0].label}
            </text>
            <text
              x={w - mr}
              y={h - 5}
              textAnchor="end"
              className="fill-slate-400 dark:fill-slate-500 text-[10px] font-mono"
            >
              {points[points.length - 1].label}
            </text>
          </>
        )}
      </svg>
    </div>
  );
}
