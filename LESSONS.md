# OpsHelm OS - Lesson Bank

Every mistake corrected in this project is logged here so it never repeats.

---

## Lesson 001 - Variant B tab not showing message body
**Date:** 2026-04-09
**What happened:** Variant A and B templates for Day 1 were rendered as side-by-side cards. The user expected to click a tab to switch between variants and read the full message body, but the layout did not reflect that.
**Fix applied:** Replaced the card grid with a proper Variant A / Variant B tab switcher inside each Day section. Each tab shows the full message body (no truncation).
**Rule going forward:** When there are exactly two variants of the same thing, always render them as tabs, not side-by-side cards.

---

## Lesson 002 - Tokens had no real values behind them
**Date:** 2026-04-09
**What happened:** The tokens `{{signup_link}}` and `{{sender_name}}` existed in templates and were shown as insertable tokens, but the user was never given a place to enter their actual values (their name and their brand signup URL). The system auto-generated a guessed signup URL from the brand name, which was not a real link.
**Fix applied:** Built a Settings page where the user enters their sender name (saved to Supabase auth metadata so it persists) and their signup link per brand (saved to localStorage keyed by brand ID). Both values are now read in resolveTokens() in Outreach.tsx and FollowUps.tsx.
**Rule going forward:** Every token that appears in a template must have a clear, user-facing input somewhere in the app. Never auto-generate values that the user has not confirmed. If a value is missing, show a clear warning rather than a silent fallback.

---

## Lesson 003 - Landing page logo was an image file (small and boxed)
**Date:** 2026-04-09
**What happened:** The landing page nav used the /opshelm-logo-full.png image file, which appeared small and visually inconsistent with the auth page logo (which uses a Crosshair icon + bold "OpsHelm OS" text + tagline).
**Fix applied:** Replaced the image with the same styled text logo used on the auth page: cyan Crosshair icon in a rounded square, "Ops" in white + "Helm OS" in cyan, and "control your growth engine." as a subtitle.
**Rule going forward:** Never use an image file for a text-based brand name. Always use the canonical text + icon treatment across all pages for consistency.

---

## Lesson 004 - No delete button on templates
**Date:** 2026-04-09
**What happened:** Once a template message was saved, there was no way to delete it. The user could not remove a wrong message and start over.
**Fix applied:** Added a red Delete button to every template card, with a confirmation prompt before permanent deletion.
**Rule going forward:** Every entity the user creates (template, lead, campaign, etc.) must have a delete option visible in the UI.

---

## Lesson 006 - Supabase templates table has no DELETE RLS policy
**Date:** 2026-04-09
**What happened:** The Supabase `templates` table had RLS policies for SELECT, INSERT, and UPDATE but no DELETE policy. Every delete call silently succeeded (no error returned) but nothing was removed, so the template reappeared on the next fetch.
**Root cause:** This project was copied from a Lovable/GitHub project. The original migration created separate per-operation policies and missed DELETE. The Supabase account is unknown so we cannot add the policy or get a service role key.
**Fix applied:** Implemented a localStorage workaround. Deleted template IDs are saved under `opshelm_deleted_templates`. On every fetch, the returned rows are filtered against this set. The Supabase delete is still attempted in the background (fire and forget) so if the policy is ever added later it will clean up correctly.
**Rule going forward:** When setting up Supabase RLS for a new table, always check all four operations: SELECT, INSERT, UPDATE, DELETE. Use `for all` unless operations need different rules. If the Supabase account is unknown, use a localStorage soft-delete as a workaround and log a note here.

---

## Lesson 005 - No em dashes anywhere in the product
**Date:** 2026-04-09
**What happened:** Em dashes were used throughout the UI in labels, headings, sentences, and data fallbacks. The user explicitly does not want them used anywhere in the product.
**Fix applied:** Replaced every em dash across all source files. Labels now use a colon (e.g. "Day 1: Initial Outreach"). Sentences use a period or comma where a pause was needed. Data fallbacks use a plain hyphen (-).
**Rule going forward:** Never use em dashes anywhere in the product. Use a colon, period, comma, or plain hyphen (-) depending on context. This applies to all visible UI text, placeholders, toast messages, badges, labels, and code comments.

---
