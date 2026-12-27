"""Joins the files in src/ into one self-contained index.html. Run: python3 build.py"""
from pathlib import Path

root = Path(__file__).parent
src = root / "src"
read = lambda name: (src / name).read_text(encoding="utf-8")

SCRIPTS = ["config.js", "shaders.js", "geometry.js", "world.js", "post.js", "dive.js", "scene.js"]
FONTS = ("https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;1,9..144,400"
         "&family=IBM+Plex+Mono:wght@400;500&family=Manrope:wght@400;600;700&display=swap")

script = "\n".join(read(name) for name in SCRIPTS)
page = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Harshit Arora portfolio</title>
<meta name="description" content="Portfolio of Harshit Arora, Senior Coding Instructor and Teacher Mentor, set in a 3D ocean you can scroll through or swim around.">
<link rel="stylesheet" href="{FONTS}">
<style>
{read('style.css')}</style>
</head>
<body>
{read('body.html')}
<script>
{script}</script>
</body>
</html>
"""
(root / "index.html").write_text(page, encoding="utf-8")
print("built index.html,", (root / "index.html").stat().st_size, "bytes")
