import re,os
HERE=os.path.dirname(os.path.abspath(__file__))
EGG=os.path.join(HERE,'..','skydive-egg')
b=open('body.html').read().replace('\\u2013','\u2013').replace('\\u25BE','\u25BE')
css=open('host.css').read()
core=open('host_core.js').read()
three=open('host_three.js').read()
models=open(os.path.join(EGG,'skydive-models-v4.js')).read()
egg=open(os.path.join(EGG,'skydive-egg-v4.js')).read()
ui=open('host_ui1.js').read()+open('host_ui2.js').read()+open('host_ui3.js').read()
html=f'''<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Formation Skydivers</title>
<meta name="claude:search" content="Formation Skydivers: an interactive map toy where jump aircraft fly over a drop zone, teams of skydivers fall, build a formation, open canopies and land. Esri satellite map by default, 2D rotatable map and a 3D orbit view with view cube. App-shell layout with side panel, jump profile chart and status bar.">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css">
<script>(function(){{try{{var t=localStorage.getItem('sdv-theme');if(t==='light'||t==='dark')document.documentElement.setAttribute('data-theme',t)}}catch(e){{}}}})();</script>
<style>
{css}
</style>
</head>
<body>
{b}
<script src="https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js"></script>
<script src="https://cdn.jsdelivr.net/npm/leaflet-rotate@0.2.8/dist/leaflet-rotate-src.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script>
{core}
</script>
<script>
{three}
</script>
<script>
{models}
</script>
<script>
{egg}
</script>
<script>
{ui}
</script>
</body>
</html>
'''
for tag in ['</script']:
    pass
open(os.path.join(HERE,'out.html'),'w').write(html)
for i,m in enumerate(re.findall(r'<script>(.*?)</script>',html,re.S)):
    open(os.path.join(HERE,f's{i}.js'),'w').write(m)
print(len(html))
