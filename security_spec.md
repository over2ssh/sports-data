# Security Specification & Threat Model

## 1. Data Invariants
1. **Default Deny**: Any collection not explicitly matched (`/registrations`, `/schoolSummaries`, `/studentMergeIndex`, `/schoolEventSlots`, `/counters`, `/admins`, `/eventResults`, `/winnerDetails`) is strictly denied for both read and write.
2. **PII Isolation & Admin-Only Registration (`/registrations` vs `/eventResults`, `/winnerDetails`, `/schoolSummaries`, `/studentMergeIndex`, `/schoolEventSlots`)**: Adding, updating, reading, listing, and deleting student registrations in `/registrations/{registrationId}` and writing `/eventResults/{resultId}` are strictly Admin-only (`isAdmin()` / `isBootstrappedAdmin()`). Public visitors only see the Winner Details portal, which reads `/eventResults` (validated by `bibNumber >= 101`) and `/winnerDetails/{winnerId}` (keyed by winner `registrationId`).
3. **Winner Additional Details (`/winnerDetails/{winnerId}`)**:
   - Creating a `/winnerDetails/{winnerId}` document (public Final Submit) requires `winnerId == incoming().registrationId` and verifies via `exists()`/`get()` that the referenced `/eventResults/{eventResultId}` exists and matches `registrationId`, `bibNumber`, `schoolName`, and `studentName` (preventing fabricated records or editing read-only winner/event fields).
   - `fatherName` rejects lowercase ASCII characters (`^[^a-z]*$`) and `penNumber` strictly requires an 11-digit numeric string (`^\d{11}$`). CWSN certificate upload fields are disallowed on all new/updated `/winnerDetails` documents.
   - Updating or deleting `/winnerDetails/{winnerId}` strictly requires `isAdmin()`, and Admin updates restrict mutations to `['fatherName', 'penNumber', 'schoolName', 'studentName', 'bibNumber', 'updatedAt']` (plus removing legacy `cwsnCertificate*` keys if present).
4. **Admin-Only Additive Event Merge**: Updates to `/registrations/{registrationId}` and `/studentMergeIndex/{studentKey}` require `isAdmin()`, preserve `createdAt` and `submissionBatchId`, and update `updatedAt == request.time`.
5. **Strict Schema Enforcement**:
   - All writes to `/registrations/{registrationId}` require `isAdmin()` and must pass `isValidRegistration(incoming())`, enforcing exact key allowlists (`hasAll` + `hasOnly`), field types, string size bounds, enum membership, strict DOB-per-group rules (`A >= 2019-01-01`, `B 2017-01-01..2018-12-31`, `C 2015-01-01..2016-12-31`, `D/E` unrestricted), gender-per-group locks (`D -> Boys`, `E -> Girls`), event allowlists per group (`A` has `Yoga` only; `B/C` have `Yoga` and `Gymnastics` separately; `D/E` use `50m_race` and `Cricket Ball Throw`), and the Yoga/Gymnastics single-event rule.
   - All writes to `/schoolSummaries/{schoolId}` require `isAdmin()` and must pass `isValidSchoolSummary(incoming())`, enforcing non-negative integer counts, `boys + girls == totalStudents`, `groupA + groupB + groupC + groupD + groupE == totalStudents`, `totalEventEntries >= totalStudents && totalEventEntries <= totalStudents * 2`, and `updatedAt == request.time`.
   - All writes to `/schoolEventSlots/{slotKey}` require `isAdmin()` and must pass `isValidSchoolEventSlot(incoming())`, enforcing single-student-per-school `(group, gender, eventId)` slot locks.
   - All writes to `/eventResults/{resultId}` are Admin-only, must pass `isValidEventResult(incoming())` (including optional `studentClass` in `Class PP`..`Class V`), and on create must reference an existing `/registrations/{registrationId}` document whose `bibNumber` matches `incoming().bibNumber`.
6. **Atomic Sequential BIB Allotment & Admin-Only Counter**:
   - Every new registration `create` requires `isAdmin()` and must assign `bibNumber >= 101` atomically inside a transaction with `/counters/bib`, enforced by `existsAfter` + `getAfter`.
   - All reads and writes to `/counters/{counterId}` require `isAdmin()` (`allow delete: if false`).
7. **Immutable Metadata & Server Timestamps**: `createdAt` and `updatedAt` must equal `request.time` on creation. On update, `createdAt` and `submissionBatchId` are immutable and `updatedAt` must equal `request.time`.
8. **No `get()`/`exists()` in `allow list`**:
   - `/registrations`, `/studentMergeIndex`, `/schoolEventSlots`, `/counters`, and `/admins` `allow list` use `isBootstrappedAdmin()` token claim checks (`email == 'over2ssh@gmail.com' && email_verified == true`) with zero database lookups.
   - `/schoolSummaries` `allow list` validates `resource.data.totalStudents >= 0`, and `/eventResults` and `/winnerDetails` `allow list` validate `resource.data.bibNumber >= 101` with zero database lookups.

## 2. Adversarial Payloads ("Dirty Dozen")
1. **Shadow Field Injection on Create**: `{ ...validReg, isAdmin: true }` -> Rejected by `keys().hasOnly(...)`.
2. **Unverified Admin Email Spoof**: Signed-in user with `email: 'over2ssh@gmail.com'` and `email_verified: false` attempting `list`/`update`/`delete` -> Rejected by `email_verified == true`.
3. **Group-A DOB Violation**: `{ ...validGroupA, dateOfBirth: '2018-12-31' }` -> Rejected by `dateOfBirth >= '2019-01-01'`.
4. **Group-B DOB Violation**: `{ ...validGroupB, dateOfBirth: '2016-12-31' }` -> Rejected by `dateOfBirth >= '2017-01-01'`.
5. **Group-C DOB Violation**: `{ ...validGroupC, dateOfBirth: '2014-12-31' }` -> Rejected by `dateOfBirth >= '2015-01-01'`.
6. **Yoga/Gymnastics + Second Event Bypass**: `{ ...validReg, group: 'B', events: ['yogasana', 'gymnastics'] }` or `{ ...validReg, group: 'A', events: ['yogasana', '75m_race'] }` -> Rejected by `((!('yogasana' in data.events) && !('gymnastics' in data.events)) || data.events.size() == 1)`.
7. **Non-Admin PII/BIB Tamper via Registration Update**: Non-admin attempting to update `studentName`, `bibNumber`, or replace `events` on `/registrations/{id}` -> Rejected by `affectedKeys().hasOnly(['events', 'updatedAt'])` and `events.hasAll(existing().events)`.
8. **Disallowed Event for Group-D**: `{ ...validReg, group: 'D', gender: 'Boys', events: ['100m_race'] }` -> Rejected by `events.hasOnly(['50m_race', 'cricket_ball_throw'])`.
9. **BIB Spoofing Without Counter Increment**: Creating `/registrations/r1` with `bibNumber: 101` without atomically incrementing `/counters/bib` -> Rejected by `existsAfter`/`getAfter` check.
10. **Summary Tampering Without Registration Batch**: Non-admin inflating `totalStudents` in `/schoolSummaries/test_school` without incrementing `/counters/bib` -> Rejected by `isBibCounterIncrementedInBatch()`.
11. **Student Merge Index Enumeration**: Public user attempting `getDocs(collection(db, 'studentMergeIndex'))` -> Rejected by `allow list: if isBootstrappedAdmin()`.
12. **Document ID Poisoning**: Creating `/studentMergeIndex/bad$id!` or `/registrations/bad$id!` -> Rejected by `isValidId(...)`.
