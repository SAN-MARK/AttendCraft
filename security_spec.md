# AttendStack Firestore Security Specification

## 1. Data Invariants
1. **User Isolation & PII Protection**: `/users/{userId}` and all nested subcollections (`workspace`, `subjects`, `timetableSlots`, `attendanceLogs`, `odRequests`, `rosterStudents`, `alerts`, `exports`, `badges`, `chatMessages`) are strictly owned by `userId` (`request.auth.uid == userId && request.auth.token.email_verified == true`). No other user may read, list, create, update, or delete another user's records.
2. **Master Gate Parent Existence**: Every subcollection document creation under `/users/{userId}/...` requires `existsAfter(/databases/$(database)/documents/users/$(userId))`, ensuring no orphaned subcollection records can exist without a parent user account document.
3. **Immutable Ownership & Timestamps**: `ownerId` and `createdAt` cannot be modified after creation (`incoming().ownerId == existing().ownerId`, `incoming().createdAt == existing().createdAt`). `createdAt` and `updatedAt` must equal `request.time`.
4. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars).
5. **PII-Free Shareable Timetable URLs**: `/sharedTimetables/{shareId}` allows `get` by exact `shareId` only (`allow list: if false` prevents scraping) and strictly forbids PII fields via `hasOnly(...)` schema allowlisting. Only the verified creator (`existing().ownerId == request.auth.uid`) may update or delete a shared timetable.
6. **OD Request Terminal State Lock**: Once an `odRequests` document transitions to `approved` or `rejected`, updates are locked.

## 2. The "Dirty Dozen" Attack Payloads (Expected: `PERMISSION_DENIED`)
1. **Cross-User Read (`GET /users/victimUid`)**: Authenticated as `attackerUid` reading `users/victimUid` -> Denied (`isOwner` fails).
2. **Unverified Email Write (`CREATE /users/uid1`)**: `request.auth.token.email_verified == false` -> Denied (`isVerifiedUser` fails).
3. **Shadow Field Injection (`CREATE /users/uid1/subjects/sub1`)**: Payload includes extra key `isAdmin: true` -> Denied (`keys().hasOnly(...)` fails).
4. **Owner Spoofing (`CREATE /users/uid1/attendanceLogs/log1`)**: Path `uid1`, `ownerId: "victimUid"` -> Denied (`data.ownerId == userId` fails).
5. **ID Poisoning (`CREATE /users/uid1/subjects/bad..id$`)**: Invalid document ID with non-alphanumeric chars or >128 bytes -> Denied (`isValidId` fails).
6. **Client-Forged Timestamp (`CREATE /users/uid1/subjects/sub1`)**: `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> Denied.
7. **Immutable Field Tampering (`UPDATE /users/uid1/odRequests/od1`)**: Modifying `createdAt` or `ownerId` -> Denied.
8. **Terminal State Mutation (`UPDATE /users/uid1/odRequests/od1`)**: Changing `status` when `existing().status == 'approved'` -> Denied.
9. **Blanket List Scraping (`LIST /users` or `LIST /sharedTimetables`)**: Attempting collection query on `/users` or `/sharedTimetables` -> Denied (`allow list: if false`).
10. **Shared Timetable Hijack (`UPDATE /sharedTimetables/tt1`)**: Authenticated as `attackerUid` updating `ownerId: victimUid`'s timetable -> Denied.
11. **Shared Timetable PII Leak (`CREATE /sharedTimetables/tt1`)**: Adding `email` or `register_no` field -> Denied (`keys().hasOnly(...)` fails).
12. **Denial-of-Wallet Oversized String / Array (`CREATE /users/uid1/chatMessages/m1` or `CREATE /sharedTimetables/tt1`)**: `text.size() > 4000` or `slots.size() > 84` -> Denied.
