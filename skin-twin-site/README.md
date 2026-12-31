# Skin Twin: Riso X-ray version

A layered skin model you can change: routine, outside conditions, inside factors and age. Plain HTML, CSS and JS, no build step.
Visual style: a poster in process inks (scene.js, tokens.css): white paper, black ink, cyan, magenta and yellow, with Dela Gothic One headings and Livvic for everything else.

## Run it
    python3 -m http.server 8000      # then open http://localhost:8000
Camera and location need localhost or https. To host it, upload this folder to Vercel, Netlify or GitHub Pages.

## Files
- index.html  screens
- model.js    layers, products and the scoring rules (change the numbers here)
- render.js   the skin block drawing
- voice.js    talk or type to change the routine (phrase matching, spoken replies)
- app.js      camera, skin reading, set-up, controls, location and weather
- skin.css, tokens.css, components.css

## What is real and what is not
- Camera capture and upload work. The "skin reading" is simple colour and contrast measurement on one patch, affected by lighting. It is not face analysis.
- Weather comes from Open-Meteo (free for non-commercial use, no key) when hosted and location is shared. City presets are typical values, not readings.
- Health data is a CSV or JSON import (columns: sleep, water, stress). Apple Health export.zip or export.xml import (sleep and water, latest 30 recorded days). Whoop export zip or sleeps.csv import (sleep only, latest 30 nights). No live Whoop or Apple Health sync; Apple's which needs a native iOS app, and no Google Fit link.
- Meal photos are not built.
- Voice uses the browser's speech recognition when hosted (Chrome, Edge, Safari; not Firefox), which may send audio to the browser maker. In the claude.ai preview it uses that app's dictation. Matching covers product types, not brand catalogues.
- All layer scores and predictions come from hand-set rules. They are not clinically validated and must not be presented as medical advice.
- Photos are not uploaded or saved. Age, routine and settings are kept in the browser's local storage.

## Before testing with people
Replace the rules with sourced or expert-reviewed ones, test with a screen reader and real phones, and check the skin reading across skin tones and lighting.

## Product catalogue
- `catalog/products.json`: rows of [brand, name, type id, barcode, listed as sold in US, photo index]. Source: Open Beauty Facts export, skincare rows with a brand, name and photo. Database ODbL, photos CC BY-SA; keep the credit.
- `catalog/sN.jpg`: 10 x 10 sheets of 120px photos. Photo i is on sheet floor(i/100).
- `catalog.js`: browse dialog, and matches with photos for the product search box. Shop links on the routine cards are retailer searches; price and stock are not checked.

## Place and weather
- The place box under External factors lists typical presets and searches any city by name, or takes "latitude, longitude". The arrow button asks the browser for your position; if that is refused or blocked, it guesses the city from the device's time zone and says so. The map picker (location.js) is no longer linked from the screen, so Google Maps is not used.
- In the claude.ai page, Google Maps and outside requests are blocked: the built-in map is used, and weather is a rough estimate from the point's climate type and the month (hand-set figures, not measurements). Location access may be refused there.
- In a copy you host (https or localhost), live weather comes from Open-Meteo. Add a Google Maps key in config.js to use Google Maps and Google place search.
- Data: Natural Earth (public domain) via world-atlas; GeoNames places (CC BY 4.0) via all-the-cities; Koppen-Geiger grid from kgcpy (BSD-3, see geo/climate-LICENSE.txt).

## Eczema marks
The NEA Seal tags and stickers are switched off. The researched list is kept in `eczema.js`, with coverage and sources in `NEA_SEAL.md`.

## Saved twins
Update twin (header) rescans the skin and writes age, skin and habits to the open saved twin. The age and health data window is not linked from any screen. Save routine (header, Twin step) keeps a named copy of age, routine, settings and skin reading in this browser. Saving under the same name updates it. Start over does not remove saved copies. The photo is not saved, and nothing syncs between devices.

## Twin step: scroll story
Inputs and the skin model stay pinned on the left (on a phone: the model is pinned, inputs come first, then the story). The story on the right has one chapter per routine product in order (its verdict in those conditions and what it adds to or takes from each layer), one for age (scrolling moves it unless motion is reduced) and a final verdict (buy, hold off or don't buy for each product, and the age to change the stack). Each product's points are counted on top of the products before it.
