# Privacy and permissions

Use the extension with synthetic data on sites where you have permission to test. The regular fill, undo and Playwright preview work locally. Form Fill Pro has no analytics service or project backend.

## Public demo

The [Replay preview](https://manojluffy.github.io/form-fill-pro/) uses fictional answers in the page’s memory. The preview and workshop page have no submission endpoint or analytics. GitHub Pages serves the files and receives normal web requests. See [GitHub’s privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement). If you use the extension’s own Save form button on the workshop page, the saved answers stay in your Chrome profile until you delete them.

## Regular use

- A toolbar action, keyboard command or context menu starts a fill. Chrome's [activeTab permission](https://developer.chrome.com/docs/extensions/develop/concepts/activeTab) gives temporary access to the selected page. The extension uses `scripting` to load the form helper into the top frame. The release manifest has no standing permission to read every site.
- The helper examines controls and their labels, attributes and state. A one-step history holds the original and generated values in memory on the page. The popup can request a preview. Copying transfers the generated steps to the system clipboard. Review the text before pasting, committing or sharing.
- A website can read, save or transmit anything entered on it. A generated address or phone number might coincide with a real one. Use isolated test environments. Avoid real sign-ins, payments and personal data.
- The `contextMenus` permission adds optional right-click actions. Settings and optional AI cache entries use Chrome extension `storage`. Chrome Sync is off by default. Enabling it can send rules, profiles and preferences to your Google account.

## Save and replay

Saving is optional. Selecting **Save form** reads eligible answers, including ones already on the page, into the popup for review. Only checked answers are saved when you confirm. The extension stores their values, display text, field identifiers, the name you give the form, the host and a fingerprint of the page address in local Chrome extension storage. The fingerprint covers the origin, path and supported hash route. Query parameters are excluded. People with access to this browser profile may be able to read or replay these answers. Saved forms are shared across sign-ins to the same site in that profile.

This storage has no additional encryption. Avoid private answers. Password inputs are excluded and the extension looks for clues such as payment, passcode and consent labels. These checks cannot identify every sensitive value, particularly in free text. Review each selection. No new site permissions are required.

The extension does not add saved forms to Chrome Sync, settings backups, AI requests or Playwright previews. When you choose **Replay**, the matching page can read the values entered into it. The folder icon beside **Save form** opens **Manage saved forms**. Delete a saved entry there to remove its local copy. Deleting an entry cannot remove information a website has already received.

## Backups and local secrets

Credentials you explicitly configure, including a provider key or fixed test password, are stored in the local Chrome profile without extra encryption by the extension. Use dedicated test values. Both backup formats and settings sync exclude the dedicated AI credentials and password settings. They can still contain sensitive text you entered in profiles, patterns, templates, custom values or URLs. Base64 is an encoding. Inspect a JSON export before sharing.

## Optional AI

AI is disabled by default.

- On-device detection uses `offscreen` to run TensorFlow.js in a separate extension document. Initializing the model can contact external model hosts to download weights and vocabulary. Inference runs in the browser.
- Cloud actions require a key and optional permission for the chosen provider. Test key sends a small test prompt. Cloud fill can send labels, names, identifiers, placeholders, field types, choices, autocomplete hints and locale. Depending on mode it can include the site origin, page title, persona or instructions. Metadata can identify a person or an internal app. The provider receives the request directly and may charge for it.
- Supported provider hosts are `api.anthropic.com`, `api.openai.com` and `generativelanguage.googleapis.com`. Smart detection can cache the response and the originating site locally for reuse. Expiry controls reuse. Expired entries may remain until cleanup.

To stop cloud use, disable AI, remove the key in settings and revoke site permissions in Chrome. If a key was exposed, revoke it at the provider. Remove any backups or clipboard history separately. Turning off sync does not guarantee removal of copies already synced to other devices.
