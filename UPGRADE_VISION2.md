# Aiden Image Hub 2.0 — Vision 2 upgrade

## Install on your existing GitHub Pages site
1. Extract the upgrade ZIP. Open your existing repository https://github.com/jumbie9/aiden-image-hub.
2. Click **Add file → Upload files**. Upload the **contents** of the extracted folder to the repository root, not the ZIP itself.
3. Commit the changes to the existing Pages branch. When GitHub Pages has completed its deployment, open https://jumbie9.github.io/aiden-image-hub/ and press Ctrl+F5.
4. Confirm the browser title reads **Aiden Image Hub 2.0**.

**This is an upgrade, not a replacement repository.** Keep the existing public-catalog.json, assets folder, Vision Mini weight files and runtime, browser_images.js and all other files. The upgrade deliberately excludes the public catalog and images. The IndexedDB database name and record format are unchanged; existing local drafts in the same browser profile and URL remain available. A work device can clear site storage, so download important drafts. No API key is needed for Vision 2. Do not publish private material into a public repository.

## Test Vision 2

Choose **Vision 2 · 256 × 256 neural scenes** (default). Try:
- Generate a neural image of a tree at sunset
- A mountain lake under cloudy skies
- A desert at dusk
- Sunset over an ocean
- A city skyline at night
- A pine forest at night under cloudy skies

Recognized subject, time and weather are displayed before generation. The time/sky controls can override the prompt. Unsupported objects are reported rather than silently ignored. For example, a request for a person in a city scene is not supported.

**PNG size:** native 256 × 256, optionally upscaled to 512 × 512 or 768 × 768. The model directly predicts a 256 × 256 RGB array; larger exports use Canvas interpolation, not extra learned detail. The model is a conditional low-rank neural generator, not a text-to-image diffusion model. Each subject's model file is approximately 6.2 MiB and fetched only when that subject is generated. Its SHA-256 is verified. Up to two recent model files are kept in runtime memory. No API call or GPU inference is sent to a third party.

### Variations and edits
- **New variation:** re-generate the selected scene using a fresh random seed.
- **Refine scene:** reuse a saved Vision 2 scene and its original seed, then modify time of day, sky or the prompt and click Generate image. This is new conditional generation, not neural editing of an uploaded photo. Changing the scene subject changes the model.
- **Adjust image:** from preview or the image gallery, change brightness, contrast or saturation; save the edited copy to the device library. The original remains unchanged. This is a conventional pixel editor, not diffusion image-to-image.
- Stage selected drafts for GitHub and export a publication ZIP only when ready to publish. Do not upload publication ZIPs themselves; extract first. Existing catalog records are merged by the publication feature.

## Local hosting and training
The optional updated local_hub.py serves the additional model files over loopback, with the existing authenticated SDXL bridge unchanged. The GPU bridge still requires the separate Aiden Engine API and cached model weights. The static Vision 2 runtime works without GPU or bridge. To retrain the original models, install Python NumPy and Pillow on a development computer and run train_vision2.py; the training program is not required by the browser.

This upgrade changes the standalone Image Hub only. The separate Aiden Aether conversation application still uses its previously installed model integration. A general-purpose SDXL-class model and server-side continuous learning remain future work. GitHub Pages serves files; the browser supplies inference compute. Training was performed on synthetic scenes, not scraped photos or internet datasets.
