import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APIProvider,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CheckCircle2,
  Crosshair,
  Layers,
  Loader2,
  LocateFixed,
  MapPin,
  Navigation,
  Ruler,
  Search,
  X,
} from 'lucide-react';
import { Branch } from '../types/hrms';
import { getCurrentGpsPosition, haversineMeters } from '../utils/helpers';

export interface SelectedGooglePlace {
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  viewport?: google.maps.LatLngBounds | null;
}

export interface DraftBranchPreview {
  lat: number;
  lng: number;
  radiusMeters: number;
}

export interface MapMarkedLocationPayload {
  lat: number;
  lng: number;
  radiusMeters: number;
  suggestedName?: string;
  suggestedAddress?: string;
  source: 'map_click' | 'pin_drag' | 'circle_edit' | 'radius_control' | 'gps' | 'search';
}

interface BranchGoogleMapProps {
  branches: Branch[];
  selectedBranchId?: string;
  onSelectBranch?: (branchId: string) => void;
  onApplyPlace?: (place: SelectedGooglePlace) => void;
  applyButtonLabel?: string;
  previewCoords?: DraftBranchPreview | null;
  onPreviewChange?: (update: MapMarkedLocationPayload) => void;
  showRadiusControls?: boolean;
  heightClassName?: string;
  title?: string;
  subtitle?: string;
}

const RADIUS_PRESETS = [50, 100, 150, 250, 500, 1000, 2000];

function formatCoverageArea(radiusMeters: number): string {
  const safeR = Math.max(20, radiusMeters || 150);
  const sqMeters = Math.PI * safeR * safeR;
  if (sqMeters >= 1_000_000) {
    return `${(sqMeters / 1_000_000).toFixed(2)} km²`;
  }
  if (sqMeters >= 10_000) {
    return `${(sqMeters / 10_000).toFixed(2)} ha`;
  }
  return `${Math.round(sqMeters).toLocaleString('en-IN')} m²`;
}

function isQuotaError(err: unknown): boolean {
  const msg =
    err instanceof Error
      ? `${err.name} ${err.message}`
      : typeof err === 'object' && err !== null
      ? JSON.stringify(err)
      : String(err || '');
  return (
    msg.includes('429') ||
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('OVER_QUERY_LIMIT') ||
    msg.includes('OverQuotaMapError') ||
    msg.includes('QuotaExceeded')
  );
}

function serializeLatLngVal(
  pt: google.maps.LatLng | google.maps.LatLngLiteral | null | undefined
): string {
  if (!pt) return '';
  const lat = typeof pt.lat === 'function' ? pt.lat() : pt.lat;
  const lng = typeof pt.lng === 'function' ? pt.lng() : pt.lng;
  return `${lat},${lng}`;
}

function serializeAutocompleteOptions(
  opts: Partial<google.maps.places.AutocompleteRequest>
): string {
  let biasKey = '';
  const b = opts.locationBias;
  if (b) {
    if (typeof b === 'string') {
      biasKey = b;
    } else if ('radius' in b && b.center) {
      biasKey = `c:${serializeLatLngVal(b.center)}:${b.radius}`;
    } else if ('getRadius' in b && typeof b.getRadius === 'function') {
      biasKey = `ci:${serializeLatLngVal(b.getCenter())}:${b.getRadius()}`;
    } else if ('east' in b) {
      biasKey = `b:${b.north},${b.south},${b.east},${b.west}`;
    } else if ('lat' in b) {
      biasKey = `p:${serializeLatLngVal(b)}`;
    }
  }
  return [
    opts.language ?? '',
    opts.region ?? '',
    opts.includedRegionCodes?.join(',') ?? '',
    biasKey,
  ].join('|');
}

function usePlaceAutocomplete(
  inputString: string,
  requestOptions: Partial<google.maps.places.AutocompleteRequest>
) {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef =
    useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const requestOptionsRef = useRef(requestOptions);

  useEffect(() => {
    requestOptionsRef.current = requestOptions;
  });

  const [suggestions, setSuggestions] = useState<
    google.maps.places.AutocompleteSuggestion[]
  >([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);

  const trimmed = inputString.trim();
  const optionsKey = serializeAutocompleteOptions(requestOptions);

  useEffect(() => {
    if (!placesLib) return;

    if (trimmed.length < 2) {
      lastFetchedKeyRef.current = null;
      setSuggestions((prev) => (prev.length > 0 ? [] : prev));
      setError(null);
      setIsLoading(false);
      return;
    }

    const requestKey = `${trimmed}::${optionsKey}::${retryCount}`;
    if (lastFetchedKeyRef.current === requestKey) return;

    let cancelled = false;
    let completed = false;

    const timerId = window.setTimeout(() => {
      if (cancelled) return;
      lastFetchedKeyRef.current = requestKey;

      const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
      if (!sessionTokenRef.current) {
        sessionTokenRef.current = new AutocompleteSessionToken();
      }

      const request: google.maps.places.AutocompleteRequest = {
        ...requestOptionsRef.current,
        input: trimmed,
        sessionToken: sessionTokenRef.current,
      };

      setIsLoading(true);
      setError(null);

      AutocompleteSuggestion.fetchAutocompleteSuggestions(request)
        .then((res) => {
          if (cancelled) return;
          completed = true;
          setSuggestions(res.suggestions || []);
          setIsLoading(false);
        })
        .catch((err: unknown) => {
          if (cancelled) return;
          completed = true;
          setSuggestions([]);
          setIsLoading(false);
          if (isQuotaError(err)) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          }
          setError(
            err instanceof Error
              ? err.message
              : 'Unable to fetch place suggestions.'
          );
        });
    }, 320);

    return () => {
      cancelled = true;
      window.clearTimeout(timerId);
      if (!completed) {
        if (lastFetchedKeyRef.current === requestKey) {
          lastFetchedKeyRef.current = null;
        }
        setIsLoading(false);
      }
    };
  }, [placesLib, trimmed, optionsKey, retryCount]);

  const retry = useCallback(() => {
    lastFetchedKeyRef.current = null;
    setError(null);
    setRetryCount((c) => c + 1);
  }, []);

  const resetSession = useCallback(() => {
    sessionTokenRef.current = null;
    lastFetchedKeyRef.current = null;
    setSuggestions([]);
    setError(null);
    setIsLoading(false);
  }, []);

  return { suggestions, isLoading, error, retry, resetSession };
}

interface BranchGeofenceOverlaysProps {
  branches: Branch[];
  selectedBranchId?: string;
  previewCoords?: DraftBranchPreview | null;
  interactivePreview?: boolean;
  onCircleChange?: (next: { lat: number; lng: number; radiusMeters: number }) => void;
}

const BranchGeofenceOverlays: React.FC<BranchGeofenceOverlaysProps> = ({
  branches,
  selectedBranchId,
  previewCoords,
  interactivePreview,
  onCircleChange,
}) => {
  const map = useMap();
  const circlesRef = useRef<google.maps.Circle[]>([]);
  const previewCircleRef = useRef<google.maps.Circle | null>(null);
  const suppressSyncRef = useRef(false);
  const onCircleChangeRef = useRef(onCircleChange);

  useEffect(() => {
    onCircleChangeRef.current = onCircleChange;
  });

  const serializedBranches = useMemo(
    () =>
      branches
        .map((b) => `${b.id}:${b.lat}:${b.lng}:${b.radiusMeters}`)
        .join('|'),
    [branches]
  );

  useEffect(() => {
    if (!map) return;

    circlesRef.current.forEach((c) => c.setMap(null));
    circlesRef.current = branches.map((b) => {
      const isSelected = b.id === selectedBranchId;
      return new google.maps.Circle({
        map,
        center: { lat: b.lat, lng: b.lng },
        radius: b.radiusMeters || 150,
        strokeColor: isSelected ? '#1d4ed8' : '#0284c7',
        strokeOpacity: isSelected ? 0.9 : 0.45,
        strokeWeight: isSelected ? 2.5 : 1.5,
        fillColor: isSelected ? '#3b82f6' : '#38bdf8',
        fillOpacity: isSelected ? 0.2 : 0.08,
        clickable: false,
      });
    });

    return () => {
      circlesRef.current.forEach((c) => c.setMap(null));
      circlesRef.current = [];
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, serializedBranches, selectedBranchId]);

  const previewLat = previewCoords?.lat;
  const previewLng = previewCoords?.lng;
  const previewRadius = previewCoords?.radiusMeters;
  const hasPreview =
    typeof previewLat === 'number' &&
    Number.isFinite(previewLat) &&
    typeof previewLng === 'number' &&
    Number.isFinite(previewLng);

  useEffect(() => {
    if (!map || !hasPreview || previewLat === undefined || previewLng === undefined) {
      if (previewCircleRef.current) {
        previewCircleRef.current.setMap(null);
        previewCircleRef.current = null;
      }
      return;
    }

    const safeRadius = Math.min(50000, Math.max(20, previewRadius || 150));

    if (!previewCircleRef.current) {
      const circle = new google.maps.Circle({
        map,
        center: { lat: previewLat, lng: previewLng },
        radius: safeRadius,
        strokeColor: '#059669',
        strokeOpacity: 0.95,
        strokeWeight: 2.5,
        fillColor: '#10b981',
        fillOpacity: 0.18,
        editable: Boolean(interactivePreview),
        draggable: Boolean(interactivePreview),
        clickable: Boolean(interactivePreview),
      });

      const emitFromCircle = () => {
        if (suppressSyncRef.current || !onCircleChangeRef.current) return;
        const c = circle.getCenter();
        if (!c) return;
        const nextRadius = Math.min(
          50000,
          Math.max(20, Math.round(circle.getRadius()))
        );
        onCircleChangeRef.current({
          lat: Number(c.lat().toFixed(6)),
          lng: Number(c.lng().toFixed(6)),
          radiusMeters: nextRadius,
        });
      };

      circle.addListener('radius_changed', emitFromCircle);
      circle.addListener('dragend', emitFromCircle);
      previewCircleRef.current = circle;
      return;
    }

    const circle = previewCircleRef.current;
    suppressSyncRef.current = true;
    try {
      const curCenter = circle.getCenter();
      if (
        !curCenter ||
        Math.abs(curCenter.lat() - previewLat) > 0.000005 ||
        Math.abs(curCenter.lng() - previewLng) > 0.000005
      ) {
        circle.setCenter({ lat: previewLat, lng: previewLng });
      }
      if (Math.abs(circle.getRadius() - safeRadius) > 0.5) {
        circle.setRadius(safeRadius);
      }
      circle.setEditable(Boolean(interactivePreview));
      circle.setDraggable(Boolean(interactivePreview));
    } finally {
      suppressSyncRef.current = false;
    }
  }, [map, hasPreview, previewLat, previewLng, previewRadius, interactivePreview]);

  useEffect(() => {
    return () => {
      if (previewCircleRef.current) {
        google.maps.event.clearInstanceListeners(previewCircleRef.current);
        previewCircleRef.current.setMap(null);
        previewCircleRef.current = null;
      }
    };
  }, []);

  return null;
};

interface MapCameraSyncProps {
  focusLat: number;
  focusLng: number;
  focusTrigger: number;
  viewport: google.maps.LatLngBounds | null;
  fitAllTrigger: number;
  branches: Branch[];
}

const MapCameraSync: React.FC<MapCameraSyncProps> = ({
  focusLat,
  focusLng,
  focusTrigger,
  viewport,
  fitAllTrigger,
  branches,
}) => {
  const map = useMap();

  useEffect(() => {
    if (!map || focusTrigger === 0) return;
    if (viewport) {
      map.fitBounds(viewport);
    } else if (Number.isFinite(focusLat) && Number.isFinite(focusLng)) {
      map.panTo({ lat: focusLat, lng: focusLng });
      map.setZoom(16);
    }
  }, [map, focusLat, focusLng, focusTrigger, viewport]);

  useEffect(() => {
    if (!map || fitAllTrigger === 0 || branches.length === 0) return;
    if (branches.length === 1) {
      map.panTo({ lat: branches[0].lat, lng: branches[0].lng });
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    branches.forEach((b) => bounds.extend({ lat: b.lat, lng: b.lng }));
    map.fitBounds(bounds, 56);
  }, [map, fitAllTrigger, branches]);

  return null;
};

interface BranchMapCanvasProps {
  branches: Branch[];
  selectedBranchId?: string;
  onSelectBranch?: (branchId: string) => void;
  onApplyPlace?: (place: SelectedGooglePlace) => void;
  applyButtonLabel: string;
  previewCoords?: DraftBranchPreview | null;
  onPreviewChange?: (update: MapMarkedLocationPayload) => void;
  showRadiusControls: boolean;
  heightClassName: string;
}

const BranchMapCanvas: React.FC<BranchMapCanvasProps> = ({
  branches,
  selectedBranchId,
  onSelectBranch,
  onApplyPlace,
  applyButtonLabel,
  previewCoords,
  onPreviewChange,
  showRadiusControls,
  heightClassName,
}) => {
  const placesLib = useMapsLibrary('places');
  const geocodingLib = useMapsLibrary('geocoding');

  const [queryText, setQueryText] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [searchingText, setSearchingText] = useState(false);
  const [resolvingPinAddress, setResolvingPinAddress] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [mapType, setMapType] = useState<'roadmap' | 'hybrid'>('roadmap');
  const [markMode, setMarkMode] = useState<boolean>(Boolean(onPreviewChange));

  const [pickedPlace, setPickedPlace] = useState<SelectedGooglePlace | null>(
    null
  );
  const [pickedInfoOpen, setPickedInfoOpen] = useState(false);
  const [activeBranchInfoId, setActiveBranchInfoId] = useState<string | null>(
    null
  );

  const [focusLat, setFocusLat] = useState<number>(
    previewCoords?.lat ?? branches[0]?.lat ?? 19.076
  );
  const [focusLng, setFocusLng] = useState<number>(
    previewCoords?.lng ?? branches[0]?.lng ?? 72.8777
  );
  const [focusTrigger, setFocusTrigger] = useState(0);
  const [focusViewport, setFocusViewport] =
    useState<google.maps.LatLngBounds | null>(null);
  const [fitAllTrigger, setFitAllTrigger] = useState(0);

  const [pickedMarkerRef, pickedMarker] = useAdvancedMarkerRef();
  const onPreviewChangeRef = useRef(onPreviewChange);
  const onApplyPlaceRef = useRef(onApplyPlace);

  useEffect(() => {
    onPreviewChangeRef.current = onPreviewChange;
    onApplyPlaceRef.current = onApplyPlace;
  });

  const selectedBranch =
    branches.find((b) => b.id === selectedBranchId) || branches[0] || null;

  useEffect(() => {
    if (!selectedBranch || onPreviewChange) return;
    setFocusLat(selectedBranch.lat);
    setFocusLng(selectedBranch.lng);
    setFocusViewport(null);
    setFocusTrigger((n) => n + 1);
  }, [selectedBranch?.id, selectedBranch?.lat, selectedBranch?.lng, onPreviewChange]);

  const { suggestions, isLoading, error, retry, resetSession } =
    usePlaceAutocomplete(queryText, {
      region: 'in',
    });

  const activeRadius = Math.min(
    50000,
    Math.max(20, previewCoords?.radiusMeters || 150)
  );

  const resolveCoordinatesDetails = useCallback(
    async (
      lat: number,
      lng: number,
      source: MapMarkedLocationPayload['source'],
      clickedPlaceId?: string | null
    ) => {
      const roundedLat = Number(lat.toFixed(6));
      const roundedLng = Number(lng.toFixed(6));

      onPreviewChangeRef.current?.({
        lat: roundedLat,
        lng: roundedLng,
        radiusMeters: activeRadius,
        source,
      });

      setResolvingPinAddress(true);
      try {
        if (clickedPlaceId && placesLib) {
          const place = new placesLib.Place({ id: clickedPlaceId });
          await place.fetchFields({
            fields: ['id', 'displayName', 'formattedAddress', 'location'],
          });
          const resolvedName = place.displayName || 'Marked Google Place';
          const resolvedAddr = place.formattedAddress || resolvedName;
          const nextPlace: SelectedGooglePlace = {
            placeId: place.id || clickedPlaceId,
            name: resolvedName,
            address: resolvedAddr,
            lat: roundedLat,
            lng: roundedLng,
          };
          setPickedPlace(nextPlace);
          setPickedInfoOpen(false);
          onPreviewChangeRef.current?.({
            lat: roundedLat,
            lng: roundedLng,
            radiusMeters: activeRadius,
            suggestedName: resolvedName,
            suggestedAddress: resolvedAddr,
            source,
          });
          return;
        }

        if (geocodingLib) {
          const geocoder = new geocodingLib.Geocoder();
          const { results } = await geocoder.geocode({
            location: { lat: roundedLat, lng: roundedLng },
            fulfillOnZeroResults: true,
          });
          const first = results?.[0];
          if (first?.formatted_address) {
            const shortTitle =
              first.address_components?.[0]?.long_name ||
              first.formatted_address.split(',')[0] ||
              'Marked Branch Location';
            const nextPlace: SelectedGooglePlace = {
              placeId: first.place_id || '',
              name: shortTitle,
              address: first.formatted_address,
              lat: roundedLat,
              lng: roundedLng,
            };
            setPickedPlace(nextPlace);
            setPickedInfoOpen(false);
            onPreviewChangeRef.current?.({
              lat: roundedLat,
              lng: roundedLng,
              radiusMeters: activeRadius,
              suggestedName: shortTitle,
              suggestedAddress: first.formatted_address,
              source,
            });
            return;
          }
        }

        setPickedPlace({
          placeId: '',
          name: 'Marked Map Coordinates',
          address: `GPS ${roundedLat}, ${roundedLng}`,
          lat: roundedLat,
          lng: roundedLng,
        });
      } catch (err: unknown) {
        if (isQuotaError(err)) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        setPickedPlace({
          placeId: '',
          name: 'Marked Map Coordinates',
          address: `GPS ${roundedLat}, ${roundedLng}`,
          lat: roundedLat,
          lng: roundedLng,
        });
      } finally {
        setResolvingPinAddress(false);
      }
    },
    [activeRadius, placesLib, geocodingLib]
  );

  const handleMapClick = (e: MapMouseEvent) => {
    setDropdownOpen(false);
    setActiveBranchInfoId(null);
    if (!markMode || !onPreviewChangeRef.current) return;
    const latLng = e.detail.latLng;
    if (!latLng) return;
    void resolveCoordinatesDetails(
      latLng.lat,
      latLng.lng,
      'map_click',
      e.detail.placeId
    );
  };

  const handleSelectPrediction = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!suggestion.placePrediction) return;
    setSearchError(null);
    setDropdownOpen(false);
    try {
      const place = suggestion.placePrediction.toPlace();
      await place.fetchFields({
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'viewport',
        ],
      });
      if (!place.location) {
        setSearchError('Selected Google Maps place has no GPS coordinates.');
        return;
      }
      const nextPlace: SelectedGooglePlace = {
        placeId: place.id || '',
        name:
          place.displayName ||
          suggestion.placePrediction.mainText?.text ||
          'Google Maps Location',
        address:
          place.formattedAddress ||
          suggestion.placePrediction.text?.text ||
          '',
        lat: Number(place.location.lat().toFixed(6)),
        lng: Number(place.location.lng().toFixed(6)),
        viewport: place.viewport ?? null,
      };
      setPickedPlace(nextPlace);
      setPickedInfoOpen(true);
      setActiveBranchInfoId(null);
      setQueryText(
        nextPlace.address ? `${nextPlace.name}, ${nextPlace.address}` : nextPlace.name
      );
      setFocusLat(nextPlace.lat);
      setFocusLng(nextPlace.lng);
      setFocusViewport(nextPlace.viewport ?? null);
      setFocusTrigger((n) => n + 1);
      resetSession();

      // Immediately preview & mark the radius on the found map location
      onPreviewChangeRef.current?.({
        lat: nextPlace.lat,
        lng: nextPlace.lng,
        radiusMeters: activeRadius,
        suggestedName: nextPlace.name,
        suggestedAddress: nextPlace.address || nextPlace.name,
        source: 'search',
      });
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Could not load place details from Google Maps.'
      );
    }
  };

  const handleExplicitTextSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = queryText.trim();
    if (!placesLib || !trimmed) return;
    setSearchingText(true);
    setSearchError(null);
    setDropdownOpen(false);
    try {
      const { Place } = placesLib;
      const { places } = await Place.searchByText({
        textQuery: trimmed,
        fields: [
          'id',
          'displayName',
          'formattedAddress',
          'location',
          'viewport',
        ],
        maxResultCount: 1,
      });
      const first = places?.[0];
      if (!first || !first.location) {
        setSearchError(
          'No matching Google Maps location found. Try a landmark, area, or full address.'
        );
        return;
      }
      const nextPlace: SelectedGooglePlace = {
        placeId: first.id || '',
        name: first.displayName || trimmed,
        address: first.formattedAddress || trimmed,
        lat: Number(first.location.lat().toFixed(6)),
        lng: Number(first.location.lng().toFixed(6)),
        viewport: first.viewport ?? null,
      };
      setPickedPlace(nextPlace);
      setPickedInfoOpen(true);
      setActiveBranchInfoId(null);
      setFocusLat(nextPlace.lat);
      setFocusLng(nextPlace.lng);
      setFocusViewport(nextPlace.viewport ?? null);
      setFocusTrigger((n) => n + 1);
      resetSession();

      onPreviewChangeRef.current?.({
        lat: nextPlace.lat,
        lng: nextPlace.lng,
        radiusMeters: activeRadius,
        suggestedName: nextPlace.name,
        suggestedAddress: nextPlace.address || nextPlace.name,
        source: 'search',
      });
    } catch (err: unknown) {
      if (isQuotaError(err)) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      setSearchError(
        err instanceof Error
          ? err.message
          : 'Google Maps search failed. Please verify query or try again.'
      );
    } finally {
      setSearchingText(false);
    }
  };

  const handleMarkMyGps = async () => {
    setLocatingGps(true);
    try {
      const pos = await getCurrentGpsPosition();
      setFocusLat(pos.lat);
      setFocusLng(pos.lng);
      setFocusViewport(null);
      setFocusTrigger((n) => n + 1);
      await resolveCoordinatesDetails(pos.lat, pos.lng, 'gps');
    } finally {
      setLocatingGps(false);
    }
  };

  const updateRadiusFromControls = (nextRadius: number) => {
    const clamped = Math.min(50000, Math.max(20, Math.round(nextRadius)));
    const targetLat =
      previewCoords?.lat ?? pickedPlace?.lat ?? selectedBranch?.lat ?? 19.076;
    const targetLng =
      previewCoords?.lng ?? pickedPlace?.lng ?? selectedBranch?.lng ?? 72.8777;
    onPreviewChangeRef.current?.({
      lat: targetLat,
      lng: targetLng,
      radiusMeters: clamped,
      source: 'radius_control',
    });
  };

  const defaultCenter = useMemo(
    () => ({
      lat: previewCoords?.lat ?? selectedBranch?.lat ?? 19.076,
      lng: previewCoords?.lng ?? selectedBranch?.lng ?? 72.8777,
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const infoBranch = activeBranchInfoId
    ? branches.find((b) => b.id === activeBranchInfoId) || null
    : null;

  return (
    <div className="space-y-3">
      {/* Places API (New) Search Bar & Map Controls */}
      <div className="flex flex-col lg:flex-row gap-2.5 items-stretch lg:items-center">
        <form onSubmit={handleExplicitTextSearch} className="relative flex-1">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none" />
            <input
              type="text"
              value={queryText}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                setQueryText(e.target.value);
                setDropdownOpen(true);
                setSearchError(null);
              }}
              placeholder="Find branch location on Google Maps (area, street, tower, city)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 pl-9 pr-24 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {queryText && (
              <button
                type="button"
                aria-label="Clear Google Maps search"
                onClick={() => {
                  setQueryText('');
                  setPickedPlace(null);
                  setPickedInfoOpen(false);
                  setSearchError(null);
                  resetSession();
                }}
                className="absolute right-16 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="submit"
              disabled={searchingText || !queryText.trim()}
              className="absolute right-1.5 rounded-md bg-blue-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {searchingText ? 'Finding...' : 'Find'}
            </button>
          </div>

          {/* Autocomplete Suggestions Dropdown */}
          {dropdownOpen &&
            (isLoading || error || suggestions.length > 0) && (
              <div className="absolute left-0 right-0 mt-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-30 max-h-64 overflow-y-auto">
                {isLoading && (
                  <div className="px-3.5 py-2.5 flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                    Searching Google Maps places...
                  </div>
                )}
                {error && (
                  <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-red-600 dark:text-red-400">
                    <span className="truncate">{error}</span>
                    <button
                      type="button"
                      onClick={retry}
                      className="font-semibold underline shrink-0"
                    >
                      Retry
                    </button>
                  </div>
                )}
                {!isLoading &&
                  !error &&
                  suggestions.map((sug, idx) => {
                    const pred = sug.placePrediction;
                    if (!pred) return null;
                    const primary = pred.mainText?.text || pred.text?.text || '';
                    const secondary = pred.secondaryText?.text || '';
                    return (
                      <button
                        key={pred.placeId || `${primary}-${idx}`}
                        type="button"
                        onClick={() => {
                          void handleSelectPrediction(sug);
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-blue-50 dark:hover:bg-slate-800 border-b last:border-b-0 border-slate-100 dark:border-slate-800 flex items-start gap-2.5"
                      >
                        <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 mt-0.5 shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {primary}
                          </div>
                          {secondary && (
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {secondary}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
              </div>
            )}
        </form>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onPreviewChange && (
            <>
              <button
                type="button"
                onClick={() => setMarkMode((m) => !m)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                  markMode
                    ? 'border-emerald-600 bg-emerald-600 text-white'
                    : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                {markMode ? 'Tap Map to Mark Pin: ON' : 'Tap Map to Mark Pin'}
              </button>
              <button
                type="button"
                disabled={locatingGps}
                onClick={() => void handleMarkMyGps()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap disabled:opacity-50"
              >
                {locatingGps ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                ) : (
                  <LocateFixed className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                )}
                Use My GPS
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() =>
              setMapType((m) => (m === 'roadmap' ? 'hybrid' : 'roadmap'))
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
          >
            <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            {mapType === 'roadmap' ? 'Satellite' : 'Street'}
          </button>
          {branches.length > 0 && (
            <button
              type="button"
              onClick={() => setFitAllTrigger((n) => n + 1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 whitespace-nowrap"
            >
              <Crosshair className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              Fit Branches
            </button>
          )}
        </div>
      </div>

      {/* Live Radius Creation Control Strip */}
      {showRadiusControls && previewCoords && onPreviewChange && (
        <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/70 bg-emerald-50/50 dark:bg-emerald-950/30 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
              <Ruler className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>
                Geofence Radius Builder · {activeRadius}m (Diameter {activeRadius * 2}m · Area {formatCoverageArea(activeRadius)})
              </span>
            </div>
            <div className="text-[11px] font-mono tabular-nums text-emerald-800 dark:text-emerald-300">
              {resolvingPinAddress
                ? 'Resolving address...'
                : `Marked GPS: ${previewCoords.lat}, ${previewCoords.lng}`}
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {RADIUS_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => updateRadiusFromControls(preset)}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors tabular-nums ${
                    activeRadius === preset
                      ? 'bg-emerald-600 text-white'
                      : 'bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-emerald-50 dark:hover:bg-slate-800'
                  }`}
                >
                  {preset >= 1000 ? `${preset / 1000} km` : `${preset}m`}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 flex-1">
              <input
                type="range"
                min={20}
                max={2000}
                step={10}
                value={Math.min(2000, activeRadius)}
                onChange={(e) => updateRadiusFromControls(Number(e.target.value))}
                aria-label="Geofence radius slider in meters"
                className="flex-1 accent-emerald-600 cursor-pointer"
              />
              <div className="flex items-center gap-1 shrink-0">
                <input
                  type="number"
                  min={20}
                  max={50000}
                  value={activeRadius}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 20) {
                      updateRadiusFromControls(v);
                    }
                  }}
                  aria-label="Exact geofence radius in meters"
                  className="w-20 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
                />
                <span className="text-[11px] font-medium text-slate-600 dark:text-slate-400">
                  m
                </span>
              </div>
            </div>
          </div>

          <p className="text-[11px] text-emerald-800/80 dark:text-emerald-300/80">
            Click anywhere on the map to move the pin, drag the green marker or circle, or drag the white circle handles directly on the map to resize the radius.
          </p>
        </div>
      )}

      {searchError && (
        <div className="rounded-lg border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          {searchError}
        </div>
      )}

      {/* Selected Google Maps Search / Marked Location Summary Bar */}
      {pickedPlace && (
        <div className="rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/40 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex items-center gap-1.5 text-xs font-bold text-blue-900 dark:text-blue-200">
              <Navigation className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">
                Map Location: {pickedPlace.name}
              </span>
            </div>
            <p className="text-[11px] text-blue-800 dark:text-blue-300 truncate">
              {pickedPlace.address}
            </p>
            <div className="text-[11px] font-mono tabular-nums text-blue-800 dark:text-blue-300">
              GPS: {pickedPlace.lat}, {pickedPlace.lng}
              {selectedBranch
                ? ` · ${haversineMeters(
                    selectedBranch.lat,
                    selectedBranch.lng,
                    pickedPlace.lat,
                    pickedPlace.lng
                  )}m from ${selectedBranch.code}`
                : ''}
            </div>
          </div>
          {onApplyPlace && (
            <button
              type="button"
              onClick={() => onApplyPlace(pickedPlace)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 whitespace-nowrap shrink-0"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {applyButtonLabel}
            </button>
          )}
        </div>
      )}

      {/* Live Map Viewport (Explicit CSS height required per CF2) */}
      <div
        className={`relative w-full ${heightClassName} rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-950`}
      >
        <GoogleMap
          mapId="DEMO_MAP_ID"
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
          defaultCenter={defaultCenter}
          defaultZoom={branches.length > 0 ? 15 : 5}
          mapTypeId={mapType}
          gestureHandling="greedy"
          streetViewControl={false}
          fullscreenControl={true}
          clickableIcons={true}
          onClick={handleMapClick}
        >
          <BranchGeofenceOverlays
            branches={branches}
            selectedBranchId={selectedBranch?.id}
            previewCoords={previewCoords}
            interactivePreview={Boolean(onPreviewChange)}
            onCircleChange={(next) => {
              onPreviewChangeRef.current?.({
                lat: next.lat,
                lng: next.lng,
                radiusMeters: next.radiusMeters,
                source: 'circle_edit',
              });
            }}
          />

          <MapCameraSync
            focusLat={focusLat}
            focusLng={focusLng}
            focusTrigger={focusTrigger}
            viewport={focusViewport}
            fitAllTrigger={fitAllTrigger}
            branches={branches}
          />

          {/* Configured Branches Advanced Markers */}
          {branches.map((b) => {
            const isSelected = b.id === selectedBranch?.id;
            return (
              <AdvancedMarker
                key={b.id}
                position={{ lat: b.lat, lng: b.lng }}
                title={`${b.name} (${b.code})`}
                onClick={() => {
                  setActiveBranchInfoId(b.id);
                  setPickedInfoOpen(false);
                  onSelectBranch?.(b.id);
                }}
              >
                <Pin
                  background={isSelected ? '#1d4ed8' : '#0f172a'}
                  borderColor={isSelected ? '#93c5fd' : '#475569'}
                  glyphColor="#ffffff"
                  scale={isSelected ? 1.2 : 1.0}
                />
              </AdvancedMarker>
            );
          })}

          {infoBranch && (
            <InfoWindow
              position={{ lat: infoBranch.lat, lng: infoBranch.lng }}
              pixelOffset={[0, -34]}
              maxWidth={260}
              onCloseClick={() => setActiveBranchInfoId(null)}
            >
              <div className="p-1 text-slate-900 space-y-1">
                <div className="text-xs font-bold">
                  {infoBranch.name} ({infoBranch.code})
                </div>
                <div className="text-[11px] text-slate-600">
                  {infoBranch.address}
                </div>
                <div className="text-[11px] font-mono text-blue-700">
                  GPS: {infoBranch.lat}, {infoBranch.lng} · Geofence:{' '}
                  {infoBranch.radiusMeters}m
                </div>
              </div>
            </InfoWindow>
          )}

          {/* Draggable New Branch Draft Marker */}
          {previewCoords &&
            Number.isFinite(previewCoords.lat) &&
            Number.isFinite(previewCoords.lng) && (
              <AdvancedMarker
                position={{ lat: previewCoords.lat, lng: previewCoords.lng }}
                title="Draft Branch Geofence Center (Drag to Reposition)"
                draggable={Boolean(onPreviewChange)}
                onDragEnd={(e) => {
                  const pos = e.latLng;
                  if (!pos || !onPreviewChangeRef.current) return;
                  void resolveCoordinatesDetails(pos.lat(), pos.lng(), 'pin_drag');
                }}
              >
                <Pin
                  background="#059669"
                  borderColor="#6ee7b7"
                  glyphColor="#ffffff"
                  scale={1.2}
                />
              </AdvancedMarker>
            )}

          {/* Search-Selected Google Maps Place Marker */}
          {pickedPlace && pickedPlace.placeId && (
            <>
              <AdvancedMarker
                ref={pickedMarkerRef}
                position={{ lat: pickedPlace.lat, lng: pickedPlace.lng }}
                title={pickedPlace.name}
                onClick={() => {
                  setPickedInfoOpen(true);
                  setActiveBranchInfoId(null);
                }}
              >
                <Pin
                  background="#dc2626"
                  borderColor="#fecaca"
                  glyphColor="#ffffff"
                  scale={1.1}
                />
              </AdvancedMarker>
              {pickedInfoOpen && pickedMarker && (
                <InfoWindow
                  anchor={pickedMarker}
                  maxWidth={260}
                  onCloseClick={() => setPickedInfoOpen(false)}
                >
                  <div className="p-1 text-slate-900 space-y-1.5">
                    <div className="text-xs font-bold">{pickedPlace.name}</div>
                    <div className="text-[11px] text-slate-600">
                      {pickedPlace.address}
                    </div>
                    <div className="text-[11px] font-mono text-slate-700">
                      {pickedPlace.lat}, {pickedPlace.lng}
                    </div>
                    {onApplyPlace && (
                      <button
                        type="button"
                        onClick={() => onApplyPlace(pickedPlace)}
                        className="w-full rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700"
                      >
                        {applyButtonLabel}
                      </button>
                    )}
                  </div>
                </InfoWindow>
              )}
            </>
          )}
        </GoogleMap>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-500 dark:text-slate-400">
        {previewCoords && (
          <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-400">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-600 inline-block" />
            Marked Branch Pin &amp; Editable Radius ({activeRadius}m)
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-blue-700 inline-block" />
          Selected Branch &amp; Geofence
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-slate-900 dark:bg-slate-400 inline-block" />
          Other Active Branches
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-red-600 inline-block" />
          Google Maps Search Pin
        </span>
      </div>
    </div>
  );
};

export const BranchGoogleMap: React.FC<BranchGoogleMapProps> = ({
  branches,
  selectedBranchId,
  onSelectBranch,
  onApplyPlace,
  applyButtonLabel = 'Use This Location',
  previewCoords,
  onPreviewChange,
  showRadiusControls = Boolean(onPreviewChange),
  heightClassName = 'h-[380px]',
  title = 'Live Branches Area Map & Google Maps Location Finder',
  subtitle = 'Explore all geofenced branch zones, click the map to drop a pin, or search any place on Google Maps to create a radius.',
}) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              {title}
            </h3>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
            {subtitle}
          </p>
        </div>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
          {branches.length} Active Geofenced Site{branches.length === 1 ? '' : 's'}
        </span>
      </div>

      {!apiKey ? (
        <div className="rounded-xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 p-5 text-xs text-amber-800 dark:text-amber-200">
          Google Maps API key is not configured in environment variables (`VITE_GOOGLE_MAPS_API_KEY`). Enable Google Maps Platform to render the live branch map and place search.
        </div>
      ) : (
        <APIProvider
          apiKey={apiKey}
          libraries={['places', 'marker', 'geocoding']}
          language="en"
          region="IN"
        >
          <BranchMapCanvas
            branches={branches}
            selectedBranchId={selectedBranchId}
            onSelectBranch={onSelectBranch}
            onApplyPlace={onApplyPlace}
            applyButtonLabel={applyButtonLabel}
            previewCoords={previewCoords}
            onPreviewChange={onPreviewChange}
            showRadiusControls={showRadiusControls}
            heightClassName={heightClassName}
          />
        </APIProvider>
      )}
    </div>
  );
};
