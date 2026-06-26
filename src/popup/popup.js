import {
  DEFAULT_OPTIONS,
  getState,
  mergePlace,
  normalizePlace,
  saveState
} from "../common.js";

const elements = {
  searchQuery: document.querySelector("#search-query"),
  searchButton: document.querySelector("#search-button"),
  searchResults: document.querySelector("#search-results"),
  label: document.querySelector("#label"),
  latitude: document.querySelector("#latitude"),
  longitude: document.querySelector("#longitude"),
  hl: document.querySelector("#hl"),
  gl: document.querySelector("#gl"),
  enabled: document.querySelector("#enabled"),
  saveButton: document.querySelector("#save-button"),
  disableButton: document.querySelector("#disable-button"),
  status: document.querySelector("#status"),
  savedLocations: document.querySelector("#saved-locations"),
  openOptions: document.querySelector("#open-options")
};

let currentState = null;
let currentPlaceId = null;

function setStatus(message, isError = false) {
  elements.status.textContent = message;
  elements.status.classList.toggle("error", isError);
}

function fillForm(place) {
  currentPlaceId = place.id;
  elements.label.value = place.label;
  elements.latitude.value = String(place.latitude);
  elements.longitude.value = String(place.longitude);
  elements.hl.value = place.hl;
  elements.gl.value = place.gl;
  elements.enabled.checked = Boolean(place.enabled);
}

function renderSavedPlaces() {
  elements.savedLocations.replaceChildren();

  if (!currentState.savedPlaces.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No saved locations yet.";
    elements.savedLocations.append(empty);
    return;
  }

  for (const place of currentState.savedPlaces) {
    const wrapper = document.createElement("div");
    wrapper.className = "saved-item";

    const copy = document.createElement("div");
    copy.className = "saved-copy";

    const title = document.createElement("div");
    title.className = "saved-title";
    title.textContent = place.label;

    const meta = document.createElement("div");
    meta.className = "saved-meta";
    meta.textContent = `${place.latitude}, ${place.longitude} | ${place.hl}/${place.gl}`;

    copy.append(title, meta);

    const actions = document.createElement("div");
    actions.className = "saved-actions";

    const useButton = document.createElement("button");
    useButton.type = "button";
    useButton.className = "small";
    useButton.textContent = "Use";
    useButton.addEventListener("click", async () => {
      const nextSettings = {
        ...place,
        enabled: true,
        updatedAt: Date.now()
      };

      const maxPlaces =
        Number(currentState.options.savedPlacesLimit) || DEFAULT_OPTIONS.savedPlacesLimit;
      const savedPlaces = mergePlace(currentState.savedPlaces, nextSettings, maxPlaces);

      await saveState({
        settings: nextSettings,
        savedPlaces
      });

      currentState = {
        ...currentState,
        settings: nextSettings,
        savedPlaces
      };
      fillForm(nextSettings);
      renderSavedPlaces();
      setStatus("Fake location applied. Google tabs were reloaded.");
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "ghost small";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", async () => {
      const savedPlaces = currentState.savedPlaces.filter((item) => item.id !== place.id);
      await saveState({ savedPlaces });
      currentState = { ...currentState, savedPlaces };
      renderSavedPlaces();
      setStatus("Saved location deleted.");
    });

    actions.append(useButton, deleteButton);
    wrapper.append(copy, actions);
    elements.savedLocations.append(wrapper);
  }
}

function renderSearchResults(results) {
  elements.searchResults.replaceChildren();

  if (!results.length) {
    elements.searchResults.hidden = false;
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No matching places found.";
    elements.searchResults.append(empty);
    return;
  }

  for (const place of results) {
    const wrapper = document.createElement("div");
    wrapper.className = "result-item";

    const copy = document.createElement("div");
    copy.className = "result-copy";

    const title = document.createElement("div");
    title.className = "result-title";
    title.textContent = place.label;

    const meta = document.createElement("div");
    meta.className = "result-meta";
    meta.textContent = `${place.latitude}, ${place.longitude}`;

    const button = document.createElement("button");
    button.type = "button";
    button.className = "small";
    button.textContent = "Select";
    button.addEventListener("click", () => {
      fillForm({
        ...place,
        hl: currentState.settings.hl,
        gl: currentState.settings.gl,
        enabled: currentState.settings.enabled
      });
      elements.searchResults.hidden = true;
      setStatus("Selected place. Save to apply it.");
    });

    copy.append(title, meta);
    wrapper.append(copy, button);
    elements.searchResults.append(wrapper);
  }

  elements.searchResults.hidden = false;
}

async function runPlaceSearch() {
  const query = elements.searchQuery.value.trim();
  if (!query) {
    setStatus("Enter a place to search.", true);
    return;
  }

  setStatus("Searching places...");
  elements.searchResults.hidden = true;

  try {
    const url = new URL("https://photon.komoot.io/api/");
    url.searchParams.set("q", query);
    url.searchParams.set("limit", "5");

    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`Search failed with ${response.status}.`);
    }

    const data = await response.json();
    const results = (data.features || [])
      .filter((feature) => feature.geometry?.type === "Point")
      .map((feature) => {
        const properties = feature.properties || {};
        const segments = [
          properties.name,
          properties.city,
          properties.state,
          properties.country
        ].filter(Boolean);

        return {
          id: String(properties.osm_id || Date.now()),
          label: [...new Set(segments)].join(", "),
          latitude: feature.geometry.coordinates?.[1],
          longitude: feature.geometry.coordinates?.[0]
        };
      })
      .filter((place) => place.label && Number.isFinite(place.latitude) && Number.isFinite(place.longitude));

    renderSearchResults(results);
    setStatus(results.length ? "Select a result to fill the form." : "No places found.");
  } catch (error) {
    setStatus(error.message || "Search failed.", true);
  }
}

async function saveCurrentLocation() {
  try {
    const place = normalizePlace({
      id: currentPlaceId,
      label: elements.label.value,
      latitude: elements.latitude.value,
      longitude: elements.longitude.value,
      hl: elements.hl.value,
      gl: elements.gl.value,
      enabled: elements.enabled.checked,
      updatedAt: Date.now()
    });

    const maxPlaces =
      Number(currentState.options.savedPlacesLimit) || DEFAULT_OPTIONS.savedPlacesLimit;
    const savedPlaces = mergePlace(currentState.savedPlaces, place, maxPlaces);

    await saveState({
      settings: place,
      savedPlaces
    });

    currentState = {
      ...currentState,
      settings: place,
      savedPlaces
    };
    fillForm(place);
    renderSavedPlaces();
    setStatus(
      place.enabled
        ? "Location saved and enabled. Google tabs were reloaded."
        : "Location saved. Enable the toggle when you want to use it."
    );
  } catch (error) {
    setStatus(error.message || "Could not save the location.", true);
  }
}

async function disableLocation() {
  const settings = {
    ...currentState.settings,
    enabled: false,
    updatedAt: Date.now()
  };

  await saveState({ settings });
  currentState = { ...currentState, settings };
  fillForm(settings);
  setStatus("Fake location disabled and the Google UULE cookie was cleared.");
}

async function bootstrap() {
  currentState = await getState();
  fillForm(currentState.settings);
  renderSavedPlaces();
}

elements.searchButton.addEventListener("click", () => {
  runPlaceSearch().catch((error) => setStatus(error.message, true));
});

elements.searchQuery.addEventListener("keydown", (event) => {
  if (event.key === "Enter") {
    event.preventDefault();
    runPlaceSearch().catch((error) => setStatus(error.message, true));
  }
});

elements.saveButton.addEventListener("click", () => {
  saveCurrentLocation().catch((error) => setStatus(error.message, true));
});

elements.disableButton.addEventListener("click", () => {
  disableLocation().catch((error) => setStatus(error.message, true));
});

elements.openOptions.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

bootstrap().catch((error) => setStatus(error.message || "Could not load state.", true));
