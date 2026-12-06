"""Serve the tracker and its read-only game log feed on this PC."""
import json
import subprocess
import sys
import webbrowser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Timer
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
PARSER = Path.home() / ".codex" / "skills" / "tarkov-pve-quests" / "scripts" / "read_quest_events.py"
PORT = 8767


class TrackerHandler(SimpleHTTPRequestHandler):
    def do_GET(self):
        if urlsplit(self.path).path != "/api/events":
            return super().do_GET()
        if self.headers.get("Host") not in {f"127.0.0.1:{PORT}", f"localhost:{PORT}"}:
            return self.send_error(403)
        try:
            result = subprocess.run([sys.executable, str(PARSER)], capture_output=True,
                                    check=True, timeout=20)
            report = json.loads(result.stdout)
            observations = ROOT / "local-observations.json"
            if observations.is_file():
                report["local_observations"] = json.loads(observations.read_text(encoding="utf-8"))
        except (ValueError, OSError, subprocess.SubprocessError):
            self.send_error(503, "Local quest reader is unavailable")
            return
        data = json.dumps(report, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)


if __name__ == "__main__":
    address = f"http://127.0.0.1:{PORT}/"
    with ThreadingHTTPServer(("127.0.0.1", PORT), partial(TrackerHandler, directory=ROOT / "dist")) as server:
        print(f"Tarkov PvE: {address}", flush=True)
        if "--open" in sys.argv:
            Timer(0.4, webbrowser.open, args=(address,)).start()
        server.serve_forever()