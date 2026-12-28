#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Fetch Antigravity (agy) quota for every locally logged-in account.

Data source: official Antigravity CLI
    agy -p /usage --output-format json
which returns both quota groups (Gemini Models / Claude and GPT models) with
their 5-hour and weekly windows. The Cloud Code "quota summary" HTTP endpoint
is NOT used: for paid accounts it omits the Gemini group.

Accounts are read from the local Antigravity CLI home
(~/.gemini/antigravity-cli): accounts/*.json (AES-256-GCM encrypted tokens,
key in account-token.key) plus the active antigravity-oauth-token. Each
account runs the CLI in an isolated HOME so the CLI sees exactly one login.

OAuth refresh: Google requires the desktop OAuth client credentials to refresh
an expired access token. Provide them via AGY_CLIENT_ID / AGY_CLIENT_SECRET or
~/.config/agy-usage/credentials.json ({ "client_id": ..., "client_secret": ... }).
Without them the stored access token is tried as-is (works until it expires).

Output: JSON array on stdout. Token values are never printed.
"""
import base64
import glob
import json
import os
import re
import shutil
import ssl
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

CLOUD_CODE_BASE = "https://daily-cloudcode-pa.googleapis.com"
USER_AGENT = "antigravity/1.20.5 linux/amd64 google-api-nodejs-client/10.3.0"
GOOG_CLIENT = "gl-node/22.21.1"

HOME = os.path.expanduser("~")
CLI_DIR = os.path.join(HOME, ".gemini", "antigravity-cli")
CLI_TOKEN_PATH = os.path.join(CLI_DIR, "antigravity-oauth-token")
ACCOUNTS_DIR = os.path.join(CLI_DIR, "accounts")
KEY_PATH = os.path.join(CLI_DIR, "account-token.key")


def find_agy():
    local = os.environ.get("LOCALAPPDATA")
    cands = []
    if local:
        cands.append(os.path.join(local, "agy", "bin", "agy.exe"))
    cands.append(shutil.which("agy") or "")
    for c in cands:
        if c and os.path.exists(c):
            return c
    return shutil.which("agy") or "agy"


AGY = find_agy()


def ssl_ctx():
    return ssl.create_default_context()


def load_oauth_credentials():
    cid = os.environ.get("AGY_CLIENT_ID")
    csec = os.environ.get("AGY_CLIENT_SECRET")
    if cid and csec:
        return cid, csec
    for p in (
        os.path.expanduser("~/.config/agy-usage/credentials.json"),
        os.path.expanduser("~/.config/agy-quota/credentials.json"),
        os.path.join(CLI_DIR, "oauth_client.json"),
    ):
        try:
            with open(p, "r", encoding="utf-8") as f:
                data = json.load(f)
            if data.get("client_id") and data.get("client_secret"):
                return data["client_id"], data["client_secret"]
        except Exception:
            pass
    return "", ""


CLIENT_ID, CLIENT_SECRET = load_oauth_credentials()


def load_aes_key():
    try:
        with open(KEY_PATH, "r", encoding="utf-8") as f:
            return base64.b64decode(f.read().strip())
    except Exception:
        return None


def decrypt_token(aes_key, enc):
    if not aes_key or not enc:
        return {}
    try:
        nonce = base64.b64decode(enc["nonce"])
        ct = base64.b64decode(enc["ciphertext"])
        return json.loads(AESGCM(aes_key).decrypt(nonce, ct, None).decode("utf-8"))
    except Exception:
        return {}


def detect_active_email():
    """Ask the CLI which account it is actually signed in as (keyring-aware)."""
    try:
        p = subprocess.run(
            [AGY, "login", "--status"],
            capture_output=True, text=True, timeout=30,
            encoding="utf-8", errors="replace", env={**os.environ, "NO_COLOR": "1"},
        )
        text = (p.stdout or "") + "\n" + (p.stderr or "")
        m = re.search(r"Signed in as\s+(\S+?@\S+?)(?:\s|\()", text)
        return m.group(1) if m else None
    except Exception:
        return None


def email_from_id_token(id_token):
    """Read the email claim from a JWT id_token without verifying it (display only)."""
    try:
        payload = str(id_token).split(".")[1]
        payload += "=" * (-len(payload) % 4)
        data = json.loads(base64.urlsafe_b64decode(payload).decode("utf-8"))
        email = data.get("email")
        return email if isinstance(email, str) and email else None
    except Exception:
        return None


def discover_accounts():
    accounts = []
    seen = set()
    key = load_aes_key()
    for path in sorted(glob.glob(os.path.join(ACCOUNTS_DIR, "*.json"))):
        try:
            with open(path, "r", encoding="utf-8") as f:
                raw = json.load(f)
            tok = decrypt_token(key, raw.get("token_encrypted"))
            refresh = tok.get("refresh_token")
            if not refresh:
                continue
            accounts.append({
                "email": raw.get("email") or tok.get("email") or "unknown",
                "access_token": tok.get("access_token"),
                "refresh_token": refresh,
            })
            seen.add(refresh)
        except Exception:
            continue
    # Also support the single-account login written by the official CLI itself.
    active_refresh = None
    try:
        with open(CLI_TOKEN_PATH, "r", encoding="utf-8") as f:
            cli = json.load(f)
        t = cli.get("token") or {}
        active_refresh = t.get("refresh_token")
        if active_refresh and active_refresh not in seen:
            email = cli.get("email") or t.get("email") or email_from_id_token(t.get("id_token"))
            accounts.append({
                "email": email or "cli-account",
                "access_token": t.get("access_token"),
                "refresh_token": active_refresh,
            })
            seen.add(active_refresh)
    except Exception:
        pass
    active_email = detect_active_email()
    for a in accounts:
        if active_email:
            a["active"] = (a["email"] or "").lower() == active_email.lower()
        else:
            a["active"] = bool(active_refresh and a["refresh_token"] == active_refresh)
    return accounts


def refresh_access_token(refresh_token):
    if not refresh_token or not CLIENT_ID or not CLIENT_SECRET:
        return None
    data = urllib.parse.urlencode({
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
        "refresh_token": refresh_token,
        "grant_type": "refresh_token",
    }).encode("utf-8")
    req = urllib.request.Request(
        "https://oauth2.googleapis.com/token", data=data,
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    try:
        with urllib.request.urlopen(req, context=ssl_ctx(), timeout=15) as r:
            return json.loads(r.read().decode("utf-8")).get("access_token")
    except Exception:
        return None


def fetch_tier(access):
    if not access:
        return None
    try:
        req = urllib.request.Request(
            CLOUD_CODE_BASE + "/v1internal:loadCodeAssist",
            headers={
                "Authorization": f"Bearer {access}",
                "User-Agent": USER_AGENT,
                "x-goog-api-client": GOOG_CLIENT,
                "Content-Type": "application/json",
            },
            data=b"{}",
        )
        with urllib.request.urlopen(req, context=ssl_ctx(), timeout=10) as r:
            d = json.loads(r.read().decode("utf-8"))
        for key in ("paidTier", "currentTier"):
            t = d.get(key) or {}
            text = (str(t.get("id") or "") + " " + str(t.get("name") or "")).lower()
            if "ultra" in text:
                if "lite" in text or "5x" in text or "5×" in text:
                    return "ULTRA 5x"
                return "ULTRA 20x"
            if "pro" in text:
                return "PRO"
            if "free" in text:
                return "FREE"
    except Exception:
        pass
    return None


def group_kind(name):
    n = (name or "").lower()
    if "gemini" in n:
        return "gemini"
    if "claude" in n or "gpt" in n:
        return "claude"
    return "other"


def norm_bucket(b):
    frac = b.get("remaining_fraction")
    if frac is None:
        frac = b.get("remainingFraction")
    pct = round(frac * 100.0, 1) if isinstance(frac, (int, float)) else None
    return {
        "percent": pct,
        "resetAt": b.get("reset_time") or b.get("resetTime"),
        "disabled": b.get("disabled") is True,
    }


def run_usage(home_dir):
    t0 = time.time()
    gemini_dir = os.path.join(home_dir, ".gemini")
    env = {
        **os.environ,
        "NO_COLOR": "1",
        "PYTHONUTF8": "1",
        # Without this the CLI prefers the machine-wide keyring login, so an
        # isolated HOME would still report the active account's quota.
        "AGY_CLI_FORCE_FILE_TOKEN_STORAGE": "1",
    }
    env.update({
        "HOME": home_dir,
        "USERPROFILE": home_dir,
        "HOMEDRIVE": os.path.splitdrive(home_dir)[0],
        "HOMEPATH": os.path.splitdrive(home_dir)[1],
        "GEMINI_CLI_HOME": gemini_dir,
        "ANTIGRAVITY_GEMINI_DIR": gemini_dir,
        "ANTIGRAVITY_APP_DATA_DIR": os.path.join(gemini_dir, "antigravity-cli"),
    })
    p = subprocess.run(
        [AGY, "-p", "/usage", "--output-format", "json", "--no-server"],
        capture_output=True, text=True, timeout=120,
        encoding="utf-8", errors="replace", env=env,
    )
    sec = round(time.time() - t0, 1)
    if p.returncode != 0:
        return {"ok": False, "error": f"exit {p.returncode}: {(p.stderr or '')[-300:]}", "seconds": sec}
    try:
        j = json.loads(p.stdout.strip())
    except Exception:
        return {"ok": False, "error": "bad json", "seconds": sec}
    groups = ((j.get("command") or {}).get("data") or {}).get("groups") or []
    out = {}
    for g in groups:
        k = group_kind(g.get("name"))
        item = {"fiveHour": None, "weekly": None}
        for b in g.get("buckets") or []:
            nb = norm_bucket(b)
            win = (b.get("window") or b.get("id") or "").lower()
            if "week" in win or "7" in win:
                item["weekly"] = nb
            elif "5h" in win:
                item["fiveHour"] = nb
        out[k] = item
    return {"ok": True, "seconds": sec, "claude": out.get("claude"), "gemini": out.get("gemini")}


def fetch_one(a):
    email = a.get("email")
    res = {"email": email, "active": a.get("active") is True, "ok": False}
    home = tempfile.mkdtemp(prefix="agy-usage-")
    token_path = os.path.join(home, ".gemini", "antigravity-cli", "antigravity-oauth-token")
    try:
        os.makedirs(os.path.dirname(token_path), exist_ok=True)
        access = refresh_access_token(a.get("refresh_token")) or a.get("access_token")
        payload = {
            "token": {
                "access_token": access,
                "token_type": "Bearer",
                "refresh_token": a.get("refresh_token"),
                "expiry": time.strftime("%Y-%m-%dT%H:%M:%S+00:00", time.gmtime(time.time() + 3590)),
            },
            "auth_method": "consumer",
        }
        with open(token_path, "w", encoding="utf-8") as f:
            json.dump(payload, f)
        res.update(run_usage(home))
        if res.get("ok"):
            res["tier"] = fetch_tier(access)
    except Exception as e:
        res["error"] = str(e)
    finally:
        shutil.rmtree(home, ignore_errors=True)
    return res


def main():
    accts = discover_accounts()
    with ThreadPoolExecutor(max_workers=max(1, min(4, len(accts)))) as ex:
        results = list(ex.map(fetch_one, accts))
    print(json.dumps(results, ensure_ascii=False))


if __name__ == "__main__":
    main()
