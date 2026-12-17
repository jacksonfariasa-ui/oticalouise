# Performance optimization
- [x] Audit routes, data access, assets, rendering and reported error.
- [x] Improve cached reads, navigation, polling and heavy table rendering without changing business rules.
- [x] Fix resource cleanup and redundant work.
- [x] Verify regression tests and authenticated desktop/mobile navigation.

# Pupilômetro Virtual
- [x] Preserve the current visual design and add searchable records with DP, DNP, height and marked-photo viewing.
- [x] Implement local face/iris tracking, camera switching, countdown, photo fallback and calibration modes.
- [x] Add draggable measurement references, zoom and mandatory operator review before persistent saving.
- [x] Verify 50 tests, desktop/mobile photo flows, persistent save/view/delete and simulated live-camera capture.

# Pupilômetro capture corrections
- [x] Separate the centered dark preview from the action bar and keep the guide inside it.
- [x] Add native-photo fallback, specific camera errors and full-resolution frame capture.
- [x] Verify desktop/mobile layout, simulated camera switching and image review in both calibration modes.

# Focus NFe authentication
- [x] Confirm the provider errors, saved environment and current Basic Auth construction without exposing credentials.
- [x] Separate homologation/production tokens and preserve the existing credential only in its selected environment.
- [x] Correct host selection for historical notes and add a no-issuance connection test.
- [x] Run focused tests and verify the fiscal configuration flow.
- [ ] Owner must supply valid Focus NFe credentials for each environment; the saved production credential is still rejected by Focus NFe.

# Selected access-control findings
- [x] Identify only the six selected permissive access rules and their application flows.
- [x] Restrict customer, sales, invoice, branch and operational-data access by role or owner.
- [ ] Keep public branding available without exposing administrative company contacts.
- [ ] Verify the new rules and mark only the selected findings as fixed.
