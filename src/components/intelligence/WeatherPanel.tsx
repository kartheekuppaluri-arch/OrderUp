import { useCallback, useEffect, useState } from 'react';
import { CloudRain, CloudSun, Droplets, MapPin, RefreshCw, Thermometer, AlertTriangle } from 'lucide-react';
import type { Project } from '@/types';
import { Card } from '@/components/shared/Card';
import { Badge } from '@/components/shared/Badge';
import { Button } from '@/components/shared/Button';
import { fetchEventWeather, type WeatherFetchResult } from '@/services/weatherService';
import { formatShortDate } from '@/utils/dateUtils';
import { useKitchenStore } from '@/store/useKitchenStore';

interface WeatherPanelProps {
  project: Project;
}

export function WeatherPanel({ project }: WeatherPanelProps) {
  const updateProject = useKitchenStore((state) => state.updateProject);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<WeatherFetchResult | null>(null);
  const [retryToken, setRetryToken] = useState(0);
  // A pinned venue is worth a forecast indoors too: people still have to get there
  const showsForecast = project.isOutdoorEvent || Boolean(project.venue);
  const place = project.venue?.name ?? project.location;

  const loadWeather = useCallback(
    async (signal: AbortSignal) => {
      if (!showsForecast) return;
      setLoading(true);
      try {
        const res = await fetchEventWeather({
          location: place,
          latitude: project.latitude,
          longitude: project.longitude,
          eventDate: project.deadline,
          signal,
        });
        if (!signal.aborted) {
          setResult(res);
          // Cache resolved coordinates on the project if newly geocoded
          if (
            res.status === 'ok' &&
            (project.latitude === undefined || project.longitude === undefined)
          ) {
            updateProject(project.id, {
              latitude: res.forecast.latitude,
              longitude: res.forecast.longitude,
            });
          }
        }
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (!signal.aborted) {
          setResult({
            status: 'api_error',
            reason: 'Unable to load weather forecast right now.',
          });
        }
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    },
    [
      project.id,
      showsForecast,
      place,
      project.latitude,
      project.longitude,
      project.deadline,
      updateProject,
    ],
  );

  useEffect(() => {
    if (!showsForecast) {
      setResult(null);
      return;
    }
    const controller = new AbortController();
    void loadWeather(controller.signal);
    return () => controller.abort();
  }, [showsForecast, loadWeather, retryToken]);

  if (!showsForecast) {
    return (
      <Card variant="surface" className="p-5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CloudSun className="h-4 w-4 text-[#66625C]" aria-hidden="true" />
            <h3 className="font-editorial text-lg text-[#292827]">Outdoor Weather Check</h3>
          </div>
          <Badge variant="neutral" mono>
            Indoor Event
          </Badge>
        </div>
        <p className="mt-2 text-xs text-[#54514C]">
          This project is marked as an indoor event. Set a venue in Event details, or enable
          &ldquo;Outdoor event&rdquo; on the project, to track Open-Meteo event-day forecasts.
        </p>
      </Card>
    );
  }

  return (
    <Card variant="editorial" className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-dashed border-[#292827]/20">
        <div className="flex items-center gap-2">
          <CloudSun className="h-4 w-4 text-[#C83E32]" aria-hidden="true" />
          <h3 className="font-editorial text-lg text-[#292827]">Open-Meteo Event Weather</h3>
        </div>

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setRetryToken((t) => t + 1)}
          disabled={loading}
          leftIcon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}
        >
          Refresh
        </Button>
      </div>

      {loading && (
        <p className="mt-4 text-xs font-mono text-[#54514C]">
          Fetching forecast for {formatShortDate(project.deadline)}...
        </p>
      )}

      {!loading && result?.status === 'empty_location' && (
        <div className="mt-4 text-xs text-[#54514C] space-y-1">
          <p className="font-semibold text-[#292827]">No location set for this outdoor project.</p>
          <p>Set the venue in the project&apos;s Event details to fetch its forecast.</p>
        </div>
      )}

      {!loading &&
        (result?.status === 'unsupported_date' ||
          result?.status === 'invalid_location' ||
          result?.status === 'no_forecast' ||
          result?.status === 'api_error') && (
          <div className="mt-4 rounded-[6px] border border-[#292827]/20 bg-[#F5EEDC] p-3.5 flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 text-xs text-[#54514C]">
              <AlertTriangle className="h-4 w-4 text-[#C48A1E] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{result.reason}</span>
            </div>
            {result.status === 'api_error' && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setRetryToken((t) => t + 1)}
              >
                Retry
              </Button>
            )}
          </div>
        )}

      {!loading && result?.status === 'ok' && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs text-[#54514C]">
              <MapPin className="h-3.5 w-3.5 text-[#C83E32]" aria-hidden="true" />
              <span className="font-medium text-[#292827]">{result.forecast.locationLabel}</span>
              <span>•</span>
              <span className="font-mono">{formatShortDate(result.forecast.date)}</span>
            </div>

            <Badge
              variant={
                result.forecast.advisory === 'favourable'
                  ? 'herb'
                  : result.forecast.advisory === 'attention'
                    ? 'mustard'
                    : 'tomato'
              }
              mono
            >
              {result.forecast.advisory === 'favourable'
                ? 'Favourable'
                : result.forecast.advisory === 'attention'
                  ? 'Needs Attention'
                  : 'Unfavourable'}
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-2.5 text-xs">
            <div className="rounded-[5px] border border-[#292827]/15 bg-[#F5EEDC] p-3">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#66625C]">
                <CloudRain className="h-3 w-3" aria-hidden="true" />
                Condition
              </span>
              <p className="mt-1 font-semibold text-[#292827]">{result.forecast.condition}</p>
            </div>
            <div className="rounded-[5px] border border-[#292827]/15 bg-[#F5EEDC] p-3">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#66625C]">
                <Thermometer className="h-3 w-3" aria-hidden="true" />
                Temp Range
              </span>
              <p className="mt-1 font-mono font-semibold text-[#292827] tabular-nums">
                {Math.round(result.forecast.tempMinC)}°–{Math.round(result.forecast.tempMaxC)}°C
              </p>
            </div>
            <div className="rounded-[5px] border border-[#292827]/15 bg-[#F5EEDC] p-3">
              <span className="inline-flex items-center gap-1 font-mono text-[10px] uppercase text-[#66625C]">
                <Droplets className="h-3 w-3" aria-hidden="true" />
                Rain Chance
              </span>
              <p className="mt-1 font-mono font-semibold text-[#292827] tabular-nums">
                {result.forecast.precipitationProbability !== null
                  ? `${result.forecast.precipitationProbability}%`
                  : 'N/A'}
              </p>
            </div>
          </div>

          <p className="text-xs text-[#54514C]">
            {project.isOutdoorEvent
              ? result.forecast.advisoryNote
              : 'The event is indoors, so this mostly matters for travel, queues and deliveries.'}
          </p>
        </div>
      )}
    </Card>
  );
}
