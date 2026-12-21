"""Vérifie l'index Git sans afficher les valeurs des secrets."""
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def git(*args):
    return subprocess.check_output(['git', *args], cwd=ROOT, stderr=subprocess.DEVNULL)


def local_values():
    for folder in [ROOT, ROOT / 'server', ROOT / 'client']:
        for file in folder.glob('.env*'):
            if not file.is_file() or file.name == '.env.example':
                continue
            for line in file.read_bytes().splitlines():
                name, _, value = line.partition(b'=')
                value = value.strip().strip(b'"\'')
                if len(value) >= 7 and re.search(
                    rb'SECRET|TOKEN|PASSWORD|WEBHOOK|CLIENT_ID|DB_HOST|DB_USER|KEY|DATABASE_URL', name, re.I
                ):
                    yield value


SENSITIVE = re.compile(
    rb'-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----|'
    rb'https://(?:[a-z]+\.)?discord(?:app)?\.com/api/(?:v\d+/)?webhooks/\d{12,}/|'
    rb'(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?)://[^\s/]+:[^\s/]+@|'
    rb'github_pat_[a-zA-Z0-9_]{24,}|gh[pousr]_[a-zA-Z0-9]{30,}|(?:AKIA|ASIA)[A-Z0-9]{16}|'
    rb'(?i:(?:client_secret|refresh_token|db_password|jwt_secret|discord_webhook_url)[ \t]*[:=][ \t]*(?!(?:this|process|env|data)\.)["\x27]?[\w./+:-]{16,})'
)
PRIVATE_PATH = re.compile(
    r'(^|/)(?:\.env(?!\.example$)[^/]*|\.discovery\.json[^/]*|\.npmrc|\.envrc)$|'
    r'(^|/)(?:media|\.aws|\.ssh|\.venv|node_modules|dist|coverage|backups)/|'
    r'\.(?:mp3|wav|flac|opus|m4a|ogg|webm|key|pem|pfx|p12|dump|backup|sqlite3?|db)$', re.I
)


def check():
    secrets = set(local_values())
    paths = git('ls-files', '-z', '--cached').split(b'\0')[:-1]
    failed = False
    for raw in paths:
        name = raw.decode('utf-8', 'surrogateescape')
        if PRIVATE_PATH.search(name):
            print('Fichier privé ou généré exclu du dépôt', repr(name))
            failed = True
            continue
        data = git('show', ':' + name)
        if SENSITIVE.search(data) or any(secret in data for secret in secrets):
            print('Secret possible dans', repr(name))
            failed = True
    if not failed:
        print(f'{len(paths)} fichiers vérifiés dans l’index Git.')
    return int(failed)


if __name__ == '__main__':
    sys.exit(check())
