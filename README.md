# Nutrinova 1.8.1

The Android WebView app reads labels offline using Tesseract, with a ruled-table reader and word-position parsing. History stays on the device. Enabling AI with a personal Gemini key sends label photos to Google. Clear the saved key to return to offline mode.

## Run the web app
Install Node.js 20 or later. From this folder run `node scanner/serve.js` and visit http://localhost:8095/ in Chrome. Stop with Ctrl+C. The included web assets are ready to use. The server listens on the local network.

## Change the code
Edit web/index.html and web/app.js for layout and scanning. Change scanner/server.js and src/nutritionParser.js for extraction and scoring. After changing the parser, run `npm ci --prefix scanner` and then `node scanner/build-web.js` from this folder to regenerate web/model.js and the OCR assets.

## Build an Android test APK on Windows
Use PowerShell 7.4+, JDK 17 on PATH, Android SDK Platform 35 and Build Tools 35.0.0. Run `./build.ps1 -Sdk "C:\path\to\Android\Sdk"`. Output is Nutrinova-local.apk. The script creates a local debug signing key. Keep it private. A build with a different key cannot update the supplied test APK in place. Use a separate emulator to preserve existing data.

## Scope
English printed labels for solid foods work best. Check ambiguous units and rows against the pack. The score is an experimental mapping of the nutrient model. A second close-up can help with curved ingredient text.

## Credits
Based on https://github.com/dhwanisinghal-sudo/food-label-reader (root package declares ISC). OCR uses Tesseract.js, Tesseract.js Core and @tesseract.js-data/eng. See licenses and scanner/package-lock.json.
