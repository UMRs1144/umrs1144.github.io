"use strict";

const reveal = document.querySelector("#network-reveal");
reveal.hidden = false;
reveal.addEventListener("click", () => {
  const address = ["ali.goumane", "u-paris.fr"].join("@");
  const link = document.createElement("a");
  link.href = "mailto:" + address;
  link.textContent = address;
  document.querySelector("#network-contact").append(link);
  reveal.hidden = true;
  link.focus();
}, { once: true });

const form = document.querySelector("#dossier");
const statusLine = document.querySelector("#dossier-status");
const result = document.querySelector("#dossier-result");
const download = document.querySelector("#dossier-download");
let draftUrl;
let revision = 0;
form.hidden = false;

const teamSelect = form.elements.equipe;
const contactLine = document.querySelector("#dossier-contact");

function showContact() {
  contactLine.textContent = "Destinataire du courriel · " + teamSelect.selectedOptions[0].dataset.contact;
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

form.addEventListener("input", clearDraft);

const sendButton = document.querySelector("#dossier-send");
const relay = form.dataset.relay;
let submissionId;
let sending = false;
if (relay) {
  const section = form.closest("details");
  const instructions = document.querySelector("#dossier-instructions");
  const draftInstructions = instructions.textContent;
  async function checkRelay() {
    if (!section.open || sending) return;
    let ready = false;
    try {
      const response = await fetch(relay, { credentials: "omit", referrerPolicy: "no-referrer" });
      ready = response.ok && (await response.json()).message === "Relais de candidatures configuré.";
    } catch {
      // The email draft can be prepared locally while the relay is unavailable.
    }
    sendButton.hidden = !ready;
    instructions.textContent = ready
      ? "Choisissez votre destinataire et joignez vos deux PDF. Vous pouvez envoyer votre candidature depuis cette page ou préparer un courriel pour votre messagerie."
      : draftInstructions;
  }
  section.addEventListener("toggle", checkRelay);
  checkRelay();
}

form.addEventListener("input", () => {
  submissionId = null;
  sendButton.disabled = false;
});

async function sendApplication() {
  if (sending || sendButton.disabled) return;
  const data = new FormData(form);
  data.set("destination", teamSelect.selectedOptions[0].dataset.route);
  submissionId ||= crypto.randomUUID();
  data.set("reference", submissionId);
  sending = true;
  sendButton.disabled = true;
  const draftButton = form.querySelector('button[type="submit"]:not(#dossier-send)');
  draftButton.disabled = true;
  form.querySelector(".dossier-fields").inert = true;
  statusLine.textContent = "Envoi de la candidature…";
  try {
    const response = await fetch(relay, { method: "POST", body: data, credentials: "omit", referrerPolicy: "no-referrer" });
    const body = await response.json();
    if (response.ok && typeof body.message === "string") {
      statusLine.textContent = body.message;
      return;
    }
    statusLine.textContent = body.message || "L’envoi n’a pas pu être confirmé.";
  } catch {
    statusLine.textContent = "L’envoi n’a pas pu être confirmé. Vous pouvez réessayer ou préparer un courriel.";
  } finally {
    form.querySelector(".dossier-fields").inert = false;
    draftButton.disabled = false;
    sending = false;
  }
  sendButton.disabled = false;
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

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (sending) return;
  clearDraft();
  if (relay && !sendButton.hidden && event.submitter === sendButton) {
    await sendApplication();
    return;
  }
  const version = revision;
  const recipient = teamSelect.selectedOptions[0].dataset.to;
  if (!recipient) {
    statusLine.textContent = "Le contact de cette équipe est indisponible.";
    return;
  }
  const fields = new FormData(form);
  const documents = [fields.get("cv"), fields.get("lettre")];
  const subject = "Candidature · " + fields.get("motif") + " · " + fields.get("equipe").split(" · ")[0];
  const message = [
    "Bonjour,", "",
    "Je vous adresse ma candidature pour " + fields.get("equipe") + ".",
    "Démarche : " + fields.get("motif"), "", fields.get("projet"), "",
    fields.get("identite"), fields.get("courriel")
  ].join("\r\n");

  statusLine.textContent = "Préparation du brouillon…";
  try {
    for (const file of documents) {
      if (file.size > 5000000 || !/\.pdf$/i.test(file.name) || !(await file.slice(0, 1024).text()).includes("%PDF-")) {
        throw new Error("Choisissez pour chaque pièce un document PDF de 5 Mo maximum.");
      }
    }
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
    for (const [filename, data] of [["CV.pdf", cv], ["Lettre-de-motivation.pdf", letter]]) {
      lines.push("--" + boundary, "Content-Type: application/pdf",
        'Content-Disposition: attachment; filename="' + filename + '"',
        "Content-Transfer-Encoding: base64", "", mimeLines(data));
    }
    lines.push("--" + boundary + "--", "");
    draftUrl = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "message/rfc822" }));
    download.href = draftUrl;
    document.querySelector("#dossier-mail").href = "mailto:" + recipient
      + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(message);
    result.hidden = false;
    statusLine.textContent = "Brouillon prêt pour " + recipient.split(",").join(", ") + ".";
    download.focus();
  } catch (error) {
    if (revision === version) {
      statusLine.textContent = error.message.startsWith("Choisissez") ? error.message
        : "Le brouillon n’a pas pu être préparé. Vous pouvez écrire à " + recipient + " en joignant vos deux PDF.";
    }
  }
});
