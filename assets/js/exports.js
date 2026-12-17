// The explorer supplies the full filtered selection. Static pages supply the anchors in display order.
(function () {
  "use strict";
  var english = document.documentElement.lang === "en";
  function tr(fr, en) { return english ? en : fr; }
  var types = {synthese: "Review or meta-analysis", autre: "Editorial, letter or other work"};
  window.exportPublications = function (current, format) {
    if (format === "csv") { exportCSV(); } else { bibliographicFile(format); }

    function exportCSV() {
      var cell = function (v) { v = String(v == null ? "" : v); return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
      var rows = english ? [["PMID", "DOI", "Date", "Title", "Journal", "Authors (excerpt)", "Author count", "Teams", "Type", "UMR-S 1144 affiliation"]] :
        [["PMID", "DOI", "Date", "Titre", "Revue", "Auteurs (extrait)", "Nombre d'auteurs", "Équipes", "Type", "Affiliation UMR-S 1144"]];
      current.forEach(function (a) {
        rows.push([a.pmid, a.doi, a.date, a.titre, a.revue, a.auteurs.map(function (x) { return x[0]; }).join(", "), a.n_auteurs,
                   a.equipes.join(", "), english ? (types[a.type] || a.type) : a.type,
                   a.unite === null ? "" : a.unite ? tr("oui", "yes") : tr("non", "no")]);
      });
      var blob = new Blob(["﻿" + rows.map(function (r) { return r.map(cell).join(";"); }).join("\r\n")], { type: "text/csv;charset=utf-8" });
      saveFile(blob, "csv");
    }

    function bibliographicFile(format) {
      function bib(value) {
        return String(value).replace(/[\\{}%&#_$]/g, function (c) {
          return c === "\\" ? "{\\textbackslash}" : "\\" + c;
        }).replace(/\s+/g, " ");
      }
      function ris(value) { return String(value).replace(/[\r\n]+/g, " "); }
      var text = current.map(function (a) {
        var authors = a.auteurs.map(function (row) { return row[0]; });
        var url = a.doi ? "https://doi.org/" + encodeURI(a.doi).replace(/#/g, "%23") :
          a.pmid ? "https://pubmed.ncbi.nlm.nih.gov/" + a.pmid + "/" : a.url;
        if (format === "bib") {
          var fields = { title: a.titre, journal: a.revue || a.revue_abr, year: a.date.slice(0, 4),
            date: a.date, volume: a.volume, number: a.numero, pages: a.pages || a.numero_article,
            doi: a.doi, pmid: a.pmid, url: url };
          var rows = Object.entries(fields).filter(function (pair) { return pair[1]; })
            .map(function (pair) { return "  " + pair[0] + " = {" + bib(pair[1]) + "}"; });
          if (authors.length) {
            var names = authors.map(function (s) { return "{" + bib(s) + "}"; });
            if (a.n_auteurs > authors.length) names.push("others");
            rows.push("  author = {" + names.join(" and ") + "}");
          }
          return "@article{" + a.ancre + ",\n" + rows.join(",\n") + "\n}\n";
        }
        var lines = ["TY  - JOUR"];
        authors.forEach(function (name) { lines.push("AU  - " + ris(name)); });
        var pages = (a.pages || "").split(/[-–]/);
        var tags = { TI: a.titre, JO: a.revue || a.revue_abr, PY: a.date.slice(0, 4), DA: a.date.replace(/-/g, "/"),
          VL: a.volume, IS: a.numero, SP: pages[0] || a.numero_article, EP: pages[1], DO: a.doi, AN: a.pmid, UR: url };
        Object.entries(tags).forEach(function (pair) {
          if (pair[1]) lines.push(pair[0] + "  - " + ris(pair[1]));
        });
        return lines.join("\r\n") + "\r\nER  - \r\n";
      }).join("\r\n");
      saveFile(new Blob([text], {type: format === "bib" ? "application/x-bibtex" : "application/x-research-info-systems"}), format);
    }

    function saveFile(blob, extension) {
      var link = document.createElement("a");
      link.href = URL.createObjectURL(blob);
      link.download = "publications-umrs1144-" + new Date().toISOString().slice(0, 10) + "." + extension;
      document.body.appendChild(link);
      link.click();
      setTimeout(function () { URL.revokeObjectURL(link.href); link.remove(); }, 0);
    }

  };
  var panel = document.querySelector(".archive-exports");
  if (!panel) return;
  panel.hidden = false;
  panel.addEventListener("click", async function (event) {
    var button = event.target.closest("[data-format]");
    if (!button) return;
    var status = panel.querySelector("[role=status]");
    button.disabled = true;
    try {
      var response = await fetch(panel.dataset.catalog);
      if (!response.ok) throw new Error();
      var data = await response.json();
      var byId = new Map(data.articles.map(a => [a.ancre, a]));
      var items = Array.from(document.querySelectorAll(".pubx-item"), row => byId.get(row.id));
      if (!items.every(Boolean)) throw new Error();
      window.exportPublications(items, button.dataset.format);
      status.textContent = "";
    } catch {
      status.textContent = tr("Export indisponible. Rechargez la page.", "Export unavailable. Reload the page.");
    } finally { button.disabled = false; }
  });
})();
