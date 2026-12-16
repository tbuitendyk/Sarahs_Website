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

// Blog and Reviews page: the All / Blog / Book Reviews buttons and the search box work together,
// without reloading. Without JavaScript they are an ordinary link and form, handled by the server.
(function () {
  var bar = document.querySelector(".post-filter");
  if (!bar) return;
  var cards = document.querySelectorAll(".post-card");
  var empty = document.querySelector(".post-empty");
  var none = document.querySelector(".post-none");
  var about = document.getElementById("rating-system-link");
  var form = document.querySelector(".post-search");
  var box = form ? form.querySelector("input[type=search]") : null;
  var hiddenShow = form ? form.querySelector("input[name=show]") : null;
  var m = location.search.match(/[?&]show=(posts|reviews)\b/);
  var show = m ? m[1] : "all";

  function apply(remember) {
    var q = box ? box.value.trim().toLowerCase() : "";
    var shown = 0;
    for (var i = 0; i < cards.length; i++) {
      var type = cards[i].getAttribute("data-type");
      var ok = (show === "all" || (show === "reviews" ? type === "review" : type === "post")) &&
        (!q || (cards[i].getAttribute("data-search") || "").indexOf(q) !== -1);
      cards[i].hidden = !ok;
      if (ok) shown++;
    }
    if (empty) empty.hidden = shown > 0 || q !== "";
    if (none) none.hidden = shown > 0 || q === "";
    if (about) about.hidden = show === "posts";
    var links = bar.querySelectorAll("a[data-show]");
    for (var j = 0; j < links.length; j++) {
      if (links[j].getAttribute("data-show") === show) links[j].setAttribute("aria-current", "true");
      else links[j].removeAttribute("aria-current");
    }
    if (hiddenShow) hiddenShow.value = show;
    if (remember && window.history && history.replaceState) {
      var parts = [];
      if (show !== "all") parts.push("show=" + show);
      if (q) parts.push("q=" + encodeURIComponent(q));
      try { history.replaceState(null, "", location.pathname + (parts.length ? "?" + parts.join("&") : "") + location.hash); } catch (e) { /* e.g. a saved copy */ }
    }
  }

  bar.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a[data-show]") : null;
    if (!a) return;
    e.preventDefault();
    show = a.getAttribute("data-show");
    apply(true);
  });
  if (form) {
    form.addEventListener("submit", function (e) { e.preventDefault(); apply(true); });
    if (box) box.addEventListener("input", function () { apply(true); });
    if (!hiddenShow) {
      hiddenShow = document.createElement("input");
      hiddenShow.type = "hidden"; hiddenShow.name = "show";
      form.insertBefore(hiddenShow, form.firstChild);
    }
  }
  apply(false);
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
