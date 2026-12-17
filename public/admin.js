document.querySelectorAll("form.remove").forEach((form) => {
  form.addEventListener("submit", (event) => {
    const name = form.getAttribute("data-name") || "this RSVP";
    if (!window.confirm(`Remove ${name}?`)) event.preventDefault();
  });
});
