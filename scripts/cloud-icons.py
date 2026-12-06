"""Find Huawei Cloud icons and copy the original SVGs into a presentation."""
import argparse
import json
from pathlib import Path


LIBRARY = Path(__file__).resolve().parents[1] / 'assets' / 'cloud-icons'


def names(icon):
    return (icon['name'], icon['upstream_title'], icon.get('zh_name', ''),
            icon['key'], icon['path'], Path(icon['path']).name)


def resolve(icons, query):
    term = query.strip().casefold()
    exact = [icon for icon in icons if term in {value.casefold() for value in names(icon)}]
    matches = exact or [icon for icon in icons if term in {code.casefold() for code in icon['abbreviations']}]
    if not exact and len(matches) > 1:
        primary = [icon for icon in matches if icon['upstream_title'].casefold().endswith(f'({term})')]
        if len(primary) == 1:
            return primary[0]
    if not matches:
        raise ValueError(f'Unknown icon: {query}. Use list to search by title or service.')
    if len(matches) > 1:
        choices = ', '.join(f'{icon["key"]} ({icon["name"]})' for icon in matches)
        raise ValueError(f'Ambiguous icon: {query}. Choose a key: {choices}')
    return matches[0]


def copy_icons(icons, queries, project, style):
    asset_directory = project / 'assets'
    if not asset_directory.is_dir():
        raise ValueError(f'Project assets directory does not exist: {asset_directory}')
    files = {}
    for query in queries:
        icon = resolve(icons, query)
        source = LIBRARY / icon['path']
        suffix = '-line' if style == 'line' else ''
        destination = asset_directory / f'hwc-{source.stem}{suffix}.svg'
        payload = source.read_bytes()
        if destination in files and files[destination] != payload:
            raise ValueError(f'Icons resolve to the same filename: {destination.name}')
        if destination.exists() and destination.read_bytes() != payload:
            raise ValueError(f'Existing asset has different data: {destination}')
        files[destination] = payload

    for destination, payload in files.items():
        try:
            with destination.open('xb') as file:
                file.write(payload)
        except FileExistsError:
            if destination.read_bytes() != payload:
                raise ValueError(f'Existing asset has different data: {destination}')
        print(destination.relative_to(project).as_posix())


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--style', choices=['color', 'line'], default='color')
    commands = parser.add_subparsers(dest='command', required=True)
    search = commands.add_parser('list', help='List icon keys and names')
    search.add_argument('query', nargs='?', default='')
    copy = commands.add_parser('copy', help='Copy SVGs by service name, abbreviation, or key')
    copy.add_argument('project', type=Path)
    copy.add_argument('icons', nargs='+')
    args = parser.parse_args()
    index = json.loads((LIBRARY / 'index.json').read_text(encoding='utf-8'))
    icons = [icon for icon in index['icons'] if icon['style'] == args.style]
    if args.command == 'list':
        query = args.query.strip().casefold()
        for icon in icons:
            if any(query in value.casefold() for value in (*names(icon), *icon['abbreviations'])):
                print(f'{icon["key"]}\t{icon["upstream_title"]}\t{icon["path"]}')
    else:
        try:
            copy_icons(icons, args.icons, args.project, args.style)
        except (ValueError, OSError) as error:
            parser.error(str(error))


if __name__ == '__main__':
    main()
