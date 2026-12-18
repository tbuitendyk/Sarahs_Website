// Mobile menu toggle. The menu still works without JavaScript:
// the <html> element only gets the "js" class (which hides the menu on
// small screens) when scripts run.
(function () {
  var toggle = document.querySelector(".menu-toggle");
  var nav = document.getElementById("site-nav");
  if (!toggle || !nav) return;

  toggle.addEventListener("click", function () {
    var open = nav.classList.toggle("is-open");
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
  });
})();

// Blog and Reviews page: the All / Blog / Book Reviews buttons, the search box and the page numbers
// work together, without reloading. Without JavaScript they are ordinary links and a form, handled
// by the server (render.js builds the same page numbers).
(function () {
  var bar = document.querySelector(".post-filter");
  if (!bar) return;
  var tools = document.querySelector(".post-tools");
  var grid = document.querySelector(".post-grid");
  var cards = document.querySelectorAll(".post-card");
  var empty = document.querySelector(".post-empty");
  var none = document.querySelector(".post-none");
  var about = document.getElementById("rating-system-link");
  var follow = document.getElementById("review-follow");
  var pagerNav = document.querySelector(".pager");
  var form = document.querySelector(".post-search");
  var box = form ? form.querySelector("input[type=search]") : null;
  var hiddenShow = form ? form.querySelector("input[name=show]") : null;
  // The Age group and Genre lists (when Sarah has them switched on). A card lists its own in data-ages / data-genres.
  var picks = [];
  var sels = form ? form.querySelectorAll("select.post-pick") : [];
  for (var si = 0; si < sels.length; si++) picks.push({ el: sels[si], param: sels[si].name, value: "" });
  // TRI-SARAH-TOPS picks only (a tick box, when some review is a pick). Picks have data-fav="1".
  var fav = form ? form.querySelector("input[name=fav]") : null;
  var favBox = fav && fav.closest ? fav.closest(".post-fav") : null;
  var per = grid ? parseInt(grid.getAttribute("data-per-page"), 10) : 0;
  if (!(per > 0)) per = 0;
  var show = "all";
  var page = 1;
  // Which kind of card each button shows (Movie & TV Reviews only when Sarah has switched its button on).
  var TYPES = { posts: "post", reviews: "review", movies: "screen" };
  function hasButton(key) { return Boolean(bar.querySelector('a[data-show="' + key + '"]')); }

  // Reads show, q and page from the address (also when Back or Forward is pressed).
  function fromAddress() {
    var params = {};
    location.search.replace(/^\?/, "").split("&").forEach(function (pair) {
      var i = pair.indexOf("=");
      if (i < 1) return;
      try { params[pair.slice(0, i)] = decodeURIComponent(pair.slice(i + 1).replace(/\+/g, " ")); } catch (e) { /* ignore */ }
    });
    show = TYPES[params.show] && hasButton(params.show) ? params.show : "all";
    page = Math.max(1, parseInt(params.page, 10) || 1);
    if (box) box.value = params.q || "";
    picks.forEach(function (pk) {
      var v = params[pk.param] || "";
      pk.el.value = v;
      if (pk.el.value !== v) pk.el.value = "";
      pk.value = pk.el.value;
    });
    if (fav) fav.checked = params.fav === "1";
  }

  function address(q, n) {
    var parts = [];
    if (show !== "all") parts.push("show=" + show);
    if (show !== "posts") picks.forEach(function (pk) { if (pk.value) parts.push(pk.param + "=" + encodeURIComponent(pk.value)); });
    if (show !== "posts" && fav && fav.checked) parts.push("fav=1");
    if (q) parts.push("q=" + encodeURIComponent(q));
    if (n > 1) parts.push("page=" + n);
    return location.pathname + (parts.length ? "?" + parts.join("&") : "");
  }

  // The same rule as pageList() in render.js: always 7 places, with "…" (null) for gaps.
  function pageList(cur, total) {
    var list = [];
    if (total <= 7) { for (var i = 1; i <= total; i++) list.push(i); return list; }
    if (cur <= 4) return [1, 2, 3, 4, 5, null, total];
    if (cur >= total - 3) return [1, null, total - 4, total - 3, total - 2, total - 1, total];
    return [1, null, cur - 1, cur, cur + 1, null, total];
  }

  function buildPager(q, pages) {
    if (!pagerNav) return;
    pagerNav.hidden = pages < 2;
    if (pages < 2) { pagerNav.innerHTML = ""; return; }
    function words(arrow, word, after) {
      return after ? '<span class="pager-word">' + word + '</span><span class="pager-arrow" aria-hidden="true">' + arrow + "</span>"
        : '<span class="pager-arrow" aria-hidden="true">' + arrow + '</span><span class="pager-word">' + word + "</span>";
    }
    function step(n, cls, word, arrow, after, rel) {
      if (n >= 1 && n <= pages) {
        return '<a class="pager-btn ' + cls + '" href="' + address(q, n).replace(/&/g, "&amp;") + '" data-page="' + n +
          '" rel="' + rel + '" aria-label="' + word + ' page">' + words(arrow, word, after) + "</a>";
      }
      return '<span class="pager-btn ' + cls + '" aria-disabled="true">' + words(arrow, word, after) + "</span>";
    }
    var html = [step(page - 1, "pager-prev", "Previous", "\u2190", false, "prev")];
    pageList(page, pages).forEach(function (n) {
      html.push(n === null ? '<span class="pager-gap" aria-hidden="true">\u2026</span>'
        : '<a class="pager-btn pager-num" href="' + address(q, n).replace(/&/g, "&amp;") + '" data-page="' + n + '" aria-label="Page ' + n + '"' +
          (n === page ? ' aria-current="page"' : "") + ">" + n + "</a>");
    });
    html.push(step(page + 1, "pager-next", "Next", "\u2192", true, "next"));
    pagerNav.innerHTML = html.join("\n");
  }

  // Whether a card has the age group or genre chosen in every list, and is a pick when only picks are wanted
  // (none of these apply to blog posts).
  function fits(card) {
    if (show === "posts") return true;
    for (var k = 0; k < picks.length; k++) {
      var have = " " + (card.getAttribute("data-" + picks[k].param + "s") || "") + " ";
      if (picks[k].value && have.indexOf(" " + picks[k].value + " ") === -1) return false;
    }
    return !(fav && fav.checked) || card.getAttribute("data-fav") === "1";
  }

  // how: "" (only show), "replace" (update the address) or "push" (a new step for the Back button).
  function apply(how) {
    var q = box ? box.value.trim().toLowerCase() : "";
    var picked = show !== "posts" && (picks.some(function (pk) { return pk.value; }) || Boolean(fav && fav.checked));
    var matches = [];
    for (var i = 0; i < cards.length; i++) {
      var type = cards[i].getAttribute("data-type");
      var ok = (show === "all" || TYPES[show] === type) &&
        (!q || (cards[i].getAttribute("data-search") || "").indexOf(q) !== -1) && fits(cards[i]);
      if (ok) matches.push(cards[i]);
      else cards[i].hidden = true;
    }
    var pages = per ? Math.max(1, Math.ceil(matches.length / per)) : 1;
    page = Math.min(Math.max(1, page), pages);
    for (var k = 0; k < matches.length; k++) {
      matches[k].hidden = per ? k < (page - 1) * per || k >= page * per : false;
    }
    if (empty) empty.hidden = matches.length > 0 || q !== "" || picked;
    if (none) none.hidden = matches.length > 0 || (q === "" && !picked);
    if (about) about.hidden = show === "posts";
    if (follow) follow.hidden = show !== "all" && show !== "reviews";
    picks.forEach(function (pk) { pk.el.hidden = show === "posts"; });
    if (favBox) favBox.hidden = show === "posts";
    var links = bar.querySelectorAll("a[data-show]");
    for (var j = 0; j < links.length; j++) {
      if (links[j].getAttribute("data-show") === show) links[j].setAttribute("aria-current", "true");
      else links[j].removeAttribute("aria-current");
    }
    if (hiddenShow) hiddenShow.value = show;
    buildPager(q, pages);
    if (how && window.history && history.replaceState) {
      try {
        if (how === "push") history.pushState(null, "", address(q, page));
        else history.replaceState(null, "", address(q, page) + location.hash);
      } catch (e) { /* e.g. a saved copy */ }
    }
  }

  bar.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a[data-show]") : null;
    if (!a) return;
    e.preventDefault();
    show = a.getAttribute("data-show");
    page = 1;
    apply("replace");
  });
  if (pagerNav) {
    pagerNav.addEventListener("click", function (e) {
      var a = e.target.closest ? e.target.closest("a[data-page]") : null;
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault();
      page = parseInt(a.getAttribute("data-page"), 10) || 1;
      apply("push");
      // Back to the top of the list, so the new page starts at its first card.
      var top = (tools || grid).getBoundingClientRect().top + (window.pageYOffset || 0) - 16;
      window.scrollTo(0, Math.max(0, top));
    });
  }
  window.addEventListener("popstate", function () { fromAddress(); apply(""); });
  if (form) {
    form.addEventListener("submit", function (e) { e.preventDefault(); page = 1; apply("replace"); });
    if (box) box.addEventListener("input", function () { page = 1; apply("replace"); });
    picks.forEach(function (pk) {
      pk.el.addEventListener("change", function () { pk.value = pk.el.value; page = 1; apply("replace"); });
    });
    if (fav) fav.addEventListener("change", function () { page = 1; apply("replace"); });
    if (!hiddenShow) {
      hiddenShow = document.createElement("input");
      hiddenShow.type = "hidden"; hiddenShow.name = "show";
      form.insertBefore(hiddenShow, form.firstChild);
    }
  }
  fromAddress();
  apply("");
})();

// Comments: dates in the reader's own time zone (the page is made in UTC), and the
// Post comment button can only be pressed once.
(function () {
  var times = document.querySelectorAll("time.comment-time[datetime]");
  for (var i = 0; i < times.length; i++) {
    var d = new Date(times[i].getAttribute("datetime"));
    if (!isNaN(d)) times[i].textContent = d.toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
  }
  var form = document.querySelector(".comment-form");
  if (!form) return;
  form.addEventListener("submit", function () {
    var button = form.querySelector("button[type=submit]");
    if (button) setTimeout(function () { button.disabled = true; }, 0);
  });
})();
