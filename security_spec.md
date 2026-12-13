# Security Specification & Hardening Audit

## 1. Data Invariants
1. Every `Classroom` document at `/classrooms/{classId}` must have `ownerId == request.auth.uid`, valid verified email (`request.auth.token.email_verified == true`), and strict bounded arrays (`students.size() <= 60`, `tabs.size() <= 12`).
2. Every `DailyArchive` document at `/classrooms/{classId}/archives/{archiveId}` must belong to an existing parent `/classrooms/{classId}` whose `ownerId == request.auth.uid`.
3. `createdAt` is always `request.time` on creation and immutable on updates. `updatedAt` is always `request.time` on creation and updates.
4. `ownerId` and `classId` are immutable after creation.
5. No shadow/unlisted keys are allowed on create (`keys().hasAll(...) && keys().hasOnly(...)`) or update (`affectedKeys().hasOnly(...)`).
6. Every `AttendanceRecord` document at `/classrooms/{classId}/attendance/{recordId}` must belong to an existing parent `/classrooms/{classId}` whose `ownerId == request.auth.uid`, enforce `type in ['EXPERIENCE', 'SICK', 'UNEXCUSED']`, valid `YYYY-MM-DD` date, and bounded `note.size() <= 120`.
7. Every `AssessmentUnit` document at `/classrooms/{classId}/assessments/{unitId}` must belong to an existing parent `/classrooms/{classId}` whose `ownerId == request.auth.uid`, enforce `subject.size() <= 30`, `unitName.size() <= 50`, `maxScore` in `1..1000`, `order` in `0..10000`, and `scores.size() <= 60`.

## 2. Adversarial Payloads Tested ("Dirty Dozen")
1. Unauthenticated read/write on `/classrooms/user1` -> `PERMISSION_DENIED`
2. Unverified email (`email_verified: false`) writing `/classrooms/user1` -> `PERMISSION_DENIED`
3. Spoofed `ownerId` (`ownerId: "victim"`) on create -> `PERMISSION_DENIED`
4. Shadow field injection (`isAdmin: true`) on create or update -> `PERMISSION_DENIED`
5. Oversized ID poisoning (`classId` > 128 chars or invalid chars) -> `PERMISSION_DENIED`
6. Oversized `students` array (> 60 elements) -> `PERMISSION_DENIED`
7. Oversized `tabs` array (> 12 elements) -> `PERMISSION_DENIED`
8. Invalid `pinCode` (`"abcd"` or `"12345"`) -> `PERMISSION_DENIED`
9. Client-forged `createdAt` / `updatedAt` timestamp != `request.time` -> `PERMISSION_DENIED`
10. Mutating immutable `ownerId` or `createdAt` during update -> `PERMISSION_DENIED`
11. Orphaned `DailyArchive` or `AttendanceRecord` creation where parent `/classrooms/{classId}` does not exist or belongs to another user -> `PERMISSION_DENIED`
12. Blanket `list` query or invalid `AttendanceRecord.type` (`"UNKNOWN"`) / oversized `note` (> 120 chars) -> `PERMISSION_DENIED`
