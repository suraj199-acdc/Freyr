# FREYR DIGITALS — Supabase-connected static website

This project is plain HTML, CSS and JavaScript. It is designed for GitHub Pages and uses Supabase for authentication, database content and image storage.

## Files
- `index.html`, `style.css`, `script.js`: public website.
- `supabase-config.js`: Supabase project URL and browser-safe publishable key.
- `freyr-app.css`: styles for login, reviews and account controls.
- `admin/index.html`, `admin/admin.css`, `admin/admin.js`: owner dashboard at `/admin/`.

## Before publishing
1. In Supabase, confirm the SQL schema and storage policies from the setup steps have succeeded.
2. In Supabase Authentication → URL Configuration, set **Site URL** to your GitHub Pages URL, e.g. `https://YOUR-GITHUB-USERNAME.github.io/Freyr/`. Add that same URL and `https://YOUR-GITHUB-USERNAME.github.io/Freyr/**` to Redirect URLs if needed. For a custom domain, add it too.
3. The `supabase-config.js` file contains the project URL and publishable key. A publishable key is intended for browser use; never add a `service_role` or secret key to this repository.
4. Upload all files and folders to the root of your GitHub repository, preserving the `admin` folder. Commit and push to the branch configured for GitHub Pages.
5. Open the deployed website, create an account with your owner email, and log in. The account must have `role = 'admin'` in `public.profiles` (the earlier setup step does this).
6. Visit `https://YOUR-GITHUB-USERNAME.github.io/Freyr/admin/` to manage the site.

## How it works
- Visitors can view public services, published portfolio items, active team members and approved reviews.
- Visitors need an account to submit project requests or reviews.
- Reviews remain private/unpublished until an admin approves them.
- Admins can manage services, portfolio items, team members, reviews and request statuses.
- Uploaded portfolio/team images go to the public `freyr-media` Storage bucket. Public viewing is enabled; only admins can upload/update/delete through the supplied policies.

## Notes
- This site does not store passwords itself; Supabase Auth handles authentication.
- The Supabase publishable key is not a secret. Database and Storage access are protected by Row Level Security policies.
- Use the Supabase dashboard to manage users and verify admin roles. Never expose a Supabase secret/service-role key in frontend code.
- GitHub Pages is static hosting; the admin dashboard is a folder route (`/admin/`), not a server-side route.
