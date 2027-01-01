import { useState, type FormEvent } from 'react';
import { ExternalLink, MapPin, Search } from 'lucide-react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import type { Project } from '@/types';
import { Button } from '@/components/shared/Button';
import { FIELD_CLASS, LABEL_CLASS } from '@/components/shared/fieldStyles';
import { WeatherPanel } from '@/components/intelligence/WeatherPanel';
import {
  mapEmbedUrl,
  mapLinkUrl,
  OSM_COPYRIGHT_URL,
  searchVenues,
  type VenueResult,
  type VenueSearchResult,
} from '@/services/venueService';
import { useKitchenStore } from '@/store/useKitchenStore';
import { paper } from '@/utils/motion';

const MESSAGES: Record<Exclude<VenueSearchResult['status'], 'ok'>, string> = {
  too_short: 'Type at least 3 characters.',
  none: 'No place found. Try the campus or building name together with the city.',
  busy: 'The map service is busy. Wait a minute, then search again.',
  error: 'The map service could not be reached. Check your connection, then search again.',
};

function Attribution() {
  return (
    <p className="text-[11px] text-[#66625C]">
      Place data ©{' '}
      <a href={OSM_COPYRIGHT_URL} target="_blank" rel="noopener noreferrer" className="underline">
        OpenStreetMap contributors
      </a>
    </p>
  );
}

export function VenueTab({ project, canEdit }: { project: Project; canEdit: boolean }) {
  const updateProject = useKitchenStore((state) => state.updateProject);
  const { venue, latitude, longitude } = project;
  const [query, setQuery] = useState(venue ? '' : project.location ?? '');
  const [searching, setSearching] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [result, setResult] = useState<VenueSearchResult | null>(null);

  const handleSearch = async (event: FormEvent) => {
    event.preventDefault();
    if (searching) return;
    setSearching(true);
    setResult(null);
    setResult(await searchVenues(query));
    setSearching(false);
  };

  const handleSelect = (place: VenueResult) => {
    const { latitude: lat, longitude: lon, ...details } = place;
    updateProject(project.id, {
      venue: details,
      latitude: lat,
      longitude: lon,
      // Keep a room or hall the club already wrote down
      ...(project.location ? {} : { location: place.name.slice(0, 100) }),
    });
    setReplacing(false);
    setResult(null);
    setQuery('');
    toast.success(`Venue set to ${place.name}.`);
  };

  const handleRemove = () => {
    updateProject(project.id, { venue: undefined, latitude: undefined, longitude: undefined });
    toast.success('Venue removed from the map.');
  };

  return (
    <div className="space-y-5">
      {venue && latitude !== undefined && longitude !== undefined && (
        <motion.section
          key={`${latitude},${longitude}`}
          aria-label="Selected venue"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={paper}
          className="space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <MapPin className="mt-1 h-4 w-4 shrink-0 text-[#C83E32]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="font-editorial text-xl leading-snug break-words text-[#292827]">{venue.name}</p>
              <p className="mt-0.5 text-sm break-words text-[#54514C]">{venue.address}</p>
              {project.location && project.location !== venue.name && (
                <p className="mt-0.5 text-sm break-words text-[#292827]">Where exactly: {project.location}</p>
              )}
            </div>
          </div>
          {/* A picture of the place, not a map to get stuck in while scrolling */}
          <iframe
            title={`Map of ${venue.name}`}
            src={mapEmbedUrl(latitude, longitude)}
            loading="lazy"
            tabIndex={-1}
            className="pointer-events-none h-48 w-full rounded-[3px] border border-[#292827] bg-[#EAE0C8] sm:h-56"
          />
          <div className="flex flex-wrap items-center gap-x-2.5">
            <a
              href={mapLinkUrl(latitude, longitude)}
              target="_blank"
              rel="noopener noreferrer"
              className="tap inline-flex items-center gap-1.5 text-xs font-semibold text-[#B03227] hover:underline max-sm:w-full"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open the full map
            </a>
            {canEdit && (
              <>
                <Button variant="ghost" size="sm" className="max-sm:-ml-3" onClick={() => setReplacing((value) => !value)} aria-expanded={replacing}>
                  Change venue
                </Button>
                <Button variant="ghost" size="sm" onClick={handleRemove}>
                  Remove
                </Button>
              </>
            )}
          </div>
          <Attribution />
        </motion.section>
      )}

      {!venue && !canEdit && (
        <p className="text-sm text-[#54514C]">
          No venue on the map yet. The event lead or an organiser sets it.
        </p>
      )}

      {canEdit && (!venue || replacing) && (
        <section aria-label="Find a venue" className="space-y-3">
          <form onSubmit={(event) => void handleSearch(event)}>
            <label htmlFor="venue-search" className={LABEL_CLASS}>
              Find the venue
            </label>
            <div className="flex gap-2 max-sm:flex-col">
              <input
                id="venue-search"
                type="search"
                enterKeyHint="search"
                value={query}
                maxLength={150}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="e.g. VIT Vellore"
                className={FIELD_CLASS}
              />
              <Button
                type="submit"
                variant="secondary"
                loading={searching}
                leftIcon={<Search className="h-4 w-4" />}
                className="shrink-0"
              >
                Search
              </Button>
            </div>
            <p className="mt-1.5 text-xs text-[#54514C]">
              Search for the campus or building. Rooms and halls are rarely on the map, so keep those
              in the project&apos;s Location. Your search is sent to OpenStreetMap.
            </p>
          </form>

          <div role="status">
            {result && result.status !== 'ok' && (
              <p className="rounded-[4px] border border-[#292827]/20 bg-[#F5EEDC] p-3 text-sm text-[#54514C]">
                {MESSAGES[result.status]}
              </p>
            )}
          </div>
          {result?.status === 'ok' && (
            <>
              <ul aria-label="Search results" className="space-y-2">
                {result.venues.map((place) => (
                  <li key={`${place.latitude},${place.longitude},${place.osmId ?? place.address}`}>
                    <button
                      type="button"
                      onClick={() => handleSelect(place)}
                      className="press w-full cursor-pointer rounded-[4px] border border-[#292827]/25 bg-[#F5EEDC] p-3 text-left hover:border-[#292827] hover:bg-[#EAE0C8]"
                    >
                      <span className="block text-sm font-semibold break-words text-[#292827]">{place.name}</span>
                      <span className="mt-0.5 block text-xs break-words text-[#54514C]">{place.address}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <Attribution />
            </>
          )}
        </section>
      )}

      {(venue || project.isOutdoorEvent) && <WeatherPanel project={project} />}
    </div>
  );
}
