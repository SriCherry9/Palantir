/* Google Maps is used only in a copy you host yourself (https or localhost). The claude.ai page blocks it.
   1. In Google Cloud, enable "Maps JavaScript API" and "Geocoding API" and create a key.
   2. Restrict the key to your site's address (HTTP referrer): anyone can read a key in a web page.
   3. Paste it between the quotes. Leave it empty to use the built-in map. */
window.SKIN_TWIN_CONFIG = { googleMapsKey: "", googleMapId: "DEMO_MAP_ID" };
