export const RULE_ID = 1001;
export const CONTEXT_MENU_ROOT_ID = "search-location-root";
export const CONTEXT_MENU_DISABLE_ID = "disable-location";
export const CONTEXT_MENU_PLACE_PREFIX = "saved-place:";

export const DEFAULT_SETTINGS = {
  id: "googleplex-en-us",
  label: "Googleplex, Mountain View, CA, USA",
  latitude: 37.422388,
  longitude: -122.0841883,
  hl: "en",
  gl: "US",
  enabled: false,
  updatedAt: 0
};

export const DEFAULT_OPTIONS = {
  recentPlacesLimit: 5,
  savedPlacesLimit: 25
};

export function createPlaceId(place) {
  const rawValue = [
    place.label,
    place.latitude,
    place.longitude,
    place.hl,
    place.gl
  ]
    .join("|")
    .trim()
    .toLowerCase();

  return (
    rawValue
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 80) || `place-${Date.now()}`
  );
}

export function normalizePlace(input) {
  const latitude = Number.parseFloat(input.latitude);
  const longitude = Number.parseFloat(input.longitude);
  const label = String(input.label || "").trim();
  const hl = String(input.hl || "").trim();
  const gl = String(input.gl || "")
    .trim()
    .toUpperCase();

  if (!label) {
    throw new Error("Location label is required.");
  }

  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new Error("Latitude must be a number between -90 and 90.");
  }

  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new Error("Longitude must be a number between -180 and 180.");
  }

  if (!hl) {
    throw new Error("Host language (hl) is required.");
  }

  if (!gl) {
    throw new Error("Geo location (gl) is required.");
  }

  const updatedAt = Number.isFinite(Number(input.updatedAt))
    ? Number(input.updatedAt)
    : Date.now();

  const normalized = {
    id: String(input.id || createPlaceId({ label, latitude, longitude, hl, gl })),
    label,
    latitude,
    longitude,
    hl,
    gl,
    enabled: Boolean(input.enabled),
    updatedAt
  };

  return normalized;
}

export function normalizeSavedPlaces(savedPlaces) {
  if (!Array.isArray(savedPlaces)) {
    return [];
  }

  const seen = new Set();
  const normalized = [];

  for (const item of savedPlaces) {
    try {
      const place = normalizePlace(item);
      if (seen.has(place.id)) {
        continue;
      }
      seen.add(place.id);
      normalized.push(place);
    } catch {
      continue;
    }
  }

  return sortPlacesByUpdatedAt(normalized);
}

export function sortPlacesByUpdatedAt(places) {
  return [...places].sort((left, right) => (right.updatedAt || 0) - (left.updatedAt || 0));
}

export function mergePlace(savedPlaces, place, maxPlaces) {
  const normalizedPlace = normalizePlace(place);
  const filteredPlaces = normalizeSavedPlaces(savedPlaces).filter(
    (item) => item.id !== normalizedPlace.id
  );

  const mergedPlaces = [normalizedPlace, ...filteredPlaces];
  return mergedPlaces.slice(0, maxPlaces);
}

export async function getState() {
  const stored = await chrome.storage.sync.get(["settings", "savedPlaces", "options"]);

  let settings = DEFAULT_SETTINGS;
  try {
    settings = normalizePlace({ ...DEFAULT_SETTINGS, ...stored.settings });
  } catch {
    settings = normalizePlace(DEFAULT_SETTINGS);
  }

  return {
    settings,
    savedPlaces: normalizeSavedPlaces(stored.savedPlaces),
    options: {
      ...DEFAULT_OPTIONS,
      ...(stored.options || {})
    }
  };
}

export async function saveState(partialState) {
  await chrome.storage.sync.set(partialState);
}

export function encodeXGeo(latitude, longitude) {
  const latitudeE7 = Math.round(latitude * 1e7);
  const longitudeE7 = Math.round(longitude * 1e7);
  const payload = [
    "role: CURRENT_LOCATION",
    "producer: DEVICE_LOCATION",
    "radius: 65000",
    "latlng <",
    `  latitude_e7: ${latitudeE7}`,
    `  longitude_e7: ${longitudeE7}`,
    ">"
  ].join("\n");

  return `a ${btoa(payload)}`;
}

export function buildAcceptLanguage(hl, gl) {
  return `${hl}-${gl},${hl};q=0.9`;
}

export function getContextMenuPlaceId(placeId) {
  return `${CONTEXT_MENU_PLACE_PREFIX}${placeId}`;
}

export function parseContextMenuPlaceId(menuId) {
  if (typeof menuId !== "string" || !menuId.startsWith(CONTEXT_MENU_PLACE_PREFIX)) {
    return null;
  }

  return menuId.slice(CONTEXT_MENU_PLACE_PREFIX.length);
}
