// PREVIEW ONLY (copied in by tools/export-static.mjs; never used on the real site).
// The preview has no comments database, so the comment form only shows the thank-you message.
(function () {
  var form = document.querySelector(".comment-form");
  if (!form) return;
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var old = form.parentNode.querySelector(".comment-notice");
    if (old) old.remove();
    var note = document.createElement("p");
    note.className = "comment-notice";
    note.setAttribute("role", "status");
    note.textContent = (form.getAttribute("data-practice-message") || "Thank you!") +
      " (Practice only: nothing was sent. On the real website the comment goes to the admin’s Comments section.)";
    form.parentNode.insertBefore(note, form);
    form.reset();
    note.scrollIntoView({ block: "center" });
  });
})();
