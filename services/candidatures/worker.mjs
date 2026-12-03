import { Buffer } from "node:buffer";

const origin = "https://umrs1144.github.io";
const destinations = new Map([
  ["unite", ["secretariat.u1144@inserm.fr"]],
  ["1", ["frank.bellivier@inserm.fr", "cynthia.marie-claire@u-pariscite.fr"]],
  ["2", ["bruno.megarbane@aphp.fr", "nadia.benturquia@u-pariscite.fr"]],
  ["3", ["xavier.decleves@u-pariscite.fr", "salvatore.cisternino@jvr.aphp.fr"]],
  ["4", ["benoit.ho-tin-noe@inserm.fr", "mikael.mazighi@aphp.fr"]],
  ["5", ["francois.mouton-liger@inserm.fr"]]
]);
const maxRequestBytes = 10_100_000;
const reasons = new Set(["Stage", "Doctorat", "Post-doctorat", "Emploi", "Autre projet"]);
const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const uuidPattern = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

// Match only the designated Brevo sender without listing the address in the public repository.
const senderFingerprint = "cf1249a05e209cbabf00b0521d878cf57c6c44fe5662da99e1ad008465eb99ac";
let cachedSender = null;
let refreshAfter = 0;

async function resolveSender(env) {
  if (emailPattern.test(env.BREVO_SENDER_EMAIL || "")) {
    return { email: env.BREVO_SENDER_EMAIL, name: "UMR-S 1144 · Candidatures" };
  }
  if (!env.BREVO_API_KEY) return null;
  if (Date.now() < refreshAfter) return cachedSender;
  cachedSender = null;
  refreshAfter = Date.now() + 60_000;
  try {
    const response = await fetch("https://api.brevo.com/v3/senders", {
      headers: { "api-key": env.BREVO_API_KEY }
    });
    if (!response.ok) return null;
    const { senders } = await response.json();
    for (const sender of senders) {
      if (!sender.active || !Number.isInteger(sender.id)) continue;
      const normalized = sender.email.trim().toLowerCase();
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(normalized));
      if (Buffer.from(digest).toString("hex") === senderFingerprint) {
        cachedSender = { id: sender.id };
        refreshAfter = Date.now() + 600_000;
        return cachedSender;
      }
    }
  } catch {
    // An explicit sender configured in Cloudflare remains available for send-only API keys.
  }
  return null;
}

function reply(status, message) {
  return Response.json({ message }, { status, headers: {
    "Access-Control-Allow-Origin": origin,
    "Cache-Control": "no-store"
  } });
}

function field(data, name, limit) {
  const value = data.get(name);
  if (typeof value !== "string" || value.length > limit) return "";
  return value.trim();
}

async function attachment(file, name) {
  if (!file || typeof file.arrayBuffer !== "function" || !file.size || file.size > 5_000_000) return null;
  const bytes = Buffer.from(await file.arrayBuffer());
  if (!bytes.subarray(0, 1024).includes("%PDF-")) return null;
  return { name, content: bytes.toString("base64") };
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).pathname !== "/") return reply(404, "Adresse inconnue.");
    const sender = await resolveSender(env);
    const missing = [];
    if (!env.BREVO_API_KEY) missing.push("BREVO_API_KEY");
    if (!sender) missing.push("BREVO_SENDER_EMAIL");
    if (!env.LIMITER) missing.push("LIMITER");
    if (request.method === "GET") {
      return missing.length
        ? reply(503, "Configuration à vérifier : " + missing.join(", ") + ".")
        : reply(200, "Relais de candidatures configuré.");
    }
    if (request.method !== "POST") return reply(405, "Utilisez le formulaire de candidature.");
    if (request.headers.get("Origin") !== origin) return reply(403, "Origine non autorisée.");
    if (missing.length) return reply(503, "Envoi direct indisponible. Vous pouvez préparer un courriel depuis le formulaire.");
    const length = Number(request.headers.get("Content-Length"));
    if (length > maxRequestBytes) return reply(413, "Dossier trop volumineux.");
    if (!request.headers.get("Content-Type")?.startsWith("multipart/form-data;")) return reply(415, "Format non accepté.");
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip || !(await env.LIMITER.limit({ key: ip })).success) return reply(429, "Patientez une minute avant de réessayer.");

    let data;
    let received = 0;
    try {
      // Also bound streamed requests when the browser omits Content-Length.
      const capped = new TransformStream({
        transform(chunk, controller) {
          received += chunk.byteLength;
          if (received > maxRequestBytes) throw new RangeError();
          controller.enqueue(chunk);
        }
      });
      const body = new Response(request.body.pipeThrough(capped), { headers: request.headers });
      data = await body.formData();
    } catch {
      if (received > maxRequestBytes) return reply(413, "Dossier trop volumineux.");
      return reply(400, "Formulaire illisible.");
    }
    const route = field(data, "destination", 8);
    const recipients = destinations.get(route);
    const identite = field(data, "identite", 100);
    const courriel = field(data, "courriel", 180);
    const motif = field(data, "motif", 24);
    const projet = field(data, "projet", 3000);
    const token = field(data, "reference", 36);
    if (!recipients || !identite || !projet || !emailPattern.test(courriel) || !reasons.has(motif) || !uuidPattern.test(token)) {
      return reply(400, "Vérifiez les champs du formulaire.");
    }

    const files = await Promise.all([attachment(data.get("cv"), "CV.pdf"), attachment(data.get("lettre"), "Lettre-de-motivation.pdf")]);
    if (files.includes(null)) return reply(400, "Joignez deux fichiers PDF de 5 Mo maximum chacun.");
    const team = route === "unite" ? "Toute l’unité" : "Équipe " + route;
    const payload = {
      sender,
      replyTo: { email: courriel },
      to: recipients.map(email => ({ email })),
      subject: "Candidature · " + motif + " · " + team,
      textContent: [identite, courriel, team, motif, "", projet].join("\n"),
      attachment: files,
      headers: { idempotencyKey: token }
    };
    try {
      const sent = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST", headers: { "Content-Type": "application/json", "api-key": env.BREVO_API_KEY },
        body: JSON.stringify(payload)
      });
      const receipt = await sent.json();
      if ((sent.ok && receipt.messageId) || (sent.status === 400 && receipt.code === "duplicate_parameter" && /[Ii]dempotenc/.test(receipt.message))) {
        return reply(200, "Votre candidature a été prise en charge pour envoi.");
      }
    } catch {
      // The browser keeps the same submission reference if the applicant retries.
    }
    return reply(502, "L’envoi n’a pas pu être confirmé.");
  }
};
