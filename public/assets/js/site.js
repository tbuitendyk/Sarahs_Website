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

// Blog page: the All / Blog / Book Reviews buttons show or hide the cards without reloading.
// Without JavaScript the buttons are ordinary links (blog.html?show=reviews), filtered by the server.
(function () {
  var bar = document.querySelector(".post-filter");
  if (!bar) return;
  var cards = document.querySelectorAll(".post-card");
  var empty = document.querySelector(".post-empty");
  function apply(show, remember) {
    var shown = 0;
    for (var i = 0; i < cards.length; i++) {
      var type = cards[i].getAttribute("data-type");
      var ok = show === "all" || (show === "reviews" ? type === "review" : type === "post");
      cards[i].hidden = !ok;
      if (ok) shown++;
    }
    if (empty) empty.hidden = shown > 0;
    var links = bar.querySelectorAll("a[data-show]");
    for (var j = 0; j < links.length; j++) {
      if (links[j].getAttribute("data-show") === show) links[j].setAttribute("aria-current", "true");
      else links[j].removeAttribute("aria-current");
    }
    if (remember && window.history && history.replaceState) {
      try { history.replaceState(null, "", location.pathname + (show === "all" ? "" : "?show=" + show)); } catch (e) { /* e.g. a saved copy of the page */ }
    }
  }
  bar.addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a[data-show]") : null;
    if (!a) return;
    e.preventDefault();
    apply(a.getAttribute("data-show"), true);
  });
  var m = location.search.match(/[?&]show=(posts|reviews)\b/);
  apply(m ? m[1] : "all", false);
})();
