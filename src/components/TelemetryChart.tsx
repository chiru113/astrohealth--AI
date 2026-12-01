import { useEffect, useRef } from 'react';
import Chart, { type ChartConfiguration, type ChartDataset } from 'chart.js/auto';

export interface TelemetrySeries {
  label: string;
  data: (number | null)[];
  borderColor: string;
  backgroundColor?: string;
  yAxisID?: string;
  dashed?: boolean;
}

interface TelemetryChartProps {
  title?: string;
  labels: string[];
  series: TelemetrySeries[];
  type?: 'line' | 'bar';
  height?: number;
  dualAxis?: boolean;
  leftUnit?: string;
  rightUnit?: string;
}

export function TelemetryChart({
  labels,
  series,
  type = 'line',
  height = 260,
  dualAxis = false,
  leftUnit = '',
  rightUnit = '',
}: TelemetryChartProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const chartRef = useRef<Chart | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const datasets: ChartDataset<'line' | 'bar'>[] = series.map((s) => ({
      label: s.label,
      data: s.data,
      borderColor: s.borderColor,
      backgroundColor: s.backgroundColor ?? `${s.borderColor}24`,
      borderWidth: 2,
      borderDash: s.dashed ? [5, 4] : undefined,
      tension: 0.32,
      pointRadius: labels.length > 25 ? 2 : 3,
      pointHoverRadius: 5,
      fill: type === 'line' && series.length === 1,
      yAxisID: s.yAxisID ?? 'y',
    }));

    const config: ChartConfiguration<'line' | 'bar'> = {
      type,
      data: {
        labels,
        datasets,
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: {
          duration: 240,
        },
        interaction: {
          mode: 'index',
          intersect: false,
        },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            align: 'end',
            labels: {
              color: '#94a3b8',
              boxWidth: 10,
              boxHeight: 10,
              padding: 14,
              font: {
                family: "'Plus Jakarta Sans', sans-serif",
                size: 11,
              },
            },
          },
          tooltip: {
            backgroundColor: '#0B111E',
            titleColor: '#F8FAFC',
            bodyColor: '#CBD5E1',
            borderColor: '#1E293B',
            borderWidth: 1,
            padding: 10,
            titleFont: { family: "'JetBrains Mono', monospace", size: 11 },
            bodyFont: { family: "'JetBrains Mono', monospace", size: 11 },
          },
        },
        scales: {
          x: {
            grid: {
              color: 'rgba(30, 41, 59, 0.55)',
            },
            ticks: {
              color: '#64748b',
              maxRotation: 0,
              autoSkip: true,
              maxTicksLimit: 8,
              font: {
                family: "'JetBrains Mono', monospace",
                size: 10,
              },
            },
          },
          y: {
            position: 'left',
            grid: {
              color: 'rgba(30, 41, 59, 0.55)',
            },
            ticks: {
              color: '#94a3b8',
              font: {
                family: "'JetBrains Mono', monospace",
                size: 10,
              },
              callback: (val) => (leftUnit ? `${val} ${leftUnit}` : String(val)),
            },
          },
          ...(dualAxis
            ? {
                y1: {
                  position: 'right',
                  grid: {
                    drawOnChartArea: false,
                  },
                  ticks: {
                    color: '#a78bfa',
                    font: {
                      family: "'JetBrains Mono', monospace",
                      size: 10,
                    },
                    callback: (val) => (rightUnit ? `${val} ${rightUnit}` : String(val)),
                  },
                },
              }
            : {}),
        },
      },
    };

    if (chartRef.current) {
      chartRef.current.destroy();
    }
    chartRef.current = new Chart(canvas, config);

    return () => {
      if (chartRef.current) {
        chartRef.current.destroy();
        chartRef.current = null;
      }
    };
  }, [labels, series, type, dualAxis, leftUnit, rightUnit]);

  return (
    <div style={{ height: `${height}px` }} className="relative w-full">
      <canvas ref={canvasRef} />
    </div>
  );
}
