# Aiden Image Hub 1.1 — Vision Mini

A separate, original image/model catalog and static test interface for Aiden Aether. No OpenRouter, Cloudflare Workers AI, Hugging Face inference API, paid API key, build system or package installation is required for the procedural browser features.

## Upgrade an existing Image Hub 1.0 (recommended)

**Do not delete your existing repository.** Extract the 1.1 upgrade ZIP and upload its contents to the root of the existing `aiden-image-hub` repository. The upgrade deliberately does **not** include `public-catalog.json` or the existing `assets/` directory, so published records and images are preserved. If you have not installed 1.0 yet, install 1.0 first. Commit, wait for Pages, then Ctrl+F5. The title should be Aiden Image Hub 1.1.

### Vision Mini: real trained local models

Choose **Vision Mini · trained neural landscapes** in Create image (the new default). Enter "A tree at sunset", "A pine forest at night", "Mountains at dusk", or "Sunset". Click Generate image. Each scene model is ~1.2 MiB, downloaded only when used from your own GitHub Pages repository. The SHA-256 digest is validated before inference. The runtime uses learned int16 weights, two nonlinear hidden layers and a learned RGB output basis; no WebGPU, language model, paid image API, or remote inference. It uses CPU JavaScript. Native 96×64 pixels are upscaled to 768×512 PNG; images are intentionally small, soft stylized landscapes. Unsupported subjects are rejected. This is not SDXL, a diffusion model, or a general photorealistic generator.

The four subject models were trained on 1,344 original synthetic scenes and evaluated on 144 separately generated held-out scenes; aggregate held-out RGB RMSE is 0.03689 on a 0–1 scale. That is a reconstruction/generalization check against the synthetic teacher, not a measure of photographic realism or broad prompt competence. The training source is `train_vision.py`; optional retraining requires NumPy and Pillow. View examples and download weights in Model library. Use the same seed and controls for repeatable output.

The prior procedural engine is still available via the generation-engine selector. The existing publication queue, local draft library, gallery, and external SDXL bridge remain available. Neural images use the same stage/export workflow.

## 1. GitHub Pages setup (use this at work)

1. Open https://github.com/new and create a **Public** repository named `aiden-image-hub`. Initialize with a README if needed to access uploads. Do not add secrets or private assets to a public repository.
2. Extract the supplied ZIP. In your repository, click **Add file → Upload files**. Drag the **contents** of the extracted folder (including the `assets` directory) into the upload area. `index.html`, `hub.js`, `hub-core.js`, `browser_images.js`, `style.css`, `public-catalog.json`, `.nojekyll` and the assets folder must be at repository root. The optional Python bridge and test files may remain in the repository; they do not run on Pages. Do not upload the ZIP itself. Check that filenames have only one extension. If GitHub's upload picker hides .nojekyll, create that empty file manually at the repository root.
3. Commit to main. Go to **Settings → Pages**. Under Build and deployment, Source = **Deploy from a branch**, Branch = **main**, Folder = **/ (root)**. Save.
4. Wait for the Pages deployment to succeed. Open the URL shown by GitHub. For Rohan's account and the suggested repository name, it should be https://jumbie9.github.io/aiden-image-hub/ (only after deployment). Refresh Ctrl+F5. The original installation title is Aiden Image Hub 1.0; after the upgrade it is 1.1.
5. In the 1.0 installation, Image gallery should show the packaged sample forest illustration. Test Download and Copy URL. In Model library, download the sample scene presets JSON. It is a reference configuration, **not** a neural model.

### Test generation and publishing

- Click **Create image**, use "A tree at sunset", and click Generate image. Try "An autumn tree", "A pine forest at night" and "Mountains at sunrise". Optional numeric seeds provide repeatable variations. The local tool produces simple procedural 768×512 PNG illustrations, not photorealistic neural images. Unsupported prompts are reported instead of pretending to generate them.
- The PNG is automatically saved as a device draft in IndexedDB. You can download and import PNG/JPEG/WebP images, search the gallery, stage or delete local copies. Drafts are specific to the browser profile and Pages URL; clearing website data removes them. No private data should be stored on workplace computers.
- Go to **Model library → Register model**. Enter the name, format and permission/license. Add a small model/config file (24 MiB app limit), or add a public HTTPS download link for a model stored elsewhere. Relative public model files are downloadable; the hub computes SHA-256 for imported files. The hub does not execute or install uploaded models. Use trusted models only; some model checkpoint formats can contain executable serialized objects.
- Stage any desired images or model records. Open **Publish to GitHub**, then Export publication ZIP. Review the public metadata, prompts, licenses and assets. Extract that ZIP. It contains a merged `public-catalog.json` and only the new asset files under their respective folders. Upload the contents (preserving folders) to the **same repository root**, replacing the catalog. Commit. Wait for GitHub Pages and refresh.
- The refreshed gallery displays the published records. Click Copy URL to use your public image or model link elsewhere. The hosted assets are accessible without a GitHub token. You can remove local copies of already published records from the Publish screen.
- This is a manual single-owner workflow; avoid simultaneous edits/exports to the public catalog. A stale deployment or another commit can still cause a lost manifest update. Always refresh after deployment and keep a backup. Deleting a draft does not delete a published object or its Git history.

### GitHub limitations

GitHub Pages is static and cannot run Python, background research, on-demand upload APIs, or GPU inference. The 1 GB published-site size limit and browser file limit make it unsuitable as a full multi-gigabyte model store. GitHub browser uploads are limited to 25 MiB per file and at most 100 files per upload. This hub limits model files to 24 MiB, images to 8 MiB, and each publication ZIP to 150 MiB and 99 new files plus the catalog; the catalog has a 900 MiB conservative public-file budget, not an exact measurement of GitHub site's total size. Git LFS is not supported for GitHub Pages. For larger permitted model artifacts, use a direct public download link (e.g. an eligible GitHub Release asset) or your own host, and register the link. GitHub is subject to usage limits; do not use it as an unlimited storage or CDN service.

Official docs:
- https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
- https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github
- https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage

## 2. Run real image generation on your home PC later

You already have Aiden Aether 4.23's optional local independent engine API (`tools/aiden_engine_api.py` in the full Aiden package). Use its installer to prepare local native inference and cache SDXL Turbo or SDXL Base. The model weights are **not included** here. Review the license and GPU/VRAM requirements. Start that engine API at its default loopback address `http://127.0.0.1:8080/v1` using the instructions in the full Aiden package (INDEPENDENT_ENGINE_4.21.md and BROWSER_PROGRAMMING_4.23.md).

In the Image Hub folder on your home PC, run one of:

```bash
# Images + procedural tools; no GPU key required for procedural mode
python local_hub.py
# For your own cached image engine, read its privately stored engine key file:
python local_hub.py --engine-key-file "/path/to/your/Aiden/data/engine_api_key.txt"
```

On Windows use the actual path to that same private key file and quote paths with spaces. Never upload the key file or paste a key into GitHub. The optional `AIDEN_ENGINE_API_KEY` environment variable can also supply the key to the bridge. The bridge runs only on `127.0.0.1` and requires the printed origin, keeping the key on the server side; do not expose it to the internet.

Open http://127.0.0.1:8766/ as printed in the terminal, then click Check own GPU engine. A reachable engine with installed models lists SDXL Turbo and/or SDXL Base. Choose one. SDXL Base supports image sizes from 512 to 1024 per dimension (multiples of 64), 1–40 steps, guidance and negative prompt, and a seed. Turbo is restricted to 512×512, 1–8 steps, guidance 0, and no negative prompt. Generate a small test image first. Generated images enter that local browser's device library; export a publication ZIP if you deliberately want to publish them to GitHub.

The bridge uses Aiden's existing API with an authenticated server-to-server loopback request; no third-party inference provider. Model catalog detection is not proof that inference works. Generation requires the actual GPU host and cached weights. For free Pages testing at work, only local procedural illustrations and file hosting work without a running GPU host.

## 3. Connect to Aiden Aether itself

The full Aiden app can keep using its existing independent GPU engine through:

```
AETHER_IMAGE_PROVIDER=independent
AETHER_ENGINE_IMAGE_MODEL=turbo
```

Use the existing private `AETHER_ENGINE_URL` and `AETHER_ENGINE_KEY` configuration on the full Aiden server. The URL must point to your running, trusted inference API ending in /v1, **not** the GitHub Pages URL. The standalone Image Hub is a public file catalog, not that API. In a local deployment the default loopback URL is appropriate if the API is running. Connecting a remote app requires separate secure owner-managed ingress; this bridge is intentionally loopback only.

## 4. Verification

Run the tests locally from the hub folder:

```bash
node tests/test_core.js
node tests/test_ui.js
python -m unittest discover -s tests -p 'test_*.py' -v
```

The tests cover model link/path validation, merged public manifests, CRC-checked archive output, UI flow with simulated browser DOM/IndexedDB and canvas, and real local HTTP routes with a mocked GPU engine. The packaged demo image and config are real downloadable files. See TEST_RESULTS.txt. Full browser visual inspection, real SDXL inference, and live GitHub deployment have not yet been performed.
