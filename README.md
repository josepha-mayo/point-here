# Point Here
Point to an actual reading in a visual chart, open it on an independent keyboard-operated reader, and point back to a different reading in a durable reply. The sites do not share browser storage. Question text is carried only in a user-created URL fragment; anyone holding that URL can read it. Use public sample data, not confidential notes. No messages are sent automatically.

## Public demo
[Chart Desk](https://point-here-chart.joseph-mayo.chatgpt.site/) · [Evidence Reader](https://point-here-reader.joseph-mayo.chatgpt.site/)

Start in the chart with **Load sample question**. The handoff works without a key; the optional agent requires the visitor to configure a compatible model.

## Run
Run `node configure.mjs`, serve `chart/` on localhost:8765 and `reader/` on localhost:8766. The UI is usable without a model account. An optional Open Agentic Web browser runtime and typed read-only station lookup are configured on both origins. The default agent panel requires a visitor model key unless a verified serving endpoint is explicitly configured. No key belongs in the project.

1. In Chart desk, choose **Load sample question**, then **Prepare handoff**. This pins Oregon at 20:00; nothing is sent or shared automatically.
2. Open the reader link in a clean browser context, activate **Open exact reading**, then choose **Switch station**.
3. Prepare a reply and open it from a fresh context. The chart locates both anchors independently.

`node tests/protocol.mjs` checks exact resolution and malformed links. `node tests/roundtrip.cjs` accepts `PLAYWRIGHT_CORE` and `CHROMIUM` if Playwright or its browser binary lives outside this directory. The heading exposes the exact value and direction as its description, and stepping through readings keeps keyboard focus on the chosen button. Passing browser accessibility checks does not prove screen-reader speech.

### Optional agent tests
`tests/native-model.cjs` exercises native approval, actual peer reads, and the verified link shown separately from generated text. It does not need live hosting. Set the same browser variables as the round-trip test. Set `POINT_HERE_FIXTURE=1` to supply scripted model events; the sites and peer reads are real but the inference is not. Add `POINT_HERE_EXTRA=1` to verify rejection of extra draft text. Without the fixture, tests expect a local OpenAI-compatible streaming router at `http://127.0.0.1:8382/v1`, model alias `qwen3-local`, and dummy test token `local-model-only-not-a-secret`. Do not use real credentials in the harness. Use an optional argument `chart:allow`, `chart:deny`, or `reader:allow` to run one case.

The draft shortcut refreshes its own untouched suggestion when the selected reading changes. It does not replace text you edited, send a prompt, or contact the peer. Run `node tests/agent-draft.cjs` to check these behaviors and the no-key setup in Chromium.

Peer requests accept only a public station code and source hour, even following a remembered approval. The agent panel sends what you type there to the chosen provider; the question and reply editors are separate. A verified link is shown only after an exact typed read from the peer.

On phone-sized screens the optional agent settings and trace fit without horizontal scrolling. Run `node tests/compact-layout.cjs` to check controls at four compact widths. The native agent test also accepts `POINT_HERE_NARROW_WIDTH=320` for a touch interaction check.

## Data
A one-day excerpt of Rutgers Ocean Data Labs' 2017 coastal calculated air-sea CO₂ flux export, based on NSF Ocean Observatories Initiative facilities (Oregon Endurance CE02SHSM and New England Pioneer CP03ISSM). The source says it acquired the inputs on May 26, 2020; source labels are retained without assuming a timezone. Display values are converted from mol/m²/s to nmol/m²/s. Thanks to Rutgers Ocean Data Labs, the NSF Ocean Observatories Initiative and Woods Hole Oceanographic Institution OOI Program Office. NSF Cooperative Agreement No. 2244833. [Data and sign convention](https://datalab.marine.rutgers.edu/ooi-nuggets/co2-flux/) · [OOI acknowledgment and terms](https://oceanobservatories.org/how-to-use-acknowledge-and-cite-data/). Educational demonstration only. No third-party figures, sound assets or logos included. Cognizant browser runtime credits and license included in each site bundle.

### Real screen-reader check
The keyboard test above checks focus and live-region content, not speech. Run `node tests/screen-reader-speech.cjs` in a graphical Linux environment with [Guidepup Orca](https://www.guidepup.dev/docs/screen-reader-testing/testing-orca) and headed Playwright Firefox installed, for example the [Guidepup container](https://www.guidepup.dev/docs/guides/orca-docker) with Firefox added. It waits for actual Orca phrase logs at the jump and after switching stations. To test manually with NVDA/Narrator, open a chart handoff in the reader, focus “Open exact reading,” clear the speech log, and activate with Enter. Listen for Oregon, 20:00, negative 22.0 nanomoles per square metre per second, and absorption. Tab through Previous hour, Next hour, and Switch station; activate Switch station. The selected button should retain focus while the status announces New England, 20:00, 8.55 in the same units, and release. Report AT/browser versions; missing or repeated announcements are findings, not passes.

### Stage two separate sites without publishing
```sh
CHART_URL=https://chart.example.test READER_URL=https://reader.example.test node stage.mjs preview/point-here
```
Supply the two confirmed HTTPS origins when staging a release. The command writes two independent static folders, plus a checksum inventory to compare against hosting. Do not serve the inventory with either app. Keep dot directories (especially each site's `.well-known/agent-manifest.json`) when uploading. The staging command cannot publish, cannot overwrite an existing build, keeps the model visitor-key mode, and never adds a key. Do not treat a local HTTPS rehearsal or the local model as a published demo.

Before calling a hosted build ready: from a fresh signed-out browser, open both manifests and declared files without redirects; check the real MIME/CORS headers and read-only bridge; run chart → reader → chart with one exact, different reply point; decline peer consent and confirm zero contact, then allow and open the verified receipt in a fresh tab. Verify the actual visitor inference setup separately, and leave the app links working through the organizer’s judge-access window.

The manually dispatched **Native Windows screen-reader check** workflow runs the same journey with NVDA and Chromium. It is scoped to a standard public-repository runner; it does not run on pushes or private repos and uses no provider keys. The test checks actual reader phrase logs for station, unit and absorption/release. The generated browser demo remains separate.
