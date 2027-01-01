'use client';

import {
  DASHBOARD_METRIC_DESCRIPTORS,
  type MetricKey,
} from '@/app/dashboard/_constants';
import { useAnimeEnter } from '@/hooks/use-anime-enter';
import { useAnimePulse } from '@/hooks/use-anime-pulse';

interface DashboardMetricsProps {
  metricsData: Record<MetricKey, number | string>;
}

interface DashboardMetricCardProps {
  label: string;
  value: number | string;
}

function DashboardMetricCard({ label, value }: DashboardMetricCardProps) {
  const enterRef = useAnimeEnter<HTMLDivElement>();
  const valueRef = useAnimePulse<HTMLSpanElement>(value);

  return (
    <div ref={enterRef} className="silentra-stat">
      <dt className="silentra-stat-label">{label}</dt>
      <dd className="silentra-stat-value">
        <span ref={valueRef} className="inline-block">
          {value}
        </span>
      </dd>
    </div>
  );
}

export function DashboardMetrics({ metricsData }: DashboardMetricsProps) {
  return (
    <dl className="silentra-stats">
      {Object.entries(DASHBOARD_METRIC_DESCRIPTORS).map(([key, descriptor]) => (
        <DashboardMetricCard
          key={key}
          label={descriptor.label}
          value={metricsData[key as MetricKey] ?? 0}
        />
      ))}
    </dl>
  );
}
