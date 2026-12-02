"""Download public demonstration assets once; all runtime assets are local."""
import concurrent.futures
import json
from pathlib import Path
import urllib.request
import re

ROOT = Path(__file__).parent / 'dist' / 'assets'
IDS = {
 'italy': ['1516483638261-f4dbaf036963', '1515542622106-78bda8ba0e5b', '1480548004877-593316be2bd5'],
 'japan': ['1493976040374-85c8e12f0c0e', '1545569341-9eb8b30979d9', '1528360983277-13d401cdc186'],
 'portugal': ['1555881400-74d7acaacd8b', '1501927023255-9063be98970c', '1688506899936-d910de04ea80'],
 'iceland': ['1504829857797-ddff29c27927', '1476610182048-b716b8518aae', '1478001517127-fccc92f54906'],
 'morocco': ['1489749798305-4fea3ae63d43', '1539020140153-e479b8c22e70', '1734688246098-141f0cae5cbf'],
 'france': ['1502602898657-3e91760cbb34', '1499856871958-5b9627545d1a', '1522093007474-d86e9bf7ba6f']
}

def download(item):
    filename, url = item
    path = ROOT / filename
    previous_path = Path(__file__).parent / 'asset-sources.json'
    previous = json.loads(previous_path.read_text()) if previous_path.exists() else {}
    if not path.exists() or previous.get(filename) != url:
        request = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
        with urllib.request.urlopen(request, timeout=45) as response:
            data = response.read()
        if len(data) < 1000:
            raise ValueError(f'Invalid asset: {filename}')
        path.write_bytes(data)
    return filename, path.stat().st_size

def main():
    assets = {f'{name}-{i+1}.jpg': f'https://images.unsplash.com/photo-{photo}?auto=format&fit=crop&w=1400&q=83' for name, photos in IDS.items() for i, photo in enumerate(photos)}
    fonts = {'body': ('DM+Sans:wght@400;500;600', -1),
             'alegreya': ('Alegreya:wght@400..600', -1),
             'alegreya-italic': ('Alegreya:ital,wght@1,400..600', -1)}
    for name, (family, subset) in fonts.items():
        request = urllib.request.Request(f'https://fonts.googleapis.com/css2?family={family}&display=swap', headers={'User-Agent':'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'})
        css = urllib.request.urlopen(request, timeout=30).read().decode()
        # Last block is the Latin subset; includes the Portuguese glyphs used here.
        urls = re.findall(r'url\((https://[^)]+)\)', css)
        assets[f'{name}.woff2'] = urls[subset]
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for future in concurrent.futures.as_completed([pool.submit(download,item) for item in assets.items()]):
            try:
                filename, size = future.result()
                print(f'{filename}: {size} bytes')
            except Exception as error:
                print(f'FAILED: {error}')
                raise
    (Path(__file__).parent / 'asset-sources.json').write_text(json.dumps(assets,indent=2), encoding='utf-8')

if __name__ == '__main__':
    main()
