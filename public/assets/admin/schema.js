// What the admin shows: each section of the sidebar and the boxes in it.
// Field keys must match what src/render.js reads from the content.

import { tagNames, applyTagRenames } from "./tags.js";

const today = () => new Date().toISOString().slice(0, 10);

// Age groups and genres: the names Sarah keeps under Page settings become tick boxes on each review.
const tagChoices = (data, key) => tagNames(data?.blog_page?.[key]).map((n) => ({ value: n, label: n }));
const tagListHelp = (aWord) => `These are the choices in that list and the tick boxes on each review. You can add more or change their order. If you rename one, the reviews that had it change too. Taking one off this list takes it off the website. ${aWord} shows in the list once at least one review has it ticked.`;

const LIST_CHOICES = [
  { value: "my-books", label: "My Books" },
  { value: "anthologies", label: "Anthologies" },
  { value: "igs-files", label: "IGS: Files" },
  { value: "subscribers", label: "Hidden subscriber page" },
];

// The fixed lists, plus every page whose book list is "This page's own list".
const slugify = (s) => String(s ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "page";
export const pageListValue = (p) => "page:" + slugify(p.list_id || p.slug || p.title);
export function listChoices(data) {
  const own = (Array.isArray(data?.pages) ? data.pages : [])
    .filter((p) => p && typeof p === "object" && p.book_list === "own")
    .map((p) => ({ value: pageListValue(p), label: `${p.title || "New page"} page` }));
  return [...LIST_CHOICES, ...own];
}

const isReview = (p) => p.type === "review";
const isScreen = (p) => p.type === "screen";
const isRated = (p) => isReview(p) || isScreen(p);

// For Recent Release: every book (by its web address name), plus "no book".
export function bookChoices(data) {
  const books = (Array.isArray(data?.books) ? data.books : []).filter((b) => b && typeof b === "object" && b.title);
  return [{ value: "", label: "No book: fill in the boxes below by hand" },
    ...books.map((b) => ({ value: slugify(b.id || b.title), label: b.hidden === true ? `${b.title} (hidden)` : b.title }))];
}
const byHand = (rr) => !rr.book;

const RICH_HELP = "“Heading” makes a section heading and “Big line” a large line of text. “Quote” makes a boxed note, or a Bible verse when its last line is the reference (like John 1:5).";

export const BOOK_FIELDS = [
  { key: "title", label: "Title", type: "string", required: true },
  { key: "label", label: "Small gold label", type: "string", help: "Optional words above the title, e.g. “IGS: Files” or “Anthology · Books for Bibles Press”." },
  { key: "cover", label: "Cover picture", type: "image", help: "Leave empty for a dark “Cover coming soon” cover." },
  { key: "buy", label: "Buy link", type: "url", help: "Where people can buy the book (copy the address from Amazon, etc.). Leave it empty and the Buy the book button shows greyed out. Stories with download files show a Download button instead of Buy the book." },
  { key: "hide_buy", label: "Don’t show a Buy the book button for this book (for example, while it’s far from finished)", type: "boolean" },
  { key: "show_on", label: "Show this book on", type: "multiselect", choices: listChoices, help: "Pages you give their own book list (under Pages) appear here too. Books appear on each list in the order of this Books section. My Books is for books and anthologies, not short stories." },
  { key: "card_text", label: "Text under the cover", type: "text", help: "Optional words shown under the cover on the book lists." },
  { key: "description", label: "The book’s own page", type: "rich", help: "Write anything here and the book gets its own page, and its Learn more button turns on. " + RICH_HELP },
  {
    key: "downloads", label: "Free download files", type: "list", addLabel: "Add a download file",
    help: "Only for free stories. Add one file for each kind you offer: PDF, Word document, EPUB. Each gets its own Download button on the story’s page, and the story shows Download instead of Buy the book.",
    newItem: () => ({ file: "", label: "" }),
    summary: (d) => d.label || (d.file ? String(d.file).split("/").pop() : "New download: upload the file below"),
    fields: [
      { key: "file", label: "File (PDF, Word or EPUB, up to 10 MB)", type: "file" },
      { key: "label", label: "Button wording (optional)", type: "string", help: "Leave empty to show “PDF”, “Word document” or “EPUB (for e-readers)” automatically." },
    ],
  },
  { key: "download_heading", label: "Heading above the downloads", type: "string" },
  { key: "download_note", label: "Note under the downloads", type: "string" },
  { key: "id", label: "Web address name", type: "slug", help: "Used in the book page’s address, e.g. igs-1 gives books/igs-1.html. Leave empty to make one from the title. Don’t change it once people have the link." },
  { key: "subscribers_only", label: "Subscribers only: the book’s page and download need the subscriber password (set it under Newsletter)", type: "boolean" },
  { key: "hidden", label: "Keep this book’s page out of search engines (for subscriber-only stories)", type: "boolean" },
];

export const PAGE_FIELDS = [
  { key: "title", label: "Title", type: "string", required: true },
  { key: "eyebrow", label: "Small gold words above the title", type: "string" },
  { key: "intro", label: "Italic line under the title", type: "text" },
  { key: "photo", label: "Photo beside the text", type: "image" },
  { key: "photo_description", label: "What the photo shows", type: "string", help: "For people who can’t see pictures, e.g. “Sarah Buitendyk”." },
  { key: "body", label: "Page text", type: "rich", help: RICH_HELP },
  { key: "centered", label: "Centre the text", type: "boolean" },
  { key: "signup", label: "Show the newsletter sign-up form on this page", type: "boolean" },
  { key: "unlock_box", label: "Show the “Already a subscriber?” password box (it opens the subscriber stories page chosen under Newsletter)", type: "boolean", help: "Only people who signed up on that phone or computer see the box. Everyone else just sees the sign-up form. People who already entered the password see an “Open the subscriber stories” button instead." },
  {
    key: "book_list", label: "Book list on this page", type: "select",
    choices: [{ value: "none", label: "No book list" }, ...LIST_CHOICES, { value: "own", label: "This page’s own list" }],
    help: "Shows the books that have this list ticked under Books. Choose “This page’s own list” for a new page of your own (for example a series): then tick this page under each book’s “Show this book on”.",
    // Give the page a lasting name for its list, so changing its web address later doesn't lose its books.
    onSet: (page, value, data) => {
      if (value !== "own" || page.list_id) return;
      const taken = new Set((data?.pages || []).filter((p) => p !== page).map((p) => p.list_id || p.slug));
      const base = slugify(page.slug || page.title);
      let id = base;
      for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
      page.list_id = id;
    },
  },
  { key: "book_list_heading", label: "Heading above the book list", type: "string" },
  { key: "hide_card_downloads", label: "No Download buttons under the covers on this page (readers download from each story’s own page)", type: "boolean" },
  {
    key: "menu", label: "Show in the menu", type: "select",
    choices: [{ value: "main", label: "Main menu" }, { value: "under-my-books", label: "Under “My Books”" }, { value: "no", label: "Not in the menu" }],
  },
  { key: "menu_label", label: "Menu wording", type: "string", help: "The words in the menu, if different from the title." },
  { key: "menu_position", label: "Menu position", type: "number", help: "Lower numbers come first. Main menu: Home 10, Blog 20, About 30, Contact 40, In Progress 50, My Books 60. Under My Books: IGS: Files 10, Anthologies 20, Short Stories 30. Use a number in between to fit a page in, e.g. 35." },
  { key: "subscribers_only", label: "Subscribers only: visitors need the subscriber password to see this page (set it under Newsletter)", type: "boolean" },
  { key: "hidden", label: "Hidden page: not in the menu and kept out of search engines. Only people with the link can open it.", type: "boolean" },
  { key: "slug", label: "Web address name", type: "slug", help: "e.g. “about” gives about.html. Leave empty to make one from the title. Don’t change it once people have the link." },
  { key: "description", label: "Description for search engines", type: "text" },
];

export const SECTIONS = [
  {
    id: "books", label: "Books", kind: "list", key: "books", fields: BOOK_FIELDS,
    intro: "Every book on the site. Books show on the lists in this order, so keep the newest at the top.",
    addLabel: "Add a book", addAt: "start",
    newItem: () => ({ title: "New book", id: "", label: "", cover: "", buy: "", show_on: ["my-books"], hide_buy: false, card_text: "", description: "", downloads: [], download_heading: "Docs Download:", download_note: "", subscribers_only: false, hidden: false }),
    pageUrl: (b, slugify) => ((b.description || b.download || (b.downloads || []).some((d) => d && d.file)) ? `/books/${slugify(b.id || b.title)}.html` : null),
  },
  {
    id: "blog", label: "Blog and Reviews", kind: "list", key: "blog",
    intro: "Blog posts, book reviews, and movie and TV show reviews. The Blog and Reviews page shows them newest date first, three in a row, with buttons for All, Blog and Book Reviews (and Movie & TV Reviews once you switch that button on under Page settings), lists to choose an age group or a genre, and a search box. Each one also gets its own page.",
    // Shown above the list, folded away until opened.
    settings: {
      key: "blog_page", label: "Page settings: the page’s name, how many to a page, the Movie & TV Reviews button, age groups and genres, your rating system page, the line under its button, and the line under each review’s Info",
      fields: [
        { key: "title", label: "Page name (also used in the menu)", type: "string", help: "e.g. Blog and Reviews" },
        { key: "per_page", label: "How many posts and reviews on each page", type: "number", min: 0, step: 1, help: "The rest go on page 2, 3 and so on, with page numbers under them. On a computer they’re three in a row, so 9, 12 or 15 fill every row. 0 shows them all on one page. Empty means 10." },
        { key: "show_screen", label: "Show a button for movie and TV show reviews on the Blog and Reviews page", type: "boolean", help: "Tick this when you start writing movie and TV show reviews. Until then the button isn’t on the page. (Any movie or TV review you write still shows under All.)" },
        { key: "screen_label", label: "Name of that button", type: "string", showIf: (bp) => bp && bp.show_screen === true, help: "e.g. Movie & TV Reviews" },
        { key: "show_ages", label: "Show the age group list on the Blog and Reviews page", type: "boolean", help: "Readers can choose an age group to see only those reviews. Untick it to take the list off the page. (Each review still shows its age group in its Info and on its card.)" },
        { key: "ages", label: "Age groups (one on each line)", type: "text", rows: 5, help: tagListHelp("An age group"),
          onCommit: (before, after, data) => applyTagRenames(data, "ages", before, after) },
        { key: "show_genres", label: "Show the genre list on the Blog and Reviews page", type: "boolean", help: "Readers can choose a genre to see only those reviews. Untick it to take the list off the page. (Each review still shows its genres in its Info.)" },
        { key: "genres", label: "Genres (one on each line)", type: "text", rows: 10, help: tagListHelp("A genre"),
          onCommit: (before, after, data) => applyTagRenames(data, "genres", before, after) },
        { key: "show_favorites", label: "Show the TRI-SARAH-TOPS picks choice on the Blog and Reviews page", type: "boolean", help: "Readers can tick it to see only your picks (the reviews you marked with the little dinosaur). It shows once at least one review is a pick. Untick it to take it off the page. (The dinosaur still shows on your picks.)" },
        { key: "favorite_label", label: "Name of your picks", type: "string", pickBadges: true, help: "e.g. TRI-SARAH-TOPS picks. Shown beside the tick box, and when someone points at the dinosaur." },
        { key: "favorite_image", label: "Picture for your picks (in place of the dinosaur)", type: "image", pickBadges: true, help: "Leave it empty to use the gold dinosaur drawing. A picture here takes its place everywhere: on your picks’ cards, at the top of their pages, beside the tick box and on the Pick badges here. You can change it or remove it at any time. A picture with a see-through background (PNG) looks best, because it sits on the dark top of the review page as well as on the white cards. It’s shrunk to fit the dinosaur’s space." },
        { key: "rating_page_title", label: "Name of the rating system page (also its button)", type: "string", help: "e.g. My Rating System. The button is on the Blog and Reviews page, beside the reviews (not when only Blog is chosen)." },
        { key: "reviews_intro", label: "Rating system page: how my reviews and ratings work", type: "rich", help: "Its own page, so it isn’t in the way of the reviews. Leave it empty to have no rating system page or button." },
        { key: "follow_text", label: "Line under the rating system button (e.g. where else you put your reviews)", type: "rich", help: "Shown on the Blog and Reviews page under the rating system button, when All or Book Reviews is chosen (not when only Blog or Movie & TV Reviews is chosen). Leave it empty to leave it out." },
        { key: "rating_help", label: "Line under the Info on every review", type: "text", rows: 2, help: "Shown on each review that has ratings or Info, as a link to the rating system page. Leave it empty to leave it out." },
      ],
    },
    addAt: "start",
    adds: [
      { label: "Write a new post", newItem: () => ({ type: "post", title: "New post", date: today(), body: "", slug: "" }) },
      { label: "Write a book review", newItem: () => ({ type: "review", title: "", author: "", cover: "", content_rating: "", content_notes: "", personal_rating: "", favorite: false, ages: [], genres: [], faith: "", find_link: "", date: today(), synopsis: "", thoughts: "", slug: "" }) },
      { label: "Write a movie or TV show review", newItem: () => ({ type: "screen", screen_kind: "movie", title: "", year: "", cover: "", content_rating: "", content_notes: "", personal_rating: "", favorite: false, ages: [], genres: [], faith: "", find_link: "", date: today(), synopsis: "", thoughts: "", slug: "" }) },
    ],
    search: "Find a post or review by its title or author",
    summary: (p) => (p.type === "review" ? [p.title || "New book review", p.author ? `by ${p.author}` : ""].filter(Boolean).join(" ")
      : p.type === "screen" ? [p.title || (p.screen_kind === "tv" ? "New TV show review" : "New movie review"), p.year ? `(${p.year})` : ""].filter(Boolean).join(" ") : p.title),
    fields: [
      { key: "screen_kind", label: "Movie or TV show?", type: "select", showIf: isScreen, choices: [{ value: "movie", label: "Movie" }, { value: "tv", label: "TV show" }], help: "The website calls it a Movie Review or a TV Show Review." },
      { key: "title", label: (p) => (p.type === "review" ? "Book title" : p.type === "screen" ? "Movie or TV show title" : "Title"), type: "string", required: true },
      { key: "author", label: "Author", type: "string", showIf: isReview },
      { key: "year", label: "Year or season (optional)", type: "string", showIf: isScreen, help: "Shown under the title, e.g. 2019, or Season 2 (2021)." },
      { key: "cover", label: (p) => (p.type === "screen" ? "Poster picture" : "Cover picture"), type: "image", showIf: isRated,
        help: (p) => (p.type === "screen" ? "A tall picture, like a movie poster, fits best. Leave empty for a dark cover with the title and year." : "Leave empty for a dark cover with the title and author.") },
      { key: "content_rating", label: "Content Rating", type: "stars", showIf: isRated, help: "A number from 0 to 5, e.g. 4, 4.5 or 3.8. No rating (an empty box) leaves the stars off the website (the notes still show). A rating of 0 shows five empty stars." },
      { key: "content_notes", label: "Content Rating notes", type: "text", rows: 6, showIf: isRated, help: "Short notes shown under the Content Rating, one per line, e.g. “Romance: 5 (…)”." },
      { key: "personal_rating", label: "Personal Rating", type: "stars", showIf: isRated, help: "A number from 0 to 5, e.g. 4, 4.5 or 3.8. It shows as stars, with the number under them on the review’s page. No rating (an empty box) leaves the Personal Rating off the website. A rating of 0 shows five empty stars." },
      { key: "favorite", label: "TRI-SARAH-TOPS pick: one of my favourites", type: "boolean", showIf: isRated,
        help: "Puts the little dinosaur beside the title, on the review’s card and on its page, and adds it to your picks on the Blog and Reviews page." },
      { key: "ages", label: "Info: Age group (tick any that fit)", type: "multiselect", showIf: isRated, choices: (data) => tagChoices(data, "ages"),
        help: "Shown under the ratings, after “Info”, and on the review’s card. The age groups are under Page settings at the top of this section." },
      { key: "genres", label: "Info: Genre (tick any that fit)", type: "multiselect", showIf: isRated, choices: (data) => tagChoices(data, "genres"),
        help: "Shown under the ratings, after “Info”. (Not on the review’s card, which shows only its age group.) The genres are under Page settings at the top of this section." },
      { key: "faith", label: "Info: Faith", type: "string", showIf: isRated, help: "Shown under the ratings, after “Info”." },
      { key: "find_link", label: (p) => (p.type === "screen" ? "Where to watch it (link)" : "Where to find the book (link)"), type: "url", showIf: isRated,
        help: (p) => (p.type === "screen" ? "Optional. Shown as a “Where to watch” button. Leave it empty and nothing shows on the website." : "Optional. Leave it empty and nothing shows on the website.") },
      { key: "date", label: "Date", type: "date" },
      // Reviews have a Synopsis and Thoughts. Older reviews may still have text in "body" (from before): that box
      // shows only while it has something in it, and its text is shown first, with no heading.
      { key: "body", label: (p) => (isRated(p) ? "Other review text (from before Synopsis and Thoughts)" : "Post"), type: "rich",
        showIf: (p) => !isRated(p) || String(p.body ?? "").trim() !== "",
        help: (p) => (isRated(p) ? "Shown first on the review’s page, above the Synopsis, with no heading. You can move it into the Synopsis and Thoughts boxes below, or leave it. Once this box is empty, it goes away." : RICH_HELP) },
      { key: "synopsis", label: "Synopsis", type: "rich", showIf: isRated,
        help: "Shown on the review’s page under the heading “Synopsis:”. Leave it empty and the heading isn’t shown either. " + RICH_HELP },
      { key: "thoughts", label: "Thoughts", type: "rich", showIf: isRated,
        help: "Your thoughts, shown under the heading “Thoughts:” (after the Synopsis). Leave it empty and the heading isn’t shown either. " + RICH_HELP },
      { key: "comments_off", label: (p) => (isRated(p) ? "No comments on this review" : "No comments on this post"), type: "boolean", help: "Hides the comments and the comment form here. The comments are kept, and come back if you untick this." },
      { key: "goodreads_copy", label: "Copy for Goodreads", type: "grcopy", showIf: isReview,
        help: "To put this review on Goodreads too: find the book on Goodreads and choose your stars there, then press “Copy the review” and paste it into the review box. It comes out like your Reader’s Cove posts: the ratings and Info, then your review (Goodreads shows the book’s own cover). Nothing is sent to Goodreads unless you paste it." },
      { key: "slug", label: "Web address name", type: "slug", help: "Used in this page’s address, e.g. my-first-post gives blog/my-first-post.html. Filled in from the title when you save. Don’t change it once people have the link (its comments are kept under this name too)." },
    ],
    pageUrl: (item, slugify) => `/blog/${slugify(item.slug || item.title)}.html`,
  },
  {
    id: "comments", label: "Comments", kind: "comments",
    intro: "What readers write under your blog posts and reviews. New comments wait here until you choose to show them on the website. What you do in this list happens straight away: there’s no need to press Save.",
    settings: {
      key: "comments", label: "Comment settings (press Save after changing them)",
      fields: [
        { key: "allow", label: "Let readers comment on blog posts and reviews", type: "boolean", help: "Untick to hide all comments and the comment form. The comments are kept, and come back if you tick it again." },
        { key: "approve_first", label: "Check each comment before it shows on the website (recommended)", type: "boolean", help: "Untick and new comments show straight away. You can still take one off the website or delete it here." },
        { key: "heading", label: "Heading above the comments", type: "string", help: "e.g. Comments" },
        { key: "intro", label: "Words above the comment form (optional)", type: "text", rows: 2 },
        { key: "waiting_message", label: "Thank-you message while a comment waits for you", type: "text", rows: 2, help: "Shown to the reader after they send a comment." },
        { key: "posted_message", label: "Thank-you message when comments show straight away", type: "text", rows: 2, help: "Used when “Check each comment” is off." },
      ],
    },
  },
  {
    id: "pages", label: "Pages", kind: "list", key: "pages", fields: PAGE_FIELDS,
    intro: "The site’s pages (Home, Blog, Contact and In Progress have their own sections). Add a page here and choose where it goes in the menu.",
    addLabel: "Add a page", addAt: "end",
    newItem: () => ({ title: "New page", slug: "", menu: "main", menu_label: "", menu_position: 55, eyebrow: "", intro: "", photo: "", photo_description: "", body: "", book_list: "none", book_list_heading: "", centered: false, hidden: false, description: "" }),
    pageUrl: (pg, slugify) => `/${slugify(pg.slug || pg.title)}.html`,
  },
  {
    id: "home", label: "Home page", kind: "object", key: "home", pageUrl: () => "/",
    fields: [
      { key: "hero", label: "Welcome banner", type: "group", fields: [
        { key: "welcome", label: "Top line", type: "string" },
        { key: "left", label: "Left word (script letters)", type: "string" },
        { key: "middle", label: "Middle words (old-style letters, one word per line)", type: "string" },
        { key: "middle_small", label: "Small middle word", type: "string" },
        { key: "right", label: "Right word (bold letters)", type: "string" },
      ] },
      { key: "recent_release", label: "Recent release", type: "group", fields: [
        { key: "section_title", label: "Section heading", type: "string" },
        {
          key: "book", label: "Which book", type: "select", choices: bookChoices,
          help: "The book’s title, small gold label, cover, and Learn more and Buy the book (or Download) buttons come from Books, so they stay up to date by themselves. The heading, verse and text below are this section’s own words.",
          // Give the book a lasting web address name, so renaming its title later doesn't unlink it.
          onSet: (rr, value, data) => {
            const b = (data?.books || []).find((x) => x && !x.id && slugify(x.title) === value);
            if (b) b.id = value;
          },
        },
        { key: "label", label: "Small gold label", type: "string", showIf: byHand },
        { key: "title", label: "Book title", type: "string", showIf: byHand },
        { key: "cover", label: "Cover picture", type: "image", showIf: byHand },
        { key: "quote", label: "Verse or quote", type: "text" },
        { key: "quote_source", label: "Where the verse is from", type: "string" },
        { key: "text", label: "Text", type: "rich" },
        { key: "learn_more", label: "Learn more link", type: "url", help: "e.g. books/light-through-his-love.html", showIf: byHand },
        { key: "buy", label: "Buy link", type: "url", showIf: byHand },
      ] },
      { key: "about", label: "About me", type: "group", fields: [
        { key: "section_title", label: "Section heading", type: "string" },
        { key: "photo", label: "Photo", type: "image" },
        { key: "photo_description", label: "What the photo shows", type: "string" },
        { key: "text", label: "Text", type: "rich", help: RICH_HELP },
      ] },
      { key: "reviews", label: "What readers are saying", type: "group", fields: [
        { key: "title", label: "Section heading", type: "string" },
        { key: "text", label: "Text", type: "rich" },
      ] },
      { key: "newsletter", label: "Newsletter signup", type: "group", fields: [
        { key: "title", label: "Section heading", type: "string" },
        { key: "show_signup", label: "Show the sign-up form (its words are under Newsletter)", type: "boolean" },
        { key: "text", label: "Extra text above the form (optional)", type: "rich" },
      ] },
    ],
  },
  {
    id: "progress", label: "In Progress", kind: "object", key: "progress", pageUrl: () => "/in-progress.html",
    fields: [
      { key: "title", label: "Page title", type: "string" },
      { key: "eyebrow", label: "Small gold words above the title", type: "string" },
      {
        key: "items", label: "Works in progress", type: "list", addLabel: "Add a work in progress",
        newItem: () => ({ title: "New story", text: "", link: "", show_bar: true, percent: 0 }),
        fields: [
          { key: "title", label: "Title", type: "string", required: true },
          { key: "text", label: "Text", type: "rich" },
          { key: "show_bar", label: "Show a progress bar", type: "boolean" },
          { key: "percent", label: "Progress bar", type: "percent" },
          { key: "link", label: "Link", type: "url", help: "Optional page the title links to, e.g. igs-files.html or books/igs-1.html." },
        ],
      },
      { key: "description", label: "Description for search engines", type: "text" },
    ],
  },
  {
    id: "contact", label: "Contact page", kind: "object", key: "contact", pageUrl: () => "/contact.html",
    fields: [
      { key: "title", label: "Page title", type: "string" },
      { key: "show_signup", label: "Show the newsletter sign-up form at the top", type: "boolean" },
      { key: "note", label: "Note in a box at the top (optional)", type: "rich" },
      { key: "heading", label: "Heading", type: "string" },
      { key: "text", label: "Text", type: "rich" },
      { key: "button_label", label: "Email button wording", type: "string" },
      { key: "direct_text", label: "Words before the email address", type: "string" },
      { key: "description", label: "Description for search engines", type: "text" },
    ],
  },
  {
    id: "newsletter", label: "Newsletter", kind: "object", key: "newsletter", pageUrl: () => "/",
    intro: "The sign-up form (from Kit) and the subscriber password. The form shows wherever “Show the sign-up form” is ticked.",
    fields: [
      { key: "subscriber_password", label: "Subscriber password", type: "string", help: "Opens every page and story marked “Subscribers only”. Put it in the email Kit sends when someone confirms, or in your newsletters. If you change it, everyone needs the new one. Capital letters don’t matter. Until a password is set, subscriber pages stay closed." },
      { key: "remember_days", label: "How many days the password is remembered", type: "number", help: "After someone enters the subscriber password, their phone or computer opens the stories without asking again for this many days (30 is about a month). Then they type it again." },
      { key: "locked_message", label: "Message on locked pages", type: "rich" },
      { key: "subscriber_page", label: "Subscriber stories page (its web address name)", type: "slug", help: "The page the “Already a subscriber?” box opens, e.g. subscriber-stories-iud5ltq5." },
      { key: "unlock_prompt", label: "Words above the “Already a subscriber?” password box", type: "rich" },
      { key: "heading", label: "Form heading", type: "string" },
      { key: "text", label: "Form text", type: "rich" },
      { key: "picture", label: "Picture on the form", type: "image" },
      { key: "placeholder", label: "Words inside the email box", type: "string" },
      { key: "button", label: "Button wording", type: "string" },
      { key: "small_print", label: "Small print under the button", type: "string" },
      { key: "success_message", label: "Message after someone subscribes", type: "string", help: "Keep this the same as in Kit." },
      { key: "subscribed_message", label: "Message when someone who already subscribed comes back", type: "string", help: "Kit remembers people who signed up on that device and shows this instead of the form." },
      { key: "kit_form_id", label: "Kit form number", type: "string", help: "From the form’s HTML code in Kit: the number after /forms/ (e.g. 10220250). Only change this if you make a new form in Kit." },
      { key: "kit_uid", label: "Kit form code", type: "string", help: "From the same code: the value after data-uid= (e.g. ab3680b7b5)." },
    ],
  },
  {
    id: "site", label: "Site settings", kind: "object", key: "site", pageUrl: () => "/",
    fields: [
      { key: "site_name", label: "Site name", type: "string" },
      { key: "tagline", label: "Tagline", type: "string" },
      { key: "author", label: "Author name (shown on “coming soon” covers)", type: "string" },
      { key: "email", label: "Email address", type: "string", help: "Shown on the Contact page and at the bottom of every page." },
      { key: "copyright", label: "Line at the very bottom", type: "string" },
      { key: "description", label: "Description for search engines", type: "text" },
    ],
  },
  { id: "visitors", label: "Visitors", kind: "visitors", intro: "How many people visit the website, what they read and download, and where they come from." },
  { id: "files", label: "Pictures & files", kind: "files" },
  { id: "history", label: "Undo & history", kind: "history" },
  { id: "backups", label: "Backups", kind: "backups" },
  { id: "account", label: "Password", kind: "account" },
];

// Pictures that are part of the site's design, offered in the picture chooser.
export const BUILT_IN_PICTURES = [
  { url: "/assets/images/sarah.jpg", name: "sarah.jpg" },
  { url: "/assets/images/covers/light-through-his-love.jpg", name: "light-through-his-love.jpg" },
  { url: "/assets/images/logo.png", name: "logo.png" },
];
