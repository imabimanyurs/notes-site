# YouTube Notes Companion (Chrome / Brave)

This Manifest V3 extension works with your Railway-hosted private YouTube Notes app. It has not been published to the Chrome Web Store.

## Install
1. Extract the downloaded ZIP into a permanent folder.
2. Open `chrome://extensions` (or `brave://extensions`).
3. Enable Developer mode and choose **Load unpacked**. Select the folder containing `manifest.json`.
4. Pin the **YouTube Notes Companion** extension. Reload previously opened YouTube tabs.
5. Open the extension popup. Click **Open connection settings** to open the notes app, sign in if needed, and create/copy a connection key.
6. Paste the key in the popup and click **Connect extension**. The key is kept in extension storage, never uploaded to GitHub or made available to the YouTube page.

## Use
- On a video card, click YouTube's three-dot menu and select **Add to YouTube Notes**.
- If YouTube changes its menu layout, right-click the thumbnail/title link and choose **Add video to YouTube Notes** from Chrome's native context menu. This is independent of YouTube's changing menu markup.
- On a watch page, click the pinned extension and choose **Add current video to queue**, or paste a link into the popup.

The server processes up to 20 queued/running videos sequentially; your browser may close after a video has been accepted. It skips already saved/active video IDs. The extension requests existing captions only (no optional paid audio generation); normal provider usage still applies. If no captions are available, open the app's queue to retry via the manual import form with paid audio generation enabled or paste a transcript.

Disconnecting removes the key from this browser. Rotate/revoke it from the notes app to invalidate it server-side. The extension key can enqueue videos/read import status, but cannot read note contents or modify/delete notes.

## Permissions
Only the Railway notes host is granted cross-origin service-worker access. The content script runs on desktop YouTube pages to add a menu item. The extension requests local storage, native context menus, and temporary active-tab access; it does not request browser history or provider credentials.
