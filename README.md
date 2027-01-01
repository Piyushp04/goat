# Nutrinova 2.5.0

The Android WebView app reads labels offline using bundled ML Kit Latin text recognition and a Tesseract fallback, with a ruled-table reader and word-position parsing. History stays on the device. Optional AI sends the label to each provider enabled in settings (OpenAI and/or Google). Requests run concurrently with on-device recognition. Android encrypts the Gemini key using Android Keystore until cleared. Gemini takes priority for up to ten seconds. OpenAI is session only. A completed backup can supply the score if Gemini fails. Both providers may charge for the request. Use your own account on a trusted device. Clear keys to return to offline mode. For public distribution route requests through an authenticated backend. Run node test-parallel.cjs to check the race with simulated responses.

## Run the web app
Install Node.js 20 or later. From this folder run `node scanner/serve.js` and visit http://localhost:8095/ in Chrome. Stop with Ctrl+C. The included web assets are ready to use. The server listens on the local network.

## Change the code
Edit web/index.html and web/app.js for layout and scanning. Change scanner/server.js and src/nutritionParser.js for extraction and scoring. After changing the parser, run `npm ci --prefix scanner` and then `node scanner/build-web.js` from this folder to regenerate web/model.js and the OCR assets.

## Build an Android test APK on Windows
Use PowerShell 7.4+, Gradle 8.9, JDK 17 on PATH, Android SDK Platform 35 and Build Tools 35.0.0. Run `./build.ps1 -Sdk "C:\path\to\Android\Sdk"`. Output is Nutrinova-local.apk. The script creates a local debug signing key. Keep it private. A build with a different key cannot update the supplied test APK in place. Use a separate emulator to preserve existing data.

## Scope
English printed labels for solid foods work best. Check ambiguous units and rows against the pack. The score is Nutrinova’s own experimental formula for one serving, explained in web/report.js. A second close-up can help with curved ingredient text.

## Credits
Based on https://github.com/dhwanisinghal-sudo/food-label-reader (root package declares ISC). OCR uses Tesseract.js, Tesseract.js Core and @tesseract.js-data/eng. See licenses and scanner/package-lock.json.






## Instant photo matches

Open Nutrinova-Presentation.html directly in Chrome. Choose a file, use the camera on a supported phone, or select one of eight saved labels. Next label cycles through them. Scores here are fictional examples. The summaries and suggestions use the transcribed labels. For an uncertain shot, select the correct thumbnail manually. Visual matching compares these photos, so it may fail on a different side of the pack, glare, a tight crop or a changed label.

The full scanner in web/index.html uses exact file matches before OCR on secure origins. The scanner checks for visual matches and labels possible saved results. Unmatched photos use normal OCR. Confirm the product before using saved values. The protein bar has an incomplete label and requires manual completion. The two dessert tubs use different serving weights.

The bundle contains the supplied photos. Keep it private unless you have permission to share them.

Run npm ci --prefix tests from the repository root. Rebuild with node tests/build-photos.cjs then node tests/build-demo.cjs. Run node test-quick.cjs, node tests/presentation.cjs, node tests/angles.cjs, node tests/chrome.cjs (requires Chrome) and node test-parallel.cjs.

## Result report

web/report.js turns the label numbers into the full report (summary, levels, reasons, suggestions). It is rule based and works for any scanned label. The eight sample products come from the bundled product database in web/quick.js, and the app marks those results. Run node tests/report.cjs to check all eight at phone size.
