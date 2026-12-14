# Upgrade notes

Actions to perform when upgrading a Mica server. Go through every version between the
one installed and the one being deployed.

## 8.0.0

### Before upgrading

**Mica folders.** The commands below use `MICA_HOME`, the Mica home folder. It is only
set for the Mica service, not in your shell: set it first.

- Debian/RPM packages: `export MICA_HOME=/var/lib/mica2`. Its `conf` folder is a link to
  `/etc/mica2`, and the logs are in `/var/log/mica2`.
- ZIP install: the folder `MICA_HOME` was set to when starting Mica; the logs are in
  `$MICA_HOME/logs`.

**Back up.** Needed to roll back (see below). Stop Mica, then back up the database and
the configuration folder, which holds the custom templates:

```sh
mongodump --db mica --out mica-backup
tar czf mica-conf-backup.tar.gz -C $MICA_HOME/conf .
```

With Docker Compose, back up the database with
`docker compose exec -T mongo mongodump --db mica --archive > mica-backup.archive`, and
copy the folder mounted as `$MICA_HOME`. Add the connection options (e.g. `--uri`) if
MongoDB requires them.

**Try it first.** If you can, upgrade a staging copy first (same database dump and
configuration folder). Otherwise, check the portal pages and the administration right
after the upgrade, before users add data: rolling back is then simplest.

**Update the custom templates.** Templates are now HTML-escaped automatically: every
`${...}` is escaped when printed. Every template in `$MICA_HOME/conf/templates`
(overrides of bundled templates and custom pages) must be updated. The changes are
mostly mechanical, and the `check-templates.sh` script lists the lines to change:

```sh
bash /usr/share/mica2/tools/check-templates.sh $MICA_HOME/conf/templates
```

With Docker Compose, run it in the container (single quotes: `MICA_HOME` is the one of
the container, `/srv`):

```sh
docker compose exec mica bash -c 'bash /usr/share/mica2/tools/check-templates.sh "$MICA_HOME/conf/templates"'
```

Without a `conf/templates` folder there are no custom templates and nothing to update;
the script then reports `not a directory`.

It is in the `tools` folder of the distribution (`tools` in the install folder of a ZIP
install). Run it again until it reports no error, then review the warnings. It reads
each line on its own and misses these cases, check them by hand: a value written over
several lines, a value made raw in an assignment (`<#assign t = x?no_esc>`), and a
value of an included file printed inside a Vue application mounted in another file
(e.g. a custom `libs/navbar-menus-right.ftl`, included in the search page). In the
templates:

- Remove every `?html`: it is now an error and the page is not displayed.
- Put each `<script>` block that prints values inside `<#outputformat "plainText">` ...
  `</#outputformat>`. Without it, JSON values such as `configJson` break the page
  scripts, and quotes show as `&#39;` or `&quot;`. In these blocks, print text values
  with `?js_string`, including `localize(...)`, which no longer escapes quotes: a quote
  in a value would break the script.
- Print Markdown inside a `<template>` with `templateSafe(...)`, otherwise it shows
  escaped. Print other trusted HTML with `?no_esc`. Translations printed with
  `<@message>` need nothing more. In a custom `libs/head.ftl`, print the translation
  with `?no_esc` in the `message` macro (`${text?no_esc}`), or copy the macro from the
  8.0.0 version; the same for `getMessage(...)` printed directly. Otherwise
  translations holding HTML (links, bold) show their tags. In a custom `error.ftl`,
  copy the status and message lines from the 8.0.0 version: Mica no longer
  HTML-encodes `status` and `msg`, they can come from the request and must not be
  printed with `?no_esc` (nor `getMessage(msg, msg)?no_esc`).
- `<@message>` prints the translation as is: in a script or an attribute, a quote in it
  (`L'invitation`) breaks the script or the tag. Print a translation in a script, in a
  script attribute (`onclick`, a Vue `:title`) or in a Vue `{{ ... }}` with
  `${messageJs("code")}`, and in another attribute (`title`, `placeholder`) with
  `${messageAttr("code")}`. A custom `libs/head.ftl` must define these two functions:
  copy them from the 8.0.0 version.
- Mica no longer HTML-encodes user names (`fullName`) and profile attributes, the
  request titles of the data access list page, and the URL parameters of custom pages
  (`query`): the template escapes them like any other value. Remove `?no_esc` on them,
  and print them with `?js_string` in a script; otherwise they can inject HTML or
  JavaScript.
- Inside an element where a Vue application is mounted (e.g. `query-vue-container` of
  the list and cart pages, `search-application`), print values in an element with
  `v-pre`: `<span v-pre>${listName(set)}</span>`. Vue compiles that HTML, and escaping
  does not stop a `{{ ... }}` typed in a value (e.g. a list name) from running.
- List names are stored HTML-encoded: print them with `listName(set)` (from
  `libs/list.ftl`) or `htmlDecode(set.name)`, otherwise `&` shows as `&amp;`.
- `esc(...)` now returns the value unchanged and can be removed.
- Mica no longer serves `/bower_components`. A custom data access form page
  (`data-access-*form.ftl`, `libs/data-access-form-head.ftl`,
  `libs/data-access-form-scripts.ftl`) still loads the previous form library and no
  longer displays the form: copy these files from the 8.0.0 version
  (`/usr/share/mica2/webapp/WEB-INF/classes/_templates`, or `webapp/WEB-INF/classes/_templates`
  in a ZIP install) and apply your changes again. In a custom `study.ftl` or `libs/study-scripts.ftl`, load the timeline
  libraries from `${assetsPath}/libs/node_modules/...` as in the 8.0.0 version.

After the upgrade, open each customised page: an error in a template only leaves part
of the page blank, and is written to `mica.log` in the logs folder (see Mica folders) as
`Error executing FreeMarker template`. Templates updated for 8.0.0 do not work with
7.x.

### Upgrade

Install the new version and restart as usual. No database migration runs at startup.

### After upgrading

**Data access forms.** The five data access forms (application, preliminary,
feasibility, amendment, end user agreement) are now edited with the form builder of
the new administration application (Settings › Data access), as JSON Forms, with
their texts stored with the form. Open each form there: a form still in the
angular-schema-form dialect is converted on load; save it, then publish it, so that
the portal renders the JSON Forms version. Until a form is published again, the
portal keeps rendering its current published revision, and a request submitted with
an older revision keeps being displayed and exported with that revision. No data
changes: the request contents have the same schema in both dialects. Save the forms
once the upgrade is checked: from then on, rolling back requires restoring the
database.

**Custom translations of the administration.** The administration application has
its own texts, with new keys: the Mica 7 overrides of admin labels (for example
`dataset.harmonized-tables.title`) no longer apply and must be entered again. In
Settings › Translations, add the key of the admin text prefixed with `admin.`, for
example `admin.dataset.harmonized_tables` for the "Study-specific tables" title of a
harmonization protocol, and set its value in each language. The prefix keeps the
admin texts apart from the public site ones, which keep their keys. To find a key,
search its English text in
[mica-ui/src/i18n/en/index.js](https://github.com/obiba/mica2/blob/master/mica-ui/src/i18n/en/index.js)
(the French texts are in `fr/index.js`): the key is the path to it, joined with dots.

**Numeric fields of the forms.** The default forms now check their numeric fields: study
and initiative start and end years between 1900 and 2500, end year not before start
year; numbers of participants and sample sizes whole and not negative; population ages
not negative, maximum age not below minimum age; harmonization protocol participants not
negative. A form is copied to the database the first time it is used, so only new
installations get these checks. To add them to an existing form (default or
customized), open it in the form builder (Settings, then the document type), and in the
Source tab:

- Schema: add `"minimum": 1900, "maximum": 2500` to `startYear` and `endYear`; add
  `"minimum": 0` to `numberOfParticipants.participant.number`,
  `numberOfParticipants.sample.number`, `selectionCriteria.ageMin`,
  `selectionCriteria.ageMax` and `participants`; set `"type": "integer"` on the
  participant and sample numbers.
- UI schema: add to the `endYear` control
  `"rules": { "validation": [ { "expr": "isEmpty(startYear) || isEmpty(endYear) || endYear >= startYear", "message": "t(study.end-year-before-start-year)" } ] }`,
  and to the `selectionCriteria.ageMax` control the same with
  `"isEmpty(selectionCriteria.ageMin) || isEmpty(selectionCriteria.ageMax) || selectionCriteria.ageMax >= selectionCriteria.ageMin"`
  and `t(population.age-max-below-age-min)`.
- Translations: add these two keys in each language, e.g. `"End year must be the same as or
  after the start year."` and `"Maximum age must be greater than or equal to the minimum age."`.

Apply each part, then save. Check the data first: a document with a value out
of these bounds (a cohort started before 1900, a decimal number of participants) shows
an error the next time it is edited and cannot be saved until it is corrected. Adapt
the bounds to your data, and add the same checks to your own fields (e.g. a planned end
year). The data collection event checks (end year, month and day not before the start
ones) need no change: they apply to every data collection event form, including the ones
not yet saved with the form builder.

**Format messages of the form fields.** A field with a `pattern` showed "The value is not
in the expected format". A form can now give the message of each field in its
translations, as `<field>.error.pattern` (or any other check: `<field>.error.required`...).
A Website field, and the Opal server field of the study forms, say "Must start with
http:// or https://" in every form, existing ones included, unless the form gives its own
`website.error.pattern` (or `_opal.error.pattern`).

**Project end date.** The project form refuses an end date before the start date (the
`"min": "startDate"` rule of `endDate`), but said "Not a valid date.". The default form now
says "End date must be the same as or after the start date.". In an existing project
form, set the `validationMessage` of the `endDate` control to
`{ "dateInvalid": "t(research-project.default.status.date-error)", "dateMin": "t(research-project.default.status.end-before-start)" }`
and add the `research-project.default.status.end-before-start` translation in each
language. A form without the `min` rule accepts any end date: add it to the `endDate`
control as `"rules": { "min": "startDate" }`.

**Project form section titles.** The first section of the default project form is now
titled "Timeline" ("Calendrier" in French) instead of "Status" ("Statut"), and the French
contact details help text no longer has a space before its final period. An existing
project form keeps its texts: in its Translations tab, set `label.1.text` to
`Timeline<p class='help-block text-body2'>Specify the timeline of the project.</p>`
(French: `Calendrier<p class='help-block text-body2'>Spécifier le calendrier du projet.</p>`)
and remove the space in "chercheur principal ." of the French `label.2.text`.

**Study import.** Importing studies from another Mica server (`/ws/draft/studies/import/*`)
now requires the `mica-administrator`, `mica-reviewer` or `mica-editor` role, the
same users the previous administration application showed the import button to.
`mica-external-editor` users, and users granted study permissions inside Mica, get
403. Contacts and investigators are no longer imported: importing used to delete the
local persons linked to the study and re-create the remote ones. Add the members to
the imported studies afterwards. Local members of a replaced study are kept, with
their display order.

**External editors' files.** An external editor who creates a study, network, dataset
or project now also gets the editor role on its files. Documents created before this
version only give their creator access to the document itself, not to its files. To
give the creator access to the files, open the document's permissions, edit the
creator's entry and check the files option.

**Case-insensitive sorting.** With the Elasticsearch search plugin
(`mica-search-es8`) 2.1.0 or later, names and acronyms of networks, studies and
datasets, and variable names, sort ignoring case and accents. Mica installs the
newest compatible plugin by itself at startup, in a new folder of
`$MICA_HOME/plugins` with the default settings. Copy the settings of the previous
version into it: `site.properties` (for example, the default `localhost:9200`
does not reach a container stack that needs `es8:9200` and its cluster name) and
`elasticsearch.yml` if it was customized. Then restart Mica and rebuild the
indices (Settings › Indexing › Rebuild all indices). Until the rebuild, sorting stays
case-sensitive. To keep the case-sensitive order,
set `sort.caseInsensitive=false` in the plugin's `site.properties` and restart; no
re-index is needed.

### Rolling back

Stop Mica, reinstall 7.x and restore the configuration folder, with `MICA_HOME` set as
in Mica folders (`tar xzf mica-conf-backup.tar.gz -C $MICA_HOME/conf`; with Docker
Compose, copy the saved folder back): the 8.0.0 templates do not work with 7.x.
Templates added after the backup are kept: remove them.

Then choose for the database:

- Restore it (`mongorestore --drop mica-backup`, or with Docker Compose
  `docker compose exec -T mongo mongorestore --drop --archive < mica-backup.archive`):
  always works, but everything written after the backup is lost (requests, comments,
  document edits).
- Keep it, only if no form was saved in the new form builder (a data access form, as
  the *Data access forms* step after upgrading does, or the form of a document type:
  study, network, dataset, population, data collection event, project): 7.x does not
  render those JSON Forms versions. The data written with 8.0.0 is kept. If unsure,
  restore.

Then start Mica.

## 7.0.0

Security release: 2FA sign-in feedback, open redirect closed, credentials kept out of
logs, XSS hardening (response headers, custom pages, Markdown, inline files) and
authorization added on two administration endpoints. Also: publication notifications,
Agate groups resolved through the roles mapping, and data access request deletion fixed.

### Before upgrading

1. **Agate first.** Upgrade Agate to 5.1.0 or later before Mica:
   - The sign-in page now reports a failure on the 2FA step as an invalid code, which is
     only correct once Agate verifies the password before asking for the code (Agate
     5.0.0). Against an older Agate, a wrong password entered on the 2FA step is reported
     as a wrong code.
   - Mica now emails editors and reviewers when a study, network, dataset, project or file
     is published or unpublished. The email templates (`<type>Published`, `filePublished`)
     are provided by Agate 5.1.0. Against an older Agate these emails are not sent;
     publication itself is not affected.
2. **Check for overridden templates.** The bundled templates below changed:

   ```sh
   cd $MICA_HOME/conf/templates
   ls signin.ftl libs/signin-scripts.ftl libs/scripts.ftl compare.ftl dataset.ftl variable.ftl \
      project.ftl libs/project.ftl libs/settings.ftl \
      data-access-form.ftl data-access-preliminary-form.ftl data-access-feasibility-form.ftl \
      data-access-amendment-form.ftl data-access-agreement-form.ftl libs/data-access-form.ftl \
      data-accesses.ftl libs/contact-scripts.ftl libs/head.ftl libs/aside-navbar.ftl \
      libs/navbar-menus-left.ftl
   ```

   If any exists, keep a copy of the current bundled version to compare against:
   `/usr/share/mica2/webapp/WEB-INF/classes/_templates` (Debian/RPM package and Docker image),
   or `webapp/WEB-INF/classes/_templates` in the install folder of a ZIP install.
3. **Check custom page names.** Custom pages (`$MICA_HOME/conf/templates/<name>.ftl` served
   at `/page/<name>`) are now only reachable when `<name>` is made of letters, digits, `_`
   and `-`, starts with a letter or digit, and is not the name of a bundled template.
   Rename any page that does not comply and update links to it.
4. **Check redirect links.** The `redirect` parameter of the sign-in, sign-up and `/check`
   pages now only accepts a path on the Mica server or a URL on the Agate server. Any
   link on another site that redirects users back to an absolute URL after sign-in
   (`?redirect=https://...`) must use a local path instead, otherwise the user lands on
   the home page.
5. **Check API clients.** If scripts or external tools call the following endpoints,
   update them:
   - Study import from a remote Mica (`/ws/draft/studies/import/...`): the remote
     credentials are now sent in the `X-Mica-Remote-Username` and
     `X-Mica-Remote-Password` request headers instead of the `username` and `password`
     query parameters. Make sure a reverse proxy in front of Mica lets these headers
     through.
   - `HEAD /ws/auth/session/{id}` now only answers 200 for the caller's own session (the
     one identified by its cookie), 404 for any other session ID.
   - `PUT /ws/config/i18n/custom/{locale}.json`, `PUT /ws/config/i18n/custom/import`
     and `/ws/logs` now require the `mica-administrator` role.
   - The Word export of the preliminary, feasibility, amendment and agreement forms
     (`/ws/data-access-request/{id}/.../_word`) now checks the view permission on the form
     itself, like the other endpoints of these forms. Users allowed to view one of these forms
     can now export it; this used to be refused (403) to anyone without an administrator or DAO
     role. The portal only offers this export to administrators and
     DAOs.
6. **Check the roles mapping.** Skip this step if the `roles` section of
   `$MICA_HOME/conf/application.yml` is not customised. Each `roles.<role>` entry lists the
   Agate groups that grant a Mica role. Until now it was only applied at sign-in: whenever
   Mica asked Agate for the members of a role, it used the role name as the group name. Mica
   now asks for the mapped groups instead. This applies to the data access officer,
   reviewer and editor emails, the list of users on the data access page, and the default
   contact and sign-up groups.

   For example, with `mica-data-access-officer: dao-mica-a`, the data access officer emails
   used to be sent to the Agate group `mica-data-access-officer` and are now sent to
   `dao-mica-a`. Only the groups that grant the role on their own receive them: with
   `a,b|c`, only the members of `c` do. Check that the mapped groups are the ones that should
   receive these emails. `mica-external-editor` can now be mapped too.

### Upgrade

Install the new version and restart as usual. No database migration runs at startup.

### After upgrading

1. **Overridden templates** (skip if none of the files above exists). Start from the 7.0
   version of each file and re-apply your customisations. In particular:
   - `libs/scripts.ftl` now loads DOMPurify and renders Markdown through
     `renderMarkdown()`. If your copy does not load
     `${assetsPath}/libs/node_modules/dompurify/dist/purify.min.js`, Markdown
     descriptions (studies, networks, datasets, popovers) are displayed as escaped text
     instead of formatted HTML.
   - `signin.ftl` and `libs/signin-scripts.ftl`: without the change, a wrong 2FA code
     sends the user back to the credentials form with the generic authentication
     failure instead of "Invalid or expired code".
   - `libs/contact-scripts.ftl`: after the contact form is sent, the user is now taken to
     `${contextPath}/contact-success`. A copy that still goes to `/page/contact-success`
     lands on a "not found" page, because `contact-success` is a bundled template and can
     no longer be opened as a custom page (see "Check custom page names").
   - `compare.ftl`, `variable.ftl` and `dataset.ftl`: escaping fixes, re-apply them in
     your copy.
   - `test.ftl` was removed from the bundle. Delete any copy of it.
   - `project.ftl`, `libs/project.ftl` and `libs/settings.ftl`: research projects now get
     the same published-side file browser as studies and networks (attachments become
     browseable from the portal), gated by a new `showProjectFiles` flag next to
     `showStudyFiles`/`showNetworkFiles`/`showDatasetFiles`. `project.ftl` also gains an
     include of the new `libs/project-scripts.ftl` (nothing to reconcile there, the file
     is new). If your copy of `project.ftl` or `libs/project.ftl` is not updated, the file
     browser stays absent from the project page, same as before this release.
   - `data-access-form.ftl`, `data-access-{preliminary,feasibility,amendment,agreement}-form.ftl`
     and `libs/data-access-form.ftl`: administrators and DAOs get a **Download** menu on data
     access forms offering the form (Word or PDF, as before) and, when the form has files
     attached, a new ZIP download of these files (macro `dataAccessDownloadButtons` in
     `libs/data-access-form.ftl`, used by the 4 sub-form templates; shown only when the new
     `hasFiles` page variable is true). Files that cannot be retrieved from the file store are
     left out of the ZIP and listed in a `MISSING.txt` entry. If your copies of the templates are
     not updated, the ZIP download is not offered in the UI (the underlying `/files/_download`
     endpoints still work regardless).
   - `data-accesses.ftl`: the **New data access request** button is now only shown to users
     allowed to create one (new `canAddDar` page variable). An old copy shows it to everyone;
     users without the permission get an error when they use it.
   - `libs/head.ftl`: AdminLTE 4.10 follows the operating system's dark mode. The bundled
     template turns that off (`data-lte-color-mode="off"`). Without it, visitors using dark
     mode see the pages in AdminLTE's dark theme, which custom styles may not be designed for.
   - `libs/aside-navbar.ftl` and `libs/navbar-menus-left.ftl`: small-screen fixes for
     AdminLTE 4 (header class renamed to `app-header`, the Data Access button text no longer
     wraps).
2. **Custom translations**: the messages `sign-in-otp-failed` and `files` were added, bundled
   in English and French. Add them to any other language you provide.
3. **Response headers.** Mica now sends `X-Content-Type-Options: nosniff`,
   `Referrer-Policy: strict-origin-when-cross-origin` and, when the request reaches Mica
   over TLS, `Strict-Transport-Security: max-age=31536000; includeSubDomains`. If your
   reverse proxy already sets any of these, remove the duplicate on one side. When TLS is
   terminated by the proxy, Mica does not send the HSTS header: keep setting it on the
   proxy.
4. **Inline files.** Files served from the file system (`/ws/draft/file-dl/...`,
   `/ws/file-dl/...`, attachments) are only displayed inline (`?inline=true`) for PDF,
   raster images (PNG, JPEG, GIF, WebP, BMP, TIFF), plain text, CSV and TSV. SVG, XML,
   HTML and any other type are always downloaded as attachments. Custom pages or
   descriptions that embed an uploaded SVG or HTML file inline must switch to a raster
   image or serve the file from the `assets` directory.
5. **New emails.** Editors and reviewers now receive an email when an entity or a file is
   published or unpublished, and the users allowed to read private comments on data access
   requests (e.g. a data access committee) now receive the private-comment emails. They use
   the existing per-type switches of the notification settings: turn them off there if
   these emails are not wanted.
6. **Check** with a user for whom 2FA is enforced or activated: a wrong password is refused
   right away from the credentials form; a wrong code keeps the 2FA step open and shows
   "Invalid or expired code". Also open a study page with a Markdown description and
   check it is rendered as formatted HTML.
7. **Recommended: clean up the data left by deleted entities.** Before 7.0, deleting a data
   access request, study, network, dataset or project left some of its data in the database:

   - data access requests: permissions, agreements and their form files, comments and
     collaborators;
   - studies, networks, datasets and projects: permissions, comments and, for individual
     studies and datasets, their files.

   A new entity that reuses the id of a deleted one inherits that data: permissions, comments,
   files and, for a data access request, collaborators. A pending invitation to a deleted
   request can then be accepted on the new one. 7.0 deletes all of it with the entity, but
   does not clean up what was deleted earlier.

   Two scripts remove it: `dar-orphan-cleanup.js` and `entity-orphan-cleanup.js`. They are in
   the `tools` folder of the distribution (`/usr/share/mica2/tools` for the Debian/RPM
   package and the Docker image, `tools` in the install folder of a ZIP install) and in the
   [repository](https://github.com/obiba/mica2/tree/7.0.0/mica-dist/src/main/tools). They only
   delete the data of ids that no longer exist, never touch existing entities, and change
   nothing unless `APPLY` is set. They can be run more than once. Logo files of deleted
   studies are not removed (they only take up storage).

   **Server install.** Add your connection options (e.g. `--uri`) if MongoDB requires them.
   For a ZIP install, replace `/usr/share/mica2` with the install folder.

   1. Back up the database:

      ```sh
      mongodump --db mica --out mica-backup
      ```

   2. Do a dry run of each script. It lists what would be deleted for each id and changes
      nothing:

      ```sh
      mongosh --quiet mica /usr/share/mica2/tools/dar-orphan-cleanup.js
      mongosh --quiet mica /usr/share/mica2/tools/entity-orphan-cleanup.js
      ```

   3. Stop Mica, then apply:

      ```sh
      mongosh --quiet mica --eval 'var APPLY = true' --file /usr/share/mica2/tools/dar-orphan-cleanup.js
      mongosh --quiet mica --eval 'var APPLY = true' --file /usr/share/mica2/tools/entity-orphan-cleanup.js
      ```

   4. Start Mica. Permissions are cached, so a restart is required. A new dry run should
      report nothing to delete.

   **Docker Compose.** Run from the folder of your `docker-compose.yml`, once the `mica`
   service runs the 7.0 image. The services are assumed to be named `mica` and `mongo`. The
   MongoDB image must provide `mongosh` (official `mongo` images 6.0 and later do). If MongoDB
   requires authentication, add the connection options (e.g. `--username`, `--password`,
   `--authenticationDatabase admin`) to the `mongodump`, `mongosh` and `mongorestore` commands.

   1. Copy the scripts from the Mica container into the MongoDB container:

      ```sh
      docker compose cp mica:/usr/share/mica2/tools/dar-orphan-cleanup.js .
      docker compose cp mica:/usr/share/mica2/tools/entity-orphan-cleanup.js .
      docker compose cp dar-orphan-cleanup.js mongo:/tmp/
      docker compose cp entity-orphan-cleanup.js mongo:/tmp/
      ```

   2. Back up the database:

      ```sh
      docker compose exec -T mongo mongodump --db mica --archive > mica-backup.archive
      ```

   3. Do a dry run of each script:

      ```sh
      docker compose exec mongo mongosh --quiet mica /tmp/dar-orphan-cleanup.js
      docker compose exec mongo mongosh --quiet mica /tmp/entity-orphan-cleanup.js
      ```

   4. Stop Mica, then apply:

      ```sh
      docker compose stop mica
      docker compose exec mongo mongosh --quiet mica --eval 'var APPLY = true' --file /tmp/dar-orphan-cleanup.js
      docker compose exec mongo mongosh --quiet mica --eval 'var APPLY = true' --file /tmp/entity-orphan-cleanup.js
      ```

   5. Start Mica. A new dry run should report nothing to delete.

      ```sh
      docker compose start mica
      ```

### Rolling back

Reinstall 6.3.x and restart. Mica itself changed no data. If you ran the cleanup scripts,
restore the backup taken before them: `mongorestore --drop mica-backup`, or with Docker
Compose `docker compose exec -T mongo mongorestore --drop --archive < mica-backup.archive`.
This also discards everything written to the database after the backup.
Restore the previous overridden templates and revert API clients to query-parameter
credentials for the study import.
