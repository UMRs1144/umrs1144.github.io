"""Essaie publier-site.php avec un faux GitHub : mise en ligne, mise à jour, retraits, refus et reprise."""
import io
import os
import subprocess
import tempfile
import threading
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

SCRIPT = Path(__file__).resolve().parents[1] / "publier-site.php"
DEPOT = "/UMRs1144/umrs1144.github.io"
BASE = {".htaccess": "Options -Indexes\n", "index.html": "<h1>Un</h1>", "version-site.txt": "1\n",
        "membres/élodie+1.html": "<p>É</p>", "assets/a.css": "a{}", "ancien/page.html": "x"}
github = {"commit": "", "archive": b"", "telechargements": 0}


def archive(commit, fichiers, commentaire=None, prefixe="depot-x/"):
    tampon = io.BytesIO()
    with zipfile.ZipFile(tampon, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr(prefixe, "")
        for nom, texte in fichiers.items():
            z.writestr(prefixe + nom, texte)
        z.comment = (commentaire or commit).encode()
    github.update(commit=commit, archive=tampon.getvalue())


class GitHub(BaseHTTPRequestHandler):
    def do_GET(self):
        c = github["commit"]
        if self.path == DEPOT + ".git/info/refs?service=git-upload-pack":
            corps = f"001e# service=git-upload-pack\n0000015547{c[2:]} HEAD\0x\n003c{c} refs/heads/ovh\n003d{'f' * 40} refs/heads/main\n0000".encode()
        elif self.path == f"{DEPOT}/zip/{c}":
            github["telechargements"] += 1
            corps = github["archive"]
        else:
            self.send_error(404)
            return
        self.send_response(200)
        self.end_headers()
        self.wfile.write(corps)

    def log_message(self, *_):
        pass


def contenu(site):
    return {str(f.relative_to(site)): f.read_text() for f in site.rglob("*")
            if f.is_file() and ".git" not in f.relative_to(site).parts}


with tempfile.TemporaryDirectory() as racine:
    site, prive = Path(racine, "site"), Path(racine, "prive")
    (site / ".git").mkdir(parents=True)
    (site / ".git/HEAD").write_text("intact")
    (site / "index.html").write_text("version bloquée")
    prive.mkdir()
    serveur = ThreadingHTTPServer(("127.0.0.1", 0), GitHub)
    threading.Thread(target=serveur.serve_forever, daemon=True).start()
    adresse = f"http://127.0.0.1:{serveur.server_port}"
    env = {**os.environ, "PUBLICATION_SITE": str(site), "PUBLICATION_PRIVE": str(prive),
           "PUBLICATION_GITHUB": adresse, "PUBLICATION_ARCHIVES": adresse, "no_proxy": "127.0.0.1", "NO_PROXY": "127.0.0.1"}

    def publier():
        r = subprocess.run(["php", str(SCRIPT)], env=env, capture_output=True, text=True, timeout=60)
        assert r.returncode == 0 and not r.stderr, r.stderr
        assert not (prive / "site-publication.verrou").exists() and not (prive / "site-publication.zip").exists()
        return r.stdout

    archive("a" * 40, BASE)
    assert publier() == "a-jour" and contenu(site) == BASE
    assert publier() == "a-jour" and github["telechargements"] == 1, "une version en ligne ne doit pas être reprise"

    suite = {**BASE, "index.html": "<h1>Deux</h1>", "version-site.txt": "2\n", "offres/poste.html": "p"}
    del suite["ancien/page.html"]
    archive("b" * 40, suite)
    assert publier() == "a-jour" and contenu(site) == suite
    assert oct((site / "index.html").stat().st_mode)[-3:] == "644"

    # Une version refusée laisse le site tel quel.
    for commit, fichiers, options in (
        ("c" * 40, {**suite, "../intranet/index.php": "x"}, {}),
        ("d" * 40, {**suite, ".git/config": "x"}, {}),
        ("e" * 40, {"index.html": "seul"}, {}),
        ("f" * 40, suite, {"commentaire": "0" * 40}),
    ):
        archive(commit, fichiers, **options)
        assert publier().startswith("echec : "), commit
        assert contenu(site) == suite, commit
    archive("1" * 40, suite)
    github["archive"] = github["archive"][:200]
    assert publier().startswith("echec : ") and contenu(site) == suite
    archive("2" * 40, {k: suite[k] for k in (".htaccess", "index.html", "version-site.txt")} | {"a": "1"})
    assert publier() == "a-jour", "quatre fichiers sur six : accepté"
    archive("3" * 40, {**suite, **{f"p{i}.html": "x" for i in range(20)}})
    assert publier() == "a-jour"
    archive("4" * 40, suite)
    assert publier().startswith("echec : plus de la moitié")

    # Une publication interrompue est complétée ; un verrou abandonné est repris après dix minutes.
    archive("5" * 40, {**suite, **{f"p{i}.html": "y" for i in range(20)}})
    (prive / "site-publication.verrou").mkdir()
    r = subprocess.run(["php", str(SCRIPT)], env=env, capture_output=True, text=True)
    assert r.stdout == "en-cours"
    os.utime(prive / "site-publication.verrou", (0, 0))
    (site / "p3.html").write_text("tronq")
    assert publier() == "a-jour" and (site / "p3.html").read_text() == "y"

    # Par le web : seul le dernier commit compte, et les appels répétés n'interrogent pas GitHub.
    archive("6" * 40, suite | {f"p{i}.html": "z" for i in range(20)})
    port = serveur.server_port + 1 if serveur.server_port < 65000 else serveur.server_port - 1
    php = subprocess.Popen(["php", "-S", f"127.0.0.1:{port}", str(SCRIPT)], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        def web(version):
            return subprocess.run(["curl", "-sS", "--noproxy", "*", "--retry", "20", "--retry-connrefused", "--retry-delay", "1",
                                   f"http://127.0.0.1:{port}/?version={version}"], capture_output=True, text=True, timeout=60).stdout
        dernier = prive / "site-dernier-essai.txt"
        os.utime(dernier, (0, 0))
        assert web("9" * 40) == "en-attente" and (site / "p3.html").read_text() == "y"
        assert web("6" * 40) == "en-attente", "trois secondes entre deux contrôles"
        os.utime(dernier, (0, 0))
        assert web("6" * 40) == "a-jour" and (site / "p3.html").read_text() == "z"
        archive("7" * 40, {"index.html": "seul"})
        os.utime(dernier, (0, 0))
        assert web("7" * 40).startswith("echec : archive incomplète")
        avant = github["telechargements"]
        assert web("7" * 40).startswith("echec : ") and github["telechargements"] == avant
    finally:
        php.terminate()
    assert (site / ".git/HEAD").read_text() == "intact"
    assert not list(site.rglob(".publication-en-cours"))
print("Publication directe du site public : tous les essais réussis.")
