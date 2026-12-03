// agenda-data.js - the events of the unit (seminars, thesis defences, meetings), shared by
// agenda.js (calendar of the home, news and seminars pages) and theses.js (upcoming defences on theses.html).
// Each event: [ISO date with the Paris offset, title, topic, place]. A defence is titled "Soutenance de <Prénom Nom>".
// Dates include the Paris offset so expiry is correct in every visitor's time zone.
export const events = [
  ["2026-12-02T14:00:00+01:00", "Séminaire interdisciplinaire de l’Initiative Alimentation", "Recyclage et économies circulaires. Sur inscription, de 14 h à 16 h.", "Campus Pierre et Marie Curie, salle C404, Sorbonne Université"],
  ["2026-12-02T14:30:00+01:00", "Soutenance de Pauline Thiebot", "Identifier les profils de consommation de cannabinoïdes par une approche toxicologique métabolomique.", "Salle des ACIP, Faculté de pharmacie de Paris"],
  ["2026-12-03T11:30:00+01:00", "Séminaire NeuroSU avec Anne-Claire Compagnion", "The impact of neurodegeneration-associated genes on microglial function during brain development", "Salle C404, Sorbonne Université"],
  ["2026-12-04T11:00:00+01:00", "Séminaire avec Arsen Arakelyan", "Genomic bioinformatics of ageing-associated diseases", "Salle B501, Sorbonne Université"],
  ["2026-12-04T14:00:00+01:00", "Soutenance de Johanna Thurin", "Comment les régulateurs de l’humeur agissent-ils sur le maintien des télomères dans le trouble bipolaire ?", "Salle des Actes, Faculté de pharmacie de Paris"],
  ["2026-12-09T11:00:00+01:00", "Séminaire d’épigénétique avec Pierre Chymkowitch", "SUMOylation controls fat accumulation and adipocyte identity by maintaining the stem cell epigenetic landscape", "Salle François Jacob, bâtiment Buffon, 15 rue Hélène Brion, Paris"],
  ["2026-12-10T14:30:00+01:00", "Séminaire de l’Institut Jacques Monod avec Xavier Darzacq", "Live cell Biochemistry, studying the interactions governing transcription using single molecule microscopy", "Salle François Jacob, Institut Jacques Monod"],
  ["2026-12-10T15:00:00+01:00", "Séminaire avec Mehdi Khamassi", "Autonomy in humans, AI systems, and their interactions", "Salle B501, Sorbonne Université"],
  ["2026-12-15T09:00:00+01:00", "Soutenance de Vincent Hennion", "Étude des effets épigénétiques associés à l’exposition aux traitements régulateurs de l’humeur.", "Salle des Actes, Faculté de pharmacie de Paris"],
  ["2026-12-15T12:00:00+01:00", "Séminaire Dev2A avec Susan Liao", "“Write-read-analyze” (WRA): interpretable AI approaches for RNA biology", "Auditorium C707, 9 quai Saint-Bernard, Paris"],
  ["2026-12-15T14:30:00+01:00", "Soutenance de Margot Chouchana", "Comparer la sévérité du trouble de l’usage de cocaïne chez les consommateurs de cocaïne et de crack.", "Salle des Actes, Faculté de pharmacie de Paris"],
  ["2026-12-16T14:00:00+01:00", "Soutenance de Clément Aveneau", "Explorer les liens entre les conformations de l’α-synucléine et la diversité des manifestations cliniques de la maladie à corps de Lewy.", "Salle Bolet, Faculté de pharmacie de Paris"],
  ["2026-12-16T14:30:00+01:00", "Séminaire annuel de Cochrane France", "Avancées méthodologiques dans les revues systématiques et les méta-analyses. De 14 h 30 à 17 h.", "En ligne, sur inscription"],
  ["2026-12-17T16:00:00+01:00", "Soutenance de Perla Sader", "Des neuropathies périphériques induites par les traitements anticancéreux à la sécurité des gabapentinoïdes.", "Salle des Actes, Faculté de pharmacie de Paris"],
  ["2027-01-26T14:30:00+01:00", "Réunion de l’équipe 2 de l’UMR-S 1144", "Accueil des étudiants de master 2. Réunion interne.", "Faculté de pharmacie de Paris"]
];
