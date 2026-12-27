"""Installed Firefox desktop or dedicated Android emulator smoke.

Requires Firefox, geckodriver and openssl. No live Krillion requests,
external accounts, Python dependencies or changes to the production manifest.
"""
import argparse
import base64
from contextlib import ExitStack
import json
import os
from pathlib import Path
import shutil
import socket
import ssl
import subprocess
import tempfile
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.error import HTTPError, URLError
from urllib.request import build_opener, ProxyHandler, Request

ROOT = Path(__file__).resolve().parents[1]
FIXTURE = (ROOT / "tests/fixtures/navigation.html").read_bytes()
DAILY_FIXTURE = (ROOT / "tests/fixtures/daily.html").read_bytes()
BUILD = ROOT / ".output/firefox-mv3"
UUID = "00000000-0000-4000-8000-000000000001"
OPENER = build_opener(ProxyHandler({}))


class FixtureHandler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get("Host", "").split(":")[0] != "krillion.io":
            self.send_error(404)
            return
        fixture = DAILY_FIXTURE if self.path == "/?fixture=daily" else FIXTURE
        self.send_response(200)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(fixture)))
        self.end_headers()
        self.wfile.write(fixture)

    def log_message(self, *_):
        pass


def free_port():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def wait_for(check, description, timeout=15):
    until = time.monotonic() + timeout
    while time.monotonic() < until:
        if check():
            return
        time.sleep(0.1)
    raise AssertionError(description)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--android-device", help="Dedicated Android emulator only (emulator-NNNN)")
    parser.add_argument("--firefox-binary", type=Path, help="Explicit desktop test binary")
    parser.add_argument("--expect-version", help="Require the exact browser version (no accidental runner fallback)")
    args = parser.parse_args()
    if args.android_device and args.firefox_binary:
        parser.error("Choose either desktop binary or Android device.")
    if args.firefox_binary and not args.firefox_binary.is_file():
        parser.error("Desktop test binary does not exist.")
    android = args.android_device
    adb = None
    if android:
        if not android.startswith("emulator-") or not android[9:].isdigit():
            parser.error("Use a disposable emulator, not a personal device.")
        adb = ["adb", "-s", android]
        if subprocess.check_output(adb + ["shell", "getprop", "ro.kernel.qemu"], text=True).strip() != "1":
            parser.error("The selected device is not an emulator.")
    manifest = json.loads((BUILD / "manifest.json").read_text(encoding="utf-8"))
    addon_id = manifest["browser_specific_settings"]["gecko"]["id"]
    popup = manifest["action"]["default_popup"].lstrip("/")
    binary = shutil.which("geckodriver")
    if not binary:
        binary = str(Path(os.environ["GECKOWEBDRIVER"]) / "geckodriver")
    with tempfile.TemporaryDirectory(prefix="kr2-gecko-") as directory, ExitStack() as cleanup:
        temp = Path(directory)
        key, cert = temp / "test.key", temp / "test.pem"
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048",
                        "-nodes", "-days", "1", "-subj", "/CN=krillion.io",
                        "-addext", "subjectAltName=DNS:krillion.io",
                        "-keyout", str(key), "-out", str(cert)],
                       check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        server = ThreadingHTTPServer(("127.0.0.1", 0), FixtureHandler)
        context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        context.load_cert_chain(cert, key)
        server.socket = context.wrap_socket(server.socket, server_side=True)
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        cleanup.callback(server.server_close)
        cleanup.callback(server.shutdown)
        if adb:
            port = f"tcp:{server.server_port}"
            subprocess.run(adb + ["reverse", "--no-rebind", port, port], check=True)
            cleanup.callback(subprocess.run, adb + ["reverse", "--remove", port], check=False)
        driver_port = free_port()
        base = f"http://127.0.0.1:{driver_port}"
        log = temp / "geckodriver.log"
        with log.open("wb") as stream:
            # Firefox 153+ requires explicit system access for WebDriver to open
            # an extension-owned options/popup page. This is limited to the
            # isolated, loopback-only test driver, never production Firefox.
            driver = subprocess.Popen([binary, "--allow-system-access", "--host", "127.0.0.1", "--port", str(driver_port)],
                                      stdout=stream, stderr=subprocess.STDOUT)
            session = None

            def call(method, route, payload=None):
                body = None if payload is None else json.dumps(payload).encode()
                req = Request(base + route, data=body, method=method,
                              headers={"Content-Type": "application/json"})
                try:
                    with OPENER.open(req, timeout=45) as response:
                        return json.load(response)["value"]
                except HTTPError as error:
                    result = json.load(error).get("value", {})
                    raise RuntimeError(f"WebDriver {route}: {result.get('error', error.code)}: {result.get('message', '')}") from None

            def ready():
                try:
                    return call("GET", "/status").get("ready")
                except URLError:
                    return False

            try:
                wait_for(ready, "Geckodriver did not start")
                options = {"prefs": {
                    "network.dns.localDomains": "krillion.io",
                    "network.trr.mode": 5, "network.proxy.type": 0,
                    "network.http.http3.enable": False,
                    "extensions.webextensions.uuids": json.dumps({addon_id: UUID}),
                }}
                if android:
                    # Mozilla geckodriver 0.37.1 documents this test-only
                    # intent for Fenix 153+ onboarding. The disposable
                    # emulator must open an actual browser content view.
                    options.update({"androidPackage": "org.mozilla.firefox",
                                    "androidDeviceSerial": android})
                    # The documented workaround is for 153+. Do not assume
                    # that older Fenix builds implement the test intent.
                    if not args.expect_version or int(args.expect_version.split(".")[0]) >= 153:
                        options["androidIntentArguments"] = [
                            "-a", "android.intent.action.VIEW",
                            "-d", "about:blank",
                            "--ez", "automationtest", "true",
                        ]
                else:
                    options["args"] = ["-headless"]
                    if args.firefox_binary:
                        options["binary"] = str(args.firefox_binary.resolve())
                capabilities = {"capabilities": {"alwaysMatch": {
                    "browserName": "firefox", "acceptInsecureCerts": True,
                    "moz:firefoxOptions": options
                }}}
                info = None
                for launch_attempt in range(1, 4):
                    try:
                        info = call("POST", "/session", capabilities)
                        break
                    except RuntimeError as error:
                        # Isolated retries of the specifically observed host launch
                        # resource error, before any extension/test assertion.
                        # Never retry a failed runtime assertion as success.
                        if (
                            not adb
                            or launch_attempt == 3
                            or "Could not launch Android" not in str(error)
                            or "os error 11" not in str(error)
                        ):
                            raise
                        backoff = 3 * launch_attempt
                        print(f"Transient Android session launch resource error; isolated retry {launch_attempt}/2 after {backoff}s")
                        subprocess.run(adb + ["shell", "am", "force-stop", "org.mozilla.firefox"],
                                       check=True, timeout=30)
                        time.sleep(backoff)
                        subprocess.run(adb + ["get-state"], check=True, timeout=10)
                        wait_for(ready, "Geckodriver did not recover after launch failure")
                assert info is not None
                session = "/session/" + info["sessionId"]
                actual_version = info["capabilities"]["browserVersion"]
                if args.expect_version and actual_version != args.expect_version:
                    raise AssertionError(f"Expected Firefox {args.expect_version}; got {actual_version}")
                # Install the actual WXT production bundle temporarily.
                archive = shutil.make_archive(str(temp / "extension"), "zip", BUILD)
                xpi = temp / "extension.xpi"
                Path(archive).rename(xpi)
                # On Firefox 142.0, Marionette's Addon.installWithBase64 deletes
                # the temporary XPI file in a finally block right after install,
                # preventing isolated content processes from reading content
                # scripts from the JAR. Pushing the XPI into the disposable
                # emulator profile and installing by path keeps the archive
                # readable for the whole test session across 142.0 and 161.0+.
                payload = {"temporary": True}
                if adb:
                    remote_profile = info["capabilities"].get("moz:profile")
                    if (
                        not isinstance(remote_profile, str)
                        or not remote_profile.startswith("/")
                        or "geckodriver-profile" not in remote_profile
                    ):
                        raise AssertionError(f"Unexpected Android profile path: {remote_profile!r}")
                    remote_xpi = remote_profile.rstrip("/") + "/krillion2ru-temporary.xpi"
                    subprocess.run(
                        adb + ["push", str(xpi), remote_xpi],
                        check=True,
                        stdout=subprocess.DEVNULL,
                    )
                    cleanup.callback(
                        subprocess.run,
                        adb + ["shell", "rm", "-f", remote_xpi],
                        check=False,
                        stdout=subprocess.DEVNULL,
                        stderr=subprocess.DEVNULL,
                    )
                    payload["path"] = remote_xpi
                else:
                    payload["path"] = str(xpi)
                installed = call("POST", session + "/moz/addon/install", payload)
                if installed != addon_id:
                    raise AssertionError("Unexpected installed extension ID")
                print("Firefox", info["capabilities"]["browserVersion"],
                      "Android emulator" if android else "Desktop", "installed MV3 package")

                def execute(script, *args):
                    return call("POST", session + "/execute/sync", {"script": script, "args": list(args)})

                def visit(url):
                    call("POST", session + "/url", {"url": url})
                    if android:
                        try:
                            wait_for(lambda: execute(
                                "return !document.hidden && innerWidth > 0 && innerHeight > 0"),
                                "Firefox Android has no foreground content viewport", timeout=30)
                        except AssertionError:
                            print("Fixture viewport:", execute("""
                              return {visibility:document.visibilityState,
                                width:innerWidth,height:innerHeight,
                                visualWidth:visualViewport?.width,
                                visualHeight:visualViewport?.height};
                            """))
                            raise

                def expect_text(selector, expected):
                    wait_for(lambda: execute("return document.querySelector(arguments[0])?.textContent.trim()", selector) == expected,
                             f"Unexpected text for {selector}: expected {expected}")

                visit(f"https://krillion.io:{server.server_port}/")
                assert execute("return document.title") == "Synthetic navigation fixture"
                try:
                    expect_text("#native", "Ежедневная игра")
                except AssertionError:
                    # Categorize an installation that succeeds but does not
                    # activate. Inspect only the isolated extension's own
                    # page and the already-declared Krillion host permission.
                    # Never grant permissions or alter the production build
                    # to make a failed compatibility check pass.
                    try:
                        visit(f"moz-extension://{UUID}/{popup}")
                        diagnostic = execute("""
                          return (async () => {
                            const result = {
                              extensionPage: location.protocol === "moz-extension:",
                              storageReadable: false,
                              sitePermission: null,
                              backgroundReady: false
                            };
                            try {
                              if (typeof browser === "undefined") return result;
                              await browser.storage.local.get("krillion2ru.settings.v1");
                              result.storageReadable = true;
                              result.sitePermission = await browser.permissions.contains({
                                origins: ["https://krillion.io/*"]
                              });
                              const health = await browser.runtime.sendMessage({type:"health"});
                              result.backgroundReady = health?.status === "ready";
                            } catch {}
                            return result;
                          })();
                        """)
                        print("Extension activation diagnostics:", diagnostic)
                    except (RuntimeError, AssertionError, URLError):
                        print("Extension activation diagnostics: unavailable")
                    raise
                expect_text("#live", "Settings")
                assert execute("return document.querySelector('#answer').value") == "Example"
                execute("document.querySelector('#native').click()")
                assert execute("return document.querySelector('#native').dataset.clicked") == "yes"
                execute("""
                  const original = document.querySelector('#native');
                  original.textContent = 'Friends';
                """)
                expect_text("#native", "Друзья")
                execute("""
                  document.querySelector('#main').append(document.querySelector('#native'));
                  document.querySelector('#menu').remove();
                  const nav = document.createElement('nav');
                  const link = document.createElement('a');
                  link.id = 'new-archive'; link.href = '/archive'; link.textContent = 'Archive';
                  nav.append(link); document.body.prepend(nav);
                """)
                expect_text("#native", "Friends")
                expect_text("#new-archive", "Архив")
                game = call("GET", session + "/window")
                settings_url = f"moz-extension://{UUID}/{popup}"
                game_url = f"https://krillion.io:{server.server_port}/"
                daily_url = game_url + "?fixture=daily"
                # Fenix does not necessarily attach a GeckoView to each
                # newly created WebDriver browsing context. Keep the actual
                # mobile interaction in one foreground tab. Desktop retains
                # the cross-tab storage propagation/remount checks.
                new = None
                if not android:
                    new = call("POST", session + "/window/new", {"type": "tab"})["handle"]

                def open_settings():
                    if new is not None:
                        call("POST", session + "/window", {"handle": new})
                    visit(settings_url)
                    assert execute("return location.protocol") == "moz-extension:"

                def set_preference(selector, enabled):
                    wait_for(lambda: execute(
                        "return document.querySelector(arguments[0])?.disabled === false", selector),
                        "Settings not ready")
                    execute("""
                      const el = document.querySelector(arguments[0]);
                      if (el.checked !== arguments[1]) el.click();
                    """, selector, enabled)
                    wait_for(lambda: execute("""
                      const el = document.querySelector(arguments[0]);
                      return el?.checked === arguments[1] && !el.disabled;
                    """, selector, enabled), "Settings update failed")

                def open_game(url=None):
                    if new is not None:
                        call("POST", session + "/window", {"handle": game})
                    if android or url is not None:
                        visit(url or game_url)

                open_settings()
                set_preference("#enabled", False)
                open_game()
                expect_text("#archive" if android else "#new-archive", "Archive")
                open_settings()
                set_preference("#enabled", True)
                open_game()
                link = "#archive" if android else "#new-archive"
                expect_text(link, "Архив")
                execute("document.querySelector(arguments[0]).setAttribute('aria-live', 'polite')", link)
                expect_text(link, "Archive")
                execute("document.querySelector(arguments[0]).removeAttribute('aria-live')", link)
                expect_text(link, "Архив")
                assert execute("return document.querySelector('#answer').value") == "Example"
                print("PASS: native input/control, exact localization, remount, opt-out, eligibility restoration")

                open_settings()
                set_preference("#experimental-daily", True)
                open_game(daily_url)
                assert execute("return document.title") == "Synthetic daily fixture"
                expect_text(".prompt", "Назовите фильм с женщиной в главной роли (не менее 2,000 голосов на IMDb)")
                execute("""
                  const input = document.querySelector('.ds-input');
                  input.value = 'Храбрая сердцем';
                  input.dispatchEvent(new Event('input', {bubbles:true}));
                """)
                selector = "[data-kr2-preview]"
                expect_text(selector, "Использовать: Brave")
                assert execute("return document.querySelector('.ds-input').value") == "Храбрая сердцем"
                execute("document.querySelector(arguments[0]).click()", selector)
                assert execute("return document.querySelector('.ds-input').value") == "Храбрая сердцем"
                # The mobile layout viewport and native toolbar can make
                # WebDriver's desktop-oriented element click non-interactable.
                # Wait for the actual visible, unobstructed target; a genuine
                # W3C touch action is required on Android, never JS .click().
                execute("document.querySelector(arguments[0])?.scrollIntoView({block:'center', inline:'nearest', behavior:'instant'})", selector)
                point = None

                def target_visible():
                    nonlocal point
                    point = execute("""
                      const el = document.querySelector(arguments[0]);
                      if (!el || el.hidden || el.disabled || document.hidden) return null;
                      const r = el.getBoundingClientRect();
                      const x = Math.floor(r.left + r.width / 2);
                      const y = Math.floor(r.top + r.height / 2);
                      if (r.width < 1 || r.height < 1 || x < 0 || y < 0 ||
                          x >= innerWidth || y >= innerHeight) return null;
                      const hit = document.elementFromPoint(x, y);
                      return hit && el.contains(hit) ? {x, y} : null;
                    """, selector)
                    return point is not None

                try:
                    wait_for(target_visible, "Translation button is not visible/hit-testable")
                except AssertionError:
                    # Synthetic page, no account, text, URL or native profile data.
                    print("Fixture target diagnostics:", execute("""
                      const el = document.querySelector(arguments[0]);
                      const r = el?.getBoundingClientRect();
                      return {visibility:document.visibilityState,
                        width:innerWidth,height:innerHeight,
                        target:r ? {x:r.x,y:r.y,w:r.width,h:r.height} : null,
                        hidden:el?.hidden,display:el ? getComputedStyle(el).display : null};
                    """, selector))
                    raise
                if android:
                    call("POST", session + "/actions", {"actions": [{
                        "type": "pointer", "id": "fixture-finger",
                        "parameters": {"pointerType": "touch"},
                        "actions": [
                            {"type": "pointerMove", "duration": 0, "origin": "viewport",
                             "x": point["x"], "y": point["y"]},
                            {"type": "pointerDown", "button": 0},
                            {"type": "pause", "duration": 70},
                            {"type": "pointerUp", "button": 0},
                        ],
                    }]})
                    call("DELETE", session + "/actions")
                else:
                    element = call("POST", session + "/element", {"using": "css selector", "value": selector})
                    element_id = element["element-6066-11e4-a52e-4f735466cecf"]
                    call("POST", session + "/element/" + element_id + "/click", {})
                wait_for(lambda: execute("return document.querySelector('.ds-input').value") == "Brave",
                         "Trusted insert did not update the native input")
                assert execute("return document.querySelector('.ds-dive-btn').dataset.count || null") is None
                expect_text("#clock", "20")
                # Use the stable extension-owned semantic hook, not a button
                # ordinal. Verify the added local transliteration workflow in
                # the installed Firefox Desktop and Android package.
                open_settings()
                wait_for(lambda: execute("return document.querySelector('#answer-mode')?.disabled === false"), "Answer mode setting not ready")
                execute("""
                  const select = document.querySelector('#answer-mode');
                  select.value = 'transliterate';
                  select.dispatchEvent(new Event('change', {bubbles:true}));
                """)
                wait_for(lambda: execute("return document.querySelector('#answer-mode')?.value === 'transliterate' && !document.querySelector('#answer-mode').disabled"), "Mode update failed")
                open_game(daily_url)
                expect_text(".prompt", "Назовите фильм с женщиной в главной роли (не менее 2,000 голосов на IMDb)")
                execute("""
                  const input = document.querySelector('.ds-input');
                  input.value = 'Щука';
                  input.dispatchEvent(new Event('input', {bubbles:true}));
                """)
                expect_text("[data-kr2-answer-mode]", "Транслит")
                expect_text(selector, "Транслит: Shchuka")
                assert execute("return document.querySelector('.ds-input').value") == "Щука"
                assert execute("return document.querySelector('.ds-dive-btn').dataset.count || null") is None
                open_settings()
                wait_for(lambda: execute("return document.querySelector('#answer-mode')?.disabled === false"), "Answer mode setting not ready")
                execute("""
                  const select = document.querySelector('#answer-mode');
                  select.value = 'auto';
                  select.dispatchEvent(new Event('change', {bubbles:true}));
                """)
                wait_for(lambda: execute("return document.querySelector('#answer-mode')?.value === 'auto' && !document.querySelector('#answer-mode').disabled"), "Mode update failed")
                open_game(daily_url)
                expect_text(".prompt", "Назовите фильм с женщиной в главной роли (не менее 2,000 голосов на IMDb)")
                execute("document.querySelector('.prompt').textContent = 'Name a country that ends in X'")
                expect_text(".prompt", "Name a country that ends in X")
                open_settings()
                set_preference("#experimental-daily", False)
                open_game(daily_url if android else None)
                wait_for(lambda: execute("return !document.querySelector('[data-kr2-daily]')"), "Daily controls not removed")
                if android:
                    expect_text(".prompt", "Name a movie starring a woman (2,000+ IMDb votes)")
                print("PASS: experimental Daily template, explicit trusted insert, local transliteration, unknown constraint, no submission, opt-out")
            finally:
                if session:
                    try:
                        call("DELETE", session)
                    except (RuntimeError, URLError):
                        pass
                driver.terminate()
                try:
                    driver.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    driver.kill()
                    driver.wait()


if __name__ == "__main__":
    main()
