Le fichier `visage.bin` est la cascade [facefinder de pico](https://github.com/nenadmarkus/pico/blob/6ed0feb156a66965b0383fa0e1f5cf2573239567/bench/cascades/facefinder) de Nenad Markuš, distribuée sous [licence MIT](LICENSE.txt).
SHA-256 `d8014993e7298c7b1865d1f8b855d6dbf4ec5c808bf879e2091ab6837abf90cd`.

Le lecteur dans `../portrait.js` adapte [pico.js](https://github.com/nenadmarkus/picojs/blob/afffa50ec4134a47005f2cbf8112eaa69f65f37e/pico.js) (MIT) à une image fixe. Il estime une zone de cadrage sans identifier la personne. Le modèle reste sur le serveur de l’unité et dans le dépôt. Aucune coordonnée de visage n’est enregistrée.
