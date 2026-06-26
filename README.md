# Search Location Switcher

Unpacked Chrome extension for localized Google Search testing.

It reproduces the core behavior of GS Location Changer:

- sets the `X-Geo` request header on `https://www.google.com/*`
- updates the `Accept-Language` request header from `hl` + `gl`
- stores a small list of saved places
- clears the `UULE` cookie when you disable the fake location

## Files

- `manifest.json`
- `src/background.js`
- `src/common.js`
- `src/popup/*`
- `src/options/*`

## Load it in Chrome

1. Open `chrome://extensions`
2. Turn on **Developer mode**
3. Click **Load unpacked**
4. Select the folder where you saved the extension, by default it should be:

`/geolocation-changer`

## How to use it

1. Open the extension popup
2. Search for a place or enter latitude / longitude manually
3. Set `hl` and `gl` if needed
4. Turn on **Enable fake location**
5. Click **Save current location**
6. Reload a Google Search tab if Chrome has not already refreshed it for you

## Where Chrome stores the original GS Location Changer files

On macOS, Chrome Web Store extensions usually live here:

`~/Library/Application Support/Google/Chrome/<PROFILE>/Extensions/blpgcfdpnimjdojecbpagkllfnkajglp/<VERSION>/`

Common profile names:

- `Default`
- `Profile 1`
- `Profile 2`

You can confirm the extension ID in `chrome://extensions` after enabling Developer mode.

## Maintainer

Maintainer: [@marin](https://github.com/marin)  
Website: https://raminassemi.com    
Repository: https://github.com/marin/geolocation-changer/