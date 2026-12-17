function corporateGift(amount, turnover = 0) {
  const eligible = Math.min(amount, Math.max(20000, turnover * 0.005));
  const reduction = Math.min(eligible, 2000000) * 0.6 + Math.max(0, eligible - 2000000) * 0.4;
  return { reduction, cost: amount - reduction, carry: amount - eligible };
}

if (typeof module !== "undefined") module.exports = { corporateGift };
if (typeof document !== "undefined") (() => {
  const amount = document.getElementById("don-amount");
  const team = document.getElementById("don-team");
  const presets = document.querySelector(".don-presets");
  const estimate = document.querySelector(".don-estimate");
  const reference = document.getElementById("don-reference");
  const unit = reference.textContent;
  const mail = document.getElementById("don-mail");
  const copy = document.querySelector(".don-copy");
  const status = document.querySelector(".don-copy-status");
  const english = document.documentElement.lang === "en";
  const euros = new Intl.NumberFormat(english ? "en-IE" : "fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 2, minimumFractionDigits: 0 });

  const form = document.getElementById("don-form");
  const next = document.getElementById("don-continue");
  const requested = new URLSearchParams(location.search).get("equipe");
  if (/^[1-5]$/.test(requested)) team.selectedIndex = Number(requested);
  function updateLink() {
    const url = new URL(form.action);
    url.search = new URLSearchParams(new FormData(form));
    next.href = url.href;
    const language = document.querySelector(".utility-links .lang");
    if (language) {
      const pair = new URL(language.href);
      pair.search = team.selectedIndex ? "?equipe=" + team.selectedIndex : "";
      language.href = pair.href;
    }
  }
  next.addEventListener("click", event => {
    if (!form.reportValidity()) event.preventDefault();
    else updateLink();
  });
  const fields = document.getElementById("gift-fields");
  const value = document.getElementById("gift-value");
  const turnover = document.getElementById("gift-turnover");
  const output = document.getElementById("gift-result");
  function companyEstimate() {
    if (!value.validity.valid || !turnover.validity.valid) {
      output.value = english ? "Check the amounts entered." : "Vérifiez les montants saisis.";
      return;
    }
    const result = corporateGift(value.valueAsNumber, turnover.valueAsNumber || 0);
    output.value = (english ? "Estimated cost " : "Coût estimé ") + euros.format(result.cost)
      + (english ? " · Tax relief " : " · Réduction ") + euros.format(result.reduction)
      + (english ? " · Gift carried forward " : " · Don reportable ") + euros.format(result.carry);
  }
  fields.hidden = false;
  fields.addEventListener("input", companyEstimate);
  companyEstimate();

  function showAmount() {
    updateLink();
    const value = amount.valueAsNumber;
    for (const button of presets.children) {
      button.setAttribute("aria-pressed", String(value === Number(button.value)));
    }
    estimate.textContent = amount.validity.valid
      ? (english
        ? "Estimated cost after the full French income tax reduction (66%), if eligible: " + euros.format(value * 0.34) + "."
        : "Soit " + euros.format(value * 0.34) + " après une réduction d’impôt sur le revenu de 66 %, si vous y êtes éligible.")
      : "";
  }

  function showDestination() {
    updateLink();
    reference.textContent = team.value ? unit + " — " + team.value : unit;
    const message = english
      ? "Hello,\n\nI would like to support " + reference.textContent + ". Could you confirm how my donation will be allocated?\n\nThank you."
      : "Bonjour,\n\nJe souhaite soutenir " + reference.textContent + ". Pourriez-vous me confirmer les modalités d’affectation de mon don ?\n\nMerci.";
    mail.href = "mailto:fondation.contact@inserm.fr?subject=" + encodeURIComponent(english ? "Donation to UMR-S 1144" : "Affectation d’un don à l’UMR-S 1144") + "&body=" + encodeURIComponent(message);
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
        status.textContent = english ? "Reference copied." : "Mention copiée.";
      } catch {
        status.textContent = english ? "Select the reference above to copy it." : "Sélectionnez la mention ci-dessus pour la copier.";
      }
    });
  }
  showAmount();
  showDestination();
  window.addEventListener("pageshow", () => { showAmount(); showDestination(); });
})();
