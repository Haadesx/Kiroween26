# TabQuest — demo video script (final, 2:59)

The submitted video is an animated explainer (HyperFrames, 1920×1080, 30 fps) narrated by an ElevenLabs voice,
with ElevenLabs-generated music and sound effects. Product scenes are rebuilt from the real fixtures' copy. Four
parts are real footage: the live app replaying Cursed Checkout, the Monaco recording made with `scripts/broll-real`,
Kiro's recorded red → green run (`docs/kiro-evidence/g32-red-green.cast`) beside its hook log, and two Kiro Crew
screenshots of TabQuest Patrol (`docs/kiro-evidence/g55-*.jpg`). Thirteen scenes, 178.8 s, under the 3:00 limit.
The end card credits Varesh (@Haadesx) and Mudit (@MuditxGarg).

Sources for the statistics in *How common it is*:
- WHO, Disability fact sheet (2023): about 1.3 billion people, 1 in 6 worldwide, live with significant disability —
  <https://www.who.int/news-room/facts-in-pictures/detail/disabilities>
- UK Government Digital Service, accessibility monitoring of public-sector websites 2022–2024: 64% of the sites
  checked failed on keyboard access — <https://www.gov.uk/government/publications/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024/accessibility-monitoring-of-public-sector-websites-and-mobile-apps-from-2022-to-2024>

---

## 1. A shop that passes the checker · 0:00.0–0:08.4

This online shop passes an automatic accessibility checker. But if you only use a keyboard, you can't buy anything here.

## 2. Stuck in the pop-up · 0:08.4–0:26.2

Many people can't use a mouse, so they move through a page with the Tab key. I tab to Checkout and press Enter. A pop-up opens, and the keyboard is stuck inside it. Escape does nothing. Only a mouse can close it. The checker missed this, because it never presses a key.

## 3. How common it is · 0:26.2–0:36.5

One in six people worldwide lives with a disability. And in UK government checks, almost two in three public websites failed keyboard users.

## 4. What TabQuest does · 0:36.5–0:51.4

So we built TabQuest. You give it a goal, which here is a placed order. It opens the page in a real browser and tries every path it can, using only Tab, Shift and Tab, Enter, Space, and Escape.

## 5. The red room (real recording of the live app) · 0:51.4–1:02.3

The light shows where the keyboard is. When TabQuest finds a spot that no key can leave, it turns that room red and explains what happened in plain words.

## 6. A loop with an exit is fine · 1:02.3–1:16.2

Not every loop is a problem. This settings window keeps the keyboard inside while it's open, which is correct. But Escape closes it and takes you back to where you were, so TabQuest colors it purple, not red.

## 7. The fix, and a test that keeps it fixed · 1:16.2–1:29.8

Here is the shop after the fix. Escape closes the pop-up, and the order goes through. TabQuest also turns each problem into an automated test that fails on the broken shop and passes on the fixed one.

## 8. Real code: Monaco (real recording) · 1:29.8–1:48.9

This is Monaco, the editor inside VS Code, exactly as it's published. Once a keyboard user tabs into it, Tab only adds spaces, and no key gets them out. TabQuest finds the trap and marks it on the real page. Turn on Monaco's own Tab setting, and the trap is gone.

> Scope of "no key": the line above is the narration as recorded. It means none of the five keys TabQuest tests (Tab, Shift+Tab, Enter, Space, Escape). Monaco documents its own escape, the "Toggle Tab Key Moves Focus" action (Ctrl+M in VS Code), which is outside that set; see `examples/real-world/monaco-tab-trapping/README.md`.

## 9. How it decides · 1:48.9–2:06.9

How does it decide? Every key press moves the keyboard from one spot to another. A trap is a group of spots that no key can leave. We tested that rule a hundred and forty thousand ways. When TabQuest can't be sure, it says so instead of guessing.

## 10. Built with Kiro (real Kiro CLI recording and hook log) · 2:06.9–2:25.5

We built TabQuest with Kiro. Here, Kiro follows our written bug-fix spec, and each time it saves, a hook replays our recordings. They pass. Kiro removes the Escape fix, and they fail. Kiro writes the fix back from the spec, and they pass again.

## 11. Accessible itself · 2:25.5–2:35.1

TabQuest is accessible too. Everything in the map is also written out as text for screen readers, and you can try the shop yourself, right on the page.

## 12. Use it in GitHub and in Kiro Crew (real Kiro Crew screenshots) · 2:35.1–2:51.6

Add TabQuest to your GitHub project, and it checks every change before it's merged. In Kiro Crew, our TabQuest Patrol app runs the same audit and reports what changed. It won't replace a full accessibility review, but it catches what scanners miss.

## 13. Close · 2:51.6–2:58.8

This is TabQuest. It finds where keyboard users get stuck, before they do.
