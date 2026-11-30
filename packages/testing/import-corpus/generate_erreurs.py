# Lot 71g (HUB-14, P-16, P-18 ; spécification du lot 71, § 5.7 et § 10.3 ; maquette 12) — fichiers
# des erreurs de l'import, avec des données ENTIÈREMENT FICTIVES :
#   - tableur-planner/budget-clara-yanis.xlsx : le budget fictif de « Clara & Yanis », 22 lignes dont
#     trois en défaut (ligne 2 : poste manquant, « Navette » ; ligne 6 : date d'acompte « 31/02/2027 » ;
#     ligne 11 : prévu « 1.950 », 1 950 € ou 1,95 €) ;
#   - logiciel-tiers/fiche-scannee.pdf : un PDF qui n'est qu'une image (aucun texte à lire) ;
#   - logiciel-tiers/budget.pages : un paquet Pages (iWork), que Symbola ne lit pas.
#
# Relancer (Python 3.10 ou plus) :
#   docker run --rm -v "$PWD":/w -w /w python:3.12-slim sh -c "pip install -q reportlab openpyxl pillow && python generate_erreurs.py"
# depuis packages/testing/import-corpus ; les fichiers produits sont commités.
import io
import os
import zipfile

import openpyxl
from PIL import Image, ImageDraw
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

HERE = os.path.dirname(os.path.abspath(__file__))
PLANNER = os.path.join(HERE, "files", "tableur-planner")
TIERS = os.path.join(HERE, "files", "logiciel-tiers")
os.makedirs(PLANNER, exist_ok=True)
os.makedirs(TIERS, exist_ok=True)

# 1. Le budget de « Clara & Yanis » : les montants et les dates sont des textes, comme dans un tableur
#    tenu à la main ; la ligne du fichier est donnée en commentaire (titres en ligne 1).
HEADERS = ["Poste", "Détail", "Prestataire", "Prévu", "Réel", "Acompte versé", "Date acompte", "Solde", "Date solde"]
ROWS = [
    ["", "Navette", "", "900,00 €", "", "", "", "", ""],  # 2 : poste manquant, ni ici ni au-dessus
    ["Lieu", "Location du domaine", "Domaine des Saules Fictifs", "7 200,00 €", "7 200,00 €", "2 160,00 €", "12/09/2026", "5 040,00 €", "15/03/2027"],  # 3
    ["", "Chambres des témoins", "Domaine des Saules Fictifs", "680,00 €", "", "", "", "", ""],  # 4
    ["Traiteur", "Vin d'honneur", "Saveurs d'Antan Fictives", "3 100,00 €", "", "", "", "", ""],  # 5
    ["", "dîner", "Saveurs d'Antan Fictives", "11 800,00 €", "11 800,00 €", "3 540,00 €", "31/02/2027", "8 260,00 €", "20/04/2027"],  # 6 : date impossible
    ["", "Brunch", "Saveurs d'Antan Fictives", "1 900,00 €", "", "", "", "", ""],  # 7
    ["Boissons", "Vins et champagne", "", "1 650,00 €", "", "", "", "", ""],  # 8
    ["Fleuriste", "Cérémonie", "Atelier Coquelicot Fictif", "1 200,00 €", "", "", "", "", ""],  # 9
    ["", "Tables", "Atelier Coquelicot Fictif", "980,00 €", "", "", "", "", ""],  # 10
    ["", "arche", "Atelier Coquelicot Fictif", "1.950", "", "", "", "", ""],  # 11 : montant ambigu
    ["", "Bouquet", "Atelier Coquelicot Fictif", "240,00 €", "", "", "", "", ""],  # 12
    ["Photographe", "Reportage", "Studio Lumière Fictive", "2 600,00 €", "2 600,00 €", "780,00 €", "03/10/2026", "1 820,00 €", "10/04/2027"],  # 13
    ["Vidéaste", "Film", "", "2 100,00 €", "", "", "", "", ""],  # 14
    ["Musique", "DJ", "Son des Étoiles Fictif", "1 500,00 €", "1 500,00 €", "450,00 €", "21/11/2026", "1 050,00 €", "10/04/2027"],  # 15
    ["", "Quatuor", "", "720,00 €", "", "", "", "", ""],  # 16
    ["Papeterie", "Faire-part", "Atelier Encre Fictive", "640,00 €", "640,00 €", "640,00 €", "02/11/2026", "", ""],  # 17
    ["Coiffure", "Mariée et témoins", "", "420,00 €", "", "", "", "", ""],  # 18
    ["Maquillage", "Mariée", "", "260,00 €", "", "", "", "", ""],  # 19
    ["Officiant", "Cérémonie laïque", "", "850,00 €", "", "", "", "", ""],  # 20
    ["Décoration", "Location du mobilier", "", "1 300,00 €", "", "", "", "", ""],  # 21
    ["Animation", "Photobooth", "", "450,00 €", "", "", "", "", ""],  # 22
    ["Cadeaux", "Cadeaux des invités", "", "380,00 €", "", "", "", "", ""],  # 23
]
assert len(ROWS) == 22
wb = openpyxl.Workbook()
ws = wb.active
ws.title = "Budget"
ws.append(HEADERS)
for row in ROWS:
    ws.append(row)
wb.save(os.path.join(PLANNER, "budget-clara-yanis.xlsx"))

# 2. Une fiche scannée : une page qui n'est qu'une image, sans un seul texte.
image = Image.new("RGB", (620, 300), "white")
draw = ImageDraw.Draw(image)
for y in range(30, 280, 24):
    draw.rectangle([40, y, 40 + (y * 7) % 480 + 60, y + 10], fill="black")
buffer = io.BytesIO()
image.save(buffer, format="PNG")
buffer.seek(0)
c = canvas.Canvas(os.path.join(TIERS, "fiche-scannee.pdf"), pagesize=(595.27, 841.89))
c.setTitle("Fiche scannée (fictive)")
c.drawImage(ImageReader(buffer), 40, 480, width=515, height=250)
c.showPage()
c.save()

# 3. Un fichier Pages : un paquet iWork (zip) avec son index et son aperçu, sans [Content_Types].xml.
with zipfile.ZipFile(os.path.join(TIERS, "budget.pages"), "w", zipfile.ZIP_DEFLATED) as archive:
    archive.writestr("Index/Document.iwa", b"\x00" * 64)
    archive.writestr("Index/Metadata.iwa", b"\x00" * 32)
    archive.writestr("Metadata/Properties.plist", "<?xml version=\"1.0\"?><plist version=\"1.0\"><dict/></plist>")
    archive.writestr("QuickLook/Thumbnail.jpg", b"\xff\xd8\xff\xe0" + b"\x00" * 32)
