# Veyra owner access

Visit /admin over HTTPS. The single seller ID in SERVER_LOGS_ADMIN_ID is the owner identity, independent of the log visibility flag. Treat this setting as privileged. Never change it to delegate log access. Verify it points to your account before enrolling. Missing or malformed IDs disable owner operations.

Choose **First time? Set up owner access**, enter your existing studio email and studio password, choose a different admin password of at least 16 characters, then enter a fresh code from your existing studio Authenticator. Save both passwords in a password manager. Setup is available only once. There is no default password. Use your admin password and a fresh app code for subsequent owner sign-ins. A new sign-in replaces the previous 15-minute owner session.

## Recovery

1. The seller chooses **Recovery** on the main sign-in page, then **Lost your recovery key or authenticator?**. A pending request lasts 24 hours. The response never confirms registration.
2. Verify identity through a trusted independent channel. Studio email is an unverified identifier. Reject suspicious requests.
3. Approve with a new app code. Deliver the one-use link directly over a verified private channel. No email is sent automatically. Never paste it in a ticket, log or shared chat. If it leaks, find the account under **Accounts** and revoke the link.
4. Open the link in a new tab. The seller has 15 minutes to finish enrolling a new password and Authenticator, and must store the new recovery key. Approval alone leaves the old login valid. Completion revokes old sessions and preserves the account ID and shop data.

Email changes affect studio sign-in only. Verify ownership and the new address independently. Changing email ends sessions, cancels recovery links and keeps the existing Authenticator entry, which may still show the old email. Changing the owner's email requires signing in again.

The owner cannot approve their own lost-factor request. For lost owner credentials, use a trusted infrastructure operator with independent identity verification. The legacy seller CLI reset immediately clears seller credentials and does not reset the separate admin password.
