# Sarah's Books — author website

The website of **Sarah Buitendyk**, a young Christian author who writes clean contemporary, suspense and fantasy stories with romance woven in. The tagline is "Writing for God's glory".

The site was moved here in November 2026 from WordPress.com (sarahbuitendykbooks.wordpress.com).

**Sarah edits all the content herself at `/admin` on the live site**, with a password. She explicitly does not want to depend on GitHub, Claude or any other service for everyday edits, and she doesn't want to pay for anything. Claude's job is the design, the code and any new kinds of content. Whatever you add, make it editable in the admin.

## Working with Sarah

- **Her words are hers. Copy them exactly.** Never paraphrase, shorten, summarise or "polish" her text. If you spot a typo, point it out and let her decide.
- Explain what you changed in plain language, with no jargon.
- After any visual change, run the site locally and show her a screenshot at desktop and phone widths.
- Free only: no paid services or plans. Ask before adding any third-party service.

## How it works

Cloudflare Pages, free plan. There's no build step.

```
functions/[[path]].js   Runs every request except /assets/* (see public/_routes.json): website pages,
                        /files/*, /comments/new, /admin, /admin/login|logout, /api/admin/* and /api/backup/*
src/render.js           Builds each page from the content (the design's HTML). Pages are rendered per visit
src/store.js            Cloudflare KV (bound as SITE): content, 180-day backups, uploads
src/auth.js             Password check, signed session cookie, wrong-password limit, password change
src/admin-pages.js      Login page and admin shell HTML, plus the admin's security headers
src/defaults.js         Starting content, used only until the first save. Live content is in KV, NOT in this repo
src/backup.js           What a backup holds (collect()), the read-only backup key, last-run status
src/stats.js            Visitor counts in Cloudflare D1 (bound as STATS, optional): counting, the admin report, backup CSVs
src/comments.js         Readers' comments, in the same D1 (STATS): spam checks, the admin's actions, backup and restore
public/                 Static files (Pages output directory)
  assets/css, js, images, downloads   the website's design and built-in files
  assets/admin/         The admin editor (no libraries):
    admin.js            the app: sections, forms, lists, uploads, saving, history, password
    schema.js           which boxes each section shows (keys must match what render.js reads)
    editor.js           word-processor text box; converts its HTML to Markdown (an empty box gives "", not a lone \)
    markdown.js         Markdown -> HTML; shared by render.js and the editor
    goodreads.js        "Copy for Goodreads": a book review as Goodreads text (and HTML), laid out like her Reader's Cove posts
    tags.js             age groups and genres: the name lists, their short forms, renaming (shared with render.js)
    dino.js             the TRI-SARAH-TOPS picks dinosaur (line-art SVG, 64 x 44; shared with render.js)
    stars.js            star ratings: rating() (0–5, two decimals), ratingWords(), starFill() (shared with render.js)
    api.js              calls /api/admin/*; demo mode for previews (window.SB_DEMO)
    tar.js              builds the .tar.gz for "Download a backup now"
  _routes.json          /assets/css|js|images|admin are served directly; everything else (incl. downloads) goes to the function
tools/dev-server.mjs    Local copy of Cloudflare (Node 18+), with KV kept in .dev/kv.json
tools/export-static.mjs Saves a static copy of the site plus a practice admin, for previews
                        (Kit replaced by tools/preview/kit-practice.js; locked pages get *.unlocked.html copies,
                        and a stand-in subscriber password is used when none is set, so the password boxes show;
                        the comment form only shows its thank-you message, via tools/preview/comments-practice.js)
tools/nas/               NAS scripts (POSIX sh; tested with BusyBox and dash): backup, restore, qnap-install
                        (schedule via /etc/config/crontab), nas-check (prints the NAS's system and tools)
SETUP.md                Launch checklist: Cloudflare, sarah.buitendyk.ca DNS, going back. For non-developers
BACKUP.md               NAS backup setup, restore and troubleshooting. For non-developers
```

Run locally:

```bash
ADMIN_PASSWORD=pick-a-test-password node tools/dev-server.mjs
```

Then open http://localhost:8788 and http://localhost:8788/admin. Use `KV_FILE=memory` for a throwaway store.
- **Local visitor counts and comments:** they use `node:sqlite` (Node 22.13+) as a stand-in for D1, in `.dev/stats.sqlite`.
  - `STATS_FILE=<file>` picks another file.
  - `STATS=off` runs without counting or comments, like a site with no D1 binding.
- **Playwright and counting:** headless Playwright says "HeadlessChrome", so it isn't counted. Set a normal
  `userAgent` to test counting. Device emulation (e.g. `devices['iPhone 13']`) sends a real phone's user agent,
  so it is counted.

## Content model

KV key `content` = `{ data, version, savedAt }`, where `data` has:

- `site`: name, tagline, author, email, description, copyright
- `newsletter`:
  - the Kit form: `kit_form_id`, `kit_uid`, heading, text, picture, placeholder, button, small_print, success_message, subscribed_message
  - `subscriber_password`, `remember_days` (default 30), `locked_message`, `subscriber_page` (slug the "Already a subscriber?" box opens) and `unlock_prompt` for the subscriber lock
- `home`: hero, recent release, about, reviews, newsletter
  - `home.recent_release.book` (a book's id) makes Recent Release follow that book. Title, label, cover and buttons
    (the same Learn more and second button as its card) come from the book. `section_title`, `quote`, `quote_source`
    and `text` stay its own words.
  - With no book, or a missing or hidden one, the hand-filled `label`/`title`/`cover`/`learn_more`/`buy` are used.
  - The admin shows those boxes only when no book is chosen (`showIf` on group fields).
- `contact`
- `progress`: title, eyebrow and `items` (each with `show_bar` and `percent` 0–100)
- `blog_page`: settings for the Blog and Reviews page, under "Page settings" at the top of the admin section.
  - `title` (default "Blog and Reviews") is also the menu label, the page heading and the back link.
  - `per_page` (default 10; empty or invalid means 10; 0 shows everything on one page) is how many cards each page
    of the grid shows. The admin's `upgradeContent` fills in 10 so the box isn't empty.
  - `show_screen` (off unless true) adds the Movie & TV Reviews filter button, named `screen_label` (default
    "Movie & TV Reviews"). Off: no button, `?show=movies` shows All, and movie/TV reviews still show under All.
  - `ages` and `genres`: Sarah's names, one on each line (text). `show_ages` / `show_genres` (on unless false) put
    the Age group / Genre lists on the Blog page. See "Age groups and genres" under `blog`.
  - `reviews_intro` is Markdown: Sarah's rating system, from the Reader's Cove sidebar.
    - It's its own page, `/ratings.html`, titled `rating_page_title` (default "My Rating System"). `ratings` is in
      `SPECIAL_SLUGS`.
    - A button on Blog and Reviews (`#rating-system-link`) opens it. The button is hidden when Blog is chosen, and
      `site.js` toggles it.
  - `rating_help` ("If you're confused with my rating system click here.") is shown under the Info on each review
    that has ratings or Info. It links to `/ratings.html`, and only appears when `reviews_intro` is set.
  - `follow_text` (Markdown, empty means none): Sarah's line under the rating system button, now "I also put reviews
    on Goodreads at:" and her Goodreads link (before that, a Reader's Cove email line). It's `div#review-follow`,
    shown only when All or Book Reviews is chosen (`site.js` toggles it). The About page has the same line in its body.
  - `show_favorites` (on unless false), `favorite_label` (default "TRI-SARAH-TOPS picks") and `favorite_image` (a
    picture in place of the dinosaur; empty means the drawing): the picks tick box on the Blog page. See
    "TRI-SARAH-TOPS picks" under `blog`.
- `blog`: blog posts, book reviews and movie/TV show reviews (admin section "Blog and Reviews"). Every entry has its
  own page at `/blog/<slug>.html`.
  - **Common fields:** `type` (`post`, the default; `review`, a book review; or `screen`, a movie or TV show review),
    `title`, `date` (yyyy-mm-dd), `body` (Markdown; a post's text, see below for reviews),
    `slug` and `comments_off` (no comments section on that one).
    - The admin fills `slug` from the title on the first save (`fillPostSlugs`), so the address stays put.
    - `render.js` falls back to `slugify(title)` and de-duplicates.
  - **Review fields:** `author`, `cover`, `content_rating` and `personal_rating` (any number from 0 to 5,
    kept to two decimals and not rounded, e.g. 4, 4.5, 3.8, 3.85; or "" for none; above 5 counts as 5: a six-star
    Personal Rating was tried in December 2026 and taken back out), `content_notes` (plain lines shown under the Content Rating, each through
    `inline()`), `favorite`, `ages`, `genres` and `faith` (shown as "Info" under the ratings), and `find_link` (no
    button when empty).
    - **The review text is two Markdown boxes, `synopsis` and `thoughts`** (the user's request, December 2026, in
      place of one "Your review" box). `reviewText()` in render.js shows each under its own heading,
      `<h2 class="review-part">Synopsis:</h2>` / `Thoughts:` (styled like her old bold heading lines), Synopsis
      first. An empty box (nothing but blank lines or line-break marks) gets no heading and shows nothing.
    - A review's `body` is text from before the split that couldn't be split. Its admin box, "Other review text (from
      before Synopsis and Thoughts)", shows only while it has text; on the page it comes first, with no heading.
      New reviews start with only `synopsis` and `thoughts`. The page's description uses body, then Synopsis, then
      Thoughts.
    - On the review's page the Personal Rating's number is under its stars (`p.rating-notes`, like the Content
      Rating's notes), e.g. "4.75" or "3.8". Cards show stars only. The Goodreads copy uses the same number.
    - A `personal_number` box (Sarah's own words for the number) was added and then removed in December 2026, at the
      user's request; its numbers became stars. An old one left in content is ignored.
    - `youth_appropriate` is no longer shown or edited: the user had it cut (December 2026) because it repeated the
      age group. The 9 old values are still in the content, so they could be brought back.
  - **Age groups and genres** (`ages` / `genres` on book and movie/TV reviews: lists of names, ticked in the admin):
    - The names come from `blog_page.ages` / `blog_page.genres`. `tags.js` has `tagNames()` (the lines, trimmed, no
      repeats), `tagKey()` (short form, e.g. `young-adult`; capitals and accents don't matter) and `tagsOf()`.
    - Only names still on the list are shown, in the list's order, so taking a name off the list takes it off the
      site. The ticks stay stored.
    - Shown in Info ("Age group: …" / "Age groups: …", "Genre(s): …", then Faith). The card's label has the age
      groups only ("Book Review · Young Adult"; the user had genres left off the cards). Cards get `data-ages` /
      `data-genres` (short forms), so both lists still filter.
    - The lists on the Blog page (`blogPicks()` in render.js) offer only names that some review has. Each is a
      fold-out list of tick boxes (`details.post-pick[data-param]`, an "All ages" / "All genres" box first), so
      several can be ticked at once (the user's request, December 2026: "new adult and general. historical and
      romance"). The button shows the ticked names, or "All ages" / "All genres".
      - The address repeats them (`?age=new-adult&age=general&genre=historical`; a comma list also works).
        `functions` reads them with `getAll()`, and `query()` in render.js writes arrays as repeated keys.
      - A review matches a list if it has ANY of its ticked names; with both lists, it must match both.
      - `site.js` keeps one list open at a time and closes it on a click elsewhere or Escape. Without JavaScript the
        "All" box is hidden and Enter sends the ticks.
      - Both lists are hidden and ignored when Blog is chosen, and blog posts never match them.
    - Renaming: the names box's `onCommit` calls `applyTagRenames()` when Sarah leaves it. A line that now holds a
      different name (the old one gone, the new one not there before, or only its capitals changed) is a rename,
      and every review that had it is changed. Adding, removing or moving names renames nothing.
    - From the old Reader's Cove: its age categories (157 of the 158 reviews; A Hearthful of Hatchlings had none)
      and its genre tags (only 12 reviews had them) were filled in, and those names start the two lists.
      At the user's request, "General (Adult)" was then renamed "General", and New Adult was also ticked on
      Dying to Read and Mail-Order Marchioness.
  - **Movie/TV review fields** (`type: "screen"`): the same as a book review, but `screen_kind` (`movie`, the default,
    or `tv`) and `year` (free text, e.g. "Season 2 (2021)", shown where a book shows "by" the author) instead of
    `author`. `cover` is the poster. The page and card say "Movie Review" or "TV Show Review", and `find_link` is a
    "Where to watch" button. In render.js, `post.review` / `post.screen` / `post.rated` (either) / `post.tv`, and
    `postKind()`, `postByline()`, `postWords()` and `postShow()` hold the differences. Cards have
    `data-type="screen"`; the filter is `?show=movies` (`TYPES` in site.js).
  - **The Blog page** is a grid (3 / 2 / 1 columns) with All · Blog · Book Reviews filters (· Movie & TV Reviews
    when `show_screen` is on).
    - `?show=posts|reviews`, `&age=`, `&genre=` and `&q=` (search by title or author, using the card's
      `data-search`) are filtered by the server (cards get `hidden`); `site.js` does them all instantly and updates
      the address.
    - The search box just says "Search". There's no Search button, because the list changes as you type and Enter
      does the same. Without JavaScript a `<noscript>` Search button sends the form.
    - **Page numbers:** `&page=N` shows that page of the matches (out of range is clamped). All cards are still in
      the HTML (hidden), so `site.js` switches pages instantly, using `data-per-page` on the grid.
      - The pager (`nav.pager`, below the grid) is built by `pager()` in render.js and again by `buildPager()` in
        site.js. Keep their markup and `pageList()` rule the same: always 7 places, e.g. 1 … 7 8 9 … 16.
      - Changing the filter or the search goes back to page 1. Page clicks use `pushState`, so the Back button
        goes to the previous page; coming back from a review lands on the same page.
    - A review card shows only the cover, "Book Review" with its age groups and genres, the title, the author,
      both ratings and Read more.
    - A post card shows the date, title, an excerpt and Read more.
  - **TRI-SARAH-TOPS picks** (`favorite: true` on a book or movie/TV review; the user's request, December 2026, in place
    of a sixth star): the little dinosaur (`dinoSvg()` in `dino.js`, labelled `favorite_label`) is to the right of the
    title and author on its card (`.post-card-head`) and in the top panel of its page (`pageHero(…, side)`,
    `.hero-side`).
    - Cards get `data-fav="1"`. The Blog page's `label.post-fav` tick box (`?fav=1`, filtered on the server and in
      site.js, kept in the page links) shows only picks. It's there only when `show_favorites` is on and some review
      is a pick; like the age and genre lists it's hidden and ignored when Blog is chosen. Blog posts are never picks.
    - The dinosaur is the first drawing (commit 3c57837), a small friendly triceratops. Two later drawings (December
      2026: a walking one from a stock photo the user sent, then that pose in the first drawing's style) were tried;
      the user then chose this first one again.
    - It's drawn in lines (`currentColor`); its shapes are filled with `--dino-bg`, which must be the
      colour behind it, and `--dino-line` sets the line thickness. style.css and admin.css both have the `.dino` rules.
      The admin's list shows a "Pick" badge with it.
    - **Sarah can swap it for her own picture** (`blog_page.favorite_image`, an image box under Page settings, the
      user's request, December 2026). Empty means the drawing. `favMark(label)` in render.js gives
      `<img class="dino dino-pic">` (alt and title = the picks' name; alt "" beside the tick box's words) or
      `dinoSvg()`, on the cards, the review page's top panel and the tick box. `img.dino-pic` keeps the drawing's
      64 × 44 space (`object-fit: contain`), so any picture fits. The admin's Pick badges use it too
      (`fillPickBadge()`), and change as soon as the picture or name changes (`pickBadges: true` on those boxes).
  - **Stars** are one SVG path filled by a gradient (`Site.stars()`), which is how part stars work. Always five.
    - The Content and Personal Ratings work the same way (the user's request, December 2026): no rating (an empty
      box) leaves it off the review's page and card; 0 shows five empty stars (the Personal Rating with "0" under
      them). A Content Rating's notes still show without stars. Both admin boxes say so in their help, and the
      admin's preview shows no stars and "No rating: left off the website" for an empty box.
      - Before that, for one round, an empty Personal Rating showed five empty stars; the user had it taken back.
    - Part stars (December 2026: first quarters, then, at the user's request, any number, not rounded) split the
      star's area, not its width: `starFill()` in stars.js works out how far across to fill (¼ is 8.94, ½ is 12 and
      ¾ is 15.06 of the star's 24). Screen readers hear "4¾ out of 5" or "3.85 out of 5".
    - The admin's `stars` box is a text box with the number keypad (`input.stars-input`, so a half-typed "4." isn't
      thrown away; "4,5" reads as 4.5), with a preview of the stars (`.star.part` gets its gradient from admin.js)
      and "3.8 out of 5" beside it. Leaving the box tidies it (7 becomes 5; nonsense becomes empty).
  - **Admin:** list sections support `adds` (several add buttons), `search` (find by title), `showIf` on list-item
    fields, labels that depend on the item, a `stars` field type, `rows` on text fields, and `onCommit` on text
    fields (runs when the box is left after a change; its message shows under the box).
  - **Copy for Goodreads** (`goodreads_copy`, field type `grcopy`, on book reviews only): a "Copy the review" button
    puts the review on the clipboard (built by `goodreads.js`) for Sarah to paste into the review box for that book on
    Goodreads (her profile: goodreads.com/bcs19). Nothing is sent to Goodreads.
    - In December 2026 the user had it replace "Copy for Reader's Cove" (WordPress; title and review buttons, with
      the cover). That code is in git history (`wpcopy.js`).
    - Goodreads' review box is plain text that keeps line breaks and takes "some html": `<b>`, `<i>`, `<a href>`,
      `<blockquote>`. So the plain-text copy is that (`goodreadsText()`); the HTML copy is for editors that take
      formatting. Goodreads shows the book's cover and star rating itself, so neither is in the copy.
    - Layout, like her Reader's Cove posts: Content Rating (the stars' number) and notes, Personal Rating (the
      stars' number), Info (age group, genre, Faith),
      the `rating_help` link (absolute, to this site's `/ratings.html`), then the other text (`body`),
      "**Synopsis**:" and "**Thoughts**:" with their text (each only if filled). No find link.
    - Her Goodreads reviews can only be seen when signed in, so the layout couldn't be compared with them, and pasting
      into Goodreads couldn't be tested (it needs her login).
  - **The imported reviews** came from the old review blog "Reader's Cove" (scbbooks0.wordpress.com) in
    December 2026. That's 158 reviews and 2 cover-reveal posts, checked word for word against the original.
    - Covers are in `public/assets/images/reviews/`.
      - Mortal Sight's picture on the old blog pointed at Nova and the Lost Stars' cover; its real cover came from
        the post's featured image (a phone screenshot, cropped).
    - Ratings that weren't 0–5 in halves (4.64, 6, "3.5 – 4", emoji) kept Sarah's exact line. For Content it's in the
      notes; for Personal it was in the review text (see below for where those went).
    - When Personal Rating became six stars, three reviews got their stars, following the import's rule (a plain
      rating line comes out of the review; one with a comment stays): Dying to Read (5.5) and The Trees of New
      Cheltenham (6) lost their plain line (the row of 🎄 stays), Northanger Abbey (6) kept its line.
    - Then (December 2026), at the user's request: those three became five stars and TRI-SARAH-TOPS picks; every
      "Personal Rating" line at the top of a review came out. The 8 with a comment have the comment, word for word
      with its brackets, as the first line under "Thoughts" (Mortal Sight, Sense and Sensibility, Exiles, Alice’s
      Adventures in Wonderland, Mail-Order Lady, Northanger Abbey, The Miserable Mill, Animal Farm). The 8 with only
      a number went into `personal_number` (Courageous Love 4.8, A Mountain Christmas Romance 3.9, The Beat I Drum
      3.7, Sons of Day and Night "5 – 6", Warsafe "3.5 – 4", Listening to the Rain "3.5-4", A Hearthful of Hatchlings
      🐉🐉🐉🐉, A Taste of Tea and Tenderness 🥧🥧🥧).
    - Then, with quarter stars (December 2026, the user's request: "round … to the nearest quarter", "make the
      emojies into the numbers"): those 8 became Personal Ratings 4.75, 4, 3.75, 5 (capped; not made a pick), 3.75,
      3.75 (ranges use their middle), 4 and 3 (emojis counted), and `personal_number` was removed.
      - Content Ratings now follow the number on the first line of the notes, to the nearest quarter: Red Berries,
        White Clouds, Blue Sky 4.75 (4.64), A Mountain Christmas Romance 4.25 (4.3), Honey Butter 4.75 (4.8),
        Mail-Order Lady 4.25 (4.18). The notes keep her numbers.
      - The emoji notes lines became numbers: Hatchlings "🐉🐉🐉🐉🐉" → "5", Tea "🥧🥧🥧🥧" → "4" (stars 5 and 4).
      - The Trees of New Cheltenham's row of 🎄 in its review text was left alone (it moved later, see below).
      - The rating system's personal ratings part was replaced with Sarah's new text (TRI-SARAH-TOPS, five to one
        star, None: DNF), word for word.
      - Later (December 2026) its content rating part, from "Content rating is an average…" to the end, was
        replaced with Sarah's new text, word for word (the user's request: "keep the all caps"): the NEVER / RARE
        EXCEPTION line, then Romance / Sexual Content, Violence / Dark Events and Language, each a heading line, a
        blank line and five lines (5 to 1) with hard line breaks, then "I will also put info on the book's age
        range, genre, and the level of faith." At the user's request the old example sentence ("E.g. a book with
        5 romance, 4 violence, 3 profanity, would be 4 Stars.") was then put back after the first sentence, and the
        NC-17 line's "1 --    " became "1 - " like the others. Then, also at the user's request, the example's
        "3 profanity" became "3 language", to match the Language category.
    - Then (December 2026), at the user's request ("Change the numbers in the notes to match the star rating", "put
      the emojies in the reviews below my thoughts and put the number rating in the personal rating do not round"):
      - The Content notes' first-line numbers now match the stars: Red Berries 4.75, A Mountain Christmas Romance
        4.25, Honey Butter 4.75, Mail-Order Lady 4.25; 4.6 became 4.5 on The Vile Village, Mortal Sight, Mail-Order
        Marchioness, Fool’s Gold, Dying to Read, Breath of Bones and Alice’s Adventures in Wonderland; Warsafe 4.4 →
        4.5 and The Beat I Drum "4.4 stars" → "4.5 stars".
      - 98 more reviews got a Personal Rating (132 now have one), from Sarah's written rating line, exactly: e.g.
        Crown and the Crucible 3.8, Friend and Faux 4.8, Kingdom’s Dawn 3.7, The Bad Beginning 3.25. Ranges use their
        middle and keep their line (So Not Okay 3.85, Curly Hair 2.75, Black Out 4.25, Mardan’s Mark 4.25). With no
        written number, the emojis were counted (a different last emoji is a half). Where the line and the emojis
        disagree, the line wins (Some Like It Scott 3.5 under ⭐⭐⭐⭐). Series reviews follow their emoji row (Red Rock
        5, Thirteen 4, Minnesota Marshalls 5). A rating only in a sentence (e.g. "A four point five-star read") gave
        stars and the sentence stays. Faith’s Mountain Home "(Over five stars)" became 5 and a pick, its line kept.
        Left empty (undecided): Keeper of the Lost Cities: Stellarlune, The Candymakers, The Christmas Gathering
        (anthology), Eager Star & Midnight Mystery (two books), Mooses With Bazookas, and the ones with no rating.
      - Plain rating lines came out ("**Rating**: Four Stars", "**Five Stars**", "**Recomindation**: Four Stars.",
        "Rating: Four stars!!"…); ones with her comments stay (e.g. "Rating: Five Stars. The movie is better.").
      - Every emoji rating row went to the first line under her "Thoughts" heading, in that heading's style
        (`Thoughts:\` then `⭐⭐⭐⭐\`; a heading with a blank line gets the row as its own paragraph; "Thoughts: text"
        was split onto lines). With no Thoughts heading, the row stays at the top when the review starts with her
        thoughts (or has none, Poison’s Dance), and goes just above her thoughts when an overview comes first
        (Undercover Superhero, The Last Fashion House in Paris, The Princess Bride, Watership Down, Some Like It
        Scott, The Slingshot Effect, The Parabaloni 2024). Checked word for word: nothing else changed.
    - Then (December 2026) the review text was split into `synopsis` and `thoughts`, by her own heading lines: only a
      line that is just "Synopsis" or "Thoughts" (bold or not, with or without the colon). The heading lines came
      out, because the page now shows them. Every character else was kept, in order (checked).
      - 88 reviews have a Thoughts heading and were split: 63 Synopsis then Thoughts, 12 the other way round (Mail
        Order Baroness, The Trees of New Cheltenham, Once Upon a Cat, A Beautiful Disguise, Once Upon a Rose, Fierce
        Heart + Elf Prince, So Not Okay, Operation Post Haste, Mail Order Duchess, From the Valley we Rise, Hope’s
        Enduring Echo, A Hero’s Guide; their Synopsis now shows first) and 13 with only Thoughts. Text above the
        first heading stayed in `body`. The Bad Beginning, Mardan’s Heir and The Guild of Thieves have "Synopsis:
        text" on one line (not a heading line), so they count as Thoughts only and their synopsis stays in `body`.
      - Left as they were, all in `body`: 70 reviews with no Thoughts heading (14 of them have a Synopsis heading,
        and some have "My Thoughts", "Overview" or "Book Description", which weren't treated as parts).
    - "Info" sections moved into `faith`/`youth_appropriate`.
    - The repeated "(If there is ever any confusion with my rating system check in my bio)" paragraph was removed
      from 25 reviews, because `rating_help` now shows it.
    - **At Sarah's request, these typos were then corrected** (titles, slugs and picture names too):
      - Hitler, Thief, Princess, Treader, Poppins, Devotions, Blue Sky, Sons of Day and Night, Hope’s, Melanie
        Dickerson, profanity, gory;
      - in the rating system: profanity, Steamy, Gory, NC-17 (in its old content rating part, since replaced).
      - So those words no longer match the old blog word for word, on purpose.
    - **Removed at the user's request** (December 2026): The Longest Dawn by Jill Penrod (the review and its cover),
      so 157 reviews remain (131 with a Personal Rating). It was one of the 13 "only Thoughts" reviews above.
- `comments`: `allow` and `approve_first` (both on unless set to false; the admin's `upgradeContent` fills them in),
  `heading` (default "Comments"), `intro` (optional line above the form, through `inline()`), `waiting_message` and
  `posted_message` (the thank-you after sending, while it waits / when it shows straight away). See "Comments" below.
- `pages`: title, slug, menu (`main`, `under-my-books`, `no`), menu_position, body, book_list, list_id, hide_card_downloads, signup, unlock_box, subscribers_only, hidden…
  - `book_list` is `none`, one of the fixed lists (`my-books`, `anthologies`, `igs-files`, `subscribers`), or `own`.
    - `own` means the page has its own list, keyed `page:<list_id>`. `list_id` is set once, when `own` is first
      chosen, so changing the page's slug doesn't lose its books.
    - Books tick it in `show_on`, and the admin lists those pages as extra "Show this book on" choices (`listChoices()` in schema.js).
- `books`: title, id, label, cover, buy, hide_buy (no Buy the book button anywhere), show_on[] (fixed list keys and/or `page:<list_id>`), card_text, description, downloads[] (`{file, label}`; label defaults to PDF / Word document / EPUB from the file type), download_heading (default "Docs Download:"), download_note, subscribers_only, hidden…
  - An older single `download` string is still read; the admin moves it into `downloads` when it loads.
  - With one file, a card's Download button downloads it; with several, it opens the book's page, which lists one Download button per file.
  - A page with `hide_card_downloads` leaves the Download button off its cards, so only Learn more shows. It's off by default and Sarah can switch it on per page; the book's own page keeps its Download buttons.
  - A card's second button is: Download if the book has files; otherwise Buy the book (greyed out with no link); or nothing if `hide_buy` is set.
- `home.newsletter.show_signup` and `contact.show_signup` place the sign-up form.

## Newsletter (Kit) and the subscriber lock

**Sign-up form.**
- `Site.signupBox()` renders Kit's own form markup (`data-sv-form`, `data-uid`, `data-options`), and loads `https://f.convertkit.com/ckjs/ck.5.js` on that page only.
- Kit's script submits to `app.kit.com/forms/<id>/subscriptions`, shows `success_message` in place of the fields, and remembers the sign-up in localStorage (`cksubscribed-<uid>`). On later visits it replaces the form with `subscribed_message`, inserted with innerHTML, so `render.js` escapes it.
- The site's CSS styles Kit's class names.
- Never test by submitting to the real Kit form, because that adds a real subscriber. Intercept `app.kit.com` in Playwright instead.

**Subscriber lock.**
- Pages and books with `subscribers_only` render `lockedView()` until the visitor has entered `newsletter.subscriber_password` at `POST /subscribers/unlock`.
- Unlocking sets the `__Host-sb_sub` cookie for `remember_days` days (1–365, default 30), signed with the admin secret plus the password. After that, or once the password changes, the visitor must enter it again.
- Matching ignores capital letters and surrounding spaces. Wrong tries are limited to 10 per 15 minutes per address (`subtries:`).
- Every download file of a subscriber book (`/assets/downloads/*` and `/files/*`) also needs the cookie. That's why `public/_routes.json` sends `/assets/downloads/*` through the function.
- Locked responses are `private, no-store` and `noindex`.
- With no subscriber password set, locked pages say "This page isn't open yet."
- Pages with `unlock_box` show an "Already a subscriber?" password box. It posts `next` (the subscriber page) and `back` (this page), so a wrong password shows the error where it was typed. Once unlocked, the box becomes an "Open the subscriber stories" button. Otherwise the box section starts `hidden`, and `public/assets/js/subscriber-box.js` shows it only on devices where Kit recorded a sign-up (localStorage `cksubscribed-*`, or Kit's `ckjs:submission:complete` event right after signing up). It is also shown after a wrong try (`?wrong=1`). These pages vary per visitor, so they are `private, no-store`. The public Short Stories page has it.

## Backups

- The NAS pulls a backup nightly, over HTTPS. Cloudflare has no rsync/SSH, and the site never connects to the NAS.
- `GET /api/backup/list` gives tab-separated `kind, size|-, path, url` after the header `# sarahs-books backup list 1`.
  - Items: `README.txt`, `manifest.json`, `content.json`, `comments.json` (when D1 is bound), `files/<name>` (uploads),
    `assets/...` (the built-in files the content references, via `env.ASSETS`), `history/*.json` (`backup:*` keys)
    and `stats/visitors-YYYY-MM.csv`.
  - The script saves them as one `sarahs-books-YYYY-MM-DD_HHMMSS.tar.gz`. The admin's "Download a backup now" builds the same file in the browser.
- Access is the backup key (`Authorization: Bearer sbk_…`, read-only) or an admin login.
  - Only the key's SHA-256 is stored, in `auth:backup_key`.
  - `list` records the start of a run and `done?items=&bytes=` records the finish, in `meta:last-auto-backup`. The admin warns after 3 days without one.
- Restore (`tools/nas/sarahs-books-restore.sh`) logs in with the admin password. It does `PUT /api/admin/files/<name>` for each upload, then `PUT /api/admin/content`, then `PUT /api/admin/comments` (replaces all comments; a failure there is only a note).
- **Anything new that's stored in KV must be added to `collect()` in `src/backup.js`**, and restored by the restore script if it's needed to rebuild the site.

## Visitor counts

- **Where:** `src/stats.js`, with D1 bound as `STATS`. Without the binding nothing is counted, the admin's Visitors
  section says it isn't switched on (SETUP.md step 9), and everything else works.
- **Tables:** created on first use.
  - `hits(hour UTC "YYYY-MM-DDTHH", kind, item, n)`. Kinds: `view` (page path), `visitor`, `country` (once per
    visitor a day), `ref` (other website's host), `download` (file path) and `unlock` (correct subscriber password).
  - `seen(day, id)` makes a person count once a day. `id` is an HMAC of IP + user agent with a daily key; it can't
    be reversed or linked across days. Rows older than 2 days are deleted now and then.
- **What's counted:** only GET 200 pages, plus downloads that aren't pictures (`/files/*` and `/assets/downloads/*`).
  - Range requests that don't start at 0 aren't counted.
  - Left out: bots (by user agent) and anyone with the admin cookie.
  - Counting runs in `waitUntil`, and its errors are only logged.
- **Admin report:** `GET /api/admin/stats?from=&to=&by=hour|day` (UTC hours). The admin turns local midnights into
  UTC hours and groups the series into the viewer's own days or months.
- **Free D1:** 100,000 rows written a day; a page view writes about 2 rows.
- **No cookies,** so no cookie banner is needed.

## Comments

- **Where:** `src/comments.js`, in the same D1 as the visitor counts (`STATS`). Without the binding, posts and reviews
  show no comment form and the admin's Comments section says it isn't switched on (SETUP.md step 9).
- **Table** `comments(id, slug, name, body, created, status 'waiting'|'shown', reply, replied, who)`, created on first use.
  Comments are keyed by the post's `slug`, so changing a slug hides its comments (the slug's admin help says so).
  `who` is an HMAC of the IP with a daily key, only for the rate limit; it's never sent to the admin or put in backups.
- **On the website:** `functions` reads the approved comments for `/blog/<slug>.html` and passes
  `opts.comments = { list, token, notice, error, draft }` to `post_()`, which adds `commentsSection()` after the post.
  - Comments and replies are plain text: escaped, blank lines make paragraphs, single line breaks stay.
  - Replies are labelled "Reply from" + `site.author`. `site.js` shows comment dates in the reader's time zone.
- **Sending:** the form posts to `POST /comments/new` (slug, name, body, `t`, and `website`, a hidden box only robots fill).
  - Checks: same-origin `Origin`; the post exists and allows comments; `t` is an HMAC-signed time from when the
    page was made (3 seconds to 2 days old); name 1–60 and comment 1–3,000 characters after `cleanText()`;
    3 comments per 10 minutes and 20 a day per sender; no new ones while 500 wait.
  - A filled-in `website` box gets a normal-looking "sent" answer and nothing is stored.
  - Success is a 303 to `/blog/<slug>.html?comment=waiting|shown#comments` (the thank-you message).
  - Mistakes show the post again (`private, no-store`) with the message and what was typed; the textarea uses
    `&#10;` for line breaks so page indenting can't change it.
  - New comments wait unless `approve_first` is off. Sarah's own comments (admin cookie) show straight away.
- **Admin:** the Comments section (after Blog and Reviews) has the settings fold, "Waiting for you" / "On the website",
  and per comment Show on the website, Reply / Change reply, Take off the website and Delete, plus Delete all waiting.
  These happen straight away, not through Save. The sidebar shows the waiting count.
  - API (login; writes need `X-SB-Admin`): `GET comments?status=waiting|shown`, `GET comments?count=1`,
    `POST comments/<id>` with `{action: "show"|"hide"|"reply", reply}`, `DELETE comments/<id>`,
    `DELETE comments/waiting`, `PUT comments` (restore a `comments.json`).
  - The practice admin (`api.js` demo) has three made-up comments.
- **On the live site,** delete any test comments straight after testing.

Rich-text fields are Markdown: `##` heading, `###` big line, `>` quote (verse style when its last line is a Bible reference such as "John 1:5"), lists, `**bold**`, `*italic*`, links.

Addresses:
- `/` is home; `/blog.html`, `/contact.html` and `/in-progress.html` are built in.
- `/<slug>.html` is a page.
- `/books/<id>.html` is a book's page; it exists only if the book has a description or at least one download.
- `/blog/<slug>.html` is a blog post or book review. `/blog.html?show=posts|reviews|movies&age=…&genre=…&q=…&page=N` opens the Blog and Reviews page filtered, on page N.
- `/files/<name>` serves an upload.

Menu positions: Home 10, Blog 20, Contact 40, In Progress 50, About 30, My Books 60. Pages "under My Books" hang off the page with slug `books`.

## Rules for every change

- **Keep `schema.js` (admin boxes) and `render.js` (what the site reads) in sync.** Add new fields to both. If the starting content should have them, add them to `defaults.js` too.
- **Don't hard-code Sarah's words** in templates. Only small UI labels are fixed (Learn more, Buy the book, Download, the file-type names PDF / Word document / EPUB (for e-readers), Coming soon…).
- **Rendering must never crash on odd content.** Use `text()`, `truthy()` and the `obj()`/`arr()` guards, and skip entries without a title.
- **Escape everything** with `esc()` or `inline()`/`markdown()`. Raw HTML from content is escaped, apart from a few harmless tags.
- **Relative links in the site's HTML.** The `{P}` placeholder in render.js becomes `""` or `../` depending on page depth. Uploads are saved as `/files/x` or `/assets/...`, and `assetUrl()` makes them relative.
- **Security:**
  - Keep the admin CSP: no inline scripts or `style=""` attributes in admin code (set `.style.x` in JS instead).
  - Every `/api/admin/*` request needs the login cookie, and writes also need the `X-SB-Admin: 1` header.
  - Uploads are limited to the extensions in `store.js` (no html or svg).
  - Never link to hidden pages (`hidden: true`); they and hidden books get `noindex`.
- **Free-plan limits:** about 10 ms of CPU per request (so PBKDF2 uses 20,000 rounds), KV allows 1,000 writes a day, and uploads are limited to 10 MB.
  - **Content size:** about 440 KB with the 157 reviews.
    - Reading it takes about 1 ms. The whole Blog page takes about 4.5 ms, so keep the grid cheap: no `indent()` over
      it, and excerpts format only the start of a post.
    - Undo & history keeps at most 100 versions (`trimHistory` in store.js), so 1 GB of KV can't fill up.
    - `MAX_CONTENT_BYTES` is 2 MB.
- **Test before committing:**
  - Run the dev server.
  - Check pages with curl or Playwright.
  - Log in, edit, save and check the page changed.
  - Check `/api/admin/*` returns 401 when logged out.
- Every image needs `alt` text.

## Previews

```bash
node tools/export-static.mjs _preview
```

This writes the site plus `admin-login.html` and `admin.html` (a practice admin where any password works and changes stay in the browser). That folder can be published as a private preview.

## Open items

- **Launch (hosting, DNS, address) isn't done yet.** The user will say when. Until then, do no publishing,
  Cloudflare or DNS actions. Everything is written down in `SETUP.md` (launch) and `BACKUP.md` (NAS).
  - **Decided:**
    - **Hosting:** Cloudflare Pages free plan, project `sarahsbooks`. The production branch is this repo's
      branch (`claude/sarahs-website-nbke6r`); once live, every push to it goes live.
      - At launch, consider making `main` the production branch, so Claude's pushes become preview deployments
        and going live means merging. That's the user's call.
    - **Address:** `sarah.buitendyk.ca`. A CNAME to `sarahsbooks.pages.dev` is added by the user on their own BIND
      servers (`ns1`–`ns3.buitendyk.ca`). Never touch the other records, especially MX.
      - Self-hosting on the user's Linux server was considered and not chosen.
  - **Before any launch step:** tag the current commit `before-launch` (the user's restore point). The WordPress
    site stays untouched until the new site is checked.
  - **This repository is public.** SETUP.md step 0 recommends making it private, because the code holds the hidden
    page's address and `public/assets/downloads/words-of-love.docx`. Keep private details (IP addresses, machine
    names, NAS model or firmware, keys) out of this repo.
  - **NAS backups:** written and tested, not yet installed.
    - The NAS is a QNAP. Its shell is BusyBox, there's no `stty` and no python, its curl lives in `/sbin`,
      and `/tmp` is small.
    - Folder `/share/CACHEDEV3_DATA/scb-site-backup`. The user's start-up script is
      `/share/ICLDRVol2/datadr/startup.sh`; it should call `qnap-install.sh` (see BACKUP.md step 6).
- **Words of Love has no cover.** The image was missing on WordPress too.
- **The subscriber password isn't set yet.** Until Sarah sets it under Newsletter, subscriber pages say "This page isn't open yet". It goes in Kit's confirmation or welcome email.
- **The contact form became an email link.** Sarah's original sentence ends "…send a message with the form below."; that part is left off because there's no form.
- The **newsletter signup** and **reader reviews** sections still say "Coming soon…".
- **IGS #3 and #4** are placeholders based on "Four stories". In the starting content, IGS #2–#4 have
  `hide_buy` on; IGS #1 keeps its greyed-out Buy the book button.
- **Imported reviews, things Sarah may want to finish in the admin:**
  - 9 reviews from August 2024 have no cover; their pictures were on scbstories.wordpress.com, which refuses
    downloads. They show the dark cover with the title and author instead.
  - Only 12 reviews had genres on the old blog, so most reviews have none yet. Sarah can tick them in the admin.
- **Visitor counting and comments are built, but not switched on.** They need the D1 database and `STATS` binding from SETUP.md step 9.
  The user can do that at launch or any time later.
