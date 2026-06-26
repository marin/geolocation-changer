import {
  DEFAULT_OPTIONS,
  getState,
  mergePlace,
  saveState
} from "../common.js";

const elements = {
  recentPlacesLimit: document.querySelector("#recent-places-limit"),
  savedPlacesLimit: document.querySelector("#saved-places-limit"),
  saveOptions: document.querySelector("#save-options"),
  clearSaved: document.querySelector("#clear-saved"),
  savedLocations: document.querySelector("#saved-locations"),
  status: document.querySelector("#status")
};

let currentState = null;

function setStatus(message) {
  elements.status.textContent = message;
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
    const item = document.createElement("div");
    item.className = "saved-item";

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
    useButton.textContent = "Use now";
    useButton.addEventListener("click", async () => {
      const nextSettings = {
        ...place,
        enabled: true,
        updatedAt: Date.now()
      };
      const savedPlaces = mergePlace(
        currentState.savedPlaces,
        nextSettings,
        Number(currentState.options.savedPlacesLimit) || DEFAULT_OPTIONS.savedPlacesLimit
      );

      await saveState({
        settings: nextSettings,
        savedPlaces
      });

      currentState = {
        ...currentState,
        settings: nextSettings,
        savedPlaces
      };
      renderSavedPlaces();
      setStatus("Location applied.");
    });

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "ghost";
    deleteButton.textContent = "Delete";
    deleteButton.addEventListener("click", async () => {
      const savedPlaces = currentState.savedPlaces.filter((itemValue) => itemValue.id !== place.id);
      await saveState({ savedPlaces });
      currentState = { ...currentState, savedPlaces };
      renderSavedPlaces();
      setStatus("Saved location deleted.");
    });

    actions.append(useButton, deleteButton);
    item.append(copy, actions);
    elements.savedLocations.append(item);
  }
}

async function loadState() {
  currentState = await getState();
  elements.recentPlacesLimit.value = String(currentState.options.recentPlacesLimit);
  elements.savedPlacesLimit.value = String(currentState.options.savedPlacesLimit);
  renderSavedPlaces();
}

elements.saveOptions.addEventListener("click", async () => {
  const options = {
    recentPlacesLimit: Math.max(
      1,
      Number(elements.recentPlacesLimit.value) || DEFAULT_OPTIONS.recentPlacesLimit
    ),
    savedPlacesLimit: Math.max(
      1,
      Number(elements.savedPlacesLimit.value) || DEFAULT_OPTIONS.savedPlacesLimit
    )
  };

  const savedPlaces = currentState.savedPlaces.slice(0, options.savedPlacesLimit);

  await saveState({
    options,
    savedPlaces
  });

  currentState = {
    ...currentState,
    options,
    savedPlaces
  };
  renderSavedPlaces();
  setStatus("Options saved.");
});

elements.clearSaved.addEventListener("click", async () => {
  await saveState({ savedPlaces: [] });
  currentState = { ...currentState, savedPlaces: [] };
  renderSavedPlaces();
  setStatus("Saved locations cleared.");
});

loadState().catch((error) => {
  setStatus(error.message || "Could not load options.");
});
