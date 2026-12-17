# Changelog

Dated log of AI session work, newest first. Append a short entry at the end
of every significant session and commit it.

## 2026-12-18

- Full app audit: fixed 10 bugs — shelf-delete Dexie crash + zone/shelf
  tombstones, qty rounding (2 dp), dead imperial setting (now converts),
  Escape closing nested modals, barcode-only identify path, UTC restock
  dates, seed overwriting settings, file-input re-select, shopping-list
  duplicates.
- New receipt feature: scan/upload receipt → AI extraction (or manual
  "Type items") → editable confirm → add to stock or shopping list;
  recent-receipts history with re-add; receipts in Gist sync (no photos) +
  JSON backup; "Receipt scan" row in Settings → AI routing.
- QoL: stock status filter chips + sort (recent/name/expiry), manual
  barcode entry in scanner, Enter-to-save item form, receipt price chips.
- 4 commits (`fix`, `feat(receipt)`, `feat(stock)`, `test`) pushed to
  `main`; live Pages bundle verified.
- User authorized direct pushes to `main` for this workspace — see
  [[Deploy & Live Pushes]].
