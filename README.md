# <img src="docs/mark.svg" alt="" width="34" align="center"> Form Fill Pro

**Save your answers in Chrome and fill the same form again in one click.**

[Try the interactive demo](https://manojluffy.github.io/form-fill-pro/) · [Download the extension](https://github.com/manojLuffy/form-fill-pro/releases/latest) · [Installation instructions](#install-in-chrome) · [Privacy](PRIVACY.md)

Filling out a weekly status report? Save the team, project and location once. Leave this week's progress unchecked. Next time, click **Replay** to fill the repeating answers and write the new update yourself.

No account, Playwright installation or AI key is needed. For testing, you can also generate synthetic data and copy Playwright steps.

<p>
  <img src="docs/replay.png" alt="Save and replay in the popup with a saved Design workshop form" width="324">
  <img src="docs/save-form.png" alt="Choose which answers to keep before saving a form" width="324">
</p>

## Try Replay without installing the extension

Open [the live demo](https://manojluffy.github.io/form-fill-pro/). It uses the same Replay and Undo code as the extension with fictional answers held in memory. No installation or account is required.

1. Click **Replay**. Team and Office fill in. The project you already entered stays **Mobile app**.
2. Change Office to another city and click **Undo**. The edit stays and Team clears.
3. Click **Reset** to try again. Nothing is submitted.

## Install in Chrome

Use Chrome 116 or later. This developer preview loads as an unpacked extension. Only load code you trust.

Download **form-fill-pro-1.1.0.zip** from the [GitHub release](https://github.com/manojLuffy/form-fill-pro/releases/latest) and extract it to a permanent folder. GitHub’s separate source archives require a build. To build from source, use Node.js 22.14+ and npm.

```sh
npm ci --ignore-scripts
npm run build
```

1. Open `chrome://extensions` and enable **Developer mode**.
2. Select **Load unpacked** and choose the folder containing `manifest.json`. For a source build, choose `dist/`.
3. Pin Form Fill Pro. Open a form and enter your answers. **Fill page** and the suggested shortcut **Alt + Shift + F** generate sample data for testing. Check `chrome://extensions/shortcuts` if another extension has claimed it.

## Try the sample in one minute

With the extension installed, open the [workshop form](https://manojluffy.github.io/form-fill-pro/workshop/) in Chrome. To run both demos locally, run `npm ci --ignore-scripts` and `npm run demo` in the source directory, then open the [local workshop](http://127.0.0.1:4178/) or [local Replay demo](http://127.0.0.1:4178/replay/).

1. Enter fictional details or choose **Fill page** to generate them. When a page has several forms, click a field inside the form you want to save.
2. Open **Save form**. Give it a name, uncheck anything you want to leave out, then save. You can keep multiple named versions for one page.
3. Click **Reset** on the sample page. Reopen the extension and click **Replay** beside the saved name. Replay fills empty matching controls and leaves existing answers alone, even if you allow regular fills to overwrite values.
4. Change one answer and try **Undo last fill**. Your edit stays. Use the folder icon beside **Save form** to review the list and delete saved forms from any page.

Replay works on the same site and path, including hash routes starting with `#/` or `#!/`. Query parameters are ignored. Check the destination if your site uses one page for multiple customers or accounts. The extension never clicks Submit. A site can still save changes automatically.

Save supports visible, uniquely identifiable standard inputs, text areas, selected options and checked choices in the top-level document. It skips unsupported controls and recognized secrets. Changed fields, existing selections, ambiguous matches and disabled options can be skipped. Reviews support up to 100 answers with a maximum of 4,000 characters each. Use the review screen to leave out private details. **Saved values are stored locally without additional encryption.** Read the [privacy guide](PRIVACY.md) before saving.

![Workshop registration demo](docs/filled.png)

## Reproduce a bug with Playwright

On a fresh test form, choose **Fill page** and then **Playwright steps**. Review the code and select **Copy steps**. Manually saved answers are excluded from the replay code preview.

<img src="docs/steps.png" alt="Preview of the generated Playwright actions" width="324">

Paste the copied lines into a Playwright test after navigating to a fresh copy of the form. Add an assertion for the behavior you want to check. This example targets the sample form while `npm run demo` is running.

```ts
import { test, expect } from "@playwright/test";

test("workshop registration", async ({ page }) => {
  await page.goto("http://127.0.0.1:4178/");
  // Paste all six copied actions here.
  await page.getByRole("button", { name: "Check form" }).click();
  await expect(page.locator("output")).toContainText("All checks passed");
});
```

A new fill generates fresh data. The copied actions capture the actual values from the last regular fill. They omit navigation, submission, edits you made yourself and controls without a unique supported selector. Review the code before sharing or running it. Passwords and many sensitive field names are filtered, but a custom rule can still insert private data.

## Work with your app

- Click a field first to use **Fill field** or **Fill form**. **Fill page** works on the top-level page.
- Under **Settings → Custom Fields**, define how to recognize your app's field names. Use **Profiles** to override the rules for a URL pattern or select a profile in the popup.
- **Backup & Restore** exports portable rules and profiles. Inspect the file before sharing it. Dedicated password and AI settings are excluded.
- Choose from ten data locales. Name and address formats vary by locale. Some generators fall back to English.

For generated fills, use synthetic data on a test site you control. The extension dispatches ordinary input events. Websites can autosave, send messages or take other actions in response. Undo cannot reverse those effects.

## Limits

- The default settings skip populated, hidden, disabled and read-only controls, along with recognized consent checkboxes. Detection is imperfect. Check the form yourself.
- Undo covers the latest regular fill or replay on the same page. It skips controls you changed or the app replaced. Reloading discards the history.
- Start with native HTML controls. Custom widgets, embedded frames, closed shadow roots and complex validation can require manual work. Undo and Playwright export do not cover custom dropdown widgets or AI fills.
- Chrome restricts extensions on internal pages and the Chrome Web Store.
- Experimental AI options are off by default. On-device classification requires a model download. Cloud actions require a provider key and permission and can incur charges. See [Privacy](PRIVACY.md).

## Development and credits

See [Contributing](CONTRIBUTING.md) for tests and packaging and [Security](SECURITY.md) for private reports.

Form Fill Pro includes code adapted from Fake Filler 3.0.0 by Hussein Shabbir. The [MIT license](LICENSE) retains the original copyright notice. The build includes third-party notices in `THIRD_PARTY_NOTICES.txt`.
