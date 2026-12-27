# SkyFletch

Design, test-fly and build model rockets in the browser. These files are the whole site.

## 1. Put it online
1. Make a GitHub account with a username that is **not your real name**. The username is part of your free web address.
2. In GitHub, open Settings > Emails and turn on "Keep my email addresses private". Turn on two-factor sign-in under Password and authentication.
3. Create a new public repository and upload every file in this folder, including the `vendor` folder.
4. In the repository, open Settings > Pages. Under "Branch" choose `main` and `/ (root)`, then Save.
5. Wait a minute and refresh. GitHub shows your web address, such as `https://rocketuser.github.io/skyfletch/`.

If you buy your own web address, pick a seller that includes free WHOIS privacy and turn it on, or your name and home address can be looked up.

## 2. Accounts and the gallery
The database is set up and `config.js` points to it. Two settings live in the Supabase dashboard:
- Authentication > Sign In / Providers > Email: "Confirm email" is off until an email sender is connected (see below).
- Authentication > URL Configuration: Site URL and Redirect URLs hold the site's web address.

To start again with a different Supabase project, run all of `schema.sql` once in its SQL Editor, set the two settings above, and copy its address and **publishable** key into `config.js`.

**Never** put a secret key (`sb_secret_...`) or `service_role` key in these files, a message or a screenshot. It opens the whole database. The publishable key is meant to be public.

### Emails
Until an email sender is connected, Supabase only emails people on your own Supabase team, so other visitors cannot reset a forgotten password. To connect a free one:
1. Make a new Gmail account just for the site, with a name and address that do not show your real name. Turn on 2-Step Verification, then make an app password at myaccount.google.com/apppasswords.
2. In Supabase, open Authentication > SMTP and turn on custom SMTP. Sender email and username: the new Gmail address. Sender name: SkyFletch. Host: `smtp.gmail.com`. Port: `465`. Password: the app password.
3. Try "Forgot your password?" on the site. Once the email arrives, turn "Confirm email" on.

The app password belongs only in Supabase, never in these files.

### Looking after the gallery
Reports appear in Table Editor > reports. To take a rocket down, open it in the designs table and set `hidden` to true. To remove a person, delete them in Authentication > Users.

## What protects the site
- Passwords go straight to Supabase, which stores them scrambled. They never reach these files or you.
- Database rules let each person read and change only their own rockets. The public sees only shared rockets and usernames, never emails.
- The pages may only run their own code and may only talk to this site and Supabase.
- Rockets opened from the gallery or a file are checked and cleaned first.
- No ads, no tracking, and no outside fonts or scripts.

No site is impossible to break into. Keep two-factor sign-in on, and keep only what you need.

## Importing CAD files
People can open STEP, IGES, BREP, STL, OBJ, 3MF and OpenRocket files with the Import CAD button. The files are read on their own device and are never uploaded. STEP, IGES and BREP use `vendor/occt-import-js.wasm` (8 MB), which loads only when someone picks one of those files.

## Try it on your computer
Run `python3 -m http.server` in this folder and open http://localhost:8000. Opening index.html directly will not work.

## Credits
Motor data: ThrustCurve.org, through the thrustcurve-db package. Real rocket measurements and flight records (`flown.js`): the RocketPy project, MIT licence, shared there with each team's permission. 3D graphics: three.js. Typeface: Barlow. Accounts: Supabase. STEP reader: occt-import-js by Viktor Kovacs, built on Open CASCADE (both LGPL-2.1, see `vendor/occt-license.txt`; source at github.com/kovacsv/occt-import-js, with a small change noted at the top of its script). The code was written with Claude, an AI assistant.
