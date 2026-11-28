# Security Specification — VCT Sim 2027 Community Feedback

## 1. Data Invariants
1. Every document in `/feedback/{feedbackId}` must have a valid alphanumeric/underscore/hyphen ID (`<= 128` chars) and strictly match the `FeedbackItem` blueprint keys (`hasAll` + `hasOnly`).
2. `authorUid` must equal `request.auth.uid` on creation and remain immutable on every update.
3. Only authenticated users with verified emails (`request.auth.token.email_verified == true`) can create, edit, or delete feedback.
4. No PII (emails, phone numbers, addresses) is ever stored in `/feedback`.
5. `createdAt` and `updatedAt` must strictly match server `request.time`; `createdAt` is immutable.
6. New feedback must start with `status == "open"` and `visibility == "public"`.
7. Only the bootstrapped admin (`pvalentino281@gmail.com` with verified email or `/admins/{uid}`) may transition `status` (`open` -> `reviewed` -> `resolved`).
8. Once `status == "resolved"` (terminal state), non-admin authors cannot modify the feedback document.
9. `allow list` on `/feedback` enforces `resource.data.visibility == "public"` directly in rules without relying on client trust or `get()` calls.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)
1. **Unauthenticated Create**: Create `/feedback/fb_1` without `request.auth`.
2. **Unverified Email Create**: Create `/feedback/fb_2` with `email_verified: false`.
3. **Identity Spoofing**: Create `/feedback/fb_3` with `authorUid: "other_user_uid"`.
4. **Shadow Field Injection**: Create `/feedback/fb_4` including extra ghost field `isAdmin: true`.
5. **Status Shortcutting on Create**: Create `/feedback/fb_5` with `status: "resolved"`.
6. **Client Timestamp Forgery**: Create `/feedback/fb_6` with backdated `createdAt`.
7. **ID Poisoning**: Create `/feedback/../../etc/passwd` or 200-char ID.
8. **Payload Exhaustion (DoW)**: Create `/feedback/fb_8` with 5000-char `message`.
9. **Unauthorized Status Escalation**: Non-admin author updates `status` to `"reviewed"`.
10. **Terminal State Tampering**: Author edits `message` after admin marked `status: "resolved"`.
11. **Cross-User Edit / Delete**: Non-admin user updates or deletes another user's feedback.
12. **Admin Privilege Escalation**: User attempts to write `/admins/{uid}` directly.
