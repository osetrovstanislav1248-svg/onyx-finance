# ONYX Finance Cloud Backup setup

1. Create a Supabase project on the Free plan.
2. Run `supabase/onyx-cloud-backup.sql` in SQL Editor.
3. Enable Email/Password authentication.
4. Set the public Project URL and Publishable/anon key in the app configuration. Never put service_role or secret keys in browser code.

Financial data is encrypted on-device with AES-256-GCM. The encryption key is derived with PBKDF2-HMAC-SHA-256 (310,000 iterations) from a separate recovery phrase (minimum 12 characters) and random salt. The phrase is never sent to Supabase. If it is lost, the cloud copy cannot be decrypted. Keep a separate downloaded JSON backup.

This is designed for the Supabase Free plan, but quotas, inactivity pauses and service terms are controlled by Supabase and can change. No paid features are required. Do not announce cloud backup as active until the project is configured and signup, sync, restore on a clean device, and offline recovery have been tested.
