(() => {
  const amount = document.getElementById("don-amount");
  const team = document.getElementById("don-team");
  const presets = document.querySelector(".don-presets");
  const estimate = document.querySelector(".don-estimate");
  const reference = document.getElementById("don-reference");
  const unit = reference.textContent;
  const mail = document.getElementById("don-mail");
  const copy = document.querySelector(".don-copy");
  const status = document.querySelector(".don-copy-status");
  const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

  function showAmount() {
    const value = amount.valueAsNumber;
    for (const button of presets.children) {
      button.setAttribute("aria-pressed", String(value === Number(button.value)));
    }
    estimate.textContent = amount.validity.valid
      ? "Soit " + euros.format(value * 0.34) + " après une réduction d’impôt sur le revenu de 66 %, si vous y êtes éligible."
      : "";
  }

  function showDestination() {
    reference.textContent = team.value ? unit + " — " + team.value : unit;
    const message = "Bonjour,\n\nJe souhaite soutenir " + reference.textContent + ". Pourriez-vous me confirmer les modalités d’affectation de mon don ?\n\nMerci.";
    mail.href = "mailto:fondation.contact@inserm.fr?subject=" + encodeURIComponent("Affectation d’un don à l’UMR-S 1144") + "&body=" + encodeURIComponent(message);
    status.textContent = "";
  }

  presets.hidden = false;
  estimate.hidden = false;
  for (const button of presets.children) {
    button.addEventListener("click", () => { amount.value = button.value; showAmount(); });
  }
  amount.addEventListener("input", showAmount);
  team.addEventListener("change", showDestination);
  if (navigator.clipboard?.writeText) {
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(reference.textContent);
        status.textContent = "Mention copiée.";
      } catch {
        status.textContent = "Sélectionnez la mention ci-dessus pour la copier.";
      }
    });
  }
  showAmount();
  showDestination();
  window.addEventListener("pageshow", () => { showAmount(); showDestination(); });
})();
