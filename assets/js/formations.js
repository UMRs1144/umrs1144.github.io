"use strict";

const english = document.documentElement.lang === "en";

const form = document.querySelector("#dossier");
const statusLine = document.querySelector("#dossier-status");
const result = document.querySelector("#dossier-result");
const download = document.querySelector("#dossier-download");
let draftUrl;
let revision = 0;
// Le formulaire est directement visible sur Rejoindre, repliable sur Formations.
const section = form.closest("details");

function followBookmark() {
  if (location.hash === "#tutoriels") location.replace(english ? "tutorials.html" : "tutoriels.html");
  if (section && location.hash === "#candidature") section.open = true;
}
followBookmark();
window.addEventListener("hashchange", followBookmark);

const teamSelect = form.elements.equipe;
const contactLine = document.querySelector("#dossier-contact");

function showContact() {
  contactLine.textContent = (english ? "Email recipient · " : "Destinataire du courriel · ") + teamSelect.selectedOptions[0].dataset.contact;
}

const applicationParams = new URLSearchParams(location.search);
const postdocTeam = applicationParams.get("postdoc");
const internshipTeam = applicationParams.get("stage");
const requestedTeam = postdocTeam || internshipTeam || applicationParams.get("equipe");
const teamOption = Array.from(teamSelect.options).find(option => option.dataset.route === requestedTeam);
if (teamOption && requestedTeam !== "unite") {
  teamSelect.selectedIndex = teamOption.index;
  if (postdocTeam || internshipTeam) form.elements.motif.value = postdocTeam ? "Post-doctorat" : "Stage";
  if (section) section.open = true;
}

showContact();
teamSelect.addEventListener("change", showContact);

function clearDraft() {
  revision++;
  result.hidden = true;
  statusLine.textContent = "";
  if (draftUrl) URL.revokeObjectURL(draftUrl);
  draftUrl = null;
}

const submitButton = document.querySelector("#dossier-submit");
const buttonLabel = submitButton.querySelector("span");
const instructions = document.querySelector("#dossier-instructions");
const draftInstructions = instructions.textContent;
const draftLabel = buttonLabel.textContent;
const relay = form.dataset.relay?.startsWith("/") ? form.dataset.relay : "";
let direct = false;
let submissionId;
let busy = false;
let completed = false;

function setDeliveryMode(available) {
  direct = available;
  buttonLabel.textContent = direct ? submitButton.dataset.sendLabel : draftLabel;
  instructions.textContent = direct
    ? (english ? "Attach your CV and cover letter as PDFs. Your application will be sent directly to the selected recipient."
      : "Joignez votre CV et votre lettre en PDF. Votre candidature sera envoyée directement au destinataire choisi.")
    : draftInstructions;
}

if (relay) {
  submitButton.disabled = true;
  async function checkRelay() {
    if (section && !section.open) return;
    section?.removeEventListener("toggle", checkRelay);
    buttonLabel.textContent = english ? "Checking availability…" : "Vérification de l’envoi…";
    instructions.textContent = english ? "Select a recipient and attach your CV and cover letter as PDFs."
      : "Choisissez votre destinataire et joignez votre CV et votre lettre en PDF.";
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await fetch(relay, { signal: controller.signal, credentials: "omit", referrerPolicy: "no-referrer" });
      setDeliveryMode(response.ok && (await response.json()).message === "Relais de candidatures configuré.");
    } catch {
      setDeliveryMode(false);
    } finally {
      clearTimeout(timeout);
      submitButton.disabled = false;
    }
  }
  section?.addEventListener("toggle", checkRelay);
  checkRelay();
}

form.addEventListener("input", () => {
  clearDraft();
  submissionId = null;
  if (completed) {
    completed = false;
    setDeliveryMode(direct);
    submitButton.disabled = false;
  }
});

async function sendApplication(data) {
  data.set("destination", teamSelect.selectedOptions[0].dataset.route);
  submissionId ||= crypto.randomUUID();
  data.set("reference", submissionId);
  statusLine.textContent = english ? "Sending your application…" : "Envoi de la candidature…";
  const response = await fetch(relay, { method: "POST", body: data, credentials: "omit", referrerPolicy: "no-referrer" });
  if (response.status === 403 || response.status === 503) {
    setDeliveryMode(false);
    statusLine.textContent = english ? "Direct delivery is unavailable. Prepare a draft to send from your email app."
      : "L’envoi direct est indisponible. Préparez un brouillon à envoyer depuis votre messagerie.";
    return;
  }
  const body = await response.json();
  if (response.ok && typeof body.message === "string") {
    completed = true;
    buttonLabel.textContent = english ? "Application submitted" : "Candidature transmise";
    statusLine.textContent = english ? "Your application has been accepted for delivery." : body.message;
    return;
  }
  const errors = {
    400: "Check your details and attach two PDFs of up to 5 MB each.",
    413: "The attachments are too large. Each PDF must be 5 MB or smaller.",
    429: "Please wait a minute before trying again."
  };
  if (!response.ok && response.status < 500 && body.message) {
    statusLine.textContent = english ? (errors[response.status] || "Check your details and try again.") : body.message;
    return;
  }
  throw new Error("Unconfirmed delivery");
}

function base64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

function mimeLines(encoded) {
  return encoded.match(/.{1,76}/g).join("\r\n");
}

async function prepareDraft(fields, documents) {
  const version = revision;
  const recipient = teamSelect.selectedOptions[0].dataset.to;
  if (!recipient) {
    statusLine.textContent = english ? "Contact details for this team are unavailable." : "Le contact de cette équipe est indisponible.";
    return;
  }
  const reason = form.elements.motif.selectedOptions[0].textContent;
  const subject = (english ? "Application · " : "Candidature · ") + reason + " · " + fields.get("equipe").split(" · ")[0];
  const message = [
    english ? "Hello," : "Bonjour,", "",
    (english ? "I am sending my application to " : "Je vous adresse ma candidature pour ") + fields.get("equipe") + ".",
    (english ? "Applying for: " : "Démarche : ") + reason, "", fields.get("projet"), "",
    fields.get("identite"), fields.get("courriel")
  ].join("\r\n");

  statusLine.textContent = english ? "Preparing your draft…" : "Préparation du brouillon…";
  try {
    const [encodedSubject, encodedBody, cv, letter] = await Promise.all([
      base64(new Blob([subject])), base64(new Blob([message])), ...documents.map(base64)
    ]);
    if (revision !== version) return;
    const boundary = "umrs1144_" + crypto.randomUUID();
    const lines = [
      "X-Unsent: 1", "To: " + recipient, "Date: " + new Date().toUTCString(),
      "Subject: =?UTF-8?B?" + encodedSubject + "?=", "MIME-Version: 1.0",
      'Content-Type: multipart/mixed; boundary="' + boundary + '"', "",
      "--" + boundary, "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64", "", mimeLines(encodedBody)
    ];
    for (const [filename, data] of [["CV.pdf", cv], [english ? "Cover-letter.pdf" : "Lettre-de-motivation.pdf", letter]]) {
      lines.push("--" + boundary, "Content-Type: application/pdf",
        'Content-Disposition: attachment; filename="' + filename + '"',
        "Content-Transfer-Encoding: base64", "", mimeLines(data));
    }
    lines.push("--" + boundary + "--", "");
    draftUrl = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "message/rfc822" }));
    download.href = draftUrl;
    document.querySelector("#dossier-mail").href = "mailto:" + recipient
      + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(message);
    completed = true;
    buttonLabel.textContent = english ? "Draft ready" : "Brouillon prêt";
    result.hidden = false;
    statusLine.textContent = (english ? "Draft ready for " : "Brouillon prêt pour ") + recipient.split(",").join(", ") + ".";
    download.focus();
  } catch {
    if (revision === version) {
      statusLine.textContent = english ? "The draft could not be prepared. Email " + recipient + " with both PDFs attached."
        : "Le brouillon n’a pas pu être préparé. Vous pouvez écrire à " + recipient + " en joignant vos deux PDF.";
    }
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (busy || completed || submitButton.disabled) return;
  clearDraft();
  busy = true;
  submitButton.disabled = true;
  const fields = new FormData(form);
  const documents = [fields.get("cv"), fields.get("lettre")];
  const fieldset = form.querySelector(".dossier-fields");
  fieldset.inert = true;
  try {
    for (const file of documents) {
      if (!file || file.size > 5000000 || !/\.pdf$/i.test(file.name) || !(await file.slice(0, 1024).text()).includes("%PDF-")) {
        statusLine.textContent = english ? "Choose two PDF files of up to 5 MB each." : "Joignez deux fichiers PDF de 5 Mo maximum chacun.";
        return;
      }
    }
    if (direct) await sendApplication(fields);
    else await prepareDraft(fields, documents);
  } catch {
    statusLine.textContent = english ? "We could not confirm submission. Please try again with the same application."
      : "L’envoi n’a pas pu être confirmé. Réessayez avec le même dossier.";
  } finally {
    fieldset.inert = false;
    busy = false;
    submitButton.disabled = completed;
  }
});

instructions.hidden = false;
form.hidden = false;
