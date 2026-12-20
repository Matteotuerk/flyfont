# Testpaket: eine einzige Flyfont.html (CSS und JS eingebettet) in out/Flyfont/
import os, re, shutil
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); app = os.path.join(root, 'app')
html = open(os.path.join(app, 'index.html'), encoding='utf-8').read()
def css(m):
    return '<style>\n' + open(os.path.join(app, m.group(1)), encoding='utf-8').read() + '\n</style>'
html = re.sub(r'<link rel="stylesheet" href="([^"]+)">', css, html)
def js(m):
    return '<script>\n' + open(os.path.join(app, m.group(1)), encoding='utf-8').read().replace('</script', '<\\/script') + '\n</script>'
html = re.sub(r'<script src="([^"]+)"></script>', js, html)
out = os.path.join(root, 'out', 'Flyfont'); os.makedirs(out, exist_ok=True)
open(os.path.join(out, 'Flyfont.html'), 'w', encoding='utf-8').write(html)
shutil.copy(os.path.join(root, 'LIZENZEN.md'), out); shutil.copytree(os.path.join(root, 'Lizenzen'), os.path.join(out, 'Lizenzen'), dirs_exist_ok=True)
print('Testpaket →', out)
