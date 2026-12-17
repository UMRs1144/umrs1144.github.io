(() => {
  const en = document.documentElement.lang === "en";
  for (const button of document.querySelectorAll("button[data-copy]")) button.hidden = false;
  document.addEventListener("click", async event => {
    const button = event.target.closest("button[data-copy]");
    if (!button) return;
    const value = button.dataset.copy;
    const status = button.parentElement.querySelector('[role="status"]');
    try {
      await navigator.clipboard.writeText(value);
      status.textContent = en ? "Copied" : "Copié";
    } catch {
      status.textContent = value;
      const range = document.createRange();
      range.selectNodeContents(status);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
    }
  });
})();
