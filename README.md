# GSC GDh. Staff Dashboard

Quick-access dashboard for staff of the Government Services Centre – Gaafu Dhaalu Atoll.

- Live site: https://iyaash-ahmed.github.io/gsc-gdh-dashboard/
- Protected by a 4-digit PIN. The app links are stored encrypted (AES-256-GCM, key derived from the PIN with PBKDF2-SHA256, 310,000 iterations), so they cannot be read from the page source without the PIN.
- The page asks search engines not to index it.

To change the links or the PIN, regenerate `index.html` with the build script (kept outside this repo).

## Staff Directory (`/staff/`)
- Linked from the dashboard under **Office Tools**. Same 4-digit PIN; opening it from the dashboard carries the PIN over.
- Lists staff by group (Management, Officers, Associate Officers, Support Staff) with designation, email, office and mobile numbers. Search covers names, designations, emails and numbers.
- The staff list is encrypted with the dashboard PIN the same way as the dashboard links. ID card numbers are not included.
- To update the list or after changing the PIN, rebuild `staff/index.html` with `build_staff.py` (kept outside this repo with the staff data file).

## Annual Leave Planner (`/annual-leave/`)
- Linked from the dashboard under **Office Tools**. Uses the same 4-digit PIN (opening it from the dashboard carries the PIN over).
- Staff leave calendar recovered from the old annualleave.gaafudhaalu.gov.mv site. Anyone with the PIN can view, add, move and delete leave and edit the staff list.
- Data is in a Supabase database (project `gsc-annual-leave`, Singapore). The tables are not readable with the public key in `annual-leave/js/online.js`; every read and write goes through database functions that check the PIN on the server (stored as a bcrypt hash, 20 wrong attempts locks for 15 minutes).
- ID card numbers are not stored online: staff are identified by codes (S001, S002, ...).
- The staff list follows the Staff Directory (`/staff/`). Staff who have left are marked inactive rather than deleted, so their past leave is kept; they are hidden unless **Show inactive** is ticked.
- If the dashboard PIN changes, reset the planner PIN in the Supabase SQL editor, then unlock the planner once with the new PIN:
  `update public.app_settings set pin_hash = null, claim_until = now() + interval '1 day' where id = 1;`
- Source for the full app (ASP.NET Core version and database schema): https://github.com/Iyaash-Ahmed/annual-leave-planner

