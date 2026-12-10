# Security Specification — Road to Sub-4H Maratón

## 1. Data Invariants

1. Every document belongs strictly to a single authenticated and email-verified user (`request.auth.uid == userId` and `request.auth.token.email_verified == true`).
2. `UserProfile` at `/users/{userId}` contains PII (`email`) and must never be readable or listable by any user other than the owner (`isOwner(userId)`).
3. Subcollection documents under `/users/{userId}/...` cannot exist without a valid parent `/users/{userId}` document (`exists(/databases/$(database)/documents/users/$(userId))`).
4. `ownerId` and `createdAt` are immutable once created.
5. `createdAt` and `updatedAt` must always equal `request.time` (server timestamp).
6. All document IDs (`userId`, `docId`, `settingId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
7. Every string field is bounded by `maxLength` and numeric fields are bounded to realistic athletic ranges.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)

1. **Unauthenticated read/write**: Unauthenticated client reading `/users/u1/sessionResults/w1-s1`.
2. **Unverified email write**: Authenticated user with `email_verified: false` creating `/users/u1`.
3. **Cross-user PII read**: User `u2` reading `/users/u1` (contains `email`).
4. **Cross-user subcollection write**: User `u2` writing `/users/u1/sessionResults/w1-s1`.
5. **Identity spoofing**: User `u1` creating `/users/u1/sessionResults/w1-s1` with `ownerId: "u2"`.
6. **Immutable field mutation**: User `u1` updating `/users/u1` changing `createdAt` or `uid`.
7. **Shadow field injection**: User `u1` updating `/users/u1/sessionResults/w1-s1` with an extra ghost field `isAdmin: true`.
8. **Timestamp forgery**: User `u1` creating `/users/u1/sessionMoves/w1-s1` with client-supplied `updatedAt` instead of `request.time`.
9. **ID poisoning**: User `u1` writing `/users/u1/sessionResults/bad:id:with:colons` or a 200-char docId.
10. **Unbounded array / wrong element type**: User `u1` writing `zones: ["invalid"]` or `zones: [1,2,3,4,5,6]` to `sessionResults`.
11. **Value poisoning / out-of-range**: User `u1` updating `km: -50` or `source: "hacked"` on `sessionResults`, or `totalWeeks: 99` / `trainingDays: [0,1,2,3,4,5,6,7]` on `runnerProfiles`.
12. **Blanket list scraping**: User `u2` running a list query on `/users/u1/sessionResults` or `/users/u1/runnerProfiles`.

