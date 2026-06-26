import {
  RULE_ID,
  CONTEXT_MENU_ROOT_ID,
  CONTEXT_MENU_DISABLE_ID,
  DEFAULT_OPTIONS,
  DEFAULT_SETTINGS,
  buildAcceptLanguage,
  encodeXGeo,
  getContextMenuPlaceId,
  getState,
  mergePlace,
  normalizePlace,
  parseContextMenuPlaceId,
  saveState
} from "./common.js";

function updateSessionRules(config) {
  return new Promise((resolve, reject) => {
    chrome.declarativeNetRequest.updateSessionRules(config, () => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
        return;
      }
      resolve();
    });
  });
}

function removeAllContextMenus() {
  return new Promise((resolve) => {
    chrome.contextMenus.removeAll(() => resolve());
  });
}

function getAllCookies(details) {
  return new Promise((resolve) => {
    chrome.cookies.getAll(details, (cookies) => resolve(cookies));
  });
}

function removeCookie(details) {
  return new Promise((resolve) => {
    chrome.cookies.remove(details, () => resolve());
  });
}

async function applyNetworkOverrides(settings) {
  const removeConfig = { removeRuleIds: [RULE_ID] };

  if (!settings.enabled) {
    await updateSessionRules(removeConfig);
    return;
  }

  await updateSessionRules({
    ...removeConfig,
    addRules: [
      {
        id: RULE_ID,
        priority: 1,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            {
              header: "x-geo",
              operation: "set",
              value: encodeXGeo(settings.latitude, settings.longitude)
            },
            {
              header: "accept-language",
              operation: "set",
              value: buildAcceptLanguage(settings.hl, settings.gl)
            }
          ]
        },
        condition: {
          regexFilter: "^https://www\\.google\\.com/.*",
          resourceTypes: ["main_frame", "sub_frame", "xmlhttprequest", "image", "ping"]
        }
      }
    ]
  });
}

async function clearUuleCookie() {
  const cookies = await getAllCookies({ name: "UULE" });

  for (const cookie of cookies) {
    const domain = cookie.domain.startsWith(".") ? cookie.domain.slice(1) : cookie.domain;
    const url = `https://${domain}${cookie.path}`;
    await removeCookie({ name: "UULE", url, storeId: cookie.storeId });
  }
}

async function setBadge(settings) {
  await chrome.action.setBadgeBackgroundColor({
    color: settings.enabled ? "#b91c1c" : "#475569"
  });
  await chrome.action.setBadgeText({
    text: settings.enabled ? "ON" : ""
  });
  await chrome.action.setTitle({
    title: settings.enabled
      ? `Search Location Switcher: ${settings.label}`
      : "Search Location Switcher"
  });
}

async function refreshGoogleTabs() {
  const tabs = await chrome.tabs.query({
    url: ["https://www.google.com/*"]
  });

  for (const tab of tabs) {
    if (tab.id) {
      chrome.tabs.reload(tab.id);
    }
  }
}

async function rebuildContextMenus() {
  const state = await getState();
  const recentPlaces = state.savedPlaces.slice(
    0,
    Number(state.options.recentPlacesLimit) || DEFAULT_OPTIONS.recentPlacesLimit
  );

  await removeAllContextMenus();

  chrome.contextMenus.create({
    id: CONTEXT_MENU_ROOT_ID,
    title: "Search location",
    contexts: ["action"]
  });

  chrome.contextMenus.create({
    id: CONTEXT_MENU_DISABLE_ID,
    parentId: CONTEXT_MENU_ROOT_ID,
    title: "Disable fake location",
    contexts: ["action"]
  });

  if (recentPlaces.length > 0) {
    chrome.contextMenus.create({
      id: "separator",
      parentId: CONTEXT_MENU_ROOT_ID,
      type: "separator",
      contexts: ["action"]
    });
  }

  for (const place of recentPlaces) {
    chrome.contextMenus.create({
      id: getContextMenuPlaceId(place.id),
      parentId: CONTEXT_MENU_ROOT_ID,
      title: place.label,
      contexts: ["action"]
    });
  }
}

async function initializeState() {
  const state = await getState();
  await applyNetworkOverrides(state.settings);
  await setBadge(state.settings);
  await rebuildContextMenus();
}

async function seedDefaultsIfEmpty() {
  const stored = await chrome.storage.sync.get(["settings", "savedPlaces", "options"]);
  const nextState = {};
  let shouldSave = false;

  if (!stored.settings) {
    nextState.settings = normalizePlace(DEFAULT_SETTINGS);
    shouldSave = true;
  }

  if (!Array.isArray(stored.savedPlaces) || stored.savedPlaces.length === 0) {
    nextState.savedPlaces = [normalizePlace(DEFAULT_SETTINGS)];
    shouldSave = true;
  }

  if (!stored.options) {
    nextState.options = { ...DEFAULT_OPTIONS };
    shouldSave = true;
  }

  if (shouldSave) {
    await saveState(nextState);
  }
}

async function disableLocation() {
  const state = await getState();
  const settings = {
    ...state.settings,
    enabled: false,
    updatedAt: Date.now()
  };

  await saveState({ settings });
}

async function enableSavedPlace(placeId) {
  const state = await getState();
  const place = state.savedPlaces.find((item) => item.id === placeId);

  if (!place) {
    return;
  }

  const updatedPlace = {
    ...place,
    enabled: true,
    updatedAt: Date.now()
  };

  const savedPlaces = mergePlace(
    state.savedPlaces,
    updatedPlace,
    Number(state.options.savedPlacesLimit) || DEFAULT_OPTIONS.savedPlacesLimit
  );

  await saveState({
    settings: updatedPlace,
    savedPlaces
  });
}

chrome.runtime.onInstalled.addListener(() => {
  seedDefaultsIfEmpty()
    .then(() => initializeState())
    .catch(console.error);
});

chrome.runtime.onStartup.addListener(() => {
  initializeState().catch(console.error);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "sync") {
    return;
  }

  getState()
    .then(async (state) => {
      if (changes.settings) {
        if (!state.settings.enabled) {
          await clearUuleCookie();
        }

        await applyNetworkOverrides(state.settings);
        await setBadge(state.settings);
        await refreshGoogleTabs();
      }

      if (changes.savedPlaces || changes.options || changes.settings) {
        await rebuildContextMenus();
      }
    })
    .catch(console.error);
});

chrome.contextMenus.onClicked.addListener((info) => {
  if (info.menuItemId === CONTEXT_MENU_DISABLE_ID) {
    disableLocation().catch(console.error);
    return;
  }

  const placeId = parseContextMenuPlaceId(info.menuItemId);
  if (placeId) {
    enableSavedPlace(placeId).catch(console.error);
  }
});

initializeState().catch(console.error);
