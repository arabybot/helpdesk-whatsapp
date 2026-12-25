"""Builds the two packages: dist/arabybot-zoho-desk.zip and dist/arabybot-zendesk.zip. Needs Python 3.8 or later."""
import json
import pathlib
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
SDK = {
    'zoho': 'https://static.zohocdn.com/zohodeskmarketplacesdkstatic/developer_sdk/v1/js/ZohoDeskClientSDK.min.js',
    'zendesk': 'https://static.zdassets.com/zendesk_app_framework_sdk/2.0/zaf_sdk.min.js',
}
TEXTS = json.loads((HERE / 'translations/panel.json').read_text(encoding='utf-8'))


def panel(desk):
    """The panel's files, the same for both help desks but for the SDK and the adapter."""
    read = lambda name: (HERE / name).read_bytes()
    page = (HERE / 'panel/panel.html').read_text(encoding='utf-8').replace('@SDK@', SDK[desk])
    strings = 'var STRINGS = ' + json.dumps(TEXTS, ensure_ascii=False, indent=1) + ';\n'
    return {
        'panel.html': page.encode(),
        'panel.css': read('panel/panel.css'),
        'panel.js': read('panel/panel.js'),
        'strings.js': strings.encode(),
        'desk.js': read(desk + '/desk.js'),
    }


def zoho():
    # Zoho asks for resources.json even when the app adds none.
    files = {'plugin-manifest.json': (HERE / 'zoho/plugin-manifest.json').read_bytes(), 'resources.json': b'{}'}
    files.update({'app/' + name: data for name, data in panel('zoho').items()})
    files['app/img/logo.png'] = (HERE / 'art/zoho-logo.png').read_bytes()
    files['app/img/icon.png'] = (HERE / 'art/zoho-icon.png').read_bytes()
    for locale, texts in TEXTS.items():
        files['app/translations/%s.json' % locale] = json.dumps(texts, ensure_ascii=False, indent=1).encode()
    return files


def zendesk():
    files = {'manifest.json': (HERE / 'zendesk/manifest.json').read_bytes()}
    files.update({'assets/' + name: data for name, data in panel('zendesk').items()})
    files['assets/logo.png'] = (HERE / 'art/zendesk-logo.png').read_bytes()
    files['assets/logo-small.png'] = (HERE / 'art/zendesk-logo-small.png').read_bytes()
    for shot in sorted((HERE / 'art').glob('screenshot-*.png')):
        files['assets/' + shot.name] = shot.read_bytes()
    for listing in sorted((HERE / 'zendesk/translations').glob('*.json')):
        files['translations/' + listing.name] = listing.read_bytes()
    return files


def write(name, files):
    target = HERE / 'dist' / name
    target.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(target, 'w', zipfile.ZIP_DEFLATED) as box:
        for path in sorted(files):
            entry = zipfile.ZipInfo(path, (2026, 1, 1, 0, 0, 0))
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o644 << 16
            box.writestr(entry, files[path])
    print('%s: %d files, %d bytes' % (target.relative_to(HERE), len(files), target.stat().st_size))


if __name__ == '__main__':
    write('arabybot-zoho-desk.zip', zoho())
    write('arabybot-zendesk.zip', zendesk())
