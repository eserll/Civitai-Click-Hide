# Civitai Click Hide

[简体中文](./README.md) | **English**

Click a post, image, video, or model card to hide its author on Civitai. The extension opens the card menu and selects **Hide content from this user**. Civitai saves the change to your account across devices.

![Extension popup showing the enabled switch and the link to Hidden Users](preview.png)

**Each click takes effect immediately.** Hiding a creator you follow can remove that follow. If you unhide them later, you may need to follow them again.

## Install in Chrome

1. Open **Releases** on this repository and download `Civitai-Click-Hide.zip`. Extract it to a folder you plan to keep.
2. Open `chrome://extensions` and enable **Developer mode**.
3. Click **Load unpacked** and select the extracted folder containing `manifest.json`.
4. Refresh any Civitai tabs that were already open.

If you downloaded GitHub's source archive, select the `extension` folder inside it at step 3. No build step is required.

## Hide a creator

1. Sign in on `civitai.red` or `civitai.com`. Open the extension and turn on **点击屏蔽作者**.
2. Left-click the cover of a card. Check Civitai's notification to confirm the change.
3. Press **Esc** or click the bar at the bottom of the page to exit. The switch applies to the current tab and resets on reload.

To undo a hide, open **管理 Civitai 屏蔽名单** in the popup and remove the creator from **Hidden Users**. Turning off the switch leaves previous hides in place.

The popup is in Simplified Chinese. The extension looks for the English menu action and its user-off icon. It skips cards when it cannot identify a single matching action. Changes to Civitai's menu or a translated page may affect detection.

## Data and optional download

The extension runs on the two Civitai sites above. It uses the site's own menu, keeps no local creator list, and sends no analytics. Civitai handles the account update.

The separate `hidden-user-ids.json` release attachment contains one person's viewing preferences as a sorted JSON array of numeric creator IDs. IDs can identify public profiles. Inclusion reflects personal taste and carries no judgment about a creator's conduct. Version 1.0.0 has no list importer and never loads this file. The ZIP works on its own.
